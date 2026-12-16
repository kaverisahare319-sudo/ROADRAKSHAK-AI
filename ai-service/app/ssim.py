import time
import cv2
import numpy as np

from .detector import decode_image, detector
from .schemas import RepairCompareResponse


def compute_ssim(img_a: np.ndarray, img_b: np.ndarray) -> float:
    """
    Compute Structural Similarity Index (SSIM) between two BGR images using
    Wang et al. (2004) luminance formula over an 11x11 Gaussian window.
    Returns a float in [0.0, 1.0].
    """
    gray_a = cv2.cvtColor(cv2.resize(img_a, (320, 240)), cv2.COLOR_BGR2GRAY).astype(np.float64)
    gray_b = cv2.cvtColor(cv2.resize(img_b, (320, 240)), cv2.COLOR_BGR2GRAY).astype(np.float64)

    c1 = (0.01 * 255) ** 2
    c2 = (0.03 * 255) ** 2

    mu1 = cv2.GaussianBlur(gray_a, (11, 11), 1.5)
    mu2 = cv2.GaussianBlur(gray_b, (11, 11), 1.5)

    mu1_sq = mu1 * mu1
    mu2_sq = mu2 * mu2
    mu1_mu2 = mu1 * mu2

    sigma1_sq = cv2.GaussianBlur(gray_a * gray_a, (11, 11), 1.5) - mu1_sq
    sigma2_sq = cv2.GaussianBlur(gray_b * gray_b, (11, 11), 1.5) - mu2_sq
    sigma12 = cv2.GaussianBlur(gray_a * gray_b, (11, 11), 1.5) - mu1_mu2

    numerator = (2 * mu1_mu2 + c1) * (2 * sigma12 + c2)
    denominator = (mu1_sq + mu2_sq + c1) * (sigma1_sq + sigma2_sq + c2)

    ssim_map = numerator / np.maximum(denominator, 1e-8)
    score = float(np.mean(ssim_map))
    return round(max(0.0, min(1.0, score)), 4)


def verify_repair_pair(before_bytes: bytes, after_bytes: bytes) -> RepairCompareResponse:
    t0 = time.perf_counter()
    before_img = decode_image(before_bytes)
    after_img = decode_image(after_bytes)

    ssim_score = compute_ssim(before_img, after_img)
    after_analysis = detector.analyze_image(after_bytes)

    # Surface has changed noticeably from damaged state AND no High-severity defect remains
    surface_changed = ssim_score < 0.85
    repaired = bool(surface_changed and after_analysis.severity != "High")
    total_ms = round((time.perf_counter() - t0) * 1000.0, 2)

    return RepairCompareResponse(
        ssimScore=ssim_score,
        surfaceChanged=surface_changed,
        repaired=repaired,
        afterDefectType=after_analysis.defectType,
        afterSeverity=after_analysis.severity,
        afterConfidence=after_analysis.confidence,
        afterBreakdown=after_analysis.breakdown,
        engine=after_analysis.engine,
        modelVersion=after_analysis.modelVersion,
        inferenceMs=total_ms,
    )
