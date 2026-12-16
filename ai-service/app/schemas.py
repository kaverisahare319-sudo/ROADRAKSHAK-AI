from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field

DefectClass = Literal[
    "Pothole",
    "Longitudinal Crack",
    "Alligator Crack",
    "Transverse Crack",
    "Surface Deterioration",
]

SeverityLevel = Literal["Low", "Medium", "High"]
EngineMode = Literal["yolo", "simulated"]


class Detection(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    class_name: DefectClass = Field(alias="class", serialization_alias="class")
    bbox: List[float] = Field(..., min_length=4, max_length=4, description="[x1, y1, x2, y2] in pixels")
    confidence: float = Field(..., ge=0.0, le=1.0)
    areaRatio: float = Field(..., ge=0.0, le=1.0)
    depthProxy: float = Field(..., ge=0.0, le=1.0)
    severity: SeverityLevel


class AnalyzeResponse(BaseModel):
    detections: List[Detection]
    defectType: DefectClass
    severity: SeverityLevel
    breakdown: Dict[str, float]
    confidence: float = Field(..., ge=0.0, le=1.0)
    engine: EngineMode
    modelVersion: str
    inferenceMs: float = Field(..., ge=0.0)
    frameTimestamp: Optional[float] = None
    imageWidth: int
    imageHeight: int


class FrameDetectionResult(BaseModel):
    frameIndex: int
    frameTimestamp: float
    detections: List[Detection]
    defectType: DefectClass
    severity: SeverityLevel
    confidence: float
    breakdown: Dict[str, float]


class VideoAnalyzeResponse(BaseModel):
    framesAnalyzed: int
    sampleIntervalSec: float
    durationSec: float
    defectType: DefectClass
    severity: SeverityLevel
    confidence: float
    breakdown: Dict[str, float]
    detections: List[Detection]
    frames: List[FrameDetectionResult]
    engine: EngineMode
    modelVersion: str
    inferenceMs: float


class HealthResponse(BaseModel):
    status: str
    engine: EngineMode
    modelVersion: str
    weightsPath: str
    weightsLoaded: bool
    classes: List[str]


class RepairCompareResponse(BaseModel):
    ssimScore: float = Field(..., ge=0.0, le=1.0)
    surfaceChanged: bool
    repaired: bool
    afterDefectType: DefectClass
    afterSeverity: SeverityLevel
    afterConfidence: float = Field(..., ge=0.0, le=1.0)
    afterBreakdown: Dict[str, float]
    engine: EngineMode
    modelVersion: str
    inferenceMs: float = Field(..., ge=0.0)
