"""Tests for Stage 2/3 ONNX inference, uploaded label aliases, XAI, and organic protocols."""

from __future__ import annotations

import io
from pathlib import Path

import numpy as np
from PIL import Image

from app.services import leaf_classifier
from app.services.organic_remedies import build_organic_protocol
from app.services.translator import _CURATED_EN_TO_KN
from app.services.xai_heatmap import generate_xai_explanation
from scripts.train_disease_classifier import normalize_disease_folder_name

MODELS_DIR = Path(__file__).resolve().parent.parent / "models"


def _sample_rgb_png() -> tuple[bytes, np.ndarray]:
    rng = np.random.default_rng(123)
    rgb = rng.integers(30, 200, size=(224, 224, 3), dtype=np.uint8)
    buf = io.BytesIO()
    Image.fromarray(rgb).save(buf, format="PNG")
    bgr = rgb[:, :, ::-1].copy()
    return buf.getvalue(), bgr


def test_uploaded_disease_classes_aliases_normalize() -> None:
    assert normalize_disease_folder_name("Caterpillar") == "Gram Pod Borer"
    assert (
        normalize_disease_folder_name("Phosphorus Deficiency in bengalgram")
        == "Phosphorus Deficiency"
    )
    assert normalize_disease_folder_name("dry root") == "Dry Root Rot"
    assert normalize_disease_folder_name("healthy") == "Healthy"


def test_stage2_and_stage3_onnx_run_without_error() -> None:
    image_bytes, bgr = _sample_rgb_png()

    # Stage 2 plant-part runner executes cleanly against stage2_bengalgram_subclass_classifier.onnx
    s2_out = leaf_classifier._try_stage2_part_onnx(image_bytes, bgr, MODELS_DIR)
    assert s2_out is not None
    part, part_conf, part_probs = s2_out
    expected_s2 = {"emergence", "flowers", "leaves", "pods", "stems", "whole_plant"}
    assert part in expected_s2
    assert 0.0 <= part_conf <= 1.0
    assert set(part_probs.keys()) == expected_s2

    # Stage 3 disease runner must load via _load_onnx_bundle (not undefined _get_cached_onnx_bundle)
    s3_sess, s3_meta = leaf_classifier._load_onnx_bundle(
        str(MODELS_DIR / "stage3_disease_classifier.onnx"),
        (MODELS_DIR / "stage3_disease_classifier.onnx").stat().st_mtime_ns,
    )
    expected_s3 = {"Gram Pod Borer", "Phosphorus Deficiency", "Dry Root Rot", "Healthy"}
    assert set(s3_meta["classes"]) == expected_s3
    assert s3_sess.get_inputs()[0].shape[1:] == [3, 224, 224]

    # Single-stage fallback must skip stage2/stage3 multi-stage ONNX artifacts
    assert (
        leaf_classifier._try_trained_model_inference(
            bgr, MODELS_DIR / "stage2_bengalgram_subclass_classifier.onnx"
        )
        is None
    )
    assert (
        leaf_classifier._try_trained_model_inference(
            bgr, MODELS_DIR / "stage3_disease_classifier.onnx"
        )
        is None
    )

    # Full Stage 3 helper call must not raise NameError even if confidence falls below threshold
    s3_res = leaf_classifier._try_stage3_disease_onnx(image_bytes, bgr, MODELS_DIR)
    if s3_res is not None:
        label, conf, summary = s3_res
        assert label in expected_s3
        assert conf >= float(s3_meta["decision_threshold"])
        assert "MobileNetV2 Stage 3 disease ONNX" in summary


def test_xai_organic_and_kannada_for_pod_borer_and_phosphorus() -> None:
    _, bgr = _sample_rgb_png()

    for cls_name, expected_en_word, expected_kn_word in [
        ("Gram Pod Borer", "larval", "ಹುಳು"),
        ("Phosphorus Deficiency", "purplish", "ನೇರಳೆ"),
    ]:
        xai = generate_xai_explanation(
            bgr=bgr,
            predicted_class=cls_name,  # type: ignore[arg-type]
            green_pct=65.0,
            chlorosis_pct=15.0,
            necrosis_pct=20.0,
        )
        assert xai is not None
        assert expected_en_word in xai.explanation_en.lower()
        assert expected_kn_word in xai.explanation_kn
        assert "straw/brown foliar desiccation" not in xai.explanation_en.lower()
        assert "rhizobium nodules" not in xai.uncertainty_en.lower()

        proto_en = build_organic_protocol(cls_name, lang="en")  # type: ignore[arg-type]
        proto_kn = build_organic_protocol(cls_name, lang="kn")  # type: ignore[arg-type]
        assert proto_en is not None and proto_en.is_organic_only is True
        assert proto_kn is not None and proto_kn.is_organic_only is True
        assert cls_name in _CURATED_EN_TO_KN
