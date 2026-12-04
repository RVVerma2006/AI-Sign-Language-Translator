"""Unit tests for gesture recognition architecture, feature encoding, and validation."""

import json
from pathlib import Path
import tempfile
import unittest

import numpy as np
from pydantic import ValidationError

from app.schemas.landmarks import HandLandmarksData, LandmarkFramePayload, LandmarkPoint
from app.schemas.recognition import GestureMode, RecognitionStatus
from app.services.gesture_recognition import (
    COORDS_PER_HAND,
    STATIC_FEATURE_DIM,
    DynamicGestureRecognizer,
    GestureRecognitionCoordinator,
    StaticGestureRecognizer,
    encode_static_features,
)
from app.services.hand_detection import build_landmark_acknowledgement


def make_hand_data(hand_index: int = 0, handedness: str = "Right", offset: float = 0.0) -> HandLandmarksData:
    """Create a valid 21-point HandLandmarksData object for tests."""
    raw = [
        LandmarkPoint(x=0.2 + i * 0.01, y=0.3 + (i % 5) * 0.02, z=-0.01 * i)
        for i in range(21)
    ]
    normalized = [
        LandmarkPoint(
            x=0.0 if i == 0 else round(offset + i * 0.02, 4),
            y=0.0 if i == 0 else round((i % 4) * 0.05, 4),
            z=0.0 if i == 0 else round(-0.01 * i, 4),
        )
        for i in range(21)
    ]
    return HandLandmarksData(
        hand_index=hand_index,
        handedness=handedness,
        score=0.95,
        landmarks=raw,
        normalized_landmarks=normalized,
    )


def make_frame_payload(hands: list[HandLandmarksData]) -> LandmarkFramePayload:
    """Create a valid LandmarkFramePayload for 0, 1, or 2 hands."""
    return LandmarkFramePayload(
        type="landmarks",
        timestamp=1733238000000.0,
        hand_count=len(hands),
        hands=hands,
    )


class _DummyKerasModel:
    """Minimal Keras-like model stub for testing loaded inference without trained weights."""

    def __init__(self, probabilities: list[float], should_raise: bool = False) -> None:
        self._probabilities = np.asarray([probabilities], dtype=np.float32)
        self._should_raise = should_raise
        self.last_input_shape: tuple[int, ...] | None = None

    def predict(self, x: np.ndarray, verbose: int = 0) -> np.ndarray:
        self.last_input_shape = tuple(x.shape)
        if self._should_raise:
            raise RuntimeError("Simulated inference failure")
        return self._probabilities


class TestLandmarkValidationAndEncoding(unittest.TestCase):
    """Tests for input validation and 1-hand / 2-hand feature encoding."""

    def test_empty_landmarks_payload(self) -> None:
        payload = make_frame_payload([])
        features = encode_static_features(payload.hands)
        self.assertEqual(features.shape, (STATIC_FEATURE_DIM,))
        self.assertTrue(np.all(features == 0.0))

    def test_invalid_inputs_rejected(self) -> None:
        # Mismatched hand_count vs hands length
        with self.assertRaises(ValidationError):
            LandmarkFramePayload(
                type="landmarks",
                timestamp=1733238000000.0,
                hand_count=1,
                hands=[],
            )

        # Wrong landmark count (!= 21)
        with self.assertRaises(ValidationError):
            HandLandmarksData(
                hand_index=0,
                handedness="Left",
                score=0.9,
                landmarks=[LandmarkPoint(x=0.1, y=0.2, z=0.0)],
                normalized_landmarks=[LandmarkPoint(x=0.0, y=0.0, z=0.0)],
            )

        # Non-finite NaN coordinate
        with self.assertRaises(ValidationError):
            LandmarkPoint(x=float("nan"), y=0.1, z=0.0)

        # More than 2 hands passed directly to encoder
        with self.assertRaises(ValueError):
            encode_static_features(
                [make_hand_data(0, "Left"), make_hand_data(1, "Right"), make_hand_data(0, "Left")]
            )

    def test_one_hand_left_and_right_slots(self) -> None:
        left_vec = encode_static_features([make_hand_data(0, "Left", offset=0.1)])
        self.assertEqual(left_vec[COORDS_PER_HAND * 2], 1.0)
        self.assertEqual(left_vec[COORDS_PER_HAND * 2 + 1], 0.0)
        self.assertTrue(np.all(left_vec[COORDS_PER_HAND : COORDS_PER_HAND * 2] == 0.0))

        right_vec = encode_static_features([make_hand_data(0, "Right", offset=0.2)])
        self.assertEqual(right_vec[COORDS_PER_HAND * 2], 0.0)
        self.assertEqual(right_vec[COORDS_PER_HAND * 2 + 1], 1.0)
        self.assertTrue(np.all(right_vec[:COORDS_PER_HAND] == 0.0))

    def test_two_hand_feature_encoding(self) -> None:
        vec = encode_static_features(
            [
                make_hand_data(0, "Left", offset=0.1),
                make_hand_data(1, "Right", offset=0.2),
            ]
        )
        self.assertEqual(vec.shape, (STATIC_FEATURE_DIM,))
        self.assertEqual(vec[COORDS_PER_HAND * 2], 1.0)
        self.assertEqual(vec[COORDS_PER_HAND * 2 + 1], 1.0)
        self.assertGreater(float(np.abs(vec[:COORDS_PER_HAND]).sum()), 0.0)
        self.assertGreater(float(np.abs(vec[COORDS_PER_HAND : COORDS_PER_HAND * 2]).sum()), 0.0)


class TestStaticAndDynamicRecognizers(unittest.TestCase):
    """Tests for model availability states, static inference, and dynamic separation."""

    def test_model_not_installed(self) -> None:
        recognizer = StaticGestureRecognizer(model_path=Path("non_existent_dir/missing.keras"))
        self.assertEqual(recognizer.check_model_availability(), RecognitionStatus.MODEL_NOT_INSTALLED)
        self.assertEqual(recognizer.load_model(), RecognitionStatus.MODEL_NOT_INSTALLED)

        result = recognizer.recognize(make_frame_payload([make_hand_data(0, "Right")]))
        self.assertEqual(result.status, RecognitionStatus.MODEL_NOT_INSTALLED)
        self.assertFalse(result.model_installed)
        self.assertFalse(result.model_loaded)
        self.assertIsNone(result.predicted_sign)
        self.assertIsNone(result.confidence)

    def test_model_not_loaded_and_unavailable_on_load_error(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            model_file = Path(tmpdir) / "static_sign_classifier.keras"
            model_file.write_bytes(b"placeholder")

            # Exists on disk, not loaded yet
            recognizer = StaticGestureRecognizer(model_path=model_file)
            self.assertEqual(recognizer.check_model_availability(), RecognitionStatus.MODEL_NOT_LOADED)

            unloaded_res = recognizer.recognize(make_frame_payload([make_hand_data(0, "Left")]))
            self.assertEqual(unloaded_res.status, RecognitionStatus.MODEL_NOT_LOADED)
            self.assertTrue(unloaded_res.model_installed)
            self.assertFalse(unloaded_res.model_loaded)
            self.assertIsNone(unloaded_res.predicted_sign)

            # Failing loader marks recognition unavailable
            def failing_loader(_path: Path) -> None:
                raise OSError("Corrupted model archive")

            broken = StaticGestureRecognizer(model_path=model_file, model_loader=failing_loader)
            self.assertEqual(broken.load_model(), RecognitionStatus.RECOGNITION_UNAVAILABLE)
            broken_res = broken.recognize(make_frame_payload([make_hand_data(0, "Left")]))
            self.assertEqual(broken_res.status, RecognitionStatus.RECOGNITION_UNAVAILABLE)
            self.assertIsNone(broken_res.predicted_sign)

    def test_static_recognition_ready_for_empty_one_and_two_hands(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            model_file = Path(tmpdir) / "static_sign_classifier.keras"
            labels_file = Path(tmpdir) / "static_sign_labels.json"
            model_file.write_bytes(b"stub")
            labels_file.write_text(json.dumps(["A", "B", "HELLO"]), encoding="utf-8")

            dummy_model = _DummyKerasModel([0.05, 0.91, 0.04])
            recognizer = StaticGestureRecognizer(
                model_path=model_file,
                labels_path=labels_file,
                confidence_threshold=0.7,
                model_loader=lambda _p: dummy_model,
            )

            self.assertEqual(recognizer.load_model(), RecognitionStatus.RECOGNITION_READY)

            # Empty frame returns no prediction even when model is ready
            empty_res = recognizer.recognize(make_frame_payload([]))
            self.assertEqual(empty_res.status, RecognitionStatus.RECOGNITION_READY)
            self.assertIsNone(empty_res.predicted_sign)
            self.assertIsNone(empty_res.confidence)
            self.assertEqual(empty_res.hand_count, 0)

            # One-hand frame
            one_hand_res = recognizer.recognize(make_frame_payload([make_hand_data(0, "Right")]))
            self.assertEqual(dummy_model.last_input_shape, (1, STATIC_FEATURE_DIM))
            self.assertEqual(one_hand_res.status, RecognitionStatus.RECOGNITION_READY)
            self.assertEqual(one_hand_res.predicted_sign, "B")
            self.assertAlmostEqual(one_hand_res.confidence or 0.0, 0.91, places=4)
            self.assertEqual(one_hand_res.handedness, ["Right"])

            # Two-hand frame
            two_hand_res = recognizer.recognize(
                make_frame_payload([make_hand_data(0, "Left"), make_hand_data(1, "Right")])
            )
            self.assertEqual(two_hand_res.status, RecognitionStatus.RECOGNITION_READY)
            self.assertEqual(two_hand_res.predicted_sign, "B")
            self.assertEqual(two_hand_res.hand_count, 2)
            self.assertEqual(two_hand_res.handedness, ["Left", "Right"])

    def test_low_confidence_returns_uncertain_status(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            model_file = Path(tmpdir) / "static.keras"
            labels_file = Path(tmpdir) / "labels.json"
            meta_file = Path(tmpdir) / "meta.json"
            model_file.write_bytes(b"stub")
            labels_file.write_text(json.dumps(["A", "B"]), encoding="utf-8")
            meta_file.write_text(json.dumps({"model_version": "1.0.0", "input_shape": [128]}), encoding="utf-8")

            dummy_model = _DummyKerasModel([0.40, 0.60])
            recognizer = StaticGestureRecognizer(
                model_path=model_file,
                labels_path=labels_file,
                metadata_path=meta_file,
                confidence_threshold=0.85,
                model_loader=lambda _p: dummy_model,
            )
            self.assertEqual(recognizer.load_model(), RecognitionStatus.RECOGNITION_READY)

            res = recognizer.recognize(make_frame_payload([make_hand_data(0, "Right")]))
            self.assertEqual(res.status, RecognitionStatus.UNCERTAIN)
            self.assertIsNone(res.predicted_sign)
            self.assertAlmostEqual(res.confidence or 0.0, 0.60, places=4)
            self.assertEqual(res.model_version, "1.0.0")

    def test_model_shape_mismatch_marks_unavailable(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            model_file = Path(tmpdir) / "bad_shape.keras"
            model_file.write_bytes(b"stub")
            bad_model = _DummyKerasModel([0.1, 0.9])
            bad_model.input_shape = (None, 64)

            recognizer = StaticGestureRecognizer(
                model_path=model_file,
                model_loader=lambda _p: bad_model,
            )
            self.assertEqual(recognizer.load_model(), RecognitionStatus.RECOGNITION_UNAVAILABLE)

    def test_runtime_inference_failure_returns_unavailable(self) -> None:
        with tempfile.TemporaryDirectory() as tmpdir:
            model_file = Path(tmpdir) / "static.keras"
            model_file.write_bytes(b"stub")
            dummy_model = _DummyKerasModel([0.1, 0.9], should_raise=True)
            recognizer = StaticGestureRecognizer(
                model_path=model_file,
                model_loader=lambda _p: dummy_model,
            )
            recognizer.load_model()

            res = recognizer.recognize(make_frame_payload([make_hand_data(0, "Left")]))
            self.assertEqual(res.status, RecognitionStatus.RECOGNITION_UNAVAILABLE)
            self.assertIsNone(res.predicted_sign)
            self.assertIsNone(res.confidence)

    def test_invalid_type_to_recognize_raises(self) -> None:
        recognizer = StaticGestureRecognizer(model_path=Path("missing.keras"))
        with self.assertRaises(ValueError):
            recognizer.recognize({"invalid": "dict"})  # type: ignore[arg-type]

    def test_dynamic_recognizer_is_separate_and_buffers_sequences(self) -> None:
        dynamic = DynamicGestureRecognizer(
            model_path=Path("non_existent/dynamic.keras"),
            sequence_length=3,
        )
        self.assertEqual(dynamic.mode, GestureMode.DYNAMIC)
        res = dynamic.recognize(make_frame_payload([make_hand_data(0, "Right")]))
        self.assertEqual(res.mode, GestureMode.DYNAMIC)
        self.assertEqual(res.status, RecognitionStatus.MODEL_NOT_INSTALLED)
        self.assertEqual(len(dynamic._sequence_buffer), 1)

        # Empty frame resets sequence buffer
        dynamic.recognize(make_frame_payload([]))
        self.assertEqual(len(dynamic._sequence_buffer), 0)

    def test_coordinator_and_acknowledgement_without_model(self) -> None:
        coordinator = GestureRecognitionCoordinator(
            static_recognizer=StaticGestureRecognizer(model_path=Path("missing_static.keras")),
            dynamic_recognizer=DynamicGestureRecognizer(model_path=Path("missing_dynamic.keras")),
        )
        payload = make_frame_payload([make_hand_data(0, "Right")])
        recognition = coordinator.recognize_frame(payload)
        ack = build_landmark_acknowledgement(payload, recognition=recognition)

        self.assertFalse(ack.model_loaded)
        self.assertEqual(ack.text, "Waiting for sign input...")
        self.assertIsNotNone(ack.recognition)
        self.assertEqual(ack.recognition.status, RecognitionStatus.MODEL_NOT_INSTALLED)
        self.assertIsNone(ack.recognition.predicted_sign)


if __name__ == "__main__":
    unittest.main()
