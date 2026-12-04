"""WebSocket connection management and real-time translation endpoint handler."""

import asyncio
import json
import logging
from typing import Any, Dict, Set

from fastapi import WebSocket, WebSocketDisconnect
from pydantic import ValidationError

from app.config import get_settings
from app.schemas.landmarks import LandmarkFramePayload
from app.services.gesture_recognition import get_recognition_coordinator
from app.services.hand_detection import build_landmark_acknowledgement
from app.services.text_processor import TemporalSignSmoother

logger = logging.getLogger(__name__)


class ConnectionManager:
    """Tracks active WebSocket client connections."""

    def __init__(self) -> None:
        self.active_connections: Set[WebSocket] = set()

    async def connect(self, websocket: WebSocket) -> None:
        """Accept and register a new WebSocket connection."""
        await websocket.accept()
        self.active_connections.add(websocket)
        logger.info("WebSocket connected. Active connections: %d", len(self.active_connections))

    def disconnect(self, websocket: WebSocket) -> None:
        """Remove a closed or disconnected WebSocket connection."""
        self.active_connections.discard(websocket)
        logger.info("WebSocket disconnected. Active connections: %d", len(self.active_connections))

    async def send_json(self, websocket: WebSocket, payload: Dict[str, Any]) -> None:
        """Send a JSON payload to a specific client."""
        await websocket.send_json(payload)


manager = ConnectionManager()


async def handle_translation_websocket(websocket: WebSocket) -> None:
    """Handle lifecycle, non-blocking recognition, smoothing, and text controls for /ws/translate."""
    await manager.connect(websocket)
    settings = get_settings()
    coordinator = get_recognition_coordinator()
    status_info = coordinator.get_status()
    static_info = status_info.get("static", {})

    smoother = TemporalSignSmoother(
        window_size=settings.smoothing_window_size,
        min_consensus=settings.smoothing_min_consensus,
        release_frames=settings.repeat_release_frames,
    )

    try:
        # Initial handshake confirming socket connectivity and real model status
        await manager.send_json(
            websocket,
            {
                "type": "status",
                "status": "connected",
                "text": "Waiting for sign input...",
                "accumulated_text": "",
                "model_loaded": status_info["model_loaded"],
                "model_version": static_info.get("model_version"),
                "recognition_status": status_info["recognition_status"],
                "message": (
                    f"Connected to translation WebSocket. "
                    f"Recognition status: {status_info['recognition_status']}."
                ),
            },
        )

        while True:
            raw_message = await websocket.receive_text()
            try:
                payload = json.loads(raw_message)
            except json.JSONDecodeError:
                await manager.send_json(
                    websocket,
                    {
                        "type": "error",
                        "status": "invalid_json",
                        "message": "Payload must be valid JSON.",
                    },
                )
                continue

            if not isinstance(payload, dict):
                await manager.send_json(
                    websocket,
                    {
                        "type": "error",
                        "status": "invalid_payload",
                        "message": "Payload must be a JSON object.",
                    },
                )
                continue

            msg_type = payload.get("type", "message")

            if msg_type == "landmarks":
                try:
                    validated = LandmarkFramePayload.model_validate(payload)
                except ValidationError as exc:
                    await manager.send_json(
                        websocket,
                        {
                            "type": "error",
                            "status": "invalid_payload",
                            "message": "Landmark payload validation failed.",
                            "details": [
                                {
                                    "loc": list(err.get("loc", ())),
                                    "msg": err.get("msg", "Invalid value"),
                                    "type": err.get("type", "validation_error"),
                                }
                                for err in exc.errors()
                            ],
                        },
                    )
                    continue

                try:
                    # Offload TensorFlow inference to a worker thread so the async loop stays responsive
                    recognition = await asyncio.to_thread(coordinator.recognize_frame, validated)
                    smoother_state = smoother.process_prediction(
                        recognition.predicted_sign,
                        recognition.status,
                    )
                    ack = build_landmark_acknowledgement(
                        validated,
                        recognition=recognition,
                        smoother_state=smoother_state,
                    )
                    await manager.send_json(websocket, ack.model_dump())
                except Exception as exc:
                    logger.exception("Inference error in WebSocket frame handler: %s", exc)
                    await manager.send_json(
                        websocket,
                        {
                            "type": "error",
                            "status": "inference_error",
                            "message": "Recognition inference failed; WebSocket connection kept active.",
                            "accumulated_text": smoother.accumulated_text,
                        },
                    )
                continue

            if msg_type == "text_control":
                action = payload.get("action")
                committed_letter = None
                smoothed_letter = None

                if action == "space":
                    accumulated = smoother.add_space()
                elif action == "backspace":
                    accumulated = smoother.backspace()
                elif action == "clear":
                    accumulated = smoother.clear()
                elif action == "confirm_repeat":
                    state = smoother.confirm_repeat()
                    accumulated = state["accumulated_text"] or ""
                    committed_letter = state["committed_letter"]
                    smoothed_letter = state["smoothed_letter"]
                else:
                    await manager.send_json(
                        websocket,
                        {
                            "type": "error",
                            "status": "invalid_action",
                            "message": f"Unsupported text_control action: {action}",
                        },
                    )
                    continue

                await manager.send_json(
                    websocket,
                    {
                        "type": "text_update",
                        "status": "ok",
                        "action": action,
                        "smoothed_letter": smoothed_letter,
                        "committed_letter": committed_letter,
                        "accumulated_text": accumulated,
                        "text": accumulated or "Waiting for sign input...",
                    },
                )
                continue

            current_status = coordinator.get_status()
            await manager.send_json(
                websocket,
                {
                    "type": "test_response",
                    "status": "ok",
                    "received_type": msg_type,
                    "text": smoother.accumulated_text or "Waiting for sign input...",
                    "accumulated_text": smoother.accumulated_text,
                    "model_loaded": current_status["model_loaded"],
                    "model_version": current_status.get("static", {}).get("model_version"),
                    "recognition_status": current_status["recognition_status"],
                    "message": (
                        f"Backend WebSocket reachable. "
                        f"Recognition status: {current_status['recognition_status']}."
                    ),
                },
            )
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception as exc:
        logger.exception("Unexpected error in translation WebSocket: %s", exc)
        manager.disconnect(websocket)
