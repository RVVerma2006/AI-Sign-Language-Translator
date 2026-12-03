"""REST endpoints for landmark acknowledgement and gesture model status."""

from fastapi import APIRouter

from app.schemas.landmarks import LandmarkAcknowledgement, LandmarkFramePayload
from app.schemas.recognition import RecognizerStatusReport
from app.services.gesture_recognition import get_recognition_coordinator
from app.services.hand_detection import build_landmark_acknowledgement

router = APIRouter(prefix="/api", tags=["landmarks"])


@router.post("/landmarks", response_model=LandmarkAcknowledgement)
async def receive_landmarks(payload: LandmarkFramePayload) -> LandmarkAcknowledgement:
    """Validate JSON hand landmark data and attach recognition status."""
    coordinator = get_recognition_coordinator()
    recognition = coordinator.recognize_frame(payload)
    return build_landmark_acknowledgement(payload, recognition=recognition)


@router.get("/recognition/status", response_model=RecognizerStatusReport)
async def recognition_status() -> RecognizerStatusReport:
    """Return availability and readiness status for static and dynamic models."""
    coordinator = get_recognition_coordinator()
    return RecognizerStatusReport(**coordinator.get_status())
