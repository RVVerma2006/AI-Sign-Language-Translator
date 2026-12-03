"""Gesture recognition service stub (TensorFlow/Keras integration placeholder)."""

from typing import Any, Optional


class GestureRecognizer:
    """Placeholder interface for loading and running trained sign language models."""

    def __init__(self, model_path: Optional[str] = None) -> None:
        self.model_path = model_path
        self.model: Any = None
        self.is_loaded = False

    def load_model(self) -> None:
        """Load trained TensorFlow/Keras model weights when available."""
        raise NotImplementedError("Trained gesture recognition model is not integrated yet.")

    def predict(self, landmarks: Any) -> dict[str, Any]:
        """Run inference on extracted hand landmarks once a model is loaded."""
        raise NotImplementedError("Gesture prediction is not implemented yet.")
