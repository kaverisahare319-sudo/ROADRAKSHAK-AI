import hashlib
import logging
import os
import time
from typing import Dict, List, Optional, Tuple

import cv2
import numpy as np

from .config import settings
from .schemas import AnalyzeResponse, Detection, DefectClass, EngineMode, SeverityLevel

logger = logging.getLogger("roadrakshak.ai.detector")

AI_CLASSES: List[DefectClass] = [
    "Pothole",
    "Longitudinal Crack",
    "Alligator Crack",
    "Transverse Crack",
    "Surface Deterioration",
]

# Maps RDD2022 codes or common synonyms onto our canonical 5 classes.
CLASS_ALIAS_MAP: Dict[str, DefectClass] = {
    "d00": "Longitudinal Crack",
    "longitudinal crack": "Longitudinal Crack",
    "longitudinal_crack": "Longitudinal Crack",
    "d10": "Transverse Crack",
    "transverse crack": "Transverse Crack",
    "transverse_crack": "Transverse Crack",
    "d20": "Alligator Crack",
    "alligator crack": "Alligator Crack",
    "alligator_crack": "Alligator Crack",
    "d40": "Pothole",
    "pothole": "Pothole",
    "d43": "Surface Deterioration",
    "d44": "Surface Deterioration",
    "surface deterioration": "Surface Deterioration",
    "surface_deterioration": "Surface Deterioration",
    "rutting": "Surface Deterioration",
    "raveling": "Surface Deterioration",
}

# Pretrained COCO models must NEVER be misrepresented as pothole detectors.
COCO_SENTINEL_CLASSES = {"person", "bicycle", "car", "motorcycle", "airplane", "bus", "train", "truck"}


def decode_image(image_bytes: bytes) -> np.ndarray:
    arr = np.frombuffer(image_bytes, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Unable to decode image bytes as a valid image")
    return img


def compute_box_severity(
    img: np.ndarray, bbox: List[float]
) -> Tuple[float, float, SeverityLevel]:
    """
    Grade severity (Low/Medium/High) from:
      1) Bounding-box area ratio relative to full image area
      2) Depth proxy inside the bounding box (interior darkness + contrast)
    """
    height, width = img.shape[:2]
    total_area = max(1, height * width)

    x1, y1, x2, y2 = bbox
    ix1 = max(0, min(width - 1, int(round(x1))))
    iy1 = max(0, min(height - 1, int(round(y1))))
    ix2 = max(ix1 + 1, min(width, int(round(x2))))
    iy2 = max(iy1 + 1, min(height, int(round(y2))))

    box_area = max(1, (ix2 - ix1) * (iy2 - iy1))
    area_ratio = min(1.0, box_area / total_area)

    roi = img[iy1:iy2, ix1:ix2]
    gray = cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY)

    # Darkness: deeper cavities trap shadow -> lower mean luminance
    mean_lum = float(np.mean(gray)) / 255.0
    darkness = max(0.0, min(1.0, 1.0 - mean_lum))

    # Contrast: rough edges and steep shadow transitions yield higher std dev
    std_lum = float(np.std(gray))
    contrast = max(0.0, min(1.0, std_lum / 64.0))

    depth_proxy = round(0.6 * darkness + 0.4 * contrast, 4)

    # Normalize area ratio so >= 12% frame coverage saturates area component
    area_score = min(1.0, area_ratio / 0.12)
    composite = 0.55 * area_score + 0.45 * depth_proxy

    if composite >= 0.62:
        severity: SeverityLevel = "High"
    elif composite >= 0.34:
        severity = "Medium"
    else:
        severity = "Low"

    return round(area_ratio, 4), depth_proxy, severity


def normalize_breakdown(raw_scores: Dict[str, float]) -> Dict[str, float]:
    total = sum(max(0.0, raw_scores.get(cls, 0.0)) for cls in AI_CLASSES)
    if total <= 0:
        even = round(1.0 / len(AI_CLASSES), 4)
        return {cls: even for cls in AI_CLASSES}

    normalized = {cls: round(max(0.0, raw_scores.get(cls, 0.0)) / total, 4) for cls in AI_CLASSES}
    # Fix rounding drift on the highest-scoring class so values sum closely to 1.0
    diff = round(1.0 - sum(normalized.values()), 4)
    top_cls = max(normalized, key=lambda k: normalized[k])
    normalized[top_cls] = round(max(0.0, min(1.0, normalized[top_cls] + diff)), 4)
    return normalized


class RoadDamageDetector:
    """
    Loads custom YOLO weights from YOLO_WEIGHTS when present and valid for road damage.
    Falls back to deterministic SIMULATED mode (seeded by SHA-256 of image bytes)
    whenever weights are missing or invalid.
    """

    def __init__(self) -> None:
        self.weights_path: str = settings.yolo_weights
        self.model_version: str = settings.model_version
        self.engine: EngineMode = "simulated"
        self.weights_loaded: bool = False
        self._model = None
        self._load_model()

    def _load_model(self) -> None:
        if not self.weights_path or not os.path.isfile(self.weights_path):
            logger.warning(
                "YOLO_WEIGHTS file not found at '%s'. Starting in SIMULATED mode.",
                self.weights_path,
            )
            self.engine = "simulated"
            self.weights_loaded = False
            self.model_version = f"{settings.model_version}-simulated"
            return

        try:
            from ultralytics import YOLO

            model = YOLO(self.weights_path)
            names = {str(v).strip().lower() for v in (model.names or {}).values()}
            if COCO_SENTINEL_CLASSES.issubset(names):
                logger.error(
                    "Refusing COCO pretrained weights at '%s': COCO does NOT detect potholes. "
                    "Falling back to SIMULATED mode.",
                    self.weights_path,
                )
                self.engine = "simulated"
                self.weights_loaded = False
                self.model_version = f"{settings.model_version}-simulated"
                return

            self._model = model
            self.engine = "yolo"
            self.weights_loaded = True
            self.model_version = settings.model_version
            logger.info("Loaded road-damage YOLO weights from '%s'.", self.weights_path)
        except Exception as exc:
            logger.exception("Failed loading YOLO weights (%s). Falling back to SIMULATED mode.", exc)
            self.engine = "simulated"
            self.weights_loaded = False
            self.model_version = f"{settings.model_version}-simulated"

    def _map_class_name(self, raw_name: str) -> DefectClass:
        key = raw_name.strip().lower()
        return CLASS_ALIAS_MAP.get(key, "Surface Deterioration")

    def _run_yolo(self, img: np.ndarray) -> Tuple[List[Detection], Dict[str, float]]:
        results = self._model.predict(
            source=img,
            conf=settings.confidence_threshold,
            iou=settings.iou_threshold,
            max_det=settings.max_detections,
            verbose=False,
        )
        detections: List[Detection] = []
        raw_breakdown: Dict[str, float] = {cls: 0.02 for cls in AI_CLASSES}

        if results and len(results) > 0:
            res = results[0]
            names = res.names or {}
            boxes = res.boxes
            if boxes is not None:
                for i in range(len(boxes)):
                    cls_id = int(boxes.cls[i].item())
                    conf = float(boxes.conf[i].item())
                    xyxy = [round(float(v), 2) for v in boxes.xyxy[i].tolist()]
                    mapped_cls = self._map_class_name(str(names.get(cls_id, "Surface Deterioration")))
                    area_ratio, depth_proxy, severity = compute_box_severity(img, xyxy)
                    detections.append(
                        Detection(
                            **{
                                "class": mapped_cls,
                                "bbox": xyxy,
                                "confidence": round(conf, 4),
                                "areaRatio": area_ratio,
                                "depthProxy": depth_proxy,
                                "severity": severity,
                            }
                        )
                    )
                    raw_breakdown[mapped_cls] += conf

        if not detections:
            # No box crossed threshold: provide a low-confidence surface scan result
            h, w = img.shape[:2]
            xyxy = [round(w * 0.25, 2), round(h * 0.4, 2), round(w * 0.75, 2), round(h * 0.8, 2)]
            area_ratio, depth_proxy, _ = compute_box_severity(img, xyxy)
            detections.append(
                Detection(
                    **{
                        "class": "Surface Deterioration",
                        "bbox": xyxy,
                        "confidence": 0.31,
                        "areaRatio": area_ratio,
                        "depthProxy": depth_proxy,
                        "severity": "Low",
                    }
                )
            )
            raw_breakdown["Surface Deterioration"] += 0.31

        return detections, normalize_breakdown(raw_breakdown)

    def _run_simulated(
        self, image_bytes: bytes, img: np.ndarray
    ) -> Tuple[List[Detection], Dict[str, float]]:
        """
        Deterministic simulation seeded strictly by SHA-256 of raw image bytes.
        Same image bytes ALWAYS produce identical classes, bboxes, severity, and breakdown.
        """
        digest = hashlib.sha256(image_bytes).digest()
        h, w = img.shape[:2]

        # Deterministic primary + optional secondary/tertiary detections (1 to 3 boxes)
        num_boxes = 1 + (digest[0] % 3)
        detections: List[Detection] = []
        raw_breakdown: Dict[str, float] = {}

        # Base class weights from digest bytes
        for idx, cls in enumerate(AI_CLASSES):
            raw_breakdown[cls] = 0.05 + (digest[1 + idx] / 255.0) * 0.25

        primary_idx = digest[6] % len(AI_CLASSES)
        for box_i in range(num_boxes):
            offset = box_i * 5
            cls_idx = primary_idx if box_i == 0 else (primary_idx + 1 + (digest[7 + box_i] % 4)) % len(AI_CLASSES)
            cls_name = AI_CLASSES[cls_idx]

            # Deterministic box geometry inside central/lower road region
            cx_frac = 0.25 + (digest[(8 + offset) % 32] / 255.0) * 0.50
            cy_frac = 0.32 + (digest[(9 + offset) % 32] / 255.0) * 0.46
            bw_frac = 0.14 + (digest[(10 + offset) % 32] / 255.0) * 0.32
            bh_frac = 0.12 + (digest[(11 + offset) % 32] / 255.0) * 0.28

            x1 = max(0.0, (cx_frac - bw_frac / 2.0) * w)
            y1 = max(0.0, (cy_frac - bh_frac / 2.0) * h)
            x2 = min(float(w), (cx_frac + bw_frac / 2.0) * w)
            y2 = min(float(h), (cy_frac + bh_frac / 2.0) * h)
            bbox = [round(x1, 2), round(y1, 2), round(x2, 2), round(y2, 2)]

            conf_raw = 0.62 + (digest[(12 + offset) % 32] / 255.0) * 0.33
            if box_i > 0:
                conf_raw *= 0.85
            conf = round(min(0.98, max(0.42, conf_raw)), 4)

            area_ratio, depth_proxy, severity = compute_box_severity(img, bbox)
            detections.append(
                Detection(
                    **{
                        "class": cls_name,
                        "bbox": bbox,
                        "confidence": conf,
                        "areaRatio": area_ratio,
                        "depthProxy": depth_proxy,
                        "severity": severity,
                    }
                )
            )
            raw_breakdown[cls_name] += conf * (1.8 if box_i == 0 else 0.9)

        # Sort highest-confidence detection first
        detections.sort(key=lambda d: d.confidence, reverse=True)
        return detections, normalize_breakdown(raw_breakdown)

    def analyze_image(
        self, image_bytes: bytes, frame_timestamp: Optional[float] = None
    ) -> AnalyzeResponse:
        t0 = time.perf_counter()
        img = decode_image(image_bytes)
        h, w = img.shape[:2]

        if self.engine == "yolo" and self._model is not None:
            detections, breakdown = self._run_yolo(img)
        else:
            detections, breakdown = self._run_simulated(image_bytes, img)

        # Primary defect & highest severity among detections
        severity_rank = {"Low": 1, "Medium": 2, "High": 3}
        primary = max(detections, key=lambda d: d.confidence)
        worst_severity = max(detections, key=lambda d: severity_rank[d.severity]).severity
        overall_conf = round(
            min(0.99, max(d.confidence for d in detections)),
            4,
        )

        inference_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        return AnalyzeResponse(
            detections=detections,
            defectType=primary.class_name,
            severity=worst_severity,
            breakdown=breakdown,
            confidence=overall_conf,
            engine=self.engine,
            modelVersion=self.model_version,
            inferenceMs=inference_ms,
            frameTimestamp=frame_timestamp,
            imageWidth=w,
            imageHeight=h,
        )


detector = RoadDamageDetector()
