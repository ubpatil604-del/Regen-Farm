"""Inspects backend/data/ at startup for Bengal Gram CSV baselines and trained leaf models."""

from __future__ import annotations

import csv
import logging
import statistics
import threading
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional

from app.config import get_settings
from app.schemas.common import DatasetMode, normalize_taluk_id

logger = logging.getLogger("rfin.dataset_loader")

MODEL_EXTENSIONS = (".h5", ".pt", ".onnx", ".pkl")

CALIBRATED_DEFAULT_BASELINES: dict[str, float] = {
    "district_avg_ph": 7.76,
    "district_avg_rabi_rainfall_mm": 121.9,
    "district_avg_yield_qtl_per_acre": 5.80,
    "district_avg_moisture_index": 0.45,
}


@dataclass(frozen=True)
class DatasetContext:
    mode: DatasetMode
    data_dir: Path
    csv_files: list[str] = field(default_factory=list)
    csv_row_count: int = 0
    regional_baselines: dict[str, float] = field(default_factory=dict)
    taluk_yield_baselines: dict[str, float] = field(default_factory=dict)
    model_path: Optional[Path] = None
    model_format: Optional[str] = None

    @property
    def vision_model_loaded(self) -> bool:
        return self.model_path is not None and self.model_path.exists()

    @property
    def vision_model_name(self) -> Optional[str]:
        return self.model_path.name if self.model_path else None


_context_lock = threading.Lock()
_dataset_context: Optional[DatasetContext] = None


def _safe_float(raw: Optional[str]) -> Optional[float]:
    if raw is None:
        return None
    text = raw.strip()
    if not text:
        return None
    try:
        return float(text)
    except ValueError:
        return None


def _first_present(row_lower: dict[str, str], candidates: tuple[str, ...]) -> Optional[str]:
    for key in candidates:
        if key in row_lower and row_lower[key].strip() != "":
            return row_lower[key]
    return None


def _parse_csv_baselines(
    csv_paths: list[Path],
) -> tuple[int, dict[str, float], dict[str, float]]:
    total_rows = 0
    ph_values: list[float] = []
    rain_values: list[float] = []
    yield_values: list[float] = []
    moisture_values: list[float] = []
    taluk_yields: dict[str, list[float]] = {}

    for csv_path in csv_paths:
        try:
            with csv_path.open("r", encoding="utf-8-sig", newline="") as handle:
                reader = csv.DictReader(handle)
                if not reader.fieldnames:
                    continue
                for row in reader:
                    total_rows += 1
                    lowered = {
                        (k or "").strip().lower(): (v or "")
                        for k, v in row.items()
                    }
                    ph = _safe_float(_first_present(lowered, ("soil_ph", "ph", "default_ph")))
                    if ph is not None and 4.0 <= ph <= 10.0:
                        ph_values.append(ph)

                    rain = _safe_float(
                        _first_present(lowered, ("rabi_rainfall_mm", "avg_rabi_rainfall_mm", "rainfall_mm", "rainfall"))
                    )
                    if rain is not None and rain >= 0:
                        rain_values.append(rain)

                    moisture = _safe_float(
                        _first_present(lowered, ("moisture_index", "avg_moisture_index", "soil_moisture"))
                    )
                    if moisture is not None and 0.0 <= moisture <= 1.0:
                        moisture_values.append(moisture)

                    yld = _safe_float(
                        _first_present(lowered, ("yield_qtl_per_acre", "yield_qtl", "yield"))
                    )
                    if yld is not None and 0.0 <= yld <= 25.0:
                        yield_values.append(yld)
                        taluk_raw = _first_present(lowered, ("taluk_id", "taluk", "taluk_name"))
                        if taluk_raw:
                            norm = normalize_taluk_id(taluk_raw)
                            taluk_yields.setdefault(norm, []).append(yld)
        except Exception as exc:
            logger.warning("Failed to parse dataset CSV %s: %s", csv_path.name, exc)

    baselines = dict(CALIBRATED_DEFAULT_BASELINES)
    if ph_values:
        baselines["district_avg_ph"] = round(statistics.mean(ph_values), 2)
    if rain_values:
        baselines["district_avg_rabi_rainfall_mm"] = round(statistics.mean(rain_values), 1)
    if yield_values:
        baselines["district_avg_yield_qtl_per_acre"] = round(statistics.mean(yield_values), 2)
    if moisture_values:
        baselines["district_avg_moisture_index"] = round(statistics.mean(moisture_values), 2)

    per_taluk_yield = {
        tid: round(statistics.mean(vals), 2)
        for tid, vals in taluk_yields.items()
        if vals
    }
    return total_rows, baselines, per_taluk_yield


def load_data_context(data_dir: Optional[Path] = None) -> DatasetContext:
    """Inspect backend/data/ for CSV datasets and trained leaf-disease weights."""
    target_dir = data_dir or get_settings().resolved_data_dir

    csv_paths: list[Path] = []
    model_paths: list[Path] = []

    if target_dir.exists() and target_dir.is_dir():
        for entry in sorted(target_dir.iterdir(), key=lambda p: p.name.lower()):
            if not entry.is_file() or entry.name.startswith("."):
                continue
            suffix = entry.suffix.lower()
            if suffix == ".csv":
                csv_paths.append(entry)
            elif suffix in MODEL_EXTENSIONS:
                model_paths.append(entry)

    models_dir = (
        (Path(__file__).resolve().parent.parent.parent / "models")
        if data_dir is None
        else (target_dir / "models")
    )
    if models_dir.exists() and models_dir.is_dir():
        for entry in sorted(models_dir.iterdir(), key=lambda p: p.name.lower()):
            if entry.is_file() and entry.suffix.lower() in MODEL_EXTENSIONS:
                model_paths.append(entry)

    stage1_onnx = next(
        (p for p in model_paths if p.name == "stage1_bengalgram_classifier.onnx"),
        None,
    )
    selected_model = stage1_onnx or (model_paths[0] if model_paths else None)
    model_format = selected_model.suffix.lower().lstrip(".") if selected_model else None

    if csv_paths:
        row_count, baselines, taluk_yields = _parse_csv_baselines(csv_paths)
        if row_count > 0:
            ctx = DatasetContext(
                mode="CUSTOM_DATASET_MODE",
                data_dir=target_dir,
                csv_files=[p.name for p in csv_paths],
                csv_row_count=row_count,
                regional_baselines=baselines,
                taluk_yield_baselines=taluk_yields,
                model_path=selected_model,
                model_format=model_format,
            )
            logger.info(
                "DatasetLoader running in CUSTOM_DATASET_MODE: loaded %d rows from %s.",
                row_count,
                ctx.csv_files,
            )
        else:
            ctx = DatasetContext(
                mode="CALIBRATED_FALLBACK_MODE",
                data_dir=target_dir,
                csv_files=[p.name for p in csv_paths],
                csv_row_count=0,
                regional_baselines=dict(CALIBRATED_DEFAULT_BASELINES),
                taluk_yield_baselines={},
                model_path=selected_model,
                model_format=model_format,
            )
            logger.info(
                "DatasetLoader running in CALIBRATED_FALLBACK_MODE (CSV files present but empty/unparsed)."
            )
    else:
        ctx = DatasetContext(
            mode="CALIBRATED_FALLBACK_MODE",
            data_dir=target_dir,
            csv_files=[],
            csv_row_count=0,
            regional_baselines=dict(CALIBRATED_DEFAULT_BASELINES),
            taluk_yield_baselines={},
            model_path=selected_model,
            model_format=model_format,
        )
        logger.info(
            "DatasetLoader running in CALIBRATED_FALLBACK_MODE "
            "(no CSV dataset found in %s; using KVK Hulkoti / UAS Dharwad Gadag baselines).",
            target_dir,
        )

    if selected_model is not None:
        logger.info(
            "Trained Bengal gram leaf model found: %s (%s).",
            selected_model.name,
            model_format,
        )
    else:
        logger.info(
            "No trained vision model (*.h5, *.pt, *.onnx, *.pkl) found in %s; "
            "using OpenCV HSV/RGB segmentation mode.",
            target_dir,
        )

    return ctx


def initialize_dataset_context(data_dir: Optional[Path] = None) -> DatasetContext:
    global _dataset_context
    with _context_lock:
        _dataset_context = load_data_context(data_dir=data_dir)
        return _dataset_context


def get_dataset_context() -> DatasetContext:
    global _dataset_context
    if _dataset_context is not None:
        return _dataset_context
    return initialize_dataset_context()


def reset_dataset_context() -> None:
    global _dataset_context
    with _context_lock:
        _dataset_context = None
