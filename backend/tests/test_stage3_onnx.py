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


def test_stage3_calibration_caps_overconfidence_below_100(monkeypatch) -> None:
    """Extreme Stage 3 logits must be temperature-scaled and never report 100% certainty."""
    image_bytes, bgr = _sample_rgb_png()

    class _StubInput:
        name = "input"
        shape = [1, 3, 224, 224]

    class _ExtremeStage3Session:
        def get_inputs(self):
            return [_StubInput()]

        def run(self, _out, _feed):
            # Similar to real Chilli false-positive logit [-3.36, 0.19, -4.41, 7.94]
            return [np.array([[-3.36, 0.19, -4.41, 7.94]], dtype=np.float32)]

    monkeypatch.setattr(
        leaf_classifier,
        "_load_onnx_bundle",
        lambda _p, _m: (
            _ExtremeStage3Session(),
            {
                "classes": ["Gram Pod Borer", "Phosphorus Deficiency", "Dry Root Rot", "Healthy"],
                "decision_threshold": 0.55,
                "temperature": 2.2,
                "max_displayed_confidence": 0.95,
            },
        ),
    )
    res = leaf_classifier._try_stage3_disease_onnx(image_bytes, bgr, MODELS_DIR)
    assert res is not None
    label, conf, summary = res
    assert label == "Healthy"
    assert conf <= 0.95
    assert "calibrated T=2.2" in summary


def test_stage1_borderline_crop_triggers_gemini_species_rejection(monkeypatch) -> None:
    """Borderline Stage 1 probabilities (below 0.88) must run Gemini verification and reject non-BG crops."""
    from app.config import Settings

    image_bytes, bgr = _sample_rgb_png()

    # Confirm production metadata threshold rejects 65.7% borderline unseen crops offline
    _, s1_meta = leaf_classifier._load_onnx_bundle(
        str(MODELS_DIR / "stage1_bengalgram_classifier.onnx"),
        leaf_classifier._bundle_cache_version(MODELS_DIR / "stage1_bengalgram_classifier.onnx"),
    )
    assert float(s1_meta["decision_threshold"]) >= 0.78

    class _StubInput:
        name = "input"
        shape = [1, 3, 224, 224]

    class _StubSession:
        def __init__(self, logits: np.ndarray) -> None:
            self._logits = logits

        def get_inputs(self):
            return [_StubInput()]

        def run(self, _out, _feed):
            return [self._logits]

    def _stub_borderline(model_path_str: str, _mtime_ns: int):
        if "stage1" in model_path_str:
            # softmax([0.0, 1.386]) -> p_bg ~ 0.80 (>= 0.78 threshold, < 0.88 borderline gate)
            return (
                _StubSession(np.array([[0.0, 1.386]], dtype=np.float32)),
                {
                    "classes": ["non_bengalgram", "bengalgram"],
                    "decision_threshold": 0.78,
                    "borderline_gemini_verify_below": 0.88,
                },
            )
        return (
            _StubSession(np.array([[0.1, 0.2, 0.3, 2.0, 0.2, 0.1]], dtype=np.float32)),
            {"classes": ["emergence", "flowers", "leaves", "pods", "stems", "whole_plant"]},
        )

    fake_gemini = leaf_classifier._GeminiVisionOutput(
        is_bengal_gram=False,
        bengal_gram_confidence=0.08,
        detected_subject="Chilli (Capsicum annuum) flowering plant",
        verification_reason="Simple ovate leaves with white star-shaped chilli blossoms, not pinnate chickpea leaflets.",
        predicted_class="Not Bengal Gram",
        disease_confidence=0.05,
        visual_symptoms_observed=[],
        specific_precautions=[],
    )

    monkeypatch.setattr(leaf_classifier, "_load_onnx_bundle", _stub_borderline)
    monkeypatch.setattr(
        leaf_classifier,
        "_try_gemini_vision_classification",
        lambda *_args, **_kwargs: fake_gemini,
    )
    cfg = Settings(GEMINI_API_KEY="test-dummy-key-not-real")
    out = leaf_classifier.analyze_leaf_image(
        image_bytes,
        model_path=MODELS_DIR / "stage1_bengalgram_classifier.onnx",
        content_type="image/png",
        settings=cfg,
    )
    assert out.is_bengal_gram is False
    assert out.predicted_class == "Not Bengal Gram"
    assert "Chilli" in out.detected_subject
    assert "Gemini Species Check" in (out.stage1_model or "")
