"""Unit tests for preprocessing parity, two-hand normalization, and temporal smoothing."""

import unittest

import numpy as np

from app.schemas.landmarks import HandLandmarksData, LandmarkPoint
from app.schemas.recognition import RecognitionStatus
from app.services.gesture_recognition import (
    COORDS_PER_HAND,
    STATIC_FEATURE_DIM,
    encode_static_features,
)
from app.services.hand_detection import normalize_hand_group, normalize_landmarks
from app.services.text_processor import TemporalSignSmoother
from ml.preprocess_isl import (
    encode_csv_row_features,
    mirror_features,
    verify_live_feature_parity,
)


def _sample_hand_array(x_offset: float = 0.2, y_offset: float = 0.3, scale: float = 1.0) -> np.ndarray:
    pts = []
    for i in range(21):
        pts.extend((x_offset + i * 0.008 * scale, y_offset + (i % 5) * 0.015 * scale, -0.004 * i * scale))
    return np.asarray(pts, dtype=np.float32)


class TestPreprocessingAndFeatureParity(unittest.TestCase):
    """Tests ensuring training preprocessing and live inference produce identical vectors."""

    def test_two_hand_shared_normalization_preserves_inter_hand_offset(self) -> None:
        hand_a = [{"x": 0.2 + i * 0.01, "y": 0.5, "z": 0.0} for i in range(21)]
        hand_b_close = [{"x": 0.3 + i * 0.01, "y": 0.5, "z": 0.0} for i in range(21)]
        hand_b_far = [{"x": 0.8 + i * 0.01, "y": 0.5, "z": 0.0} for i in range(21)]

        # Independent normalization would map both wrists to (0,0,0)
        norm_close = normalize_hand_group([hand_a, hand_b_close])
        norm_far = normalize_hand_group([hand_a, hand_b_far])

        wrist_gap_close = abs(norm_close[1][0]["x"] - norm_close[0][0]["x"])
        wrist_gap_far = abs(norm_far[1][0]["x"] - norm_far[0][0]["x"])
        self.assertGreater(wrist_gap_far, wrist_gap_close)

        # Single-hand delegates identically to normalize_landmarks
        self.assertEqual(normalize_hand_group([hand_a])[0], normalize_landmarks(hand_a))

    def test_csv_vs_live_encoder_parity_one_and_two_hands(self) -> None:
        left_raw = _sample_hand_array(0.25, 0.65)
        right_raw = _sample_hand_array(0.70, 0.65)
        absent = np.full(COORDS_PER_HAND, -1.0, dtype=np.float32)

        # Single-hand parity
        diff_one = verify_live_feature_parity(left_raw, absent, 0.0)
        self.assertLess(diff_one, 1e-6)

        # Two-hand parity
        diff_two = verify_live_feature_parity(left_raw, right_raw, 1.0)
        self.assertLess(diff_two, 1e-6)

        # Absent hand slot is zeroed and presence flag is 0.0
        vec_one = encode_csv_row_features(left_raw, absent, 0.0)
        self.assertEqual(vec_one.shape, (STATIC_FEATURE_DIM,))
        self.assertEqual(vec_one[126], 1.0)
        self.assertEqual(vec_one[127], 0.0)
        self.assertTrue(np.all(vec_one[COORDS_PER_HAND : COORDS_PER_HAND * 2] == 0.0))

    def test_mirror_features_swaps_slots_and_negates_x(self) -> None:
        left_raw = _sample_hand_array(0.25, 0.65)
        absent = np.full(COORDS_PER_HAND, -1.0, dtype=np.float32)
        vec = encode_csv_row_features(left_raw, absent, 0.0)[np.newaxis, :]

        mirrored = mirror_features(vec)
        self.assertEqual(mirrored[0, 126], 0.0)
        self.assertEqual(mirrored[0, 127], 1.0)
        self.assertTrue(np.all(mirrored[0, :COORDS_PER_HAND] == 0.0))
        np.testing.assert_allclose(
            mirrored[0, COORDS_PER_HAND : COORDS_PER_HAND * 2 : 3],
            -vec[0, :COORDS_PER_HAND:3],
            atol=1e-6,
        )

    def test_left_and_right_single_hand_live_encoding(self) -> None:
        pts = [LandmarkPoint(x=0.3 + i * 0.01, y=0.4, z=0.0) for i in range(21)]
        left_hand = HandLandmarksData(hand_index=0, handedness="Left", score=0.95, landmarks=pts, normalized_landmarks=pts)
        right_hand = HandLandmarksData(hand_index=0, handedness="Right", score=0.95, landmarks=pts, normalized_landmarks=pts)

        left_vec = encode_static_features([left_hand])
        right_vec = encode_static_features([right_hand])

        self.assertEqual((left_vec[126], left_vec[127]), (1.0, 0.0))
        self.assertEqual((right_vec[126], right_vec[127]), (0.0, 1.0))


class TestTemporalSignSmoother(unittest.TestCase):
    """Tests for prediction stabilization, hold-debounce, and intentional repeats."""

    def test_flicker_suppression_and_hold_debounce(self) -> None:
        smoother = TemporalSignSmoother(window_size=5, min_consensus=3, release_frames=3)

        # Single noisy frame does not commit
        s1 = smoother.process_prediction("A", RecognitionStatus.RECOGNITION_READY)
        self.assertIsNone(s1["committed_letter"])

        # Flicker 'B' followed by consistent 'A' commits 'A' once
        smoother.process_prediction("B", RecognitionStatus.RECOGNITION_READY)
        smoother.process_prediction("A", RecognitionStatus.RECOGNITION_READY)
        s4 = smoother.process_prediction("A", RecognitionStatus.RECOGNITION_READY)
        self.assertEqual(s4["smoothed_letter"], "A")
        self.assertEqual(s4["committed_letter"], "A")
        self.assertEqual(s4["accumulated_text"], "A")

        # Holding 'A' does not append repeatedly
        for _ in range(5):
            held = smoother.process_prediction("A", RecognitionStatus.RECOGNITION_READY)
            self.assertIsNone(held["committed_letter"])
        self.assertEqual(smoother.accumulated_text, "A")

    def test_intentional_repeat_after_release_or_confirm(self) -> None:
        smoother = TemporalSignSmoother(window_size=4, min_consensus=3, release_frames=2)

        for _ in range(3):
            smoother.process_prediction("L", RecognitionStatus.RECOGNITION_READY)
        self.assertEqual(smoother.accumulated_text, "L")

        # Brief release (uncertain or no-hand frames) unlocks repeat entry
        smoother.process_prediction(None, RecognitionStatus.UNCERTAIN)
        smoother.process_prediction(None, RecognitionStatus.RECOGNITION_READY)

        for _ in range(3):
            smoother.process_prediction("L", RecognitionStatus.RECOGNITION_READY)
        self.assertEqual(smoother.accumulated_text, "LL")

        # Explicit confirm_repeat also appends held letter
        smoother.confirm_repeat()
        self.assertEqual(smoother.accumulated_text, "LLL")

    def test_text_editing_controls(self) -> None:
        smoother = TemporalSignSmoother(window_size=3, min_consensus=2, release_frames=2)
        for _ in range(2):
            smoother.process_prediction("H", RecognitionStatus.RECOGNITION_READY)
        for _ in range(2):
            smoother.process_prediction("I", RecognitionStatus.RECOGNITION_READY)
        self.assertEqual(smoother.accumulated_text, "HI")

        smoother.add_space()
        smoother.add_space()  # No duplicate trailing space
        self.assertEqual(smoother.accumulated_text, "HI ")

        smoother.backspace()
        self.assertEqual(smoother.accumulated_text, "HI")

        smoother.clear()
        self.assertEqual(smoother.accumulated_text, "")


if __name__ == "__main__":
    unittest.main()
