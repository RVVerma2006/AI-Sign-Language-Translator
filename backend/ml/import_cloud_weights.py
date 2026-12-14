"""Validate and install cloud-trained ISL model weights into backend/models/."""

import argparse
import json
from pathlib import Path
import shutil
import tempfile
import zipfile

import numpy as np

from app.schemas.recognition import RecognitionStatus
from app.services.gesture_recognition import (
    STATIC_FEATURE_DIM,
    StaticGestureRecognizer,
    _build_fast_predictor,
    _load_keras_model,
    get_recognition_coordinator,
)

BACKEND_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_MODELS_DIR = BACKEND_ROOT / "models"
REQUIRED_FILES = (
    "isl_alphabet_model.keras",
    "class_labels.json",
    "model_metadata.json",
)


def _locate_bundle_files(source: Path, extract_dir: Path) -> Path:
    """Resolve either a zip archive or folder containing the 3 exported model files."""
    if source.is_file() and source.suffix.lower() == ".zip":
        with zipfile.ZipFile(source, "r") as zf:
            zf.extractall(extract_dir)
        search_root = extract_dir
    elif source.is_dir():
        search_root = source
    else:
        raise FileNotFoundError(f"Expected a .zip bundle or directory, got: {source}")

    # Support either root-level files or nested folder inside zip
    if all((search_root / name).is_file() for name in REQUIRED_FILES):
        return search_root

    for candidate in search_root.rglob("isl_alphabet_model.keras"):
        parent = candidate.parent
        if all((parent / name).is_file() for name in REQUIRED_FILES):
            return parent

    raise FileNotFoundError(
        f"Could not find all required files {REQUIRED_FILES} inside {source}."
    )


def import_weights(source: Path, models_dir: Path = DEFAULT_MODELS_DIR, dry_run: bool = False) -> dict:
    """Validate downloaded cloud weights and install them into backend/models/."""
    with tempfile.TemporaryDirectory() as tmpdir:
        bundle_dir = _locate_bundle_files(source.resolve(), Path(tmpdir))

        model_path = bundle_dir / "isl_alphabet_model.keras"
        labels_path = bundle_dir / "class_labels.json"
        meta_path = bundle_dir / "model_metadata.json"

        recognizer = StaticGestureRecognizer(
            model_path=model_path,
            labels_path=labels_path,
            metadata_path=meta_path,
            model_loader=_load_keras_model,
        )
        status = recognizer.load_model()
        if status != RecognitionStatus.RECOGNITION_READY:
            raise RuntimeError(
                f"Downloaded model failed validation ({status.value}): {recognizer._load_error}"
            )

        fast_fn = _build_fast_predictor(recognizer.model)
        rng = np.random.default_rng(42)
        sample = rng.normal(0.0, 0.3, size=(4, STATIC_FEATURE_DIM)).astype(np.float32)
        keras_probs = np.asarray(recognizer.model.predict(sample, verbose=0), dtype=np.float32)

        parity_diff = None
        if fast_fn is not None:
            fast_probs = np.asarray(fast_fn(sample), dtype=np.float32)
            parity_diff = float(np.max(np.abs(keras_probs - fast_probs)))
            if parity_diff > 1e-4:
                raise RuntimeError(
                    f"Fast NumPy predictor parity check failed (max_abs_diff={parity_diff})."
                )

        summary = {
            "source": str(source.resolve()),
            "model_version": recognizer.model_version,
            "num_classes": len(recognizer.labels),
            "labels_preview": recognizer.labels[:5] + ["..."] + recognizer.labels[-5:]
            if len(recognizer.labels) > 10
            else recognizer.labels,
            "fast_numpy_enabled": fast_fn is not None,
            "fast_numpy_max_abs_diff": parity_diff,
            "model_size_mb": round(model_path.stat().st_size / (1024 * 1024), 3),
            "dry_run": dry_run,
        }

        if not dry_run:
            models_dir.mkdir(parents=True, exist_ok=True)
            backup_dir = models_dir / "backup_previous"
            backup_dir.mkdir(parents=True, exist_ok=True)

            for fname in REQUIRED_FILES:
                existing = models_dir / fname
                if existing.is_file():
                    shutil.copy2(existing, backup_dir / fname)
                shutil.copy2(bundle_dir / fname, models_dir / fname)

            coordinator = get_recognition_coordinator()
            coordinator.static.load_model()
            summary["installed_status"] = coordinator.get_status()["recognition_status"]

        return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="Validate and install cloud-trained ISL weights into backend/models/."
    )
    parser.add_argument(
        "source",
        type=Path,
        help="Path to downloaded isl_v2_weights.zip or folder containing .keras + .json files",
    )
    parser.add_argument("--models-dir", type=Path, default=DEFAULT_MODELS_DIR)
    parser.add_argument("--dry-run", action="store_true", help="Validate without overwriting backend/models/")
    args = parser.parse_args()

    result = import_weights(args.source, models_dir=args.models_dir, dry_run=args.dry_run)
    print(json.dumps(result, indent=2))
