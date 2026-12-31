"""Visual Explainable AI (XAI) Heatmap & Plain-Language Reasoning Engine for Bengal Gram.

Supports:
1. Primary CNN Grad-CAM (`gradcam_mobilenetv2`) when optional `.pt` / `.keras` / `.h5` weights
   and deep-learning runtime exist in local environments.
2. Deterministic OpenCV Multi-Channel Lesion Saliency (`opencv_lesion_saliency`) combining
   HSV chlorosis (H 18-35), necrotic lesions, and edge-texture anomalies inside foreground
   foliage masks. Rendered strictly with a transparent -> amber (#D97706) -> crimson (#B91C1C)
   clinical overlay matching PROJECT_RULES.md.
"""

from __future__ import annotations

import base64
import logging
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Optional

import cv2
import numpy as np

from app.schemas.common import LeafDiagnosisLabel
from app.schemas.disease import (
    AttentionRegion,
    XAIEvidenceMetric,
    XAIExplanation,
    XAIMethod,
)
from app.schemas.translate import SupportedLang

logger = logging.getLogger("rfin.xai_heatmap")

# 3x3 anatomical/spatial zone names (EN + KN) mapped cleanly to image coordinates
_ZONE_LABELS: dict[tuple[int, int], tuple[str, str, str]] = {
    (0, 0): ("upper_left_leaflets", "Upper-left leaflets", "ಮೇಲಿನ-ಎಡ ಎಲೆ ಭಾಗ"),
    (0, 1): ("upper_central_canopy", "Upper central leaflets", "ಮೇಲಿನ ಮಧ್ಯದ ಎಲೆ ಭಾಗ"),
    (0, 2): ("upper_right_leaflets", "Upper-right leaflets", "ಮೇಲಿನ-ಬಲ ಎಲೆ ಭಾಗ"),
    (1, 0): ("mid_left_margins", "Mid-left leaflet margins", "ಮಧ್ಯ-ಎಡ ಎಲೆ ಅಂಚುಗಳು"),
    (1, 1): ("central_rachis_zone", "Central rachis & inner canopy", "ಮಧ್ಯದ ಕಡ್ಡಿ ಮತ್ತು ಒಳಭಾಗ"),
    (1, 2): ("mid_right_margins", "Mid-right leaflet margins", "ಮಧ್ಯ-ಬಲ ಎಲೆ ಅಂಚುಗಳು"),
    (2, 0): ("lower_left_foliage", "Lower-left basal foliage", "ಕೆಳಗಿನ-ಎಡ ಬುಡದ ಎಲೆಗಳು"),
    (2, 1): ("lower_basal_zone", "Lower basal crown leaflets", "ಕೆಳಗಿನ ಬುಡದ ಎಲೆ ಭಾಗ"),
    (2, 2): ("lower_right_foliage", "Lower-right basal foliage", "ಕೆಳಗಿನ-ಬಲ ಬುಡದ ಎಲೆಗಳು"),
}

_SYMPTOM_KN: dict[str, str] = {
    "chlorosis": "ಹಳದಿ ಬಣ್ಣ (ಕ್ಲೋರೋಸಿಸ್)",
    "necrosis": "ಕಂದು/ಕಪ್ಪು ನೆಕ್ರೋಸಿಸ್ ಚುಕ್ಕೆ",
    "edge_lesion": "ಅಂಚಿನ ಒಣಗುವಿಕೆ / ಗಾಯದ ಗುರುತು",
    "healthy_baseline": "ಸಾಮಾನ್ಯ ಆರೋಗ್ಯಕರ ಹಸಿರು ಅಂಗಾಂಶ",
}

_UNCERTAINTY_NOTES: dict[str, tuple[str, str]] = {
    "Fusarium Wilt": (
        "Visual leaf scans cannot inspect root vascular tissue directly; split the lower stem at ground level "
        "to confirm dark-brown xylem browning before diagnosing Fusarium Wilt over calcareous iron chlorosis.",
        "ಬರಿ ಎಲೆ ಚಿತ್ರದಿಂದ ಬೇರು ಮತ್ತು ಕಾಂಡದ ಒಳಭಾಗವನ್ನು ನೋಡಲು ಸಾಧ್ಯವಿಲ್ಲ; ಸುಣ್ಣದ ಕಬ್ಬಿಣ ಕೊರತೆಯ ಬದಲು ಫ್ಯುಸೇರಿಯಂ ಸೊರಗು ರೋಗವನ್ನು "
        "ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಲು ನೆಲದ ಮಟ್ಟದಲ್ಲಿ ಕಾಂಡವನ್ನು ಉದ್ದವಾಗಿ ಸೀಳಿ ಕಪ್ಪು-ಕಂದು ನಾಳ ಬಣ್ಣ ಪರೀಕ್ಷಿಸಿ.",
    ),
    "Dry Root Rot": (
        "Leaf browning overlaps severe terminal drought stress; gently pull an affected plant to confirm brittle, "
        "shredded taproot bark containing minute black charcoal-like sclerotia.",
        "ಎಲೆ ಒಣಗುವಿಕೆಯು ಬರ ಒತ್ತಡದಂತೆ ಕಾಣಬಹುದು; ಒಣ ಬೇರು ಕೊಳೆ ರೋಗವನ್ನು ಖಚಿತಪಡಿಸಲು ಗಿಡವನ್ನು ನಿಧಾನವಾಗಿ ಕಿತ್ತು ತಾಯಿಬೇರಿನ "
        "ತೊಗಟೆ ಹರಿದಿರುವುದು ಮತ್ತು ಸಣ್ಣ ಕಪ್ಪು ಇದ್ದಿಲು-ಮಾದರಿ ಕಣಗಳನ್ನು ಪರೀಕ್ಷಿಸಿ.",
    ),
    "Ascochyta Blight": (
        "Surface leaf spots can resemble mechanical bruising or hail damage; verify with a hand lens for pinpoint "
        "black concentric pycnidia dots inside necrotic lesions on leaflets, stems, and pods.",
        "ಎಲೆ ಚುಕ್ಕೆಗಳು ಗಾಳಿ-ಮಳೆಯ ಗಾಯಗಳಂತೆ ಕಾಣಬಹುದು; ಬ್ಲೈಟ್ ಖಚಿತಪಡಿಸಲು ಚುಕ್ಕೆಗಳ ಒಳಗೆ ವರ್ತುಲಾಕಾರದ ಕಪ್ಪು ಪಿಕ್ನಿಡಿಯಾ ಚುಕ್ಕೆಗಳು "
        "ಇವೆಯೇ ಎಂದು ಭೂತಕನ್ನಡಿಯಿಂದ ಪರಿಶೀಲಿಸಿ.",
    ),
    "Healthy": (
        "Surface foliage reflects healthy chlorophyll retention, but subsurface root stress can precede leaf "
        "symptoms; inspect guard-row roots gently every two weeks for active pink Rhizobium nodules.",
        "ಮೇಲ್ಮೈ ಎಲೆಗಳು ಆರೋಗ್ಯಕರ ಹಸಿರು ತೋರುತ್ತಿದ್ದರೂ ಮಣ್ಣಿನೊಳಗಿನ ಒತ್ತಡ ತಡವಾಗಿ ಕಾಣಿಸಬಹುದು; ಎರಡು ವಾರಕ್ಕೊಮ್ಮೆ ಅಂಚಿನ ಗಿಡದ ಬೇರಿನಲ್ಲಿ "
        "ಗುಲಾಬಿ ರೈಜೋಬಿಯಂ ಗಂಟುಗಳನ್ನು ಪರಿಶೀಲಿಸಿ.",
    ),
    "Gram Pod Borer": (
        "Visual screening highlights potential insect-feeding or pod-damage regions, but confirm live "
        "Helicoverpa larvae, circular pod entry holes, and frass pellets on 5-10 random plants before spraying.",
        "ಈ ನಕ್ಷೆಯು ಕೀಟ ಹಾನಿ ಸಂಭವನೀಯ ಭಾಗಗಳನ್ನು ತೋರಿಸುತ್ತದೆ; ಸಿಂಪಡಣೆಗೆ ಮುನ್ನ 5-10 ಗಿಡಗಳಲ್ಲಿ ಕಾಯಿ ಕೊರೆಯುವ ಹುಳು, "
        "ವೃತ್ತಾಕಾರದ ರಂಧ್ರಗಳು ಮತ್ತು ಮಲದ ಕಣಗಳನ್ನು ಪ್ರತ್ಯಕ್ಷವಾಗಿ ಪರಿಶೀಲಿಸಿ.",
    ),
    "Phosphorus Deficiency": (
        "Purplish-reddish leaf tinting can overlap cool-weather stress or mild drought; verify that taproots "
        "remain firm (not shredded like Dry Root Rot) and check soil available P and pH on a Soil Health Card.",
        "ನೇರಳೆ-ಕೆಂಪು ಎಲೆ ಬಣ್ಣವು ಚಳಿ ಅಥವಾ ತೇವಾಂಶ ಒತ್ತಡದಂತೆಯೂ ಕಾಣಬಹುದು; ತಾಯಿಬೇರು ಗಟ್ಟಿಯಾಗಿದೆಯೇ ಎಂದು ನೋಡಿ "
        "ಮತ್ತು ಮಣ್ಣು ಆರೋಗ್ಯ ಕಾರ್ಡ್‌ನಲ್ಲಿ ಲಭ್ಯವಿರುವ ರಂಜಕ (P) ಹಾಗೂ pH ಪರಿಶೀಲಿಸಿ.",
    ),
}


@dataclass(frozen=True)
class ComputedXAIResult:
    method: XAIMethod
    method_label_en: str
    method_label_kn: str
    heatmap_png_bytes: bytes
    heatmap_base64: str
    explanation_en: str
    explanation_kn: str
    uncertainty_en: str
    uncertainty_kn: str
    evidence_metrics: list[tuple[str, str, str]]  # (label_en, label_kn, value)
    attention_regions: list[dict[str, Any]]

    def to_schema(
        self,
        lang: SupportedLang = "en",
        heatmap_url: Optional[str] = None,
    ) -> XAIExplanation:
        is_kn = lang == "kn"
        regions = [
            AttentionRegion(
                region=str(r["region"]),
                label=str(r["label_kn"] if is_kn else r["label_en"]),
                intensity=float(r["intensity"]),
                symptom=str(r["symptom"]),
                bbox_pct=list(r["bbox_pct"]) if r.get("bbox_pct") else None,
            )
            for r in self.attention_regions
        ]
        evidence = [
            XAIEvidenceMetric(
                label=label_kn if is_kn else label_en,
                value=val,
            )
            for label_en, label_kn, val in self.evidence_metrics
        ]
        return XAIExplanation(
            method=self.method,
            method_label=self.method_label_kn if is_kn else self.method_label_en,
            heatmap_url=heatmap_url,
            heatmap_base64=self.heatmap_base64,
            explanation=self.explanation_kn if is_kn else self.explanation_en,
            uncertainty_note=self.uncertainty_kn if is_kn else self.uncertainty_en,
            evidence_metrics=evidence,
            attention_regions=regions,
        )


def _foreground_leaf_masks(bgr: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """Extract clean foreground mask, chlorosis mask, necrosis mask, and green mask."""
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    _, g_ch, r_ch = cv2.split(bgr)
    h_ch, s_ch, v_ch = hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]

    height, width = bgr.shape[:2]
    pad = max(4, min(10, min(height, width) // 25))
    border_pixels = np.concatenate(
        [
            bgr[:pad, :, :].reshape(-1, 3),
            bgr[-pad:, :, :].reshape(-1, 3),
            bgr[:, :pad, :].reshape(-1, 3),
            bgr[:, -pad:, :].reshape(-1, 3),
        ],
        axis=0,
    )
    bg_bgr = np.median(border_pixels, axis=0)
    border_spread = float(
        np.percentile(
            np.linalg.norm(border_pixels.astype(np.float32) - bg_bgr.astype(np.float32), axis=1),
            75,
        )
    )
    if border_spread < 26.0:
        dist_bg = np.linalg.norm(bgr.astype(np.float32) - bg_bgr.astype(np.float32), axis=2)
        fg_bg_mask = dist_bg > 24.0
    else:
        fg_bg_mask = np.ones((height, width), dtype=bool)

    non_white = ~((s_ch < 25) & (v_ch > 185))
    non_black = v_ch >= 18
    roi = non_white & non_black & fg_bg_mask

    green_mask = roi & (h_ch >= 34) & (h_ch <= 95) & (s_ch >= 24) & (v_ch >= 28) & (g_ch >= r_ch)
    chlorosis_mask = (
        roi
        & (~green_mask)
        & (h_ch >= 18)
        & (h_ch <= 35)
        & (s_ch >= 30)
        & (v_ch >= 55)
    )
    brown_hue = (h_ch <= 17) | (h_ch >= 165)
    dark_lesion = (v_ch <= 85) & (s_ch >= 20)
    necrosis_mask = (
        roi
        & (~green_mask)
        & (~chlorosis_mask)
        & ((brown_hue & (s_ch >= 24) & (v_ch <= 215)) | dark_lesion)
    )
    plant_mask = green_mask | chlorosis_mask | necrosis_mask
    return plant_mask, chlorosis_mask, necrosis_mask, hsv


def _try_mobilenetv2_gradcam(
    bgr: np.ndarray,
    predicted_class: LeafDiagnosisLabel,
    model_path: Optional[Path],
) -> Optional[np.ndarray]:
    """Compute true Grad-CAM from `.pt` or `.keras`/`.h5` CNN disease weights when available."""
    if model_path is None or not model_path.is_file():
        return None
    suffix = model_path.suffix.lower()
    if suffix not in (".pt", ".keras", ".h5"):
        return None

    class_names = ("Healthy", "Fusarium Wilt", "Ascochyta Blight", "Dry Root Rot")
    if predicted_class not in class_names:
        return None
    target_idx = class_names.index(predicted_class)
    h, w = bgr.shape[:2]

    if suffix == ".pt":
        try:
            import torch  # type: ignore
            import torch.nn as nn  # type: ignore

            model = torch.load(str(model_path), map_location="cpu", weights_only=False)
            if not isinstance(model, nn.Module):
                return None
            model.eval()
            conv_layers = [m for m in model.modules() if isinstance(m, nn.Conv2d)]
            if not conv_layers:
                return None
            target_layer = conv_layers[-1]
            activations: list[Any] = []
            gradients: list[Any] = []

            fwd = target_layer.register_forward_hook(lambda _m, _inp, out: activations.append(out))
            bwd = target_layer.register_full_backward_hook(
                lambda _m, _gin, gout: gradients.append(gout[0])
            )
            try:
                rgb = cv2.cvtColor(cv2.resize(bgr, (224, 224)), cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
                inp = torch.from_numpy(np.transpose(rgb, (2, 0, 1))[None, ...]).requires_grad_(True)
                logits = model(inp)
                if logits.ndim != 2 or logits.shape[1] <= target_idx:
                    return None
                score = logits[0, target_idx]
                model.zero_grad()
                score.backward()
                if not activations or not gradients:
                    return None
                act = activations[0].detach()[0]
                grad = gradients[0].detach()[0]
                weights = grad.mean(dim=(1, 2), keepdim=True)
                cam = torch.relu((weights * act).sum(dim=0)).cpu().numpy()
            finally:
                fwd.remove()
                bwd.remove()

            if cam.size == 0 or float(np.max(cam)) <= 1e-8:
                return None
            cam_resized = cv2.resize(cam.astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
            cam_resized = np.clip(cam_resized, 0.0, None)
            cam_resized /= max(1e-6, float(np.max(cam_resized)))
            return cam_resized
        except Exception as exc:
            logger.info("PyTorch Grad-CAM unavailable for %s (%s); using OpenCV saliency.", model_path.name, exc)
            return None

    if suffix in (".keras", ".h5"):
        try:
            import tensorflow as tf  # type: ignore

            keras_model = tf.keras.models.load_model(str(model_path), compile=False)
            conv_layer_name: Optional[str] = None
            for preferred in ("out_relu", "Conv_1", "top_conv"):
                try:
                    keras_model.get_layer(preferred)
                    conv_layer_name = preferred
                    break
                except ValueError:
                    continue
            if conv_layer_name is None:
                for layer in reversed(keras_model.layers):
                    if "conv" in layer.name.lower() or len(getattr(layer, "output_shape", ())) == 4:
                        conv_layer_name = layer.name
                        break
            if conv_layer_name is None:
                return None

            grad_model = tf.keras.Model(
                inputs=keras_model.inputs,
                outputs=[keras_model.get_layer(conv_layer_name).output, keras_model.output],
            )
            rgb = cv2.cvtColor(cv2.resize(bgr, (224, 224)), cv2.COLOR_BGR2RGB).astype(np.float32)
            # Detect embedded Rescaling layer so preprocessing matches training
            has_rescaling = any(
                "rescaling" in lyr.__class__.__name__.lower() for lyr in keras_model.layers[:4]
            )
            tensor = rgb[None, ...] if has_rescaling else (rgb / 127.5 - 1.0)[None, ...]
            with tf.GradientTape() as tape:
                conv_outputs, preds = grad_model(tensor, training=False)
                if preds.shape[-1] <= target_idx:
                    return None
                class_channel = preds[:, target_idx]
            grads = tape.gradient(class_channel, conv_outputs)
            pooled_grads = tf.reduce_mean(grads, axis=(0, 1, 2))
            cam = tf.reduce_sum(conv_outputs[0] * pooled_grads, axis=-1).numpy()
            cam = np.maximum(cam, 0.0)
            if float(np.max(cam)) <= 1e-8:
                return None
            cam_resized = cv2.resize(cam.astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC)
            cam_resized = np.clip(cam_resized / max(1e-6, float(np.max(cam_resized))), 0.0, 1.0)
            return cam_resized
        except Exception as exc:
            logger.info("Keras Grad-CAM unavailable for %s (%s); using OpenCV saliency.", model_path.name, exc)
            return None

    return None


def _compute_opencv_lesion_saliency(
    bgr: np.ndarray,
    hsv: np.ndarray,
    plant_mask: np.ndarray,
    chlorosis_mask: np.ndarray,
    necrosis_mask: np.ndarray,
    predicted_class: LeafDiagnosisLabel,
) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """Compute multi-channel lesion saliency over HSV chlorosis, necrosis, and edge anomalies."""
    height, width = bgr.shape[:2]
    h_ch = hsv[:, :, 0].astype(np.float32)
    s_ch = hsv[:, :, 1].astype(np.float32)
    v_ch = hsv[:, :, 2].astype(np.float32)

    # 1. Continuous chlorosis stress channel (HSV Hue 18-35 yellowing)
    hue_in_yellow = (h_ch >= 18.0) & (h_ch <= 35.0)
    hue_center_score = np.where(
        hue_in_yellow,
        1.0 - np.abs(h_ch - 26.5) / 11.0,
        0.0,
    )
    chlorosis_score = np.clip(
        hue_center_score * np.clip(s_ch / 140.0, 0.0, 1.0) * np.clip(v_ch / 160.0, 0.25, 1.0),
        0.0,
        1.0,
    )
    chlorosis_score = np.where(chlorosis_mask, np.maximum(chlorosis_score, 0.65), chlorosis_score * 0.25)
    chlorosis_score = np.where(plant_mask, chlorosis_score, 0.0)

    # 2. Necrotic lesion intensity channel (brown/black spotting & straw blight)
    darkness = np.clip((125.0 - v_ch) / 110.0, 0.0, 1.0)
    brown_mask = (h_ch <= 17.0) | (h_ch >= 165.0)
    necrosis_score = np.where(
        necrosis_mask,
        np.maximum(0.72, 0.55 * darkness + np.where(brown_mask, 0.45, 0.15)),
        0.0,
    )
    necrosis_score = np.clip(necrosis_score, 0.0, 1.0)

    # 3. High-frequency lesion edge / concentric ring texture inside plant mask
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY).astype(np.float32)
    grad_x = cv2.Sobel(gray, cv2.CV_32F, 1, 0, ksize=3)
    grad_y = cv2.Sobel(gray, cv2.CV_32F, 0, 1, ksize=3)
    edge_mag = np.sqrt(grad_x ** 2 + grad_y ** 2)
    p95 = float(np.percentile(edge_mag[plant_mask], 95)) if np.any(plant_mask) else 45.0
    edge_norm = np.clip(edge_mag / max(24.0, p95), 0.0, 1.0)
    stressed_neighbors = cv2.dilate((chlorosis_mask | necrosis_mask).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    edge_score = np.where(plant_mask & stressed_neighbors, edge_norm, edge_norm * 0.20)

    if predicted_class == "Fusarium Wilt":
        raw = 0.62 * chlorosis_score + 0.25 * necrosis_score + 0.13 * edge_score
    elif predicted_class == "Dry Root Rot":
        raw = 0.60 * necrosis_score + 0.24 * chlorosis_score + 0.16 * edge_score
    elif predicted_class == "Ascochyta Blight":
        raw = 0.48 * necrosis_score + 0.34 * edge_score + 0.18 * chlorosis_score
    elif predicted_class == "Gram Pod Borer":
        raw = 0.46 * edge_score + 0.34 * necrosis_score + 0.20 * chlorosis_score
    elif predicted_class == "Phosphorus Deficiency":
        raw = 0.45 * necrosis_score + 0.40 * chlorosis_score + 0.15 * edge_score
    else:  # Healthy baseline — keep minimal stress highlighting cleanly
        raw = 0.45 * chlorosis_score + 0.45 * necrosis_score + 0.10 * edge_score

    # Dilate plant mask gently for smooth boundary transition without bleeding onto empty canvas
    if np.any(plant_mask):
        roi_soft = cv2.GaussianBlur(plant_mask.astype(np.float32), (11, 11), 0)
        roi_soft = np.clip(roi_soft * 1.15, 0.0, 1.0)
    else:
        roi_soft = np.zeros((height, width), dtype=np.float32)

    k_dim = max(9, (min(height, width) // 22) | 1)
    smoothed = cv2.GaussianBlur(raw.astype(np.float32), (k_dim, k_dim), 0) * roi_soft

    max_val = float(np.max(smoothed)) if smoothed.size else 0.0
    if max_val > 1e-6:
        if predicted_class == "Healthy":
            # Keep truly healthy leaves visibly transparent unless genuine trace spots exist
            has_stress = float(np.mean(chlorosis_mask | necrosis_mask)) >= 0.03
            scale_cap = 0.58 if has_stress else 0.28
            norm_map = np.clip((smoothed / max_val) * scale_cap, 0.0, scale_cap)
        else:
            norm_map = np.clip(smoothed / max_val, 0.0, 1.0)
    else:
        norm_map = np.zeros((height, width), dtype=np.float32)

    return norm_map, chlorosis_score, necrosis_score, edge_score


def _render_clinical_png(saliency: np.ndarray) -> tuple[bytes, str]:
    """Render normalized [0, 1] attention grid into a transparent -> Amber (#D97706) -> Crimson (#B91C1C) PNG."""
    h, w = saliency.shape[:2]
    bgra = np.zeros((h, w, 4), dtype=np.uint8)

    s = np.clip(saliency.astype(np.float32), 0.0, 1.0)
    active = s >= 0.14
    if np.any(active):
        # Band 1: 0.14 -> 0.55 ramps into Amber (#D97706 => BGR: 6, 119, 217)
        # Band 2: 0.55 -> 1.00 ramps Amber (#D97706) -> Crimson (#B91C1C => BGR: 28, 28, 185)
        t_high = np.clip((s - 0.55) / 0.45, 0.0, 1.0)

        r_ch = (217.0 * (1.0 - t_high) + 185.0 * t_high)
        g_ch = (119.0 * (1.0 - t_high) + 28.0 * t_high)
        b_ch = (6.0 * (1.0 - t_high) + 28.0 * t_high)

        alpha_band1 = np.clip((s - 0.14) / 0.41, 0.0, 1.0) * 168.0
        alpha_band2 = 168.0 + t_high * 58.0
        a_ch = np.where(s >= 0.55, alpha_band2, alpha_band1)

        bgra[:, :, 0] = np.where(active, np.clip(b_ch, 0, 255), 0).astype(np.uint8)
        bgra[:, :, 1] = np.where(active, np.clip(g_ch, 0, 255), 0).astype(np.uint8)
        bgra[:, :, 2] = np.where(active, np.clip(r_ch, 0, 255), 0).astype(np.uint8)
        bgra[:, :, 3] = np.where(active, np.clip(a_ch, 0, 232), 0).astype(np.uint8)

    ok, encoded = cv2.imencode(".png", bgra)
    if not ok:
        raise ValueError("Failed to encode XAI heatmap PNG overlay.")
    png_bytes = encoded.tobytes()
    b64 = base64.b64encode(png_bytes).decode("ascii")
    return png_bytes, f"data:image/png;base64,{b64}"


def _extract_attention_regions(
    saliency: np.ndarray,
    plant_mask: np.ndarray,
    chlorosis_score: np.ndarray,
    necrosis_score: np.ndarray,
    predicted_class: LeafDiagnosisLabel,
) -> list[dict[str, Any]]:
    """Identify up to 3 top spatial foliage regions driving the visual decision."""
    h, w = saliency.shape[:2]
    ys, xs = np.where(plant_mask)
    if ys.size == 0:
        y0, y1, x0, x1 = 0, h, 0, w
    else:
        y0, y1 = int(np.min(ys)), int(np.max(ys)) + 1
        x0, x1 = int(np.min(xs)), int(np.max(xs)) + 1

    bh = max(3, y1 - y0)
    bw = max(3, x1 - x0)

    candidates: list[dict[str, Any]] = []
    for row_idx in range(3):
        ry0 = y0 + (bh * row_idx) // 3
        ry1 = y0 + (bh * (row_idx + 1)) // 3
        for col_idx in range(3):
            rx0 = x0 + (bw * col_idx) // 3
            rx1 = x0 + (bw * (col_idx + 1)) // 3
            patch_sal = saliency[ry0:ry1, rx0:rx1]
            patch_mask = plant_mask[ry0:ry1, rx0:rx1]
            if not np.any(patch_mask) or patch_sal.size == 0:
                continue

            active_vals = patch_sal[patch_mask]
            peak_sal = float(np.percentile(active_vals, 90))
            mean_sal = float(np.mean(active_vals))
            score = round(0.65 * peak_sal + 0.35 * mean_sal, 4)

            c_val = float(np.mean(chlorosis_score[ry0:ry1, rx0:rx1][patch_mask]))
            n_val = float(np.mean(necrosis_score[ry0:ry1, rx0:rx1][patch_mask]))
            if predicted_class == "Healthy" and score < 0.25:
                symptom = "healthy_baseline"
            elif n_val >= c_val and n_val >= 0.12:
                symptom = "necrosis"
            elif c_val >= 0.12:
                symptom = "chlorosis"
            else:
                symptom = "edge_lesion" if score >= 0.25 else "healthy_baseline"

            region_key, label_en, label_kn = _ZONE_LABELS[(row_idx, col_idx)]
            candidates.append(
                {
                    "region": region_key,
                    "label_en": label_en,
                    "label_kn": label_kn,
                    "intensity": round(min(1.0, max(0.0, score)), 2),
                    "symptom": symptom,
                    "bbox_pct": [
                        round(100 * rx0 / max(1, w)),
                        round(100 * ry0 / max(1, h)),
                        round(100 * rx1 / max(1, w)),
                        round(100 * ry1 / max(1, h)),
                    ],
                }
            )

    candidates.sort(key=lambda item: item["intensity"], reverse=True)
    if predicted_class == "Healthy":
        stressed = [c for c in candidates if c["intensity"] >= 0.22]
        return (stressed[:3] or candidates[:2])
    focused = [c for c in candidates if c["intensity"] >= 0.26]
    return (focused[:3] or candidates[:3])


def generate_xai_explanation(
    bgr: np.ndarray,
    predicted_class: LeafDiagnosisLabel,
    green_pct: float,
    chlorosis_pct: float,
    necrosis_pct: float,
    model_path: Optional[Path] = None,
) -> Optional[ComputedXAIResult]:
    """Generate clinical XAI heatmap PNG and bilingual plain-language agronomic reasoning."""
    if predicted_class == "Not Bengal Gram":
        return None

    plant_mask, chlorosis_mask, necrosis_mask, hsv = _foreground_leaf_masks(bgr)
    _, chlorosis_score, necrosis_score, _ = _compute_opencv_lesion_saliency(
        bgr, hsv, plant_mask, chlorosis_mask, necrosis_mask, predicted_class
    )

    gradcam_map = _try_mobilenetv2_gradcam(bgr, predicted_class, model_path)
    if gradcam_map is not None:
        method: XAIMethod = "gradcam_mobilenetv2"
        method_en = "MobileNetV2 Grad-CAM (Conv Layer Saliency)"
        method_kn = "MobileNetV2 Grad-CAM (ಕೊನೆಯ ಕಾನ್ವಲ್ಯೂಷನ್ ಗಮನ)"
        saliency = gradcam_map
    else:
        method = "opencv_lesion_saliency"
        method_en = "OpenCV Multi-Channel Lesion Saliency"
        method_kn = "OpenCV ಬಹು-ಚಾನೆಲ್ ರೋಗಲಕ್ಷಣ ತೀವ್ರತೆ ನಕ್ಷೆ"
        saliency, chlorosis_score, necrosis_score, _ = _compute_opencv_lesion_saliency(
            bgr, hsv, plant_mask, chlorosis_mask, necrosis_mask, predicted_class
        )

    png_bytes, heatmap_b64 = _render_clinical_png(saliency)
    regions = _extract_attention_regions(
        saliency, plant_mask, chlorosis_score, necrosis_score, predicted_class
    )

    affected_pct = round(min(100.0, float(chlorosis_pct) + float(necrosis_pct)), 1)
    top_zones_en = ", ".join(f"{r['label_en']} ({int(r['intensity'] * 100)}%)" for r in regions[:2])
    top_zones_kn = ", ".join(f"{r['label_kn']} ({int(r['intensity'] * 100)}%)" for r in regions[:2])

    if predicted_class == "Healthy":
        expl_en = (
            f"Uniform healthy chlorophyll retained across {green_pct:.1f}% of the detected foliage "
            f"with minimal stress saliency ({affected_pct:.1f}% chlorosis/necrosis combined). "
            + (f"Faint baseline focus was scanned near {top_zones_en}." if top_zones_en else "")
        ).strip()
        expl_kn = (
            f"ಗುರುತಿಸಲಾದ ಕಡಲೆ ಎಲೆ ಭಾಗದಲ್ಲಿ {green_pct:.1f}% ಆರೋಗ್ಯಕರ ಹಸಿರು ಪತ್ರಹರಿತ್ತು ಉಳಿದಿದ್ದು, "
            f"ಹಳದಿ/ನೆಕ್ರೋಸಿಸ್ ಒತ್ತಡ ಕೇವಲ {affected_pct:.1f}% ಮಾತ್ರ ಕಂಡುಬಂದಿದೆ. "
            + (f"ಸಾಮಾನ್ಯ ತಪಾಸಣೆ ಕೇಂದ್ರೀಕರಿಸಿದ ಭಾಗ: {top_zones_kn}." if top_zones_kn else "")
        ).strip()
    elif predicted_class == "Fusarium Wilt":
        expl_en = (
            f"High model attention anchored on {chlorosis_pct:.1f}% yellowed foliage (HSV chlorosis) and "
            f"{necrosis_pct:.1f}% necrotic tissue ({affected_pct:.1f}% affected area), concentrated around "
            f"{top_zones_en or 'the main leaflet clusters'}."
        )
        expl_kn = (
            f"ಈ ತಪಾಸಣೆಯ ಮುಖ್ಯ ಗಮನವು {chlorosis_pct:.1f}% ಹಳದಿ ಬಣ್ಣ (ಕ್ಲೋರೋಸಿಸ್) ಮತ್ತು {necrosis_pct:.1f}% "
            f"ಕಂದು ಒಣಗುವಿಕೆ ({affected_pct:.1f}% ಪೀಡಿತ ಭಾಗ) ಮೇಲೆ ಕೇಂದ್ರೀಕೃತವಾಗಿದೆ; ವಿಶೇಷವಾಗಿ "
            f"{top_zones_kn or 'ಮುಖ್ಯ ಎಲೆ ಭಾಗಗಳಲ್ಲಿ'} ಹೆಚ್ಚಿನ ತೀವ್ರತೆ ಕಂಡುಬಂದಿದೆ."
        )
    elif predicted_class == "Ascochyta Blight":
        expl_en = (
            f"Strong lesion-rim saliency centered on {necrosis_pct:.1f}% brown necrotic spots and "
            f"{chlorosis_pct:.1f}% surrounding yellowing ({affected_pct:.1f}% total affected), peaking at "
            f"{top_zones_en or 'focal leaflet spots'}."
        )
        expl_kn = (
            f"ರೋಗಲಕ್ಷಣ ನಕ್ಷೆಯು {necrosis_pct:.1f}% ಕಂದು-ಕಪ್ಪು ಚುಕ್ಕೆಗಳು ಮತ್ತು {chlorosis_pct:.1f}% ಸುತ್ತಮುತ್ತಲಿನ ಹಳದಿ "
            f"ಅಂಚುಗಳ ಮೇಲೆ ({affected_pct:.1f}% ಒಟ್ಟು ಪೀಡಿತ ಭಾಗ) ಕೇಂದ್ರೀಕೃತವಾಗಿದ್ದು, {top_zones_kn or 'ಚುಕ್ಕೆ ಭಾಗಗಳಲ್ಲಿ'} ಗರಿಷ್ಠವಾಗಿದೆ."
        )
    elif predicted_class == "Gram Pod Borer":
        expl_en = (
            f"Edge-and-texture saliency highlights potential larval feeding/bore regions alongside "
            f"{necrosis_pct:.1f}% damaged/darkened tissue and {chlorosis_pct:.1f}% yellowing "
            f"({affected_pct:.1f}% affected area), concentrated at {top_zones_en or 'pod/leaflet margins'}."
        )
        expl_kn = (
            f"ಎಲೆ ಮತ್ತು ಕಾಯಿ ಅಂಚಿನ ನಕ್ಷೆಯು ಸಂಭವನೀಯ ಹುಳು ತಿಂದ/ರಂಧ್ರ ಭಾಗಗಳು, {necrosis_pct:.1f}% ಹಾನಿಗೊಳಗಾದ ಅಂಗಾಂಶ "
            f"ಮತ್ತು {chlorosis_pct:.1f}% ಹಳದಿ ಬಣ್ಣದ ಮೇಲೆ ({affected_pct:.1f}% ಪೀಡಿತ ಭಾಗ) ಗಮನ ಕೇಂದ್ರೀಕರಿಸಿದೆ; "
            f"ಮುಖ್ಯ ಭಾಗ: {top_zones_kn or 'ಕಾಯಿ/ಎಲೆ ಅಂಚುಗಳು'}."
        )
    elif predicted_class == "Phosphorus Deficiency":
        expl_en = (
            f"Color-stress saliency highlights {necrosis_pct:.1f}% purplish/darkened marginal tinting and "
            f"{chlorosis_pct:.1f}% yellowing ({affected_pct:.1f}% stressed foliage), concentrated around "
            f"{top_zones_en or 'older lower leaflets'}."
        )
        expl_kn = (
            f"ಬಣ್ಣ-ಒತ್ತಡ ನಕ್ಷೆಯು {necrosis_pct:.1f}% ನೇರಳೆ/ಕಪ್ಪು ಅಂಚಿನ ಬಣ್ಣ ಮತ್ತು {chlorosis_pct:.1f}% ಹಳದಿ "
            f"({affected_pct:.1f}% ಒತ್ತಡದ ಭಾಗ) ಮೇಲೆ ಕೇಂದ್ರೀಕೃತವಾಗಿದ್ದು, {top_zones_kn or 'ಕೆಳಗಿನ ಹಳೆಯ ಎಲೆ ಭಾಗಗಳಲ್ಲಿ'} ಕಂಡುಬಂದಿದೆ."
        )
    else:  # Dry Root Rot
        expl_en = (
            f"Dense crimson lesion attention flags {necrosis_pct:.1f}% straw/brown foliar desiccation and "
            f"{chlorosis_pct:.1f}% yellowing ({affected_pct:.1f}% affected canopy), centered at "
            f"{top_zones_en or 'desiccated leaflet clusters'}."
        )
        expl_kn = (
            f"ತೀವ್ರ ಕೆಂಪು ಗಮನವು {necrosis_pct:.1f}% ಒಣಗಿದ ಕಂದು ಎಲೆ ಅಂಗಾಂಶ ಮತ್ತು {chlorosis_pct:.1f}% ಹಳದಿ "
            f"({affected_pct:.1f}% ಪೀಡಿತ ಭಾಗ) ಮೇಲೆ ದಾಖಲಾಗಿದ್ದು, {top_zones_kn or 'ಒಣಗಿದ ಎಲೆ ಭಾಗಗಳಲ್ಲಿ'} ಕಂಡುಬಂದಿದೆ."
        )

    uncert_en, uncert_kn = _UNCERTAINTY_NOTES.get(
        str(predicted_class),
        _UNCERTAINTY_NOTES["Healthy"],
    )

    evidence = [
        ("Chlorosis %", "ಹಳದಿ (ಕ್ಲೋರೋಸಿಸ್) %", f"{float(chlorosis_pct):.1f}%"),
        ("Necrosis %", "ನೆಕ್ರೋಸಿಸ್ / ಕಂದು %", f"{float(necrosis_pct):.1f}%"),
        ("Affected Area %", "ಒಟ್ಟು ಪೀಡಿತ ಭಾಗ %", f"{affected_pct:.1f}%"),
    ]

    return ComputedXAIResult(
        method=method,
        method_label_en=method_en,
        method_label_kn=method_kn,
        heatmap_png_bytes=png_bytes,
        heatmap_base64=heatmap_b64,
        explanation_en=expl_en,
        explanation_kn=expl_kn,
        uncertainty_en=uncert_en,
        uncertainty_kn=uncert_kn,
        evidence_metrics=evidence,
        attention_regions=regions,
    )
