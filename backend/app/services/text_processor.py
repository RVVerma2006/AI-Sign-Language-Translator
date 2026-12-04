"""Temporal prediction smoothing and text buffer management for real-time sign input."""

from collections import Counter, deque
from typing import Deque, Dict, List, Optional

from app.schemas.recognition import RecognitionStatus


class TemporalSignSmoother:
    """Stabilizes frame-by-frame letter predictions and prevents accidental repeats.

    - Requires `min_consensus` matching predictions within `window_size` frames
      before stabilizing a letter.
    - Locks the committed letter while held continuously so holding a sign does not
      flood the output.
    - Unlocks repeat entry after `release_frames` consecutive empty/uncertain frames,
      switching to another sign, or an explicit confirm_repeat() event.
    """

    def __init__(
        self,
        window_size: int = 5,
        min_consensus: int = 3,
        release_frames: int = 3,
    ) -> None:
        self.window_size = max(1, window_size)
        self.min_consensus = max(1, min(min_consensus, self.window_size))
        self.release_frames = max(1, release_frames)

        self._window: Deque[Optional[str]] = deque(maxlen=self.window_size)
        self._last_committed_sign: Optional[str] = None
        self._release_counter: int = 0
        self._chars: List[str] = []

    @property
    def accumulated_text(self) -> str:
        """Return current accumulated translation text."""
        return "".join(self._chars)

    def process_prediction(
        self,
        predicted_sign: Optional[str],
        status: RecognitionStatus,
    ) -> Dict[str, Optional[str]]:
        """Update smoothing state with the latest frame prediction."""
        is_valid = status == RecognitionStatus.RECOGNITION_READY and bool(predicted_sign)

        if not is_valid:
            self._window.append(None)
            self._release_counter += 1
            if self._release_counter >= self.release_frames:
                self._last_committed_sign = None
            return {
                "smoothed_letter": None,
                "committed_letter": None,
                "accumulated_text": self.accumulated_text,
            }

        self._release_counter = 0
        self._window.append(predicted_sign)

        non_empty = [token for token in self._window if token is not None]
        if not non_empty:
            return {
                "smoothed_letter": None,
                "committed_letter": None,
                "accumulated_text": self.accumulated_text,
            }

        winner, count = Counter(non_empty).most_common(1)[0]
        if count < self.min_consensus:
            return {
                "smoothed_letter": None,
                "committed_letter": None,
                "accumulated_text": self.accumulated_text,
            }

        committed_letter: Optional[str] = None
        if winner != self._last_committed_sign:
            self._chars.append(winner)
            self._last_committed_sign = winner
            committed_letter = winner

        return {
            "smoothed_letter": winner,
            "committed_letter": committed_letter,
            "accumulated_text": self.accumulated_text,
        }

    def confirm_repeat(self) -> Dict[str, Optional[str]]:
        """Unlock or commit the currently smoothed letter for intentional repeats."""
        non_empty = [token for token in self._window if token is not None]
        if non_empty:
            winner, count = Counter(non_empty).most_common(1)[0]
            if count >= self.min_consensus:
                self._chars.append(winner)
                self._last_committed_sign = winner
                return {
                    "smoothed_letter": winner,
                    "committed_letter": winner,
                    "accumulated_text": self.accumulated_text,
                }
        self._last_committed_sign = None
        return {
            "smoothed_letter": None,
            "committed_letter": None,
            "accumulated_text": self.accumulated_text,
        }

    def add_space(self) -> str:
        """Append a single space if text is non-empty and does not already end with space."""
        if self._chars and self._chars[-1] != " ":
            self._chars.append(" ")
        return self.accumulated_text

    def backspace(self) -> str:
        """Remove the last character and reset hold lock."""
        if self._chars:
            self._chars.pop()
        self._last_committed_sign = None
        self._window.clear()
        return self.accumulated_text

    def clear(self) -> str:
        """Clear accumulated text and smoothing buffers."""
        self._chars.clear()
        self._window.clear()
        self._last_committed_sign = None
        self._release_counter = 0
        return ""


class TextProcessor:
    """Helper for formatting and managing accumulated sign tokens."""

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
