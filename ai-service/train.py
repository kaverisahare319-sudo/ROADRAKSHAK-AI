"""
Fine-tune Ultralytics YOLO on the RDD2022 road damage dataset.

Usage:
  python train.py --data ./datasets/rdd2022/data.yaml --model yolov8s.pt --epochs 50
  python train.py --create-yaml ./datasets/rdd2022/data.yaml --dataset-root ./datasets/rdd2022
"""

import argparse
from pathlib import Path

from ultralytics import YOLO

DEFAULT_YAML = """# RDD2022 Road Damage Dataset (5-class RoadRakshak mapping)
path: {dataset_root}
train: images/train
val: images/val
test: images/test

names:
  0: Longitudinal Crack    # RDD2022 D00
  1: Transverse Crack      # RDD2022 D10
  2: Alligator Crack       # RDD2022 D20
  3: Pothole               # RDD2022 D40
  4: Surface Deterioration # RDD2022 D43/D44 or custom repair/decay
"""


def write_dataset_yaml(yaml_path: Path, dataset_root: Path) -> None:
    yaml_path.parent.mkdir(parents=True, exist_ok=True)
    yaml_path.write_text(DEFAULT_YAML.format(dataset_root=dataset_root.resolve()), encoding="utf-8")
    print(f"Wrote RDD2022 dataset config to {yaml_path}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Fine-tune YOLO on RDD2022 for RoadRakshak AI")
    parser.add_argument("--data", type=Path, default=Path("datasets/rdd2022/data.yaml"), help="Path to data.yaml")
    parser.add_argument("--model", type=str, default="yolov8s.pt", help="Base YOLO checkpoint (e.g. yolov8n.pt, yolov8s.pt)")
    parser.add_argument("--epochs", type=int, default=50)
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--batch", type=int, default=16)
    parser.add_argument("--device", type=str, default="0", help="CUDA device id or 'cpu'")
    parser.add_argument("--project", type=str, default="runs/roadrakshak")
    parser.add_argument("--name", type=str, default="rdd2022-v1")
    parser.add_argument("--create-yaml", type=Path, default=None, help="Generate a starter RDD2022 data.yaml and exit")
    parser.add_argument("--dataset-root", type=Path, default=Path("datasets/rdd2022"), help="Dataset root used with --create-yaml")
    args = parser.parse_args()

    if args.create_yaml is not None:
        write_dataset_yaml(args.create_yaml, args.dataset_root)
        return

    if not args.data.is_file():
        raise FileNotFoundError(
            f"Dataset YAML not found at '{args.data}'. Run with --create-yaml {args.data} first."
        )

    model = YOLO(args.model)
    results = model.train(
        data=str(args.data),
        epochs=args.epochs,
        imgsz=args.imgsz,
        batch=args.batch,
        device=args.device,
        project=args.project,
        name=args.name,
        patience=15,
        save=True,
    )
    print("Training complete. Best weights saved under:", Path(args.project) / args.name / "weights" / "best.pt")
    print("Results:", results)


if __name__ == "__main__":
    main()
