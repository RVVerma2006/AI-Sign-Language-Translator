"""Pydantic schemas for gesture recognition status and structured inference results."""

from enum import Enum
from typing import List, Optional

from pydantic import BaseModel, Field


class RecognitionStatus(str, Enum):
    """Availability and readiness states for sign recognition models."""

    MODEL_NOT_INSTALLED = "Model not installed"
    MODEL_NOT_LOADED = "Model not loaded"
    RECOGNITION_READY = "Recognition ready"
    UNCERTAIN = "Uncertain"
    RECOGNITION_UNAVAILABLE = "Recognition unavailable"


class GestureMode(str, Enum):
    """Distinguishes single-frame static signs from sequence-based dynamic signs."""

    STATIC = "static"
    DYNAMIC = "dynamic"


class RecognitionResult(BaseModel):
    """Structured output returned by static or dynamic gesture recognizers."""

    mode: GestureMode
    status: RecognitionStatus
    model_installed: bool
    model_loaded: bool
    model_version: Optional[str] = None
    predicted_sign: Optional[str] = None
    confidence: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    hand_count: int = Field(default=0, ge=0, le=2)
    handedness: List[str] = Field(default_factory=list)
    message: str


class RecognizerStatusReport(BaseModel):
    """Detailed readiness report for both static and dynamic pipelines."""

    static: dict
    dynamic: dict
    model_loaded: bool
    recognition_status: RecognitionStatus
