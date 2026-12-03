"""Hand detection service stub (OpenCV + MediaPipe integration placeholder)."""

from typing import Any, Optional


class HandDetector:
    """Placeholder interface for MediaPipe hand landmark extraction."""

    def __init__(self, max_num_hands: int = 2, min_detection_confidence: float = 0.5) -> None:
        self.max_num_hands = max_num_hands
        self.min_detection_confidence = min_detection_confidence
        self.initialized = False

    def detect_landmarks(self, frame: Any) -> Optional[list[Any]]:
        """Extract hand landmarks from a video frame once implemented."""
        raise NotImplementedError("Hand detection pipeline is not implemented yet.")
