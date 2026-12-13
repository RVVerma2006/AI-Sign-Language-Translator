"""FastAPI application entry point."""

from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI, WebSocket
from fastapi.middleware.cors import CORSMiddleware

from app.api.auth import router as auth_router
from app.api.landmarks import router as landmarks_router
from app.config import get_settings
from app.db.database import check_database_connection, init_database_tables
from app.services.gesture_recognition import get_recognition_coordinator
from app.websocket_handler import handle_translation_websocket

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Load installed gesture recognition models and verify database at startup."""
    coordinator = get_recognition_coordinator()
    status = coordinator.get_status()
    logger.info(
        "Gesture recognition startup status: %s (model_loaded=%s)",
        status["recognition_status"],
        status["model_loaded"],
    )
    init_database_tables()
    db_status = check_database_connection()
    logger.info(
        "Database startup status: connected=%s (dialect=%s, database=%s, tables=%s)",
        db_status["connected"],
        db_status["dialect"],
        db_status["database"],
        db_status["tables"],
    )
    yield


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="Real-time AI Sign Language Translator backend API and WebSocket service.",
    lifespan=lifespan,
)

app.include_router(auth_router)
app.include_router(landmarks_router)

# Allow requests from the React Vite development server
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
async def root() -> dict[str, str]:
    """Return basic service metadata."""
    return {
        "name": settings.app_name,
        "version": settings.app_version,
        "status": "initialized",
        "websocket_endpoint": "/ws/translate",
        "docs_url": "/docs",
    }


@app.get("/health")
async def health_check() -> dict[str, object]:
    """Return service health, gesture model readiness, and database connectivity status."""
    status = get_recognition_coordinator().get_status()
    db_status = check_database_connection()
    return {
        "status": "healthy",
        "service": settings.app_name,
        "version": settings.app_version,
        "model_loaded": status["model_loaded"],
        "model_version": status.get("static", {}).get("model_version"),
        "recognition_status": status["recognition_status"],
        "database_connected": db_status["connected"],
        "database_dialect": db_status["dialect"],
        "database": db_status["database"],
    }


@app.websocket("/ws/translate")
async def translate_websocket(websocket: WebSocket) -> None:
    """WebSocket endpoint for real-time translation communication."""
    await handle_translation_websocket(websocket)
