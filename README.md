# AI Sign Language Translator

An AI-based real-time sign language translator built with **React.js + Vite**, **FastAPI + WebSockets**, **OpenCV + MediaPipe**, and **TensorFlow/Keras**, with browser **Web Speech API** (`SpeechSynthesis`) audio output.

> **Current Stage:** Initial project setup and architecture scaffolding. The backend WebSocket pipeline and frontend UI are configured and verified, while the trained AI gesture recognition model is prepared for future integration.

## Technology Stack

- **Frontend:** React.js, Vite, JavaScript, HTML5, CSS3, Web Speech API (`SpeechSynthesis`)
- **Backend:** Python 3.11, FastAPI, Uvicorn, WebSockets, Pydantic Settings
- **AI / Computer Vision (prepared):** OpenCV, MediaPipe, NumPy, TensorFlow/Keras
- **Storage:** Stateless (no database, no SQL/NoSQL, no authentication, no cloud storage)

## Project Structure

```text
AI-Sign-Language-Translator/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   └── __init__.py
│   │   ├── services/
│   │   │   ├── __init__.py
│   │   │   ├── gesture_recognition.py
│   │   │   ├── hand_detection.py
│   │   │   └── text_processor.py
│   │   ├── utils/
│   │   │   └── __init__.py
│   │   ├── __init__.py
│   │   ├── config.py
│   │   ├── main.py
│   │   └── websocket_handler.py
│   ├── models/
│   │   └── .gitkeep
│   ├── .env.example
│   ├── .gitignore
│   └── requirements.txt
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   │   ├── AudioControls.jsx
│   │   │   ├── Camera.jsx
│   │   │   └── TranslationPanel.jsx
│   │   ├── pages/
│   │   │   └── Home.jsx
│   │   ├── services/
│   │   │   └── websocket.js
│   │   ├── App.css
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── .gitignore
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── dataset/
│   ├── raw/
│   └── processed/
├── docs/
│   └── project-overview.md
├── .gitignore
└── README.md
```

## Python Environment Setup (Backend)

1. Navigate to the `backend` directory:
   ```powershell
   cd backend
   ```
2. Create a Python 3.11 virtual environment named `.venv`:
   ```powershell
   uv venv .venv --python 3.11 --seed
   ```
   *(Or with Python 3.11 directly: `py -3.11 -m venv .venv`)*
3. Activate the virtual environment:
   - **PowerShell (Windows):**
     ```powershell
     .\.venv\Scripts\Activate.ps1
     ```
   - **macOS / Linux:**
     ```bash
     source .venv/bin/activate
     ```
4. Install backend dependencies:
   ```powershell
   pip install -r requirements.txt
   ```
5. Optional: copy `.env.example` to `.env` and adjust settings if needed:
   ```powershell
   Copy-Item .env.example .env
   ```

## Running the Backend

From the `backend` directory with `.venv` activated:

```powershell
uvicorn app.main:app --reload
```

- **Health Check:** `http://localhost:8000/health`
- **Landmark Validation REST Endpoint:** `POST http://localhost:8000/api/landmarks`
- **API Documentation (Swagger UI):** `http://localhost:8000/docs`
- **WebSocket Endpoint:** `ws://localhost:8000/ws/translate`

## MediaPipe Hand Landmarker Model Setup

The project uses Google's official MediaPipe `hand_landmarker.task` model (excluded from Git via `.gitignore`).

- **Official Source:** `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`
- **Frontend Location:** `frontend/public/models/hand_landmarker.task`
- **Backend Location:** `backend/models/hand_landmarker.task`

Download command (PowerShell, from repository root):

```powershell
$url = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task"
Invoke-WebRequest -Uri $url -OutFile "frontend/public/models/hand_landmarker.task"
Copy-Item "frontend/public/models/hand_landmarker.task" "backend/models/hand_landmarker.task" -Force
```

## Frontend Installation & Execution

1. Navigate to the `frontend` directory:
   ```powershell
   cd frontend
   ```
2. Install Node dependencies:
   ```powershell
   npm install
   ```
3. Start the Vite development server:
   ```powershell
   npm run dev
   ```

The frontend runs at `http://localhost:5173`.
