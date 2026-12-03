"""WebSocket connection management and translation endpoint handler."""

import json
import logging
from typing import Any, Dict, Set

from fastapi import WebSocket, WebSocketDisconnect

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
    """Handle lifecycle and baseline JSON messaging for /ws/translate."""
    await manager.connect(websocket)

    try:
        # Initial handshake response confirming socket connectivity without fake predictions
        await manager.send_json(
            websocket,
            {
                "type": "status",
                "status": "connected",
                "text": "Waiting for sign input...",
                "model_loaded": False,
                "message": "Connected to translation WebSocket. AI model not loaded yet.",
            },
        )

        while True:
            raw_message = await websocket.receive_text()
            try:
                payload = json.loads(raw_message)
            except json.JSONDecodeError:
                payload = {"raw": raw_message}

            msg_type = payload.get("type", "message") if isinstance(payload, dict) else "message"

            await manager.send_json(
                websocket,
                {
                    "type": "test_response",
                    "status": "ok",
                    "received_type": msg_type,
                    "text": "Waiting for sign input...",
                    "model_loaded": False,
                    "message": "Backend WebSocket reachable. Gesture recognition model pending.",
                },
            )
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception as exc:
        logger.exception("Unexpected error in translation WebSocket: %s", exc)
        manager.disconnect(websocket)
