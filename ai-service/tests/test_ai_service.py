import os
import tempfile

import cv2
import numpy as np
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def _make_test_png(seed: int = 42, width: int = 320, height: int = 240) -> bytes:
    rng = np.random.default_rng(seed)
    img = rng.integers(90, 170, size=(height, width, 3), dtype=np.uint8)
    # Dark pothole-like patch in center so depth proxy sees darkness & edge contrast
    cv2.circle(img, (width // 2, height // 2), 45, (25, 25, 25), -1)
    ok, buf = cv2.imencode(".png", img)
    assert ok
    return buf.tobytes()


def _make_test_video_bytes(frames: int = 30, fps: float = 10.0) -> bytes:
    fd, path = tempfile.mkstemp(suffix=".avi")
    os.close(fd)
    try:
        fourcc = cv2.VideoWriter_fourcc(*"MJPG")
        writer = cv2.VideoWriter(path, fourcc, fps, (320, 240))
        assert writer.isOpened()
        for i in range(frames):
            frame = np.full((240, 320, 3), 130, dtype=np.uint8)
            cv2.circle(frame, (100 + i * 2, 120), 35, (20, 20, 20), -1)
            writer.write(frame)
        writer.release()
        with open(path, "rb") as f:
            return f.read()
    finally:
        if os.path.exists(path):
            os.remove(path)


def test_health_reports_simulated_mode_when_weights_missing():
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["engine"] == "simulated"
    assert body["weightsLoaded"] is False
    assert len(body["classes"]) == 5


def test_analyze_is_deterministic_in_simulated_mode():
    png_bytes = _make_test_png(seed=101)
    r1 = client.post(
        "/analyze",
        files={"file": ("road.png", png_bytes, "image/png")},
        data={"frameTimestamp": "1234.5"},
    )
    r2 = client.post(
        "/analyze",
        files={"file": ("road.png", png_bytes, "image/png")},
        data={"frameTimestamp": "1234.5"},
    )
    assert r1.status_code == 200
    assert r2.status_code == 200

    b1 = r1.json()
    b2 = r2.json()
    assert b1["engine"] == "simulated"
    assert b1["defectType"] == b2["defectType"]
    assert b1["severity"] == b2["severity"]
    assert b1["breakdown"] == b2["breakdown"]
    assert b1["detections"] == b2["detections"]
    assert b1["frameTimestamp"] == 1234.5
    assert "modelVersion" in b1
    assert b1["inferenceMs"] >= 0
    assert abs(sum(b1["breakdown"].values()) - 1.0) < 0.02


def test_analyze_rejects_invalid_image_bytes():
    res = client.post(
        "/analyze",
        files={"file": ("bad.png", b"not-an-image", "image/png")},
    )
    assert res.status_code == 400


def test_analyze_video_samples_frames_and_aggregates():
    video_bytes = _make_test_video_bytes(frames=30, fps=10.0)
    res = client.post(
        "/analyze-video?interval_sec=1.0",
        files={"file": ("dashcam.avi", video_bytes, "video/x-msvideo")},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["engine"] == "simulated"
    assert body["framesAnalyzed"] >= 2
    assert len(body["frames"]) == body["framesAnalyzed"]
    assert abs(sum(body["breakdown"].values()) - 1.0) < 0.02


def test_compare_repair_computes_ssim_and_repair_status():
    before_png = _make_test_png(seed=101)
    # Clean uniform asphalt patch -> substantially different from pothole image
    clean_patch = np.full((240, 320, 3), 145, dtype=np.uint8)
    ok, after_buf = cv2.imencode(".png", clean_patch)
    assert ok

    same_res = client.post(
        "/compare-repair",
        files={
            "before_file": ("before.png", before_png, "image/png"),
            "after_file": ("after.png", before_png, "image/png"),
        },
    )
    assert same_res.status_code == 200
    assert same_res.json()["ssimScore"] > 0.99
    assert same_res.json()["repaired"] is False

    diff_res = client.post(
        "/compare-repair",
        files={
            "before_file": ("before.png", before_png, "image/png"),
            "after_file": ("after.png", after_buf.tobytes(), "image/png"),
        },
    )
    assert diff_res.status_code == 200
    assert diff_res.json()["ssimScore"] < 0.85
    assert diff_res.json()["surfaceChanged"] is True

