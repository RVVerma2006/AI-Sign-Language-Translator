"""Text post-processing service stub for smoothing recognized sign tokens."""

from typing import List


class TextProcessor:
    """Placeholder interface for stabilizing and formatting recognized sign sequences."""

    def __init__(self) -> None:
        self.buffer: List[str] = []

    def append_token(self, token: str) -> str:
        """Append a recognized token to the phrase buffer."""
        cleaned = token.strip()
        if cleaned:
            self.buffer.append(cleaned)
        return " ".join(self.buffer)

    def clear(self) -> None:
        """Reset the accumulated text buffer."""
        self.buffer.clear()
