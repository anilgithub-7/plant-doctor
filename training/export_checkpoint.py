"""Export training/checkpoint.pt (best model from train_local.py) to backend/ml/model.onnx without training.

Usage: training/.venv/Scripts/python training/export_checkpoint.py
"""
import json
from pathlib import Path

import pyarrow.parquet as pq
import timm
import torch

ROOT = Path(__file__).resolve().parent
ML = ROOT.parent / "backend" / "ml"

# Class order = sorted class labels, exactly as train_local.py builds it.
labels = set()
for f in sorted((ROOT / "data").glob("*.parquet")):
    labels.update(pq.read_table(f, columns=["class_label"]).column("class_label").to_pylist())
classes = sorted(labels)

model = timm.create_model("mobilenetv3_large_100", pretrained=False, num_classes=len(classes))
model.load_state_dict(torch.load(ROOT / "checkpoint.pt", map_location="cpu"))
model.eval()

torch.onnx.export(model, torch.randn(1, 3, 224, 224), ML / "model.onnx", input_names=["input"],
                  output_names=["logits"], dynamic_axes={"input": {0: "batch"}}, opset_version=17, dynamo=False)
(ML / "class_names.json").write_text(json.dumps(classes))
print(f"Exported {len(classes)} classes to {ML / 'model.onnx'}")
