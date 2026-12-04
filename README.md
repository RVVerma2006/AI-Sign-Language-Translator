# AI Sign Language Translator

An AI-based real-time **Indian Sign Language (ISL) A–Z** translator built with **React.js + Vite**, **FastAPI + WebSockets**, **OpenCV + MediaPipe Hand Landmarker**, and **TensorFlow/Keras**, with browser **Web Speech API** (`SpeechSynthesis`) audio output.

> **Current Stage:** Phase 4 complete — real-time webcam landmark extraction, shared two-hand geometry normalization, trained ISL A–Z TensorFlow/Keras MLP (`isl_alphabet_model.keras`), temporal prediction smoothing, and interactive translation/speech UI are integrated and verified.

## Technology Stack

- **Frontend:** React.js, Vite, JavaScript, HTML5, CSS3, `@mediapipe/tasks-vision`, Web Speech API (`SpeechSynthesis`)
- **Backend:** Python 3.11, FastAPI, Uvicorn, WebSockets, Pydantic Settings
- **AI / Computer Vision:** OpenCV, MediaPipe Hand Landmarker (`21` landmarks/hand, up to `2` hands), NumPy, TensorFlow/Keras
- **Storage:** Stateless (no database, no SQL/NoSQL, no authentication, no cloud storage)

## Dataset Source & License

- **Primary Training Dataset:** [Indian Sign Language Hand Landmarks Dataset](https://www.kaggle.com/datasets/eraakash/indian-sign-language-hand-landmarks-dataset) (`eraakash/indian-sign-language-hand-landmarks-dataset`)
- **License:** `CC BY-SA 4.0`
- **Supported Classes:** **26 ISL Alphabet Letters (`A–Z`)** — `11,894` single-hand samples (`C, I, L, O, U, V`) and `38,965` two-hand samples (`A, B, D–H, J, K, M–T, W–Z`), `50,859` total rows.
- Raw datasets, processed `.npz` archives, and `.keras` / `.task` model weights are excluded from Git via `.gitignore`.

## Preprocessing & Training Commands

Run from `backend/` with `.venv` activated:

1. **Preprocess and split dataset (`70%` train / `15%` val / `15%` test, `seed=42`, mirror augmentation on training split only):**
   ```powershell
   .\.venv\Scripts\Activate.ps1
   python -m ml.preprocess_isl
   ```
   Outputs `dataset/processed/isl_alphabet_splits.npz` (`34.03 MB`) and `dataset/processed/preprocessing_summary.json`.

2. **Train, evaluate, and export the TensorFlow/Keras MLP model:**
   ```powershell
   python -m ml.train_isl_model
   ```
   Saves `backend/models/isl_alphabet_model.keras`, `backend/models/class_labels.json`, `backend/models/model_metadata.json`, and evaluation graphs/reports under `reports/`.

## Model Evaluation Summary (Untouched Test Split, `n = 7,626`)

| Metric | Result |
|---|---:|
| Training Accuracy / Loss | `99.85%` / `0.0042` |
| Validation Accuracy / Loss | `99.83%` / `0.0065` |
| **Test Accuracy / Loss** | **`99.76%`** / `0.0071` |
| Macro Precision / Recall / F1 | `0.9977` / `0.9977` / `0.9977` |
| Weighted Precision / Recall / F1 | `0.9977` / `0.9976` / `0.9976` |

See [docs/model-training-report.md](docs/model-training-report.md) for threshold analysis, confusion pairs, and cross-dataset generalization results.

## Model Integration & Runtime Behavior

- At startup, FastAPI (`app/main.py` lifespan) loads `backend/models/isl_alphabet_model.keras`, `class_labels.json`, and `model_metadata.json` into `StaticGestureRecognizer` and validates the `(None, 128)` input shape.
- Live WebSocket inference runs in a worker thread (`asyncio.to_thread`) with confidence threshold `0.85` (returning `"Uncertain"` below threshold) and per-connection `TemporalSignSmoother` (`window_size=5`, `min_consensus=3`, `release_frames=3`) to reduce flickering and prevent continuous repeats while holding a gesture.

## Running the Application

**Backend** (from `backend/`):
```powershell
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --reload
```
- **Health Check:** `http://localhost:8000/health`
- **Model Status:** `http://localhost:8000/api/recognition/status`
- **Landmark REST Endpoint:** `POST http://localhost:8000/api/landmarks`
- **API Docs:** `http://localhost:8000/docs`
- **WebSocket:** `ws://localhost:8000/ws/translate`

**Frontend** (from `frontend/`):
```powershell
npm install
npm run dev
```
App runs at `http://localhost:5173`.

## MediaPipe Hand Landmarker Model Setup

The project uses Google's official MediaPipe `hand_landmarker.task` model (excluded from Git via `.gitignore`).
- **Source:** `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`
- **Locations:** `frontend/public/models/hand_landmarker.task` and `backend/models/hand_landmarker.task`

## Current Limitations

- Supports **static ISL A–Z letters only** (digits `0–9`, word-level signs, and continuous sentences are not implemented yet).
- Because the training CSV lacks `signer_id` metadata, the `70/15/15` split is stratified rather than signer-grouped; unseen signers or unusual camera angles can reduce confidence/accuracy compared to the in-distribution test split (`44.4%` accepted/correct on an unseen RGB photo dataset cross-check).
- Dynamic/motion letters (`J`, `Z`) are classified from static poses rather than temporal motion sequences in this stage.
