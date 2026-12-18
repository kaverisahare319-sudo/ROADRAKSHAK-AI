import logging
from typing import Optional

from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile

from .config import settings
from .detector import AI_CLASSES, detector
from .schemas import AnalyzeResponse, HealthResponse, RepairCompareResponse, VideoAnalyzeResponse
from .ssim import verify_repair_pair
from .video import analyze_video_bytes

logging.basicConfig(
    level=getattr(logging, settings.log_level.upper(), logging.INFO),
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)

app = FastAPI(
    title="RoadRakshak AI Inference Service",
    description="Road damage detection service with Ultralytics YOLO and deterministic simulated fallback.",
    version="1.0.0",
)


@app.get("/")
def root() -> dict:
    return {
        "status": "ok",
        "service": "roadrakshak-ai-service",
        "health": "/health",
    }


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(
        status="ok",
        engine=detector.engine,
        modelVersion=detector.model_version,
        weightsPath=detector.weights_path,
        weightsLoaded=detector.weights_loaded,
        classes=AI_CLASSES,
    )


@app.post("/analyze", response_model=AnalyzeResponse)
async def analyze(
    file: UploadFile = File(...),
    frameTimestamp: Optional[float] = Form(default=None),
) -> AnalyzeResponse:
    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Empty image upload")

    try:
        return detector.analyze_image(image_bytes, frame_timestamp=frameTimestamp)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/analyze-video", response_model=VideoAnalyzeResponse)
async def analyze_video(
    file: UploadFile = File(...),
    interval_sec: Optional[float] = Query(default=None, ge=0.5, le=30.0),
) -> VideoAnalyzeResponse:
    video_bytes = await file.read()
    if not video_bytes:
        raise HTTPException(status_code=400, detail="Empty video upload")

    try:
        return analyze_video_bytes(video_bytes, interval_sec=interval_sec)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/compare-repair", response_model=RepairCompareResponse)
async def compare_repair(
    before_file: UploadFile = File(...),
    after_file: UploadFile = File(...),
) -> RepairCompareResponse:
    before_bytes = await before_file.read()
    after_bytes = await after_file.read()
    if not before_bytes or not after_bytes:
        raise HTTPException(status_code=400, detail="Both before_file and after_file are required")

    try:
        return verify_repair_pair(before_bytes, after_bytes)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
