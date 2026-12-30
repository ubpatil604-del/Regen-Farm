"""Train Stage 2 (Bengal Gram Plant Part / Growth Stage Classifier) MobileNetV2 model
and export calibrated ONNX weights + metadata for fast CPU inference.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import random
from collections import Counter
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import onnx
import onnxruntime as ort
import torch
import torch.nn as nn
from PIL import Image, ImageOps
from torch.utils.data import DataLoader, Dataset, WeightedRandomSampler
from torchvision import models, transforms

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
INPUT_SIZE = (224, 224)


@dataclass(frozen=True)
class PartSample:
    path: Path
    sha256: str
    label_idx: int
    class_name: str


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


def collect_part_samples(class_dirs: list[str]) -> tuple[list[str], list[PartSample]]:
    folder_pairs: list[tuple[str, Path]] = []
    for spec in class_dirs:
        if "=" not in spec:
            raise ValueError(f"--class-dir must be 'ClassName=Path', got: {spec}")
        raw_cls, raw_dir = spec.split("=", 1)
        p = Path(raw_dir.strip())
        if not p.is_dir():
            raise FileNotFoundError(f"Class directory not found: {p}")
        folder_pairs.append((raw_cls.strip().lower(), p))

    if len(folder_pairs) < 2:
        raise ValueError("Provide at least 2 --class-dir mappings.")

    classes: list[str] = []
    seen_hashes: set[str] = set()
    samples: list[PartSample] = []

    for cls_name, subdir in folder_pairs:
        if cls_name not in classes:
            classes.append(cls_name)
        idx = classes.index(cls_name)
        for p in sorted(subdir.rglob("*")):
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
            samples.append(PartSample(path=p, sha256=digest, label_idx=idx, class_name=cls_name))

    return classes, samples


class PartDataset(Dataset):
    def __init__(self, records: list[PartSample], tf: transforms.Compose) -> None:
        self.records = records
        self.tf = tf

    def __len__(self) -> int:
        return len(self.records)

    def __getitem__(self, idx: int) -> tuple[torch.Tensor, int]:
        rec = self.records[idx]
        with Image.open(rec.path) as im:
            im = ImageOps.exif_transpose(im).convert("RGB")
            x = self.tf(im)
        return x, rec.label_idx


class NormalizedMobileNetV2(nn.Module):
    def __init__(self, num_classes: int) -> None:
        super().__init__()
        weights = models.MobileNet_V2_Weights.IMAGENET1K_V1
        self.backbone = models.mobilenet_v2(weights=weights)
        in_features = self.backbone.classifier[1].in_features
        self.backbone.classifier = nn.Sequential(
            nn.Dropout(p=0.25),
            nn.Linear(in_features, num_classes),
        )
        self.register_buffer("mean", torch.tensor([0.485, 0.456, 0.406]).view(1, 3, 1, 1))
        self.register_buffer("std", torch.tensor([0.229, 0.224, 0.225]).view(1, 3, 1, 1))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x_norm = (x - self.mean) / self.std
        return self.backbone(x_norm)


def _stratified_split(labels: np.ndarray, seed: int) -> tuple[list[int], list[int], list[int]]:
    rng = np.random.default_rng(seed)
    train_idx, val_idx, test_idx = [], [], []
    for cls_id in sorted(set(int(x) for x in labels)):
        cls_indices = np.where(labels == cls_id)[0].copy()
        rng.shuffle(cls_indices)
        n = len(cls_indices)
        n_val = max(1, int(round(n * 0.15)))
        n_test = max(1, int(round(n * 0.15)))
        if n_val + n_test >= n:
            n_val = 1
            n_test = 1 if n >= 3 else 0
        val_idx.extend(cls_indices[:n_val].tolist())
        test_idx.extend(cls_indices[n_val : n_val + n_test].tolist())
        train_idx.extend(cls_indices[n_val + n_test :].tolist())
    return train_idx, val_idx, test_idx


def _compute_metrics(y_true: list[int], y_pred: list[int], num_classes: int) -> tuple[float, list[list[int]], dict[str, dict[str, float]]]:
    cm = [[0] * num_classes for _ in range(num_classes)]
    for t, p in zip(y_true, y_pred):
        cm[t][p] += 1
    f1s: list[float] = []
    report: dict[str, dict[str, float]] = {}
    for c in range(num_classes):
        tp = cm[c][c]
        fp = sum(cm[r][c] for r in range(num_classes) if r != c)
        fn = sum(cm[c][k] for k in range(num_classes) if k != c)
        prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        rec = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = (2 * prec * rec / (prec + rec)) if (prec + rec) > 0 else 0.0
        f1s.append(f1)
        report[str(c)] = {
            "precision": round(prec, 4),
            "recall": round(rec, 4),
            "f1-score": round(f1, 4),
            "support": float(sum(cm[c])),
        }
    return float(sum(f1s) / max(1, len(f1s))), cm, report


def main() -> None:
    parser = argparse.ArgumentParser(description="Train Stage-2 Bengal Gram Plant-Part ONNX classifier.")
    parser.add_argument("--class-dir", action="append", required=True, help="Mapping 'part_name=Path'")
    parser.add_argument("--output-dir", type=Path, default=Path(__file__).resolve().parent.parent / "models")
    parser.add_argument("--epochs", type=int, default=8)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    set_seed(args.seed)
    classes, samples = collect_part_samples(args.class_dir)
    print(f"Collected {len(samples)} unique images across {len(classes)} plant-part classes: {classes}")

    labels = np.array([s.label_idx for s in samples])
    train_idx, val_idx, test_idx = _stratified_split(labels, args.seed)
    train_recs = [samples[i] for i in train_idx]
    val_recs = [samples[i] for i in val_idx]
    test_recs = [samples[i] for i in test_idx]

    train_tf = transforms.Compose(
        [
            transforms.RandomResizedCrop(INPUT_SIZE, scale=(0.75, 1.0)),
            transforms.RandomHorizontalFlip(p=0.5),
            transforms.RandomRotation(degrees=18),
            transforms.ColorJitter(brightness=0.18, contrast=0.18, saturation=0.18, hue=0.03),
            transforms.ToTensor(),
        ]
    )
    eval_tf = transforms.Compose(
        [
            transforms.Resize(INPUT_SIZE, interpolation=transforms.InterpolationMode.BILINEAR),
            transforms.ToTensor(),
        ]
    )

    cls_counts = Counter(r.label_idx for r in train_recs)
    weights = [1.0 / max(1, cls_counts[r.label_idx]) for r in train_recs]
    sampler = WeightedRandomSampler(weights, num_samples=len(train_recs), replacement=True)

    train_loader = DataLoader(PartDataset(train_recs, train_tf), batch_size=24, sampler=sampler)
    val_loader = DataLoader(PartDataset(val_recs, eval_tf), batch_size=24, shuffle=False)
    test_loader = DataLoader(PartDataset(test_recs, eval_tf), batch_size=24, shuffle=False)

    model = NormalizedMobileNetV2(num_classes=len(classes))
    criterion = nn.CrossEntropyLoss()
    optimizer = torch.optim.AdamW(model.parameters(), lr=3e-4, weight_decay=1e-4)

    best_f1 = -1.0
    best_state = {k: v.clone() for k, v in model.state_dict().items()}

    for epoch in range(1, args.epochs + 1):
        model.train()
        for xb, yb in train_loader:
            optimizer.zero_grad()
            loss = criterion(model(xb), yb)
            loss.backward()
            optimizer.step()

        model.eval()
        val_preds, val_true = [], []
        with torch.no_grad():
            for xb, yb in val_loader:
                val_preds.extend(torch.argmax(model(xb), dim=1).tolist())
                val_true.extend(yb.tolist())
        macro_f1, _, _ = _compute_metrics(val_true, val_preds, len(classes))
        print(f"Epoch {epoch}/{args.epochs} | val_macro_f1={macro_f1:.4f}")
        if macro_f1 >= best_f1:
            best_f1 = macro_f1
            best_state = {k: v.clone() for k, v in model.state_dict().items()}

    model.load_state_dict(best_state)
    model.eval()

    test_preds, test_true = [], []
    with torch.no_grad():
        for xb, yb in test_loader:
            test_preds.extend(torch.argmax(model(xb), dim=1).tolist())
            test_true.extend(yb.tolist())

    args.output_dir.mkdir(parents=True, exist_ok=True)
    onnx_path = args.output_dir / "stage2_bengalgram_subclass_classifier.onnx"
    dummy = torch.rand(1, 3, INPUT_SIZE[0], INPUT_SIZE[1], dtype=torch.float32)
    torch.onnx.export(
        model,
        dummy,
        str(onnx_path),
        export_params=True,
        opset_version=17,
        do_constant_folding=True,
        input_names=["input"],
        output_names=["logits"],
        dynamic_axes={"input": {0: "batch_size"}, "logits": {0: "batch_size"}},
        dynamo=False,
    )
    onnx.checker.check_model(onnx.load(str(onnx_path)))
    sess = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    ort_out = sess.run(["logits"], {"input": dummy.numpy()})[0]
    with torch.no_grad():
        pt_out = model(dummy).numpy()
    assert float(np.max(np.abs(pt_out - ort_out))) < 1e-3

    test_macro_f1, test_cm, raw_report = _compute_metrics(test_true, test_preds, len(classes))
    named_report = {classes[int(k)]: v for k, v in raw_report.items()}

    meta_path = args.output_dir / "stage2_metadata.json"
    meta_path.write_text(
        json.dumps(
            {
                "model_name": "stage2_bengalgram_subclass_classifier",
                "backbone": "MobileNetV2",
                "classes": classes,
                "class_mapping": {str(i): c for i, c in enumerate(classes)},
                "preprocessing": {
                    "image_size": list(INPUT_SIZE),
                    "color_mode": "RGB",
                    "exif_transpose": True,
                    "normalization_embedded_in_onnx": True,
                },
                "dataset_counts": {
                    "total_unique_bengalgram": len(samples),
                    "train": len(train_recs),
                    "val": len(val_recs),
                    "test": len(test_recs),
                },
                "evaluation": {
                    "test_accuracy": round(float(np.mean(np.array(test_preds) == np.array(test_true))), 4),
                    "test_macro_f1": round(test_macro_f1, 4),
                    "test_confusion_matrix": test_cm,
                    "classification_report": named_report,
                },
                "trained_at": datetime.now(timezone.utc).isoformat(),
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    print(f"Saved {onnx_path} and {meta_path}")


if __name__ == "__main__":
    main()
