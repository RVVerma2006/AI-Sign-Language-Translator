"""Hand detection and landmark extraction service using MediaPipe HandLandmarker."""

from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence

import mediapipe as mp
import numpy as np
from mediapipe.tasks import python as mp_python
from mediapipe.tasks.python import vision

from app.schemas.landmarks import HandSummary, LandmarkAcknowledgement, LandmarkFramePayload
from app.schemas.recognition import RecognitionResult

HAND_LANDMARK_COUNT = 21
DEFAULT_MODEL_PATH = Path(__file__).resolve().parents[2] / "models" / "hand_landmarker.task"


def normalize_landmarks(landmarks: Sequence[Dict[str, float]]) -> List[Dict[str, float]]:
    """Translate 21 hand landmarks relative to wrist (index 0) and scale by hand size.

    Preserves relative hand geometry invariant to screen position and camera distance.
    """
    if len(landmarks) != HAND_LANDMARK_COUNT:
        raise ValueError(f"Expected {HAND_LANDMARK_COUNT} landmarks, got {len(landmarks)}.")

    coords = np.array([[lm["x"], lm["y"], lm["z"]] for lm in landmarks], dtype=np.float32)
    wrist = coords[0]
    centered = coords - wrist

    distances = np.linalg.norm(centered, axis=1)
    max_distance = float(np.max(distances))
    scale = max_distance if max_distance > 1e-6 else 1.0
    normalized = centered / scale

    return [
        {"x": float(point[0]), "y": float(point[1]), "z": float(point[2])}
        for point in normalized
    ]


def normalize_hand_group(
    hands_landmarks: Sequence[Sequence[Dict[str, float]]],
) -> List[List[Dict[str, float]]]:
    """Normalize 1 or 2 hands using a shared coordinate frame.

    - For 1 hand: delegates to wrist-relative + max-span normalization via normalize_landmarks().
    - For 2 hands: translates both hands around the midpoint of both wrists and scales
      by the shared max 3D Euclidean span across all 42 landmarks so two-hand relative
      positions, crossings, and distances are preserved.
    """
    if not hands_landmarks:
        return []
    if len(hands_landmarks) == 1:
        return [normalize_landmarks(hands_landmarks[0])]
    if len(hands_landmarks) != 2:
        raise ValueError(f"Expected 1 or 2 hands, got {len(hands_landmarks)}.")

    for hand in hands_landmarks:
        if len(hand) != HAND_LANDMARK_COUNT:
            raise ValueError(f"Expected {HAND_LANDMARK_COUNT} landmarks, got {len(hand)}.")

    hand_arrays = [
        np.array([[lm["x"], lm["y"], lm["z"]] for lm in hand], dtype=np.float32)
        for hand in hands_landmarks
    ]
    shared_origin = (hand_arrays[0][0] + hand_arrays[1][0]) * np.float32(0.5)
    centered_list = [arr - shared_origin for arr in hand_arrays]
    all_centered = np.concatenate(centered_list, axis=0)
    max_distance = float(np.max(np.linalg.norm(all_centered, axis=1)))
    scale = max_distance if max_distance > 1e-6 else 1.0

    result: List[List[Dict[str, float]]] = []
    for centered in centered_list:
        scaled = centered / scale
        result.append(
            [
                {"x": float(point[0]), "y": float(point[1]), "z": float(point[2])}
                for point in scaled
            ]
        )
    return result


def build_landmark_acknowledgement(
    payload: LandmarkFramePayload,
    recognition: Optional[RecognitionResult] = None,
    smoother_state: Optional[Dict[str, Optional[str]]] = None,
) -> LandmarkAcknowledgement:
    """Create a structured acknowledgement for a validated landmark frame payload."""
    hands_summary = [
        HandSummary(
            hand_index=hand.hand_index,
            handedness=hand.handedness,
            score=round(hand.score, 4),
            landmark_count=len(hand.landmarks),
        )
        for hand in payload.hands
    ]

    model_loaded = recognition.model_loaded if recognition else False
    model_version = recognition.model_version if recognition else None
    smoothed_letter = smoother_state.get("smoothed_letter") if smoother_state else None
    committed_letter = smoother_state.get("committed_letter") if smoother_state else None
    accumulated_text = (smoother_state.get("accumulated_text") or "") if smoother_state else ""

    if accumulated_text:
        text = accumulated_text
    elif recognition and recognition.predicted_sign:
        text = recognition.predicted_sign
    else:
        text = "Waiting for sign input..."

    if recognition and recognition.predicted_sign:
        note = recognition.message
    elif payload.hand_count == 0:
        note = "No hands detected in frame. Waiting for sign input..."
    else:
        labels = ", ".join(f"{h.handedness} ({int(h.score * 100)}%)" for h in hands_summary)
        status_note = recognition.status.value if recognition else "AI model pending"
        note = f"Validated {payload.hand_count} hand(s): {labels}. {status_note}."

    return LandmarkAcknowledgement(
        timestamp=payload.timestamp,
        hand_count=payload.hand_count,
        hands_summary=hands_summary,
        model_loaded=model_loaded,
        model_version=model_version,
        text=text,
        smoothed_letter=smoothed_letter,
        committed_letter=committed_letter,
        accumulated_text=accumulated_text,
        message=note,
        recognition=recognition,
    )


class HandDetector:
    """MediaPipe HandLandmarker wrapper for extracting 21 3D landmarks per hand."""

    def __init__(
        self,
        model_path: Optional[Path | str] = None,
        max_num_hands: int = 2,
        min_detection_confidence: float = 0.5,
        min_presence_confidence: float = 0.5,
        min_tracking_confidence: float = 0.5,
        running_mode: vision.RunningMode = vision.RunningMode.IMAGE,
    ) -> None:
        self.model_path = Path(model_path) if model_path else DEFAULT_MODEL_PATH
        if not self.model_path.exists():
            raise FileNotFoundError(
                f"Official MediaPipe hand_landmarker.task model not found at {self.model_path}"
            )

        options = vision.HandLandmarkerOptions(
            base_options=mp_python.BaseOptions(model_asset_path=str(self.model_path)),
            running_mode=running_mode,
            num_hands=max_num_hands,
            min_hand_detection_confidence=min_detection_confidence,
            min_hand_presence_confidence=min_presence_confidence,
            min_tracking_confidence=min_tracking_confidence,
        )
        self.running_mode = running_mode
        self._landmarker = vision.HandLandmarker.create_from_options(options)
        self.initialized = True

    def detect_landmarks(
        self,
        rgb_frame: np.ndarray,
        timestamp_ms: Optional[int] = None,
    ) -> List[Dict[str, Any]]:
        """Extract raw and wrist-normalized landmarks from an RGB image array."""
        mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb_frame)

        if self.running_mode == vision.RunningMode.VIDEO:
            if timestamp_ms is None:
                raise ValueError("timestamp_ms is required when running_mode is VIDEO.")
            result = self._landmarker.detect_for_video(mp_image, timestamp_ms)
        else:
            result = self._landmarker.detect(mp_image)

        extracted_hands: List[Dict[str, Any]] = []
        raw_hands_list: List[List[Dict[str, float]]] = []
        for idx, hand_landmarks in enumerate(result.hand_landmarks):
            raw_landmarks = [
                {"x": float(lm.x), "y": float(lm.y), "z": float(lm.z)}
                for lm in hand_landmarks
            ]
            raw_hands_list.append(raw_landmarks)
            handedness_list = result.handedness[idx] if idx < len(result.handedness) else []
            handedness = handedness_list[0].category_name if handedness_list else "Unknown"
            score = float(handedness_list[0].score) if handedness_list else 0.0

            extracted_hands.append(
                {
                    "hand_index": idx,
                    "handedness": handedness,
                    "score": score,
                    "landmarks": raw_landmarks,
                    "normalized_landmarks": [],
                }
            )

        if raw_hands_list:
            normalized_group = normalize_hand_group(raw_hands_list[:2])
            for idx, norm in enumerate(normalized_group):
                extracted_hands[idx]["normalized_landmarks"] = norm

        return extracted_hands

    def close(self) -> None:
        """Release underlying MediaPipe resources."""
        if self._landmarker is not None:
            self._landmarker.close()
            self._landmarker = None
            self.initialized = False

    def __enter__(self) -> "HandDetector":
        return self

    def __exit__(self, exc_type: Any, exc_val: Any, exc_tb: Any) -> None:
        self.close()
