"""Train Stage 1 (Bengal Gram vs Non-Bengal-Gram) and Stage 2 (Plant Part / Growth Stage) MobileNetV2 models
and export calibrated ONNX weights + metadata for fast CPU / Vercel inference.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import random
from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import onnx
import onnxruntime as ort
import torch
import torch.nn as nn
from PIL import Image, ImageOps
from torch.utils.data import DataLoader, Dataset, WeightedRandomSampler
from torchvision import models, transforms


def confusion_matrix(y_true, y_pred) -> np.ndarray:
    yt = np.asarray(y_true, dtype=int)
    yp = np.asarray(y_pred, dtype=int)
    n_cls = int(max(yt.max(initial=0), yp.max(initial=0))) + 1
    cm = np.zeros((n_cls, n_cls), dtype=int)
    for t, p in zip(yt, yp):
        cm[t, p] += 1
    return cm


def precision_score(y_true, y_pred, pos_label=1, zero_division=0) -> float:
    yt = np.asarray(y_true, dtype=int)
    yp = np.asarray(y_pred, dtype=int)
    tp = int(np.sum((yt == pos_label) & (yp == pos_label)))
    fp = int(np.sum((yt != pos_label) & (yp == pos_label)))
    return float(tp / (tp + fp)) if (tp + fp) > 0 else float(zero_division)


def recall_score(y_true, y_pred, pos_label=1, zero_division=0) -> float:
    yt = np.asarray(y_true, dtype=int)
    yp = np.asarray(y_pred, dtype=int)
    tp = int(np.sum((yt == pos_label) & (yp == pos_label)))
    fn = int(np.sum((yt == pos_label) & (yp != pos_label)))
    return float(tp / (tp + fn)) if (tp + fn) > 0 else float(zero_division)


def f1_score(y_true, y_pred, average="macro", zero_division=0) -> float:
    yt = np.asarray(y_true, dtype=int)
    yp = np.asarray(y_pred, dtype=int)
    classes = sorted(set(yt.tolist()) | set(yp.tolist()))
    f1s = []
    for c in classes:
        p = precision_score(yt, yp, pos_label=c, zero_division=0)
        r = recall_score(yt, yp, pos_label=c, zero_division=0)
        f1s.append((2 * p * r / (p + r)) if (p + r) > 0 else float(zero_division))
    return float(sum(f1s) / max(1, len(f1s)))


def classification_report(y_true, y_pred, target_names=None, output_dict=True, zero_division=0) -> dict:
    yt = np.asarray(y_true, dtype=int)
    yp = np.asarray(y_pred, dtype=int)
    classes = list(range(len(target_names))) if target_names else sorted(set(yt.tolist()) | set(yp.tolist()))
    report: dict[str, Any] = {}
    for c in classes:
        name = target_names[c] if target_names else str(c)
        p = precision_score(yt, yp, pos_label=c, zero_division=zero_division)
        r = recall_score(yt, yp, pos_label=c, zero_division=zero_division)
        f1 = (2 * p * r / (p + r)) if (p + r) > 0 else float(zero_division)
        sup = float(np.sum(yt == c))
        report[name] = {
            "precision": round(p, 4),
            "recall": round(r, 4),
            "f1-score": round(f1, 4),
            "support": sup,
        }
    return report

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
INPUT_SIZE = (224, 224)

STAGE1_CLASSES = ["non_bengalgram", "bengalgram"]
STAGE2_CLASSES = ["emergence", "flowers", "leaves", "pods", "stems", "whole_plant"]


@dataclass(frozen=True)
class SampleRecord:
    path: Path
    sha256: str
    stage1_label: int  # 0=non_bengalgram, 1=bengalgram
    stage2_label: int | None  # 0..5 for bengalgram subclasses
    subcategory: str  # e.g. 'leaves', 'other_crops/alasandi', 'animals'
    is_other_crop: bool


def set_seed(seed: int) -> None:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def collect_deduplicated_records(bg_root: Path, nb_root: Path) -> list[SampleRecord]:
    """Scan Bengal gram and Non-Bengal-gram roots, verify readable images, and deduplicate exact hashes."""
    seen_hashes: set[str] = set()
    records: list[SampleRecord] = []

    if not bg_root.is_dir():
        raise FileNotFoundError(f"Bengal gram dataset directory not found: {bg_root}")
    if not nb_root.is_dir():
        raise FileNotFoundError(f"Non-Bengal-gram dataset directory not found: {nb_root}")

    for sub_idx, sub_name in enumerate(STAGE2_CLASSES):
        sub_dir = bg_root / sub_name
        if not sub_dir.is_dir():
            continue
        for p in sorted(sub_dir.rglob("*")):
            if not p.is_file() or p.suffix.lower() not in IMAGE_EXTS:
                continue
            try:
                with Image.open(p) as im:
                    im.verify()
            except Exception:
                continue
            digest = _sha256_file(p)
            if digest in seen_hashes:
                continue
            seen_hashes.add(digest)
            records.append(
                SampleRecord(
                    path=p,
                    sha256=digest,
                    stage1_label=1,
                    stage2_label=sub_idx,
                    subcategory=sub_name,
                    is_other_crop=False,
                )
            )

    for p in sorted(nb_root.rglob("*")):
        if not p.is_file() or p.suffix.lower() not in IMAGE_EXTS:
            continue
        try:
            with Image.open(p) as im:
                im.verify()
        except Exception:
            continue
        digest = _sha256_file(p)
        if digest in seen_hashes:
            continue
        seen_hashes.add(digest)
        rel = p.relative_to(nb_root).parent.as_posix()
        records.append(
            SampleRecord(
                path=p,
                sha256=digest,
                stage1_label=0,
                stage2_label=None,
                subcategory=rel,
                is_other_crop=("other_crops" in rel.lower()),
            )
        )

    return records


def stratified_three_way_split(
    records: list[SampleRecord],
    strata: list[str],
    seed: int,
    val_ratio: float = 0.15,
    test_ratio: float = 0.15,
) -> tuple[list[SampleRecord], list[SampleRecord], list[SampleRecord]]:
    rng = np.random.default_rng(seed)
    by_stratum: dict[str, list[int]] = defaultdict(list)
    for i, s in enumerate(strata):
        by_stratum[s].append(i)

    train_idx: list[int] = []
    val_idx: list[int] = []
    test_idx: list[int] = []
    for s in sorted(by_stratum.keys()):
        idxs = by_stratum[s][:]
        rng.shuffle(idxs)
        n = len(idxs)
        if n <= 2:
            train_idx.extend(idxs)
            continue
        n_val = max(1, int(round(n * val_ratio)))
        n_test = max(1, int(round(n * test_ratio)))
        if n_val + n_test >= n:
            n_val = 1
            n_test = 1 if n >= 3 else 0
        val_idx.extend(idxs[:n_val])
        test_idx.extend(idxs[n_val : n_val + n_test])
        train_idx.extend(idxs[n_val + n_test :])

    return (
        [records[i] for i in train_idx],
        [records[i] for i in val_idx],
        [records[i] for i in test_idx],
    )


class CropDataset(Dataset):
    def __init__(self, records: list[SampleRecord], labels: list[int], transform: transforms.Compose):
        self.records = records
        self.labels = labels
        self.transform = transform

    def __len__(self) -> int:
        return len(self.records)

    def __getitem__(self, idx: int) -> tuple[torch.Tensor, int]:
        rec = self.records[idx]
        with Image.open(rec.path) as im:
            im = ImageOps.exif_transpose(im).convert("RGB")
            tensor = self.transform(im)
        return tensor, self.labels[idx]


class NormalizedMobileNetV2(nn.Module):
    """Wraps MobileNetV2 with embedded ImageNet mean/std normalization (expects [0, 1] RGB tensor)."""

    def __init__(self, num_classes: int) -> None:
        super().__init__()
        weights = models.MobileNet_V2_Weights.IMAGENET1K_V2
        backbone = models.mobilenet_v2(weights=weights)
        in_features = backbone.classifier[1].in_features
        backbone.classifier = nn.Sequential(
            nn.Dropout(p=0.30),
            nn.Linear(in_features, 160),
            nn.ReLU(inplace=True),
            nn.Dropout(p=0.20),
            nn.Linear(160, num_classes),
        )
        self.backbone = backbone
        self.register_buffer("mean", torch.tensor([0.485, 0.456, 0.406]).view(1, 3, 1, 1))
        self.register_buffer("std", torch.tensor([0.229, 0.224, 0.225]).view(1, 3, 1, 1))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x_norm = (x - self.mean) / self.std
        return self.backbone(x_norm)


def build_transforms() -> tuple[transforms.Compose, transforms.Compose]:
    train_tf = transforms.Compose(
        [
            transforms.RandomResizedCrop(INPUT_SIZE, scale=(0.72, 1.0), ratio=(0.82, 1.22)),
            transforms.RandomHorizontalFlip(p=0.5),
            transforms.RandomVerticalFlip(p=0.15),
            transforms.RandomRotation(degrees=18),
            transforms.ColorJitter(brightness=0.18, contrast=0.18, saturation=0.15, hue=0.03),
            transforms.ToTensor(),
        ]
    )
    eval_tf = transforms.Compose(
        [
            transforms.Resize(INPUT_SIZE, interpolation=transforms.InterpolationMode.BILINEAR),
            transforms.ToTensor(),
        ]
    )
    return train_tf, eval_tf


@torch.no_grad()
def predict_probs(model: nn.Module, loader: DataLoader) -> tuple[np.ndarray, np.ndarray]:
    model.eval()
    all_probs: list[np.ndarray] = []
    all_targets: list[np.ndarray] = []
    for x, y in loader:
        logits = model(x)
        probs = torch.softmax(logits, dim=1).cpu().numpy()
        all_probs.append(probs)
        all_targets.append(y.numpy())
    return np.vstack(all_probs), np.concatenate(all_targets)


def train_two_phase(
    *,
    name: str,
    train_records: list[SampleRecord],
    train_labels: list[int],
    sample_weights: list[float],
    val_records: list[SampleRecord],
    val_labels: list[int],
    num_classes: int,
    class_weights: torch.Tensor,
    epochs_head: int,
    epochs_finetune: int,
    batch_size: int,
    target_metric_fn: Any,
) -> NormalizedMobileNetV2:
    train_tf, eval_tf = build_transforms()
    train_ds = CropDataset(train_records, train_labels, train_tf)
    val_ds = CropDataset(val_records, val_labels, eval_tf)

    sampler = WeightedRandomSampler(
        weights=torch.DoubleTensor(sample_weights),
        num_samples=len(train_records),
        replacement=True,
    )
    train_loader = DataLoader(train_ds, batch_size=batch_size, sampler=sampler, num_workers=0)
    val_loader = DataLoader(val_ds, batch_size=batch_size, shuffle=False, num_workers=0)

    model = NormalizedMobileNetV2(num_classes=num_classes)
    criterion = nn.CrossEntropyLoss(weight=class_weights, label_smoothing=0.04)

    best_score = -1.0
    best_state = {k: v.clone() for k, v in model.state_dict().items()}

    # Phase A: Warmup classifier head with frozen MobileNetV2 backbone
    for p in model.backbone.features.parameters():
        p.requires_grad = False
    opt_head = torch.optim.AdamW(model.backbone.classifier.parameters(), lr=1.2e-3, weight_decay=1e-4)

    for epoch in range(1, epochs_head + 1):
        model.train()
        model.backbone.features.eval()
        loss_sum = 0.0
        for x, y in train_loader:
            opt_head.zero_grad()
            loss = criterion(model(x), y)
            loss.backward()
            opt_head.step()
            loss_sum += float(loss.item()) * len(y)
        val_probs, val_y = predict_probs(model, val_loader)
        score = float(target_metric_fn(val_y, val_probs))
        print(f"[{name}] Head Ep {epoch}/{epochs_head} | loss={loss_sum/len(train_ds):.4f} | val_score={score:.4f}")
        if score > best_score:
            best_score = score
            best_state = {k: v.clone() for k, v in model.state_dict().items()}

    # Phase B: Fine-tune top inverted residual blocks (features[13:]) with low LR
    for idx, block in enumerate(model.backbone.features):
        req = idx >= 13
        for p in block.parameters():
            p.requires_grad = req

    opt_ft = torch.optim.AdamW(
        [
            {"params": [p for p in model.backbone.features[13:].parameters() if p.requires_grad], "lr": 1.2e-4},
            {"params": model.backbone.classifier.parameters(), "lr": 3.0e-4},
        ],
        weight_decay=1e-4,
    )
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(opt_ft, T_max=max(1, epochs_finetune))

    for epoch in range(1, epochs_finetune + 1):
        model.train()
        # Keep frozen lower BN statistics untouched
        for idx, block in enumerate(model.backbone.features):
            if idx < 13:
                block.eval()
        loss_sum = 0.0
        for x, y in train_loader:
            opt_ft.zero_grad()
            loss = criterion(model(x), y)
            loss.backward()
            opt_ft.step()
            loss_sum += float(loss.item()) * len(y)
        scheduler.step()

        val_probs, val_y = predict_probs(model, val_loader)
        score = float(target_metric_fn(val_y, val_probs))
        print(f"[{name}] FT   Ep {epoch}/{epochs_finetune} | loss={loss_sum/len(train_ds):.4f} | val_score={score:.4f}")
        if score > best_score:
            best_score = score
            best_state = {k: v.clone() for k, v in model.state_dict().items()}

    model.load_state_dict(best_state)
    return model


def calibrate_stage1_threshold(
    val_y: np.ndarray,
    val_probs: np.ndarray,
    val_records: list[SampleRecord],
) -> tuple[float, dict[str, Any]]:
    """Select threshold keeping non-Bengal-gram & other_crops false positives low while preserving recall."""
    bg_probs = val_probs[:, 1]
    other_mask = np.array([r.is_other_crop for r in val_records], dtype=bool)
    non_bg_mask = val_y == 0
    bg_mask = val_y == 1

    best_thresh = 0.58
    best_obj = -1.0
    best_stats: dict[str, Any] = {}

    for t in np.linspace(0.45, 0.80, 15):
        preds = (bg_probs >= t).astype(int)
        macro_f1 = float(f1_score(val_y, preds, average="macro", zero_division=0))
        prec_bg = float(precision_score(val_y, preds, pos_label=1, zero_division=0))
        rec_bg = float(recall_score(val_y, preds, pos_label=1, zero_division=0))
        fpr_all = float(np.mean(preds[non_bg_mask] == 1)) if np.any(non_bg_mask) else 0.0
        fpr_crops = float(np.mean(preds[other_mask] == 1)) if np.any(other_mask) else 0.0
        # Penalize other_crops false positives strongly to ensure strict crop rejection
        obj = macro_f1 + 0.35 * prec_bg - 0.80 * fpr_crops - 0.30 * fpr_all
        if rec_bg >= 0.78 and obj > best_obj:
            best_obj = obj
            best_thresh = round(float(t), 4)
            best_stats = {
                "threshold": best_thresh,
                "val_macro_f1": round(macro_f1, 4),
                "val_bg_precision": round(prec_bg, 4),
                "val_bg_recall": round(rec_bg, 4),
                "val_fpr_non_bengalgram": round(fpr_all, 4),
                "val_fpr_other_crops": round(fpr_crops, 4),
            }

    if not best_stats:
        preds = (bg_probs >= best_thresh).astype(int)
        best_stats = {
            "threshold": best_thresh,
            "val_macro_f1": round(float(f1_score(val_y, preds, average="macro", zero_division=0)), 4),
            "val_bg_precision": round(float(precision_score(val_y, preds, pos_label=1, zero_division=0)), 4),
            "val_bg_recall": round(float(recall_score(val_y, preds, pos_label=1, zero_division=0)), 4),
            "val_fpr_non_bengalgram": round(float(np.mean(preds[non_bg_mask] == 1)), 4),
            "val_fpr_other_crops": round(float(np.mean(preds[other_mask] == 1)) if np.any(other_mask) else 0.0, 4),
        }
    return best_thresh, best_stats


def export_and_verify_onnx(model: nn.Module, out_path: Path, num_classes: int) -> None:
    model.eval()
    dummy = torch.rand(1, 3, INPUT_SIZE[0], INPUT_SIZE[1], dtype=torch.float32)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    torch.onnx.export(
        model,
        dummy,
        str(out_path),
        export_params=True,
        opset_version=17,
        do_constant_folding=True,
        input_names=["input"],
        output_names=["logits"],
        dynamic_axes={"input": {0: "batch_size"}, "logits": {0: "batch_size"}},
        dynamo=False,
    )
    onnx_model = onnx.load(str(out_path))
    onnx.checker.check_model(onnx_model)

    sess = ort.InferenceSession(str(out_path), providers=["CPUExecutionProvider"])
    with torch.no_grad():
        pt_logits = model(dummy).numpy()
    ort_logits = sess.run(["logits"], {"input": dummy.numpy()})[0]
    assert ort_logits.shape == (1, num_classes)
    max_diff = float(np.max(np.abs(pt_logits - ort_logits)))
    assert max_diff < 1e-3, f"ONNX numerical mismatch: {max_diff}"
    size_mb = round(out_path.stat().st_size / (1024 * 1024), 2)
    print(f"Exported {out_path.name} ({size_mb} MB) | max_diff={max_diff:.6f}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--bengalgram-root", type=Path, default=Path(r"C:\Users\Lenovo\Downloads\bengalgram\bengalgram"))
    parser.add_argument("--non-bengalgram-root", type=Path, default=Path(r"C:\Users\Lenovo\Downloads\non_bengalgram (2)\non_bengalgram"))
    parser.add_argument("--output-dir", type=Path, default=Path(__file__).resolve().parent.parent / "models")
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    set_seed(args.seed)
    records = collect_deduplicated_records(args.bengalgram_root, args.non_bengalgram_root)
    print(f"Collected {len(records)} unique verified images.")

    # Stage 1 split stratified by granular subcategory so every other_crops folder is balanced
    s1_strata = [f"{r.stage1_label}:{r.subcategory}" for r in records]
    s1_train, s1_val, s1_test = stratified_three_way_split(records, s1_strata, seed=args.seed)

    # Up-weight other_crops within non_bengalgram + balance stage1 binary classes
    s1_train_y = [r.stage1_label for r in s1_train]
    n_bg = sum(1 for y in s1_train_y if y == 1)
    n_nb = sum(1 for y in s1_train_y if y == 0)
    s1_sample_weights = []
    for r in s1_train:
        if r.stage1_label == 1:
            s1_sample_weights.append(1.0 / max(1, n_bg))
        else:
            crop_boost = 2.4 if r.is_other_crop else 0.75
            s1_sample_weights.append(crop_boost / max(1, n_nb))

    s1_model = train_two_phase(
        name="Stage1-MobileNetV2",
        train_records=s1_train,
        train_labels=s1_train_y,
        sample_weights=s1_sample_weights,
        val_records=s1_val,
        val_labels=[r.stage1_label for r in s1_val],
        num_classes=2,
        class_weights=torch.tensor([1.1, 1.0], dtype=torch.float32),
        epochs_head=3,
        epochs_finetune=6,
        batch_size=32,
        target_metric_fn=lambda y, p: f1_score(y, (p[:, 1] >= 0.58).astype(int), average="macro", zero_division=0),
    )

    _, eval_tf = build_transforms()
    s1_val_loader = DataLoader(CropDataset(s1_val, [r.stage1_label for r in s1_val], eval_tf), batch_size=32, shuffle=False)
    s1_val_probs, s1_val_y = predict_probs(s1_model, s1_val_loader)
    s1_threshold, s1_val_stats = calibrate_stage1_threshold(s1_val_y, s1_val_probs, s1_val)

    s1_test_loader = DataLoader(CropDataset(s1_test, [r.stage1_label for r in s1_test], eval_tf), batch_size=32, shuffle=False)
    s1_test_probs, s1_test_y = predict_probs(s1_model, s1_test_loader)
    s1_test_preds = (s1_test_probs[:, 1] >= s1_threshold).astype(int)

    subcat_metrics: dict[str, dict[str, Any]] = {}
    for subcat in sorted({r.subcategory for r in s1_test if r.stage1_label == 0}):
        mask = np.array([r.subcategory == subcat and r.stage1_label == 0 for r in s1_test])
        fp = int(np.sum(s1_test_preds[mask] == 1))
        tot = int(np.sum(mask))
        subcat_metrics[subcat] = {"count": tot, "false_positives": fp, "rejection_accuracy": round(1.0 - fp / max(1, tot), 4)}

    s1_eval = {
        "threshold": s1_threshold,
        "validation_calibration": s1_val_stats,
        "test_accuracy": round(float(np.mean(s1_test_preds == s1_test_y)), 4),
        "test_macro_f1": round(float(f1_score(s1_test_y, s1_test_preds, average="macro", zero_division=0)), 4),
        "test_bg_precision": round(float(precision_score(s1_test_y, s1_test_preds, pos_label=1, zero_division=0)), 4),
        "test_bg_recall": round(float(recall_score(s1_test_y, s1_test_preds, pos_label=1, zero_division=0)), 4),
        "test_confusion_matrix": confusion_matrix(s1_test_y, s1_test_preds).tolist(),
        "non_bengalgram_subcategory_rejection": subcat_metrics,
    }
    print("Stage 1 Test Metrics:", json.dumps(s1_eval, indent=2))

    # Stage 2: Bengal gram plant-part / growth-stage 6-class classifier
    bg_records = [r for r in records if r.stage1_label == 1 and r.stage2_label is not None]
    s2_strata = [STAGE2_CLASSES[int(r.stage2_label)] for r in bg_records]
    s2_train, s2_val, s2_test = stratified_three_way_split(bg_records, s2_strata, seed=args.seed)

    s2_train_y = [int(r.stage2_label) for r in s2_train]
    s2_counts = Counter(s2_train_y)
    s2_sample_weights = [1.0 / (s2_counts[y] ** 0.75) for y in s2_train_y]
    s2_class_weights = torch.tensor([1.0 / max(1.0, (s2_counts[c] ** 0.4)) for c in range(len(STAGE2_CLASSES))], dtype=torch.float32)
    s2_class_weights = s2_class_weights / s2_class_weights.mean()

    s2_model = train_two_phase(
        name="Stage2-MobileNetV2",
        train_records=s2_train,
        train_labels=s2_train_y,
        sample_weights=s2_sample_weights,
        val_records=s2_val,
        val_labels=[int(r.stage2_label) for r in s2_val],
        num_classes=len(STAGE2_CLASSES),
        class_weights=s2_class_weights,
        epochs_head=3,
        epochs_finetune=8,
        batch_size=24,
        target_metric_fn=lambda y, p: f1_score(y, np.argmax(p, axis=1), average="macro", zero_division=0),
    )

    s2_test_loader = DataLoader(CropDataset(s2_test, [int(r.stage2_label) for r in s2_test], eval_tf), batch_size=24, shuffle=False)
    s2_test_probs, s2_test_y = predict_probs(s2_model, s2_test_loader)
    s2_test_preds = np.argmax(s2_test_probs, axis=1)

    s2_eval = {
        "test_accuracy": round(float(np.mean(s2_test_preds == s2_test_y)), 4),
        "test_macro_f1": round(float(f1_score(s2_test_y, s2_test_preds, average="macro", zero_division=0)), 4),
        "test_confusion_matrix": confusion_matrix(s2_test_y, s2_test_preds).tolist(),
        "classification_report": classification_report(
            s2_test_y, s2_test_preds, target_names=STAGE2_CLASSES, output_dict=True, zero_division=0
        ),
    }
    print("Stage 2 Test Metrics:", json.dumps({k: v for k, v in s2_eval.items() if k != "classification_report"}, indent=2))

    out_dir = args.output_dir
    out_dir.mkdir(parents=True, exist_ok=True)
    s1_path = out_dir / "stage1_bengalgram_classifier.onnx"
    s2_path = out_dir / "stage2_bengalgram_subclass_classifier.onnx"
    export_and_verify_onnx(s1_model, s1_path, num_classes=2)
    export_and_verify_onnx(s2_model, s2_path, num_classes=len(STAGE2_CLASSES))

    trained_at = datetime.now(timezone.utc).isoformat()
    common_preproc = {
        "image_size": list(INPUT_SIZE),
        "color_mode": "RGB",
        "exif_transpose": True,
        "normalization_embedded_in_onnx": True,
        "input_scale": "[0.0, 1.0] float32 CHW",
        "imagenet_mean": [0.485, 0.456, 0.406],
        "imagenet_std": [0.229, 0.224, 0.225],
    }

    (out_dir / "stage1_metadata.json").write_text(
        json.dumps(
            {
                "model_name": "stage1_bengalgram_classifier",
                "backbone": "MobileNetV2",
                "classes": STAGE1_CLASSES,
                "class_mapping": {str(i): c for i, c in enumerate(STAGE1_CLASSES)},
                "decision_threshold": s1_threshold,
                "preprocessing": common_preproc,
                "dataset_counts": {
                    "total_unique": len(records),
                    "train": len(s1_train),
                    "val": len(s1_val),
                    "test": len(s1_test),
                },
                "evaluation": s1_eval,
                "trained_at": trained_at,
            },
            indent=2,
        ),
        encoding="utf-8",
    )

    (out_dir / "stage2_metadata.json").write_text(
        json.dumps(
            {
                "model_name": "stage2_bengalgram_subclass_classifier",
                "backbone": "MobileNetV2",
                "classes": STAGE2_CLASSES,
                "class_mapping": {str(i): c for i, c in enumerate(STAGE2_CLASSES)},
                "preprocessing": common_preproc,
                "dataset_counts": {
                    "total_unique_bengalgram": len(bg_records),
                    "train": len(s2_train),
                    "val": len(s2_val),
                    "test": len(s2_test),
                },
                "evaluation": s2_eval,
                "trained_at": trained_at,
            },
            indent=2,
        ),
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
