"""WebSocket connection management and translation endpoint handler."""

import json
import logging
from typing import Any, Dict, Set

from fastapi import WebSocket, WebSocketDisconnect
from pydantic import ValidationError

from app.schemas.landmarks import LandmarkFramePayload
from app.services.gesture_recognition import get_recognition_coordinator
from app.services.hand_detection import build_landmark_acknowledgement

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
    """Handle lifecycle, landmark validation, and recognition status for /ws/translate."""
    await manager.connect(websocket)
    coordinator = get_recognition_coordinator()
    status_info = coordinator.get_status()

    try:
        # Initial handshake confirming socket connectivity and real model status
        await manager.send_json(
            websocket,
            {
                "type": "status",
                "status": "connected",
                "text": "Waiting for sign input...",
                "model_loaded": status_info["model_loaded"],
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

                recognition = coordinator.recognize_frame(validated)
                ack = build_landmark_acknowledgement(validated, recognition=recognition)
                await manager.send_json(websocket, ack.model_dump())
                continue

            current_status = coordinator.get_status()
            await manager.send_json(
                websocket,
                {
                    "type": "test_response",
                    "status": "ok",
                    "received_type": msg_type,
                    "text": "Waiting for sign input...",
                    "model_loaded": current_status["model_loaded"],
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
