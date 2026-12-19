from pydantic_settings import BaseSettings, SettingsConfigDict 


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        protected_namespaces=("settings_",),
    )

    port: int = 8000
    log_level: str = "INFO"
    yolo_weights: str = "/app/weights/roadrakshak_yolo.pt"
    model_version: str = "roadrakshak-yolov8s-rdd2022-v1"
    confidence_threshold: float = 0.25
    iou_threshold: float = 0.45
    max_detections: int = 25
    video_sample_interval_sec: float = 2.0
    video_max_sampled_frames: int = 30


settings = Settings()
