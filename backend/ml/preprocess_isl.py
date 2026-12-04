"""Reusable preprocessing and splitting pipeline for the ISL hand landmarks dataset."""

import argparse
import csv
import json
from collections import Counter
from pathlib import Path
from typing import Dict, List, Tuple

import numpy as np

from app.schemas.landmarks import HandLandmarksData, LandmarkPoint
from app.services.gesture_recognition import (
    COORDS_PER_HAND,
    STATIC_FEATURE_DIM,
    encode_static_features,
)
from app.services.hand_detection import HAND_LANDMARK_COUNT, normalize_hand_group

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_RAW_DIR = PROJECT_ROOT / "dataset" / "raw" / "isl-hand-landmarks"
DEFAULT_OUTPUT_PATH = PROJECT_ROOT / "dataset" / "processed" / "isl_alphabet_splits.npz"
DEFAULT_SUMMARY_PATH = PROJECT_ROOT / "dataset" / "processed" / "preprocessing_summary.json"

CLASS_LABELS = [chr(ord("A") + i) for i in range(26)]
RANDOM_SEED = 42


def find_dataset_csv(raw_dir: Path) -> Path:
    """Locate the CSV dataset file inside the primary dataset folder."""
    if not raw_dir.exists():
        raise FileNotFoundError(f"Primary dataset directory not found: {raw_dir}")
    csv_files = sorted(raw_dir.glob("*.csv"))
    if not csv_files:
        raise FileNotFoundError(f"No CSV file found inside {raw_dir}")
    if len(csv_files) > 1:
        raise RuntimeError(f"Multiple CSV files found in {raw_dir}: {[f.name for f in csv_files]}")
    return csv_files[0]


def expected_csv_columns() -> List[str]:
    """Build exact expected 128-column header for eraakash ISL landmarks CSV."""
    cols = ["target", "uses_two_hands"]
    for prefix in ("left_hand", "right_hand"):
        for idx in range(HAND_LANDMARK_COUNT):
            cols.extend((f"{prefix}_x_{idx}", f"{prefix}_y_{idx}", f"{prefix}_z_{idx}"))
    return cols


def validate_header(header: List[str]) -> None:
    """Validate CSV column ordering and count."""
    expected = expected_csv_columns()
    if header != expected:
        raise ValueError(
            f"Unexpected CSV schema. Expected {len(expected)} columns starting with "
            f"{expected[:5]}, got {len(header)} columns starting with {header[:5]}."
        )


def _coords_to_landmark_dicts(coords_63: np.ndarray) -> List[Dict[str, float]]:
    """Convert flat 63-float array into 21 {x, y, z} dicts."""
    reshaped = coords_63.reshape(HAND_LANDMARK_COUNT, 3)
    return [{"x": float(p[0]), "y": float(p[1]), "z": float(p[2])} for p in reshaped]


def _flatten_norm_dicts(norm_dicts: List[Dict[str, float]]) -> np.ndarray:
    arr = np.empty((HAND_LANDMARK_COUNT, 3), dtype=np.float32)
    for idx, pt in enumerate(norm_dicts):
        arr[idx, 0] = pt["x"]
        arr[idx, 1] = pt["y"]
        arr[idx, 2] = pt["z"]
    return arr.reshape(-1)


def encode_csv_row_features(
    left_raw: np.ndarray,
    right_raw: np.ndarray,
    uses_two_hands: float,
) -> np.ndarray:
    """Convert raw CSV left/right hand coordinates into the 128-dim training feature vector.

    Reuses normalize_hand_group() so training features match live WebSocket inference
    (encode_static_features) identically.
    """
    left_absent = bool(np.all(left_raw == -1.0))
    right_absent = bool(np.all(right_raw == -1.0))

    if left_absent and right_absent:
        return np.zeros(STATIC_FEATURE_DIM, dtype=np.float32)

    if not left_absent and not right_absent and uses_two_hands >= 0.5:
        left_dicts = _coords_to_landmark_dicts(left_raw)
        right_dicts = _coords_to_landmark_dicts(right_raw)
        norm_left, norm_right = normalize_hand_group([left_dicts, right_dicts])
        vec = np.zeros(STATIC_FEATURE_DIM, dtype=np.float32)
        vec[:COORDS_PER_HAND] = _flatten_norm_dicts(norm_left)
        vec[COORDS_PER_HAND : COORDS_PER_HAND * 2] = _flatten_norm_dicts(norm_right)
        vec[COORDS_PER_HAND * 2] = 1.0
        vec[COORDS_PER_HAND * 2 + 1] = 1.0
        return vec

    vec = np.zeros(STATIC_FEATURE_DIM, dtype=np.float32)
    if not left_absent:
        left_dicts = _coords_to_landmark_dicts(left_raw)
        (norm_left,) = normalize_hand_group([left_dicts])
        vec[:COORDS_PER_HAND] = _flatten_norm_dicts(norm_left)
        vec[COORDS_PER_HAND * 2] = 1.0
    if not right_absent:
        right_dicts = _coords_to_landmark_dicts(right_raw)
        (norm_right,) = normalize_hand_group([right_dicts])
        vec[COORDS_PER_HAND : COORDS_PER_HAND * 2] = _flatten_norm_dicts(norm_right)
        vec[COORDS_PER_HAND * 2 + 1] = 1.0
    return vec


def verify_live_feature_parity(left_raw: np.ndarray, right_raw: np.ndarray, uses_two_hands: float) -> float:
    """Verify exact float32 parity between CSV encoder and live encode_static_features()."""
    csv_vec = encode_csv_row_features(left_raw, right_raw, uses_two_hands)
    hands: List[HandLandmarksData] = []
    if not np.all(left_raw == -1.0):
        pts = [LandmarkPoint(x=float(p[0]), y=float(p[1]), z=float(p[2])) for p in left_raw.reshape(21, 3)]
        hands.append(HandLandmarksData(hand_index=len(hands), handedness="Left", score=1.0, landmarks=pts, normalized_landmarks=pts))
    if not np.all(right_raw == -1.0):
        pts = [LandmarkPoint(x=float(p[0]), y=float(p[1]), z=float(p[2])) for p in right_raw.reshape(21, 3)]
        hands.append(HandLandmarksData(hand_index=len(hands), handedness="Right", score=1.0, landmarks=pts, normalized_landmarks=pts))
    live_vec = encode_static_features(hands)
    return float(np.max(np.abs(csv_vec - live_vec)))


def mirror_features(features: np.ndarray) -> np.ndarray:
    """Apply horizontal mirror augmentation (x -> -x and swap Left <-> Right slots).

    Preserves ISL alphabet geometry while enabling left/right handedness symmetry.
    """
    mirrored = np.zeros_like(features, dtype=np.float32)

    # Swap Left (0:63) <-> Right (63:126) and negate X coordinates (every 3rd value)
    left_block = features[:, :COORDS_PER_HAND].copy()
    right_block = features[:, COORDS_PER_HAND : COORDS_PER_HAND * 2].copy()

    left_present = features[:, COORDS_PER_HAND * 2].copy()
    right_present = features[:, COORDS_PER_HAND * 2 + 1].copy()

    left_block[:, 0::3] *= -1.0
    right_block[:, 0::3] *= -1.0

    # Zero out negated zeros cleanly
    left_block[left_present == 0.0] = 0.0
    right_block[right_present == 0.0] = 0.0

    mirrored[:, :COORDS_PER_HAND] = right_block
    mirrored[:, COORDS_PER_HAND : COORDS_PER_HAND * 2] = left_block
    mirrored[:, COORDS_PER_HAND * 2] = right_present
    mirrored[:, COORDS_PER_HAND * 2 + 1] = left_present
    return mirrored


def stratified_split_indices(
    labels: np.ndarray,
    train_ratio: float = 0.70,
    val_ratio: float = 0.15,
    seed: int = RANDOM_SEED,
) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Deterministic stratified 70/15/15 split using NumPy only."""
    rng = np.random.default_rng(seed)
    train_idx: List[np.ndarray] = []
    val_idx: List[np.ndarray] = []
    test_idx: List[np.ndarray] = []

    for cls in np.unique(labels):
        cls_indices = np.where(labels == cls)[0]
        rng.shuffle(cls_indices)
        n = len(cls_indices)
        n_train = int(round(n * train_ratio))
        n_val = int(round(n * val_ratio))
        train_idx.append(cls_indices[:n_train])
        val_idx.append(cls_indices[n_train : n_train + n_val])
        test_idx.append(cls_indices[n_train + n_val :])

    tr = np.concatenate(train_idx)
    va = np.concatenate(val_idx)
    te = np.concatenate(test_idx)
    rng.shuffle(tr)
    rng.shuffle(va)
    rng.shuffle(te)
    return tr, va, te


def count_quantized_overlaps(a: np.ndarray, b: np.ndarray, decimals: int = 3) -> int:
    """Count exact/near-duplicate feature vectors shared between two splits."""
    a_set = {row.tobytes() for row in np.round(a, decimals=decimals)}
    b_rows = np.round(b, decimals=decimals)
    return sum(1 for row in b_rows if row.tobytes() in a_set)


def preprocess_dataset(
    raw_dir: Path = DEFAULT_RAW_DIR,
    output_path: Path = DEFAULT_OUTPUT_PATH,
    summary_path: Path = DEFAULT_SUMMARY_PATH,
    apply_mirror_augmentation: bool = True,
) -> Dict:
    """Run full preprocessing, validation, splitting, and compressed NPZ export."""
    csv_path = find_dataset_csv(raw_dir)
    print(f"Loading dataset CSV: {csv_path}")

    features_list: List[np.ndarray] = []
    labels_list: List[int] = []
    sentinel_stats = {"one_hand_rows": 0, "two_hand_rows": 0, "dropped_invalid": 0}
    parity_max_diff = 0.0

    with csv_path.open("r", encoding="utf-8", newline="") as f:
        reader = csv.reader(f)
        header = next(reader)
        validate_header(header)

        for idx, row in enumerate(reader):
            if len(row) != 128:
                sentinel_stats["dropped_invalid"] += 1
                continue

            arr = np.asarray(row, dtype=np.float32)
            if not np.all(np.isfinite(arr)):
                sentinel_stats["dropped_invalid"] += 1
                continue

            target = int(arr[0])
            if target < 0 or target >= 26:
                sentinel_stats["dropped_invalid"] += 1
                continue

            uses_two = float(arr[1])
            left_raw = arr[2 : 2 + COORDS_PER_HAND]
            right_raw = arr[2 + COORDS_PER_HAND : 2 + COORDS_PER_HAND * 2]

            if idx < 25:
                diff = verify_live_feature_parity(left_raw, right_raw, uses_two)
                parity_max_diff = max(parity_max_diff, diff)

            vec = encode_csv_row_features(left_raw, right_raw, uses_two)
            if vec[126] == 1.0 and vec[127] == 1.0:
                sentinel_stats["two_hand_rows"] += 1
            else:
                sentinel_stats["one_hand_rows"] += 1

            features_list.append(vec)
            labels_list.append(target)

    X = np.vstack(features_list).astype(np.float32)
    y = np.asarray(labels_list, dtype=np.int32)

    raw_dist = {CLASS_LABELS[k]: int(v) for k, v in sorted(Counter(y.tolist()).items())}

    tr_idx, va_idx, te_idx = stratified_split_indices(y, 0.70, 0.15, RANDOM_SEED)
    X_train_base, y_train_base = X[tr_idx], y[tr_idx]
    X_val, y_val = X[va_idx], y[va_idx]
    X_test, y_test = X[te_idx], y[te_idx]

    exact_tv = count_quantized_overlaps(X_train_base, X_val, decimals=6)
    exact_tt = count_quantized_overlaps(X_train_base, X_test, decimals=6)
    near_tv = count_quantized_overlaps(X_train_base, X_val, decimals=3)
    near_tt = count_quantized_overlaps(X_train_base, X_test, decimals=3)

    if apply_mirror_augmentation:
        X_mirror = mirror_features(X_train_base)
        X_train = np.concatenate([X_train_base, X_mirror], axis=0).astype(np.float32)
        y_train = np.concatenate([y_train_base, y_train_base], axis=0).astype(np.int32)
        # Shuffle augmented training split deterministically
        rng = np.random.default_rng(RANDOM_SEED)
        perm = rng.permutation(len(y_train))
        X_train = X_train[perm]
        y_train = y_train[perm]
    else:
        X_train, y_train = X_train_base, y_train_base

    train_dist = {CLASS_LABELS[k]: int(v) for k, v in sorted(Counter(y_train.tolist()).items())}
    val_dist = {CLASS_LABELS[k]: int(v) for k, v in sorted(Counter(y_val.tolist()).items())}
    test_dist = {CLASS_LABELS[k]: int(v) for k, v in sorted(Counter(y_test.tolist()).items())}

    output_path.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(
        output_path,
        X_train=X_train,
        y_train=y_train,
        X_val=X_val,
        y_val=y_val,
        X_test=X_test,
        y_test=y_test,
        class_labels=np.array(CLASS_LABELS),
    )

    summary = {
        "source_csv": str(csv_path),
        "output_npz": str(output_path),
        "output_size_mb": round(output_path.stat().st_size / (1024 * 1024), 2),
        "total_valid_samples": int(len(y)),
        "feature_dim": int(X.shape[1]),
        "dtype": str(X.dtype),
        "normalization_method": "shared_two_hand_wrist_span",
        "handedness_convention": "selfie_mirrored_mediapipe_left_right",
        "sentinel_stats": sentinel_stats,
        "training_live_parity_max_abs_diff": parity_max_diff,
        "split_method": "stratified_random (seed=42; no signer_id column in CSV so signer-independent split cannot be guaranteed)",
        "mirror_augmentation_applied_to_train_only": apply_mirror_augmentation,
        "split_counts": {
            "train_before_aug": int(len(y_train_base)),
            "train_after_aug": int(len(y_train)),
            "val": int(len(y_val)),
            "test": int(len(y_test)),
        },
        "cross_split_overlaps": {
            "exact_train_val": exact_tv,
            "exact_train_test": exact_tt,
            "near_3dec_train_val": near_tv,
            "near_3dec_train_test": near_tt,
        },
        "class_distribution_before": raw_dist,
        "class_distribution_train": train_dist,
        "class_distribution_val": val_dist,
        "class_distribution_test": test_dist,
    }
    summary_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(f"Saved {output_path} ({summary['output_size_mb']} MB)")
    print(f"Split counts -> train={len(y_train)} (base={len(y_train_base)}), val={len(y_val)}, test={len(y_test)}")
    print(f"Parity max abs diff vs encode_static_features: {parity_max_diff}")
    print(f"Cross-split overlaps -> exact(tr/va={exact_tv}, tr/te={exact_tt}), near_3dec(tr/va={near_tv}, tr/te={near_tt})")
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Preprocess ISL hand landmarks dataset.")
    parser.add_argument("--raw-dir", type=Path, default=DEFAULT_RAW_DIR)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT_PATH)
    parser.add_argument("--summary", type=Path, default=DEFAULT_SUMMARY_PATH)
    parser.add_argument("--no-mirror-aug", action="store_true")
    args = parser.parse_args()

    preprocess_dataset(
        raw_dir=args.raw_dir,
        output_path=args.output,
        summary_path=args.summary,
        apply_mirror_augmentation=not args.no_mirror_aug,
    )
