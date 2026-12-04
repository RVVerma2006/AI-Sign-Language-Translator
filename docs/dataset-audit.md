# Sign Language Dataset Audit Report

**Date:** 2026-12-04  
**Scope:** All 13 datasets downloaded under `dataset/raw/` (`392,253` files, `4,865.68 MB` / `4.75 GB` total).  
**Machine-Readable Inventory:** [`dataset/dataset_inventory.json`](../dataset/dataset_inventory.json)

> **Important Note:** All raw datasets were audited in read-only mode without modifying, renaming, deleting, or merging original files, and no model training was started.

---

## 1. Dataset Inventory Table

| Dataset Folder | Source (Kaggle Handle) | Lang | Classes | Total Files | Images | Videos | Data / CSV | Disk Size (MB) | Annotation Format |
|---|---|---|---:|---:|---:|---:|---:|---:|---|
| `isl-hand-landmarks` | `eraakash/indian-sign-language-hand-landmarks-dataset` | ISL | 26 | 1 | 0 | 0 | 1 | 107.82 | CSV (`50,859 × 128`: `target`, `uses_two_hands`, L/R 21×3 coords) |
| `indian-sign-language-isl` | `prathumarikeri/indian-sign-language-isl` | ISL | 35 | 42,745 | 42,745 | 0 | 0 | 285.19 | Class folders (`1–9, A–Z`, mostly `128×128` RGB JPG) |
| `isl-vaishnavi` | `vaishnaviasonawane/indian-sign-language-dataset` | ISL | 35 | 42,000 | 42,000 | 0 | 0 | 268.88 | Class folders (`1–9, A–Z`, `128×128` RGB JPG, 1,200/class) |
| `isl-islrtc-referred` | `atharvadumbre/indian-sign-language-islrtc-referred` | ISL | 36 | 36,000 | 36,000 | 0 | 0 | 609.10 | Class folders (`0–9, A–Z`, `250×250` RGB JPG, 1,000/class) |
| `isl-alphabet-rushil` | `rushilverma07/indian-sign-language-alphabet-dataset` | ISL | 27 | 32,400 | 32,400 | 0 | 0 | 348.04 | Class folders (`a–z` + `{`, grayscale `L` JPG, 1,200/class) |
| `isl-kshitij192` | `kshitij192/isl-dataset` | ISL | 36 | 24,355 | 24,355 | 0 | 0 | 40.74 | Pre-split `train`/`test` folders (`0–9, a–z`, grayscale `L` PNG) |
| `isl-letters-and-digits` | `kartik2112/indian-sign-language-translation-letters-n-digits` | ISL | 33 | 10,752 | 10,752 | 0 | 0 | 491.95 | Class folders (`0–9`, 23 letters missing `h, j, v`, RGB PNG) |
| `isl-soumyakushwaha` | `soumyakushwaha/indian-sign-language-dataset` | ISL | 23 | 702 | 702 | 0 | 0 | 2.80 | Class folders (23 letters missing `H, J, Y`, `128×128` RGB JPG) |
| `isl-words-with-landmarks` | `kaushikyh/indian-sign-language-words-with-landmarks` | ISL | 76 | 1,166 | 0 | 1,166 | 0 | 48.79 | Word folders (`224×224`, `10 fps`, `33`-frame `.MOV` clips) |
| `asl-alphabet` | `grassknoted/asl-alphabet` | ASL | 29 | 87,028 | 87,028 | 0 | 0 | 1,055.21 | Train class folders (`A–Z, del, nothing, space`, `200×200` RGB); flat test |
| `asl-mediapipe-processed` | `vignonantoine/mediapipe-processed-asl-dataset` | ASL | 36 | 105,420 | 105,420 | 0 | 0 | 1,186.59 | Class folders (`0–9, a–z`, `400×400` RGB black-bg rendered skeletons) |
| `asl-az-hand-landmarks` | `srisahithis/american-sign-language-a-z-dataset-hand-landmarks` | ASL | 27 | 9,677 | 9,677 | 0 | 0 | 219.48 | Class folders (`A–Z, space`, `300×300` RGB JPG) |
| `asl-sign-language-mnist` | `datamunge/sign-language-mnist` | ASL | 24 | 7 | 3 | 0 | 4 | 201.09 | CSV (`27,455` train + `7,172` test `785`-col `28×28` pixel rows) |

---

## 2. ISL vs. ASL Classification

Do not mix ISL and ASL labels naively—their alphabets differ fundamentally (**ISL uses two-handed signs for 20 of 26 letters** and one hand for `C, I, L, O, U, V`, whereas **ASL alphabet signs are predominantly one-handed**):

- **Indian Sign Language (ISL — 9 datasets):**
  - **Static alphabet / digits:** `isl-hand-landmarks`, `indian-sign-language-isl`, `isl-vaishnavi`, `isl-islrtc-referred`, `isl-alphabet-rushil`, `isl-kshitij192`, `isl-letters-and-digits`, `isl-soumyakushwaha`
  - **Dynamic word-level clips:** `isl-words-with-landmarks` (76 ISL words)
- **American Sign Language (ASL — 4 datasets):**
  - `asl-alphabet`, `asl-mediapipe-processed`, `asl-az-hand-landmarks`, `asl-sign-language-mnist`

---

## 3. Compatibility with Existing MediaPipe Pipeline

Our inference pipeline ([`gesture_recognition.py`](../backend/app/services/gesture_recognition.py) & [`landmarkExtractor.js`](../frontend/src/services/landmarkExtractor.js)) expects:
- MediaPipe Hand Landmarker (`21` landmarks/hand, up to `2` hands, `(x, y, z)` coordinates)
- Wrist-relative translation (`landmark[0]` as `(0, 0, 0)`) + max Euclidean span scaling
- `128`-dimensional vector: `[Left(63), Right(63), left_present, right_present]`

| Compatibility Tier | Datasets | Technical Assessment |
|---|---|---|
| **Tier 1: Directly Reusable (with lightweight adapter)** | `isl-hand-landmarks` | Already contains `50,859` MediaPipe 21-point 3D rows (`target`, `uses_two_hands`, `left_hand_*`, `right_hand_*`). Coordinates are raw image-space (`~[-0.217, 1.0]`) and absent right hands use `-1.0` sentinels. Needs sentinel conversion (`-1.0` → `0.0` + presence flags) and `normalize_landmarks()`. |
| **Tier 2: Reusable after MediaPipe Extraction** | `indian-sign-language-isl` (`15/15` detected, `5/15` 2-hand), `isl-letters-and-digits` (`14/15` detected, `4/15` 2-hand), `isl-vaishnavi`, `isl-soumyakushwaha`, `isl-islrtc-referred` (`4/15` detected), `asl-alphabet` (`10/15` detected, ASL only) | Real RGB hand images. Running `HandDetector` in batch extracts 21-point `(x, y, z)` + handedness + wrist normalization directly into our `128`-dim format. Undetected frames must be filtered out. |
| **Tier 3: Video / Future Dynamic Pipeline** | `isl-words-with-landmarks` | `1,166` `.MOV` clips (`224×224`, `10 fps`, `33` frames) for 76 ISL words. Suitable for extracting `(33, 128)` sequences for `DynamicGestureRecognizer`, though low `224×224` resolution and `10 fps` require detection-rate validation first. |
| **Tier 4: Incompatible / Low Value for 21-Landmark Pipeline** | `asl-sign-language-mnist`, `asl-mediapipe-processed` (`0/15` detected), `asl-az-hand-landmarks` (`2/15` detected), `isl-kshitij192`, `isl-alphabet-rushil` | `asl-sign-language-mnist` (`28×28` grayscale) and `asl-mediapipe-processed` (~98% black-background rendered skeletons) fail MediaPipe re-detection. `isl-kshitij192` and `isl-alphabet-rushil` are grayscale (`L`) with tight crops and licensing/label defects. |

---

## 4. Data Quality Issues

1. **Cross-Dataset Duplication (`indian-sign-language-isl` vs. `isl-vaishnavi`):**
   - `300 / 300` exact MD5 matches in sampled images (`0.jpg, 1.jpg, ...`, `128×128` RGB, same 35 classes `1–9, A–Z`). Never combine both into train/test splits!
2. **Misleading Dataset Titles:**
   - `isl-words-with-landmarks` contains `0` CSV/JSON/NPY landmark files—it contains `1,166` `.MOV` video clips.
   - `asl-az-hand-landmarks` contains `0` CSV/JSON landmark files—it contains `9,677` `.jpg` images with low MediaPipe detection (`2/15` sample).
   - `asl-mediapipe-processed` contains `105,420` rendered black-background images (`~98%` black pixels), not numeric landmark tables.
3. **Internal Archive Duplication (`asl-sign-language-mnist`):**
   - Both `sign_mnist_train.csv` and `sign_mnist_test.csv` are duplicated inside `sign_mnist_train/` and `sign_mnist_test/` subfolders (`4` CSVs instead of `2`).
4. **Erroneous / Inconsistent Labels & Missing Classes:**
   - `isl-alphabet-rushil` has a `27`th folder named `{` (ASCII `123`, `1,200` images) alongside `a–z`.
   - `isl-letters-and-digits` omits `h, j, v` (`33` classes); `isl-soumyakushwaha` omits `H, J, Y` (`23` classes); `indian-sign-language-isl` and `isl-vaishnavi` omit digit `0` (`35` classes).
   - Case differences across datasets (`A–Z` vs. `a–z`) and integer indices (`0–25` in `isl-hand-landmarks`).
5. **Sentinel & Handedness Quirk in `isl-hand-landmarks`:**
   - All `11,894` single-hand rows (`uses_two_hands == 0.0`, exclusively classes `2=C`, `8=I`, `11=L`, `14=O`, `20=U`, `21=V`) store the hand in `left_hand_*` and pad `right_hand_*` with `-1.0`. Without horizontal mirror augmentation (`x -> -x` after centering + slot swap), a trained model would only recognize left-hand `C, I, L, O, U, V`.
6. **Signer & Frame-Burst Leakage Risk:**
   - Image datasets (`indian-sign-language-isl`, `isl-vaishnavi`, `isl-islrtc-referred`, `asl-alphabet`, `asl-az-hand-landmarks`) use sequential burst filenames (`0.jpg..1199.jpg`, timestamps) from very few signers/backgrounds, and `isl-hand-landmarks` lacks a `signer_id` column. Random 80/20 splitting risks memorizing background/signer identity rather than gesture geometry.
7. **Corrupted Files / Empty Folders:**
   - `0` empty folders and `0` corrupted sample files detected across all 13 datasets (`50,859` rows in `isl-hand-landmarks` had `0` malformed rows, `0` NaNs, and `0` exact duplicate rows). Minor intra-sample duplicates appeared in `isl-alphabet-rushil` (`4/81`), `asl-alphabet` (`2/90`), and `indian-sign-language-isl` (`1/105`).

---

## 5. Dataset License Information

| Dataset | License | Commercial / Derivative Notes |
|---|---|---|
| `isl-soumyakushwaha`, `asl-sign-language-mnist` | `CC0: Public Domain` | Unrestricted use. |
| `asl-az-hand-landmarks` | `Apache 2.0` | Permissive; attribution & notice required. |
| `isl-hand-landmarks`, `indian-sign-language-isl`, `isl-words-with-landmarks`, `asl-mediapipe-processed` | `CC BY-SA 4.0` | Attribution + ShareAlike required for derivative datasets/models. |
| `isl-islrtc-referred` | `CC BY-NC-SA 4.0` | **Non-Commercial** + ShareAlike only. |
| `isl-alphabet-rushil` | `CC BY-ND 4.0` | **NoDerivatives** — avoid for redistributed derivative models/datasets. |
| `asl-alphabet` | `GPL 2` | Strong copyleft obligations. |
| `isl-letters-and-digits` | `ODbL-1.0` (DB) / `© Original Authors` (Contents) | Restricted content rights; verify before distribution. |
| `isl-kshitij192` | `Data files © Original Authors` | All rights reserved by original authors. |
| `isl-vaishnavi` | `Unknown` | Unspecified license (and overlaps `indian-sign-language-isl`). |

---

## 6. Recommended Dataset for the First Model

**Primary Recommendation:** **`isl-hand-landmarks`** (`eraakash/indian-sign-language-hand-landmarks-dataset`)
- **Why:**
  1. **Zero MediaPipe extraction bottleneck:** Already contains `50,859` clean, validated 21-point 3D MediaPipe hand-landmark rows (`0` NaNs, `0` malformed rows, `0` exact duplicates).
  2. **Native 1-hand + 2-hand ISL coverage:** Covers all `26` English letters (`A–Z`) with authentic ISL handedness (`11,894` 1-hand rows for `C, I, L, O, U, V` and `38,965` 2-hand rows for the remaining `20` letters).
  3. **Direct schema alignment:** Maps 1-to-1 onto our `128`-dim `StaticGestureRecognizer` input vector after sentinel replacement and wrist/span normalization.
  4. **Permissive open license:** `CC BY-SA 4.0`.

**Secondary Supplement (for Digits `1–9` & Cross-Signer Generalization):** **`indian-sign-language-isl`** (`prathumarikeri/indian-sign-language-isl`, `CC BY-SA 4.0`)
- Achieved `15/15` (`100%`) MediaPipe hand detection in stratified sampling and adds digits `1–9` (35 classes total).

---

## 7. Recommended Datasets for Future Advanced Recognition

1. **Dynamic / Word-Level ISL Recognition (`DynamicGestureRecognizer`):**
   - `isl-words-with-landmarks` (`kaushikyh/indian-sign-language-words-with-landmarks`, `CC BY-SA 4.0`) — `76` ISL word classes (`1,166` clips, `33` frames each) for sequence modeling once frame-level MediaPipe extraction quality is validated.
   - Supplement later with full-resolution ISL video corpora (e.g., IITM `INCLUDE` / `ISL-CSLTR`) since `224×224` 10 fps clips have limited spatial detail.
2. **Optional ASL Mode (Multi-Language Support):**
   - `asl-alphabet` (`grassknoted/asl-alphabet`, note `GPL 2`) or `asl-az-hand-landmarks` if adding a separate ASL mode later—kept strictly isolated from ISL label spaces.

---

## 8. Suggested Preprocessing Strategy

1. **Do NOT merge raw datasets blindly:** Keep ISL and ASL separate, and do not mix `isl-vaishnavi` with `indian-sign-language-isl`.
2. **Preprocess `isl-hand-landmarks` into `dataset/processed/`:**
   - Replace `-1.0` missing-hand sentinel blocks with `0.0` and set `[left_present, right_present]` flags (`1.0` / `0.0`).
   - Run `normalize_landmarks()` independently on each valid 21-point hand (`wrist = (0, 0, 0)`, divide by max 3D Euclidean distance from wrist) so training features match live browser/backend inference **identically**.
   - **Symmetry / Mirror Augmentation:** For single-hand rows (`C, I, L, O, U, V`), generate mirrored copies (`x -> -x` in normalized space and swap Left ↔ Right slots) so the classifier supports both right-handed and left-handed webcam signers.
   - **Leakage-Safe Splitting:** Cluster/group near-identical sequential rows (e.g., via quantized landmark hashes or time-block stratification) before train/val/test splitting, and validate on held-out webcam captures or `indian-sign-language-isl` extracted landmarks for true cross-signer evaluation.
3. **Batch Extract `indian-sign-language-isl` (for Digits `1–9` + Validation):**
   - Run `HandDetector` over `indian-sign-language-isl/Indian/`, discard undetected frames, encode via `encode_static_features()`, and store processed `.npz`/`.parquet` features under `dataset/processed/`.
