# ISL Alphabet Model Training & Evaluation Report

**Date:** 2026-12-04  
**Model Version:** `1.0.0` (`isl_alphabet_model.keras`)  
**Primary Dataset:** `eraakash/indian-sign-language-hand-landmarks-dataset` (`CC BY-SA 4.0`)

---

## 1. Dataset & Preprocessing Summary

- **Source CSV:** `dataset/raw/isl-hand-landmarks/Indian Sign Language Gesture Landmarks.csv` (`50,859` valid rows × `128` columns; `0` invalid/NaN rows dropped)
- **Classes:** `26` static ISL alphabet letters (`0–25` → `A–Z`), verified geometrically (`11,894` single-hand rows for `C, I, L, O, U, V`; `38,965` two-hand rows for the remaining `20` letters)
- **Feature Representation (`128` `float32` features):**
  - `[0:63]`: Left hand normalized `(x, y, z)` coordinates (`0.0` when absent)
  - `[63:126]`: Right hand normalized `(x, y, z)` coordinates (`0.0` when absent; `-1.0` CSV sentinels replaced with `0.0`)
  - `[126:128]`: `[left_hand_present, right_hand_present]` (`1.0` / `0.0`)
- **Shared Two-Hand Geometry Normalization (`normalize_hand_group`):**
  - Single-hand frames normalize relative to the wrist (`landmark[0]`) and max 3D Euclidean span.
  - Two-hand frames normalize jointly around the **midpoint between both wrists** and the **shared max 3D Euclidean span across all 42 landmarks**, preserving inter-hand separation, crossing, and relative alignment.
  - **Training/Live Parity:** Verified `max_abs_diff = 0.0` between offline CSV preprocessing (`ml/preprocess_isl.py`) and live backend feature encoding (`encode_static_features`).
  - **Selfie-Mirrored Handedness Alignment:** `Camera.jsx` mirrors webcam frames horizontally before calling MediaPipe `HandLandmarker` so live `Left`/`Right` slot placement matches the dataset's selfie-mirrored coordinate convention.

---

## 2. Dataset Splitting & Augmentation

- **Split Method:** Deterministic stratified `70% / 15% / 15%` split (`seed = 42`).  
  *Disclosure:* The source CSV contains no `signer_id` or `recording_id` column, so signer-independent splitting cannot be guaranteed from this CSV alone.
- **Cross-Split Overlap Check:** `0` exact duplicates and `0` near-duplicates (3-decimal quantized) between train/val and train/test.
- **Augmentation (Training Split Only):** Horizontal mirror augmentation (`x -> -x` and swapping Left ↔ Right slots) applied **after** splitting and **only** to `X_train`:
  - `X_train` (base): `35,603` → **after mirror augmentation:** `71,206` samples
  - `X_val` (untouched): `7,630` samples
  - `X_test` (untouched): `7,626` samples
- **Saved Compressed Archive:** `dataset/processed/isl_alphabet_splits.npz` (`34.03 MB`)

---

## 3. Hardware & Model Architecture

- **Hardware Used:** Intel Core i5-6200U CPU (4 threads, no CUDA GPU; TensorFlow `2.22.0` CPU execution; `7.90 GB` RAM, `2.42 GB` free at start; `79.51 GB` free disk)
- **Architecture (`77,402` trainable parameters):**
  - `Input(shape=(128,))`
  - `Dense(256, activation="relu")` → `BatchNormalization()` → `Dropout(0.3)`
  - `Dense(128, activation="relu")` → `BatchNormalization()` → `Dropout(0.3)`
  - `Dense(64, activation="relu")` → `Dropout(0.2)`
  - `Dense(26, activation="softmax")`
- **Training Configuration:** Adam (`lr=0.001`), `SparseCategoricalCrossentropy`, `batch_size=64`, max `100` epochs, `EarlyStopping(patience=10, restore_best_weights=True)`, `ReduceLROnPlateau(factor=0.5, patience=4)`, `ModelCheckpoint` (`val_loss`).
- **Training Duration:** `227.59 s` (~3.8 minutes); early stopping at **Epoch 46** (restored best weights from **Epoch 36**).

---

## 4. Evaluation Results (Untouched Test Set, `n = 7,626`)

| Metric | Value |
|---|---:|
| **Training Accuracy / Loss** | `0.9985` / `0.0042` |
| **Validation Accuracy / Loss** | `0.9983` / `0.0065` |
| **Test Accuracy / Loss** | `0.9976` / `0.0071` |
| **Macro Precision / Recall / F1** | `0.9977` / `0.9977` / `0.9977` |
| **Weighted Precision / Recall / F1** | `0.9977` / `0.9976` / `0.9976` |

- **Top Confused Pairs (Test Set):** `C → U` (`7`), `L → I` (`3`), `U → C` (`3`), `D → Y` (`1`), `J → Z` (`1`), `P → D` (`1`), `V → I` (`1`), `X → T` (`1`).
- **Validation Confidence Threshold Sweep (on `X_val` only):**
  - `0.70`: coverage `99.82%`, accepted val accuracy `99.88%`
  - `0.85` *(selected default)*: coverage `99.58%`, accepted val accuracy `99.92%`
  - `0.90`: coverage `99.41%`, accepted val accuracy `99.93%`
  - `0.95`: coverage `99.06%`, accepted val accuracy `99.96%`
- **Artifacts Saved in `reports/`:**
  - [`reports/accuracy_curve.png`](../reports/accuracy_curve.png)
  - [`reports/loss_curve.png`](../reports/loss_curve.png)
  - [`reports/confusion_matrix.png`](../reports/confusion_matrix.png)
  - [`reports/isl_alphabet_classification_report.txt`](../reports/isl_alphabet_classification_report.txt)
  - [`reports/isl_alphabet_evaluation.json`](../reports/isl_alphabet_evaluation.json)

---

## 5. Cross-Dataset & Real-World Generalization Check

High accuracy on stratified splits from a single dataset **does not guarantee identical real-world accuracy across unseen signers and camera setups**:
- **Offline Cross-Dataset Check (`indian-sign-language-isl`, 130 unseen RGB photos across A–Z):** MediaPipe detected hands in `124/130` selfie-flipped photos; `105` met the `0.85` confidence threshold and `55/124` matched the folder label (strong on `F, G, H, K, L, M, P, U`, lower on tight/cropped single-signer classes like `A, C, I, O` whose wrist/camera angle differed from the training dataset).
- **Live Browser Webcam Check (`http://localhost:5173/`):** Confirmed real-time detection and recognition (e.g., sign `'L'` recognized at `100%` confidence and smoothed into the translation panel alongside `AudioControls`).

---

## 6. Saved Model & Integration

- `backend/models/isl_alphabet_model.keras` (`0.93 MB`)
- `backend/models/class_labels.json` (`["A", ..., "Z"]`)
- `backend/models/model_metadata.json` (feature ordering, `[128]` input shape, `shared_two_hand_wrist_span`, `selfie_mirrored_mediapipe_left_right`, `model_version="1.0.0"`, `confidence_threshold=0.85`, evaluation metrics)
- Loaded automatically at FastAPI startup (`lifespan` in `backend/app/main.py`) and executed off the async event loop (`asyncio.to_thread`) with per-connection `TemporalSignSmoother` (`window_size=5`, `min_consensus=3`, `release_frames=3`).

---

## 7. Current Limitations & Next Stage

- **Limitations:** Static `A–Z` letters only (no digits `0–9`, words, or continuous sentences); single-source landmark training data without signer IDs causes domain sensitivity under unusual camera angles or unseen signers.
- **Recommended Next Stage:** Extract MediaPipe landmarks from `indian-sign-language-isl` (for digits `1–9` and cross-signer A–Z diversity) + collect multi-signer webcam validation samples, retrain with signer-grouped evaluation, and then build the `DynamicGestureRecognizer` sequence pipeline for word-level ISL.
