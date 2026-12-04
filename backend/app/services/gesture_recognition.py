"""Modular gesture recognition architecture for static and dynamic sign pipelines."""

from abc import ABC, abstractmethod
from collections import deque
import json
import logging
from pathlib import Path
from typing import Any, Callable, Deque, Dict, List, Optional, Sequence

import numpy as np

from app.config import get_settings
from app.schemas.landmarks import HandLandmarksData, LandmarkFramePayload
from app.schemas.recognition import GestureMode, RecognitionResult, RecognitionStatus
from app.services.hand_detection import HAND_LANDMARK_COUNT, normalize_hand_group

logger = logging.getLogger(__name__)

COORDS_PER_HAND = HAND_LANDMARK_COUNT * 3  # 21 landmarks * (x, y, z) = 63
STATIC_FEATURE_DIM = COORDS_PER_HAND * 2 + 2  # Left slot (63) + Right slot (63) + presence flags (2) = 128

BACKEND_ROOT = Path(__file__).resolve().parents[2]


def _resolve_backend_path(configured_dir: str, filename: str) -> Path:
    """Resolve model directory paths consistently relative to backend root."""
    base_dir = Path(configured_dir)
    if not base_dir.is_absolute():
        base_dir = BACKEND_ROOT / base_dir
    return base_dir / filename


def _flatten_landmark_dicts(landmarks: Sequence[Dict[str, float]]) -> np.ndarray:
    """Flatten 21 normalized {x, y, z} dicts into a 63-float float32 array."""
    if len(landmarks) != HAND_LANDMARK_COUNT:
        raise ValueError(
            f"Expected {HAND_LANDMARK_COUNT} normalized landmarks, got {len(landmarks)}."
        )

    values: List[float] = []
    for pt in landmarks:
        values.extend((float(pt["x"]), float(pt["y"]), float(pt["z"])))
    return np.asarray(values, dtype=np.float32)


def encode_static_features(hands: Sequence[HandLandmarksData]) -> np.ndarray:
    """Encode 0, 1, or 2 hands into a canonical 128-dim float32 feature vector.

    Normalizes raw MediaPipe landmarks via normalize_hand_group() so 1-hand and
    2-hand frames share identical preprocessing between training and live inference:
    - indices [0:63]:   Left hand normalized (x, y, z) coordinates (zero-padded if absent)
    - indices [63:126]: Right hand normalized (x, y, z) coordinates (zero-padded if absent)
    - index 126:        Left-slot presence indicator (1.0 or 0.0)
    - index 127:        Right-slot presence indicator (1.0 or 0.0)
    """
    if len(hands) > 2:
        raise ValueError(f"At most 2 hands are supported, got {len(hands)}.")

    vector = np.zeros(STATIC_FEATURE_DIM, dtype=np.float32)
    if not hands:
        return vector

    raw_hands = [
        [{"x": pt.x, "y": pt.y, "z": pt.z} for pt in hand.landmarks]
        for hand in hands
    ]
    normalized_group = normalize_hand_group(raw_hands)

    slot_occupied = [False, False]  # 0 = Left slot, 1 = Right slot

    for hand, norm_landmarks in zip(hands, normalized_group):
        flattened = _flatten_landmark_dicts(norm_landmarks)

        if hand.handedness == "Left" and not slot_occupied[0]:
            slot = 0
        elif hand.handedness == "Right" and not slot_occupied[1]:
            slot = 1
        elif not slot_occupied[0]:
            slot = 0
        elif not slot_occupied[1]:
            slot = 1
        else:
            raise ValueError("Cannot assign more than 2 hands into static feature slots.")

        start = slot * COORDS_PER_HAND
        vector[start : start + COORDS_PER_HAND] = flattened
        vector[COORDS_PER_HAND * 2 + slot] = 1.0
        slot_occupied[slot] = True

    return vector


def _load_keras_model(model_path: Path) -> Any:
    """Lazy-load TensorFlow/Keras only when an actual trained model file exists."""
    import tensorflow as tf

    return tf.keras.models.load_model(model_path)


def _load_labels_file(labels_path: Optional[Path]) -> List[str]:
    """Load optional JSON label mapping (list of class names or index-to-label dict)."""
    if not labels_path or not labels_path.exists():
        return []

    raw = json.loads(labels_path.read_text(encoding="utf-8"))
    if isinstance(raw, list):
        return [str(item) for item in raw]
    if isinstance(raw, dict):
        # Support {"0": "Hello", "1": "Thanks"} mappings sorted by integer index
        ordered = sorted(raw.items(), key=lambda pair: int(pair[0]))
        return [str(label) for _, label in ordered]
    raise ValueError("Labels file must contain a JSON list or index-to-label object.")


def _load_metadata_file(metadata_path: Optional[Path]) -> Dict[str, Any]:
    """Load optional JSON model metadata file."""
    if not metadata_path or not metadata_path.exists():
        return {}
    raw = json.loads(metadata_path.read_text(encoding="utf-8"))
    if not isinstance(raw, dict):
        raise ValueError("Model metadata file must contain a JSON object.")
    return raw


class BaseGestureRecognizer(ABC):
    """Abstract base interface for static and dynamic sign language recognizers."""

    mode: GestureMode

    def __init__(
        self,
        model_path: Optional[Path | str] = None,
        labels_path: Optional[Path | str] = None,
        metadata_path: Optional[Path | str] = None,
        confidence_threshold: float = 0.85,
        model_loader: Optional[Callable[[Path], Any]] = None,
    ) -> None:
        self.model_path = Path(model_path) if model_path else None
        self.labels_path = Path(labels_path) if labels_path else None
        self.metadata_path = Path(metadata_path) if metadata_path else None
        self.confidence_threshold = confidence_threshold
        self._model_loader = model_loader or _load_keras_model

        self.model: Any = None
        self.labels: List[str] = []
        self.metadata: Dict[str, Any] = {}
        self.model_version: Optional[str] = None
        self._load_error: Optional[str] = None

    @property
    def model_installed(self) -> bool:
        """Return True if a trained model file exists at the configured path."""
        return bool(self.model_path and self.model_path.is_file())

    @property
    def model_loaded(self) -> bool:
        """Return True if a trained model is loaded into memory and ready."""
        return self.model is not None and self._load_error is None

    def check_model_availability(self) -> RecognitionStatus:
        """Inspect model file presence and runtime readiness."""
        if self._load_error is not None:
            return RecognitionStatus.RECOGNITION_UNAVAILABLE
        if not self.model_installed:
            return RecognitionStatus.MODEL_NOT_INSTALLED
        if not self.model_loaded:
            return RecognitionStatus.MODEL_NOT_LOADED
        return RecognitionStatus.RECOGNITION_READY

    def _validate_loaded_model(self, model: Any, labels: List[str], metadata: Dict[str, Any]) -> None:
        """Validate loaded model input/output shapes against expected pipeline contract."""
        input_shape = getattr(model, "input_shape", None)
        if self.mode == GestureMode.STATIC and input_shape is not None:
            if len(input_shape) != 2 or input_shape[-1] != STATIC_FEATURE_DIM:
                raise ValueError(
                    f"Expected static model input shape (None, {STATIC_FEATURE_DIM}), got {input_shape}."
                )

        output_shape = getattr(model, "output_shape", None)
        if output_shape is not None and labels and output_shape[-1] != len(labels):
            raise ValueError(
                f"Model output classes ({output_shape[-1]}) do not match label count ({len(labels)})."
            )

        meta_shape = metadata.get("input_shape")
        if self.mode == GestureMode.STATIC and meta_shape is not None and list(meta_shape) != [STATIC_FEATURE_DIM]:
            raise ValueError(f"Metadata input_shape {meta_shape} does not match [{STATIC_FEATURE_DIM}].")

    def load_model(self) -> RecognitionStatus:
        """Load the trained model, labels, and metadata if installed on disk."""
        self._load_error = None
        if not self.model_installed or self.model_path is None:
            self.model = None
            return RecognitionStatus.MODEL_NOT_INSTALLED

        try:
            loaded_model = self._model_loader(self.model_path)
            loaded_labels = _load_labels_file(self.labels_path)
            loaded_meta = _load_metadata_file(self.metadata_path)
            self._validate_loaded_model(loaded_model, loaded_labels, loaded_meta)

            self.model = loaded_model
            self.labels = loaded_labels
            self.metadata = loaded_meta
            self.model_version = loaded_meta.get("model_version")
            return RecognitionStatus.RECOGNITION_READY
        except Exception as exc:
            logger.exception("Failed to load %s gesture model: %s", self.mode.value, exc)
            self.model = None
            self.labels = []
            self.metadata = {}
            self.model_version = None
            self._load_error = str(exc)
            return RecognitionStatus.RECOGNITION_UNAVAILABLE

    def unload_model(self) -> None:
        """Release model reference from memory."""
        self.model = None
        self.labels = []
        self.metadata = {}
        self.model_version = None
        self._load_error = None

    def get_status(self) -> Dict[str, Any]:
        """Return serializable diagnostic status for health and API inspection."""
        status = self.check_model_availability()
        return {
            "mode": self.mode.value,
            "status": status.value,
            "model_installed": self.model_installed,
            "model_loaded": self.model_loaded,
            "model_version": self.model_version,
            "model_path": str(self.model_path) if self.model_path else None,
            "label_count": len(self.labels),
            "confidence_threshold": self.confidence_threshold,
            "error": self._load_error,
        }

    def _unavailable_result(
        self,
        payload: LandmarkFramePayload,
        status: RecognitionStatus,
        message: str,
    ) -> RecognitionResult:
        """Build a structured non-prediction result when recognition cannot run."""
        return RecognitionResult(
            mode=self.mode,
            status=status,
            model_installed=self.model_installed,
            model_loaded=self.model_loaded,
            model_version=self.model_version,
            predicted_sign=None,
            confidence=None,
            hand_count=payload.hand_count,
            handedness=[hand.handedness for hand in payload.hands],
            message=message,
        )

    @abstractmethod
    def recognize(self, payload: LandmarkFramePayload) -> RecognitionResult:
        """Run recognition (or return availability status) for a validated frame payload."""


class StaticGestureRecognizer(BaseGestureRecognizer):
    """Single-frame static sign recognition pipeline (letters, numbers, static poses)."""

    mode = GestureMode.STATIC

    def recognize(self, payload: LandmarkFramePayload) -> RecognitionResult:
        """Evaluate a single validated frame of 0, 1, or 2 hands."""
        if not isinstance(payload, LandmarkFramePayload):
            raise ValueError("Input must be a validated LandmarkFramePayload instance.")

        status = self.check_model_availability()
        if status != RecognitionStatus.RECOGNITION_READY:
            return self._unavailable_result(
                payload=payload,
                status=status,
                message=f"Static gesture recognition status: {status.value}.",
            )

        if payload.hand_count == 0:
            return RecognitionResult(
                mode=self.mode,
                status=RecognitionStatus.RECOGNITION_READY,
                model_installed=True,
                model_loaded=True,
                model_version=self.model_version,
                predicted_sign=None,
                confidence=None,
                hand_count=0,
                handedness=[],
                message="No hands detected in frame.",
            )

        features = encode_static_features(payload.hands)

        try:
            raw_output = self.model.predict(features[np.newaxis, ...], verbose=0)
            probabilities = np.asarray(raw_output, dtype=np.float32).reshape(-1)
            if probabilities.size == 0 or not np.all(np.isfinite(probabilities)):
                raise ValueError("Model returned empty or non-finite probabilities.")

            best_idx = int(np.argmax(probabilities))
            confidence = float(np.clip(probabilities[best_idx], 0.0, 1.0))
        except Exception as exc:
            logger.exception("Static gesture inference error: %s", exc)
            return self._unavailable_result(
                payload=payload,
                status=RecognitionStatus.RECOGNITION_UNAVAILABLE,
                message="Static gesture inference failed.",
            )

        label = (
            self.labels[best_idx]
            if best_idx < len(self.labels)
            else f"CLASS_{best_idx}"
        )

        if confidence < self.confidence_threshold:
            return RecognitionResult(
                mode=self.mode,
                status=RecognitionStatus.UNCERTAIN,
                model_installed=True,
                model_loaded=True,
                model_version=self.model_version,
                predicted_sign=None,
                confidence=round(confidence, 4),
                hand_count=payload.hand_count,
                handedness=[hand.handedness for hand in payload.hands],
                message=f"Uncertain sign ({int(confidence * 100)}% < {int(self.confidence_threshold * 100)}% threshold).",
            )

        return RecognitionResult(
            mode=self.mode,
            status=RecognitionStatus.RECOGNITION_READY,
            model_installed=True,
            model_loaded=True,
            model_version=self.model_version,
            predicted_sign=label,
            confidence=round(confidence, 4),
            hand_count=payload.hand_count,
            handedness=[hand.handedness for hand in payload.hands],
            message=f"Recognized static sign '{label}'.",
        )


class DynamicGestureRecognizer(BaseGestureRecognizer):
    """Sequence-based dynamic sign recognition pipeline (motion words & phrases)."""

    mode = GestureMode.DYNAMIC

    def __init__(
        self,
        model_path: Optional[Path | str] = None,
        labels_path: Optional[Path | str] = None,
        sequence_length: int = 30,
        confidence_threshold: float = 0.7,
        model_loader: Optional[Callable[[Path], Any]] = None,
    ) -> None:
        super().__init__(
            model_path=model_path,
            labels_path=labels_path,
            confidence_threshold=confidence_threshold,
            model_loader=model_loader,
        )
        self.sequence_length = sequence_length
        self._sequence_buffer: Deque[np.ndarray] = deque(maxlen=sequence_length)

    def reset_sequence(self) -> None:
        """Clear accumulated frame history."""
        self._sequence_buffer.clear()

    def recognize(self, payload: LandmarkFramePayload) -> RecognitionResult:
        """Buffer normalized frame vectors for future sequence-model inference."""
        if not isinstance(payload, LandmarkFramePayload):
            raise ValueError("Input must be a validated LandmarkFramePayload instance.")

        if payload.hand_count == 0:
            self.reset_sequence()
        else:
            self._sequence_buffer.append(encode_static_features(payload.hands))

        status = self.check_model_availability()
        if status != RecognitionStatus.RECOGNITION_READY:
            return self._unavailable_result(
                payload=payload,
                status=status,
                message=f"Dynamic gesture recognition status: {status.value}.",
            )

        if len(self._sequence_buffer) < self.sequence_length:
            return RecognitionResult(
                mode=self.mode,
                status=RecognitionStatus.RECOGNITION_READY,
                model_installed=True,
                model_loaded=True,
                predicted_sign=None,
                confidence=None,
                hand_count=payload.hand_count,
                handedness=[hand.handedness for hand in payload.hands],
                message=f"Collecting motion sequence ({len(self._sequence_buffer)}/{self.sequence_length}).",
            )

        sequence_tensor = np.stack(self._sequence_buffer, axis=0)[np.newaxis, ...]
        try:
            raw_output = self.model.predict(sequence_tensor, verbose=0)
            probabilities = np.asarray(raw_output, dtype=np.float32).reshape(-1)
            best_idx = int(np.argmax(probabilities))
            confidence = float(np.clip(probabilities[best_idx], 0.0, 1.0))
        except Exception as exc:
            logger.exception("Dynamic gesture inference error: %s", exc)
            return self._unavailable_result(
                payload=payload,
                status=RecognitionStatus.RECOGNITION_UNAVAILABLE,
                message="Dynamic gesture inference failed.",
            )

        label = (
            self.labels[best_idx]
            if best_idx < len(self.labels)
            else f"CLASS_{best_idx}"
        )

        if confidence < self.confidence_threshold:
            return RecognitionResult(
                mode=self.mode,
                status=RecognitionStatus.RECOGNITION_READY,
                model_installed=True,
                model_loaded=True,
                predicted_sign=None,
                confidence=round(confidence, 4),
                hand_count=payload.hand_count,
                handedness=[hand.handedness for hand in payload.hands],
                message="Dynamic prediction below confidence threshold.",
            )

        return RecognitionResult(
            mode=self.mode,
            status=RecognitionStatus.RECOGNITION_READY,
            model_installed=True,
            model_loaded=True,
            predicted_sign=label,
            confidence=round(confidence, 4),
            hand_count=payload.hand_count,
            handedness=[hand.handedness for hand in payload.hands],
            message=f"Recognized dynamic sign '{label}'.",
        )


class GestureRecognitionCoordinator:
    """Coordinates static and dynamic sign recognizers for the FastAPI runtime."""

    def __init__(
        self,
        static_recognizer: Optional[StaticGestureRecognizer] = None,
        dynamic_recognizer: Optional[DynamicGestureRecognizer] = None,
    ) -> None:
        settings = get_settings()
        self.static = static_recognizer or StaticGestureRecognizer(
            model_path=_resolve_backend_path(settings.model_dir, settings.static_model_filename),
            labels_path=_resolve_backend_path(settings.model_dir, settings.static_labels_filename),
            metadata_path=_resolve_backend_path(settings.model_dir, settings.static_metadata_filename),
            confidence_threshold=settings.recognition_confidence_threshold,
        )
        self.dynamic = dynamic_recognizer or DynamicGestureRecognizer(
            model_path=_resolve_backend_path(settings.model_dir, settings.dynamic_model_filename),
            labels_path=_resolve_backend_path(settings.model_dir, settings.dynamic_labels_filename),
            confidence_threshold=settings.recognition_confidence_threshold,
        )

    def try_load_models(self) -> None:
        """Attempt to load any installed models at startup without failing if absent."""
        if self.static.model_installed:
            self.static.load_model()
        if self.dynamic.model_installed:
            self.dynamic.load_model()

    def recognize_frame(self, payload: LandmarkFramePayload) -> RecognitionResult:
        """Run static recognition on the current frame (primary pipeline)."""
        return self.static.recognize(payload)

    def get_status(self) -> Dict[str, Any]:
        """Return unified readiness summary across static and dynamic pipelines."""
        static_status = self.static.check_model_availability()
        return {
            "static": self.static.get_status(),
            "dynamic": self.dynamic.get_status(),
            "model_loaded": self.static.model_loaded or self.dynamic.model_loaded,
            "recognition_status": static_status.value,
        }


_coordinator: Optional[GestureRecognitionCoordinator] = None


def get_recognition_coordinator() -> GestureRecognitionCoordinator:
    """Return singleton recognition coordinator, attempting load of installed models once."""
    global _coordinator
    if _coordinator is None:
        _coordinator = GestureRecognitionCoordinator()
        _coordinator.try_load_models()
    return _coordinator


# Backwards-compatible alias for earlier imports
GestureRecognizer = StaticGestureRecognizer
