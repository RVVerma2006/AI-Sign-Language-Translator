"""Train, evaluate, and export the ISL A-Z static sign TensorFlow/Keras MLP model."""

import argparse
import ctypes
from ctypes import wintypes
import json
import os
from pathlib import Path
import platform
import shutil
import time
from typing import Any, Dict, List, Tuple

os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import tensorflow as tf

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_NPZ_PATH = PROJECT_ROOT / "dataset" / "processed" / "isl_alphabet_splits.npz"
DEFAULT_PREPROC_SUMMARY = PROJECT_ROOT / "dataset" / "processed" / "preprocessing_summary.json"
DEFAULT_MODELS_DIR = PROJECT_ROOT / "backend" / "models"
DEFAULT_REPORTS_DIR = PROJECT_ROOT / "reports"

MODEL_VERSION = "1.0.0"
RANDOM_SEED = 42


class _MEMORYSTATUSEX(ctypes.Structure):
    _fields_ = [
        ("dwLength", wintypes.DWORD),
        ("dwMemoryLoad", wintypes.DWORD),
        ("ullTotalPhys", ctypes.c_ulonglong),
        ("ullAvailPhys", ctypes.c_ulonglong),
        ("ullTotalPageFile", ctypes.c_ulonglong),
        ("ullAvailPageFile", ctypes.c_ulonglong),
        ("ullTotalVirtual", ctypes.c_ulonglong),
        ("ullAvailVirtual", ctypes.c_ulonglong),
        ("sullAvailExtendedVirtual", ctypes.c_ulonglong),
    ]


def inspect_resources(target_dir: Path) -> Dict[str, Any]:
    """Inspect available CPU, GPU, RAM, and disk space before training."""
    gpus = tf.config.list_physical_devices("GPU")
    cpus = tf.config.list_physical_devices("CPU")
    disk = shutil.disk_usage(target_dir)

    total_ram_gb = None
    free_ram_gb = None
    if os.name == "nt":
        stat = _MEMORYSTATUSEX()
        stat.dwLength = ctypes.sizeof(_MEMORYSTATUSEX)
        if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(stat)):
            total_ram_gb = round(stat.ullTotalPhys / (1024 ** 3), 2)
            free_ram_gb = round(stat.ullAvailPhys / (1024 ** 3), 2)

    info = {
        "os": platform.platform(),
        "cpu_count": os.cpu_count(),
        "tf_version": tf.__version__,
        "tf_cpus": len(cpus),
        "tf_gpus": len(gpus),
        "execution_device": "GPU" if gpus else "CPU",
        "total_ram_gb": total_ram_gb,
        "free_ram_gb": free_ram_gb,
        "disk_free_gb": round(disk.free / (1024 ** 3), 2),
    }
    print("Hardware check:", json.dumps(info))
    if info["disk_free_gb"] < 1.0:
        raise RuntimeError("Insufficient disk space (< 1 GB free) to save model and reports.")
    return info


def build_isl_mlp(input_dim: int = 128, num_classes: int = 26, learning_rate: float = 0.001) -> tf.keras.Model:
    """Build the specified MLP architecture for static ISL A-Z recognition."""
    model = tf.keras.Sequential(
        [
            tf.keras.layers.Input(shape=(input_dim,), name="landmark_features"),
            tf.keras.layers.Dense(256, activation="relu"),
            tf.keras.layers.BatchNormalization(),
            tf.keras.layers.Dropout(0.3),
            tf.keras.layers.Dense(128, activation="relu"),
            tf.keras.layers.BatchNormalization(),
            tf.keras.layers.Dropout(0.3),
            tf.keras.layers.Dense(64, activation="relu"),
            tf.keras.layers.Dropout(0.2),
            tf.keras.layers.Dense(num_classes, activation="softmax", name="class_probabilities"),
        ],
        name="isl_alphabet_mlp",
    )

    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=learning_rate),
        loss=tf.keras.losses.SparseCategoricalCrossentropy(),
        metrics=["accuracy"],
    )
    return model


def compute_classification_metrics(
    y_true: np.ndarray,
    y_pred: np.ndarray,
    class_labels: List[str],
) -> Dict[str, Any]:
    """Compute confusion matrix, per-class precision/recall/F1, and macro/weighted averages."""
    num_classes = len(class_labels)
    cm = np.zeros((num_classes, num_classes), dtype=np.int64)
    for t, p in zip(y_true, y_pred):
        cm[int(t), int(p)] += 1

    per_class = []
    supports = cm.sum(axis=1)
    precisions = []
    recalls = []
    f1s = []

    for idx, label in enumerate(class_labels):
        tp = int(cm[idx, idx])
        fp = int(cm[:, idx].sum() - tp)
        fn = int(cm[idx, :].sum() - tp)
        support = int(supports[idx])

        precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0

        precisions.append(precision)
        recalls.append(recall)
        f1s.append(f1)
        per_class.append(
            {
                "label": label,
                "precision": round(precision, 4),
                "recall": round(recall, 4),
                "f1_score": round(f1, 4),
                "support": support,
            }
        )

    total_support = int(supports.sum())
    weights = supports / total_support if total_support > 0 else np.zeros_like(supports, dtype=np.float64)

    confused_pairs = []
    for i in range(num_classes):
        for j in range(num_classes):
            if i != j and cm[i, j] > 0:
                confused_pairs.append(
                    {
                        "true_label": class_labels[i],
                        "predicted_label": class_labels[j],
                        "count": int(cm[i, j]),
                    }
                )
    confused_pairs.sort(key=lambda item: item["count"], reverse=True)

    return {
        "accuracy": round(float(np.mean(y_true == y_pred)), 4),
        "macro_precision": round(float(np.mean(precisions)), 4),
        "macro_recall": round(float(np.mean(recalls)), 4),
        "macro_f1": round(float(np.mean(f1s)), 4),
        "weighted_precision": round(float(np.sum(np.asarray(precisions) * weights)), 4),
        "weighted_recall": round(float(np.sum(np.asarray(recalls) * weights)), 4),
        "weighted_f1": round(float(np.sum(np.asarray(f1s) * weights)), 4),
        "per_class": per_class,
        "confusion_matrix": cm.tolist(),
        "top_confused_pairs": confused_pairs[:15],
    }


def evaluate_confidence_thresholds(
    probs_val: np.ndarray,
    y_val: np.ndarray,
    thresholds: Tuple[float, ...] = (0.70, 0.75, 0.80, 0.85, 0.90, 0.95),
) -> List[Dict[str, float]]:
    """Evaluate confidence thresholds strictly on validation data (never test data)."""
    max_probs = np.max(probs_val, axis=1)
    preds = np.argmax(probs_val, axis=1)
    rows = []
    for thr in thresholds:
        accepted = max_probs >= thr
        coverage = float(np.mean(accepted))
        accepted_acc = float(np.mean(preds[accepted] == y_val[accepted])) if np.any(accepted) else 0.0
        rows.append(
            {
                "threshold": thr,
                "validation_coverage": round(coverage, 4),
                "accepted_validation_accuracy": round(accepted_acc, 4),
            }
        )
    return rows


def save_training_plots(history: Dict[str, List[float]], cm: np.ndarray, class_labels: List[str], reports_dir: Path) -> None:
    """Save accuracy, loss, and confusion matrix plots to reports/."""
    reports_dir.mkdir(parents=True, exist_ok=True)
    epochs = range(1, len(history["accuracy"]) + 1)

    # Accuracy graph
    plt.figure(figsize=(8, 5))
    plt.plot(epochs, history["accuracy"], label="Training Accuracy")
    plt.plot(epochs, history["val_accuracy"], label="Validation Accuracy")
    plt.title("ISL Alphabet MLP — Training & Validation Accuracy")
    plt.xlabel("Epoch")
    plt.ylabel("Accuracy")
    plt.legend()
    plt.grid(alpha=0.3)
    plt.tight_layout()
    plt.savefig(reports_dir / "accuracy_curve.png", dpi=150)
    plt.close()

    # Loss graph
    plt.figure(figsize=(8, 5))
    plt.plot(epochs, history["loss"], label="Training Loss")
    plt.plot(epochs, history["val_loss"], label="Validation Loss")
    plt.title("ISL Alphabet MLP — Training & Validation Loss")
    plt.xlabel("Epoch")
    plt.ylabel("Sparse Categorical Crossentropy")
    plt.legend()
    plt.grid(alpha=0.3)
    plt.tight_layout()
    plt.savefig(reports_dir / "loss_curve.png", dpi=150)
    plt.close()

    # Confusion matrix heatmap
    fig, ax = plt.subplots(figsize=(11, 9))
    im = ax.imshow(cm, interpolation="nearest", cmap=plt.cm.Blues)
    fig.colorbar(im, ax=ax)
    ax.set(
        xticks=np.arange(len(class_labels)),
        yticks=np.arange(len(class_labels)),
        xticklabels=class_labels,
        yticklabels=class_labels,
        title="ISL Alphabet Test Confusion Matrix",
        ylabel="True Label",
        xlabel="Predicted Label",
    )
    thresh = cm.max() / 2.0 if cm.max() > 0 else 0.5
    for i in range(cm.shape[0]):
        for j in range(cm.shape[1]):
            val = int(cm[i, j])
            if val > 0:
                ax.text(
                    j,
                    i,
                    str(val),
                    ha="center",
                    va="center",
                    fontsize=7,
                    color="white" if val > thresh else "black",
                )
    plt.tight_layout()
    plt.savefig(reports_dir / "confusion_matrix.png", dpi=150)
    plt.close()


def format_classification_report(metrics: Dict[str, Any]) -> str:
    """Format a readable per-class precision/recall/F1 table."""
    lines = [
        f"{'Class':>6}  {'Precision':>9}  {'Recall':>9}  {'F1-Score':>9}  {'Support':>8}",
        "-" * 49,
    ]
    for row in metrics["per_class"]:
        lines.append(
            f"{row['label']:>6}  {row['precision']:>9.4f}  {row['recall']:>9.4f}  {row['f1_score']:>9.4f}  {row['support']:>8d}"
        )
    lines.extend(
        [
            "-" * 49,
            f"{'Macro':>6}  {metrics['macro_precision']:>9.4f}  {metrics['macro_recall']:>9.4f}  {metrics['macro_f1']:>9.4f}  {sum(r['support'] for r in metrics['per_class']):>8d}",
            f"{'Wtd':>6}  {metrics['weighted_precision']:>9.4f}  {metrics['weighted_recall']:>9.4f}  {metrics['weighted_f1']:>9.4f}  {sum(r['support'] for r in metrics['per_class']):>8d}",
            f"\nTest Accuracy: {metrics['accuracy']:.4f}",
        ]
    )
    return "\n".join(lines)


def train_and_evaluate(
    npz_path: Path = DEFAULT_NPZ_PATH,
    models_dir: Path = DEFAULT_MODELS_DIR,
    reports_dir: Path = DEFAULT_REPORTS_DIR,
    max_epochs: int = 100,
    batch_size: int = 64,
    confidence_threshold: float = 0.85,
) -> Dict[str, Any]:
    """Run training, validation threshold analysis, untouched test evaluation, and artifact export."""
    tf.keras.utils.set_random_seed(RANDOM_SEED)
    models_dir.mkdir(parents=True, exist_ok=True)
    reports_dir.mkdir(parents=True, exist_ok=True)

    hw_info = inspect_resources(models_dir)

    if not npz_path.exists():
        raise FileNotFoundError(f"Preprocessed dataset not found: {npz_path}")

    with np.load(npz_path, allow_pickle=False) as data:
        X_train = data["X_train"].astype(np.float32)
        y_train = data["y_train"].astype(np.int32)
        X_val = data["X_val"].astype(np.float32)
        y_val = data["y_val"].astype(np.int32)
        X_test = data["X_test"].astype(np.float32)
        y_test = data["y_test"].astype(np.int32)
        class_labels = [str(lbl) for lbl in data["class_labels"].tolist()]

    model = build_isl_mlp(input_dim=X_train.shape[1], num_classes=len(class_labels), learning_rate=0.001)
    model_path = models_dir / "isl_alphabet_model.keras"

    callbacks = [
        tf.keras.callbacks.EarlyStopping(
            monitor="val_loss",
            patience=10,
            restore_best_weights=True,
            verbose=1,
        ),
        tf.keras.callbacks.ReduceLROnPlateau(
            monitor="val_loss",
            factor=0.5,
            patience=4,
            min_lr=1e-6,
            verbose=1,
        ),
        tf.keras.callbacks.ModelCheckpoint(
            filepath=str(model_path),
            monitor="val_loss",
            save_best_only=True,
            verbose=0,
        ),
    ]

    t0 = time.perf_counter()
    hist_obj = model.fit(
        X_train,
        y_train,
        validation_data=(X_val, y_val),
        epochs=max_epochs,
        batch_size=batch_size,
        callbacks=callbacks,
        verbose=2,
    )
    train_seconds = round(time.perf_counter() - t0, 2)

    # Save best restored weights directly to isl_alphabet_model.keras
    model.save(model_path)

    train_loss, train_acc = model.evaluate(X_train, y_train, batch_size=256, verbose=0)
    val_loss, val_acc = model.evaluate(X_val, y_val, batch_size=256, verbose=0)
    test_loss, test_acc = model.evaluate(X_test, y_test, batch_size=256, verbose=0)

    probs_val = model.predict(X_val, batch_size=256, verbose=0)
    threshold_sweep = evaluate_confidence_thresholds(probs_val, y_val)

    probs_test = model.predict(X_test, batch_size=256, verbose=0)
    preds_test = np.argmax(probs_test, axis=1)
    test_metrics = compute_classification_metrics(y_test, preds_test, class_labels)

    cm = np.asarray(test_metrics["confusion_matrix"], dtype=np.int64)
    save_training_plots(hist_obj.history, cm, class_labels, reports_dir)

    report_text = format_classification_report(test_metrics)
    (reports_dir / "isl_alphabet_classification_report.txt").write_text(report_text, encoding="utf-8")

    eval_summary = {
        "model_version": MODEL_VERSION,
        "training_seconds": train_seconds,
        "epochs_completed": len(hist_obj.history["loss"]),
        "hardware": hw_info,
        "split_counts": {
            "train": int(len(y_train)),
            "val": int(len(y_val)),
            "test": int(len(y_test)),
        },
        "metrics": {
            "train_loss": round(float(train_loss), 4),
            "train_accuracy": round(float(train_acc), 4),
            "val_loss": round(float(val_loss), 4),
            "val_accuracy": round(float(val_acc), 4),
            "test_loss": round(float(test_loss), 4),
            "test_accuracy": round(float(test_acc), 4),
            "macro_precision": test_metrics["macro_precision"],
            "macro_recall": test_metrics["macro_recall"],
            "macro_f1": test_metrics["macro_f1"],
            "weighted_precision": test_metrics["weighted_precision"],
            "weighted_recall": test_metrics["weighted_recall"],
            "weighted_f1": test_metrics["weighted_f1"],
        },
        "validation_threshold_sweep": threshold_sweep,
        "selected_confidence_threshold": confidence_threshold,
        "top_confused_pairs": test_metrics["top_confused_pairs"],
        "per_class": test_metrics["per_class"],
    }
    (reports_dir / "isl_alphabet_evaluation.json").write_text(
        json.dumps(eval_summary, indent=2),
        encoding="utf-8",
    )

    # Save class_labels.json & model_metadata.json alongside isl_alphabet_model.keras
    (models_dir / "class_labels.json").write_text(json.dumps(class_labels, indent=2), encoding="utf-8")

    feature_ordering = (
        [f"left_hand_{axis}_{i}" for i in range(21) for axis in ("x", "y", "z")]
        + [f"right_hand_{axis}_{i}" for i in range(21) for axis in ("x", "y", "z")]
        + ["left_hand_present", "right_hand_present"]
    )
    metadata = {
        "model_name": "isl_alphabet_mlp",
        "model_version": MODEL_VERSION,
        "model_file": "isl_alphabet_model.keras",
        "labels_file": "class_labels.json",
        "input_shape": [128],
        "num_classes": len(class_labels),
        "feature_ordering": feature_ordering,
        "normalization_method": "shared_two_hand_wrist_span",
        "handedness_convention": "selfie_mirrored_mediapipe_left_right",
        "dataset_source": "eraakash/indian-sign-language-hand-landmarks-dataset",
        "dataset_license": "CC BY-SA 4.0",
        "confidence_threshold": confidence_threshold,
        "architecture_summary": [
            "Input(128)",
            "Dense(256, relu) + BatchNorm + Dropout(0.3)",
            "Dense(128, relu) + BatchNorm + Dropout(0.3)",
            "Dense(64, relu) + Dropout(0.2)",
            "Dense(26, softmax)",
        ],
        "parameter_count": int(model.count_params()),
        "evaluation_metrics": eval_summary["metrics"],
        "limitations": [
            "Trained on stratified splits from a dataset without signer IDs; cross-signer generalization requires real webcam validation.",
            "Static A-Z letters only (no digits 0-9, words, or continuous sentences).",
        ],
    }
    (models_dir / "model_metadata.json").write_text(json.dumps(metadata, indent=2), encoding="utf-8")

    print("\nTraining & evaluation complete:")
    print(json.dumps(eval_summary["metrics"], indent=2))
    print("Top confused pairs:", test_metrics["top_confused_pairs"][:5])
    return eval_summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train ISL A-Z static sign MLP model.")
    parser.add_argument("--npz", type=Path, default=DEFAULT_NPZ_PATH)
    parser.add_argument("--models-dir", type=Path, default=DEFAULT_MODELS_DIR)
    parser.add_argument("--reports-dir", type=Path, default=DEFAULT_REPORTS_DIR)
    parser.add_argument("--epochs", type=int, default=100)
    parser.add_argument("--batch-size", type=int, default=64)
    parser.add_argument("--threshold", type=float, default=0.85)
    args = parser.parse_args()

    train_and_evaluate(
        npz_path=args.npz,
        models_dir=args.models_dir,
        reports_dir=args.reports_dir,
        max_epochs=args.epochs,
        batch_size=args.batch_size,
        confidence_threshold=args.threshold,
    )
