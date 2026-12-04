"""Pydantic schemas for validating incoming hand landmark payloads."""

import math
from typing import List, Literal, Optional

from pydantic import BaseModel, Field, field_validator, model_validator

from app.schemas.recognition import RecognitionResult


class LandmarkPoint(BaseModel):
    """Single 3D hand landmark coordinate."""

    x: float
    y: float
    z: float

    @field_validator("x", "y", "z")
    @classmethod
    def ensure_finite(cls, value: float) -> float:
        """Reject NaN or infinite coordinate values."""
        if not math.isfinite(value):
            raise ValueError("Landmark coordinate must be a finite number.")
        return value


class HandLandmarksData(BaseModel):
    """Extracted landmark and handedness data for one detected hand."""

    hand_index: int = Field(ge=0, le=1)
    handedness: Literal["Left", "Right", "Unknown"] = "Unknown"
    score: float = Field(ge=0.0, le=1.0)
    landmarks: List[LandmarkPoint] = Field(min_length=21, max_length=21)
    normalized_landmarks: List[LandmarkPoint] = Field(min_length=21, max_length=21)


class LandmarkFramePayload(BaseModel):
    """Validated JSON payload representing landmarks from a single video frame."""

    type: Literal["landmarks"] = "landmarks"
    timestamp: float = Field(gt=0)
    hand_count: int = Field(ge=0, le=2)
    hands: List[HandLandmarksData] = Field(default_factory=list, max_length=2)

    @model_validator(mode="after")
    def verify_hand_count_matches(self) -> "LandmarkFramePayload":
        """Ensure declared hand_count matches the number of hand entries."""
        if len(self.hands) != self.hand_count:
            raise ValueError(
                f"hand_count ({self.hand_count}) must match len(hands) ({len(self.hands)})."
            )
        return self


class HandSummary(BaseModel):
    """Compact acknowledgement summary for a single detected hand."""

    hand_index: int
    handedness: str
    score: float
    landmark_count: int


class LandmarkAcknowledgement(BaseModel):
    """Server acknowledgement returned for valid landmark payloads."""

    type: Literal["landmark_ack"] = "landmark_ack"
    status: Literal["ok"] = "ok"
    timestamp: float
    hand_count: int
    hands_summary: List[HandSummary]
    model_loaded: bool = False
    model_version: Optional[str] = None
    text: str = "Waiting for sign input..."
    smoothed_letter: Optional[str] = None
    committed_letter: Optional[str] = None
    accumulated_text: str = ""
    message: str
    recognition: Optional[RecognitionResult] = None
