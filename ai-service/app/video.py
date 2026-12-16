import os
import tempfile
import time
from typing import Dict, List

import cv2

from .config import settings
from .detector import AI_CLASSES, detector, normalize_breakdown
from .schemas import Detection, FrameDetectionResult, VideoAnalyzeResponse


def analyze_video_bytes(
    video_bytes: bytes,
    interval_sec: float | None = None,
) -> VideoAnalyzeResponse:
    """
    Saves incoming video bytes to a temp file, samples a frame every N seconds,
    runs the RoadDamageDetector on each sampled frame, and returns per-frame
    plus aggregated detections.
    """
    t0 = time.perf_counter()
    sample_interval = max(0.5, interval_sec or settings.video_sample_interval_sec)

    tmp_fd, tmp_path = tempfile.mkstemp(suffix=".mp4")
    try:
        with os.fdopen(tmp_fd, "wb") as f:
            f.write(video_bytes)

        cap = cv2.VideoCapture(tmp_path)
        if not cap.isOpened():
            raise ValueError("Unable to open video stream")

        fps = float(cap.get(cv2.CAP_PROP_FPS) or 0.0)
        if fps <= 0.0 or fps > 240.0:
            fps = 25.0
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        duration_sec = round(total_frames / fps, 2) if total_frames > 0 else 0.0

        step_frames = max(1, int(round(fps * sample_interval)))
        frame_results: List[FrameDetectionResult] = []
        aggregated_detections: List[Detection] = []
        agg_breakdown: Dict[str, float] = {cls: 0.0 for cls in AI_CLASSES}

        frame_idx = 0
        sampled = 0
        while sampled < settings.video_max_sampled_frames:
            cap.set(cv2.CAP_PROP_POS_FRAMES, frame_idx)
            ok, frame = cap.read()
            if not ok or frame is None:
                break

            ok_enc, buf = cv2.imencode(".jpg", frame)
            if ok_enc:
                ts_sec = round(frame_idx / fps, 2)
                res = detector.analyze_image(buf.tobytes(), frame_timestamp=ts_sec)
                frame_results.append(
                    FrameDetectionResult(
                        frameIndex=frame_idx,
                        frameTimestamp=ts_sec,
                        detections=res.detections,
                        defectType=res.defectType,
                        severity=res.severity,
                        confidence=res.confidence,
                        breakdown=res.breakdown,
                    )
                )
                aggregated_detections.extend(res.detections)
                for cls, val in res.breakdown.items():
                    agg_breakdown[cls] = agg_breakdown.get(cls, 0.0) + val
                sampled += 1

            frame_idx += step_frames
            if total_frames > 0 and frame_idx >= total_frames:
                break

        cap.release()
    finally:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)

    if not frame_results:
        raise ValueError("Video contained no decodable frames")

    severity_rank = {"Low": 1, "Medium": 2, "High": 3}
    normalized = normalize_breakdown(agg_breakdown)
    primary_defect = max(normalized, key=lambda k: normalized[k])
    worst_severity = max(frame_results, key=lambda r: severity_rank[r.severity]).severity
    overall_conf = round(max(r.confidence for r in frame_results), 4)
    total_ms = round((time.perf_counter() - t0) * 1000.0, 2)

    return VideoAnalyzeResponse(
        framesAnalyzed=len(frame_results),
        sampleIntervalSec=sample_interval,
        durationSec=duration_sec,
        defectType=primary_defect,
        severity=worst_severity,
        confidence=overall_conf,
        breakdown=normalized,
        detections=aggregated_detections[: settings.max_detections],
        frames=frame_results,
        engine=detector.engine,
        modelVersion=detector.model_version,
        inferenceMs=total_ms,
    )
