# AI Sign Language Translator — Project Overview

## Goal
Build an AI-based real-time sign language translator that captures webcam video in a React.js frontend, streams frames or hand landmarks over WebSockets to a FastAPI backend, recognizes signs using Computer Vision (OpenCV + MediaPipe) and Deep Learning (TensorFlow/Keras), and speaks the translated output via the browser Web Speech API (`SpeechSynthesis`).

## Architecture (Initial Setup)
- **Frontend (`frontend/`)**: React + Vite single-page application providing webcam controls, translation display panel, WebSocket connection indicator, and browser text-to-speech controls.
- **Backend (`backend/`)**: FastAPI application with `/health` check, root `/` metadata endpoint, and `/ws/translate` WebSocket endpoint structured into modular services (`hand_detection.py`, `gesture_recognition.py`, `text_processor.py`).
- **Dataset (`dataset/`)**: Reserved for raw and processed sign language datasets (excluded from version control).
- **Storage**: Stateless design with no database, no authentication, and no cloud storage.

## Current Phase
Project initialization only: environment setup, directory scaffolding, dependency verification, and baseline WebSocket connectivity without an active trained AI model.
