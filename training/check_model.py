"""Check a trained model before using it in the app.

Usage:  python training/check_model.py [optional_test_image.jpg]

Checks that model.onnx and class_names.json exist in backend/ml/, that they match,
that every class has advice in disease_info.json, and runs one prediction.
"""
import json
import sys
from pathlib import Path
from app.cnn import CNNClassifier
import numpy as np

ML = Path(__file__).resolve().parent.parent / "backend" / "ml"
model_path, names_path, info_path = ML / "model.onnx", ML / "class_names.json", ML / "disease_info.json"

for p in (model_path, names_path):
    if not p.exists():
        sys.exit(f"Missing {p}. Train in Colab and copy model.onnx + class_names.json here.")

import onnxruntime as ort

sess = ort.InferenceSession(str(model_path), providers=["CPUExecutionProvider"])
names = json.loads(names_path.read_text())
info = json.loads(info_path.read_text())

inp = sess.get_inputs()[0]
print(f"Input: {inp.name} {inp.shape}")
nchw = inp.shape[1] == 3
dummy = np.zeros((1, 3, 224, 224) if nchw else (1, 224, 224, 3), np.float32)
n_out = sess.run(None, {inp.name: dummy})[0].shape[-1]
print(f"Model outputs {n_out} classes, class_names.json has {len(names)}")
if n_out != len(names):
    sys.exit("MISMATCH: class_names.json does not belong to this model.")

missing = [n for n in names if n not in info]
print(f"Advice available for {len(names) - len(missing)}/{len(names)} classes")
for m in missing:
    print(f"  no advice (VLM will write it): {m}")

if len(sys.argv) > 1:
    sys.path.insert(0, str(ML.parent))
    from PIL import Image
    

    for name, p in CNNClassifier().predict(Image.open(sys.argv[1])):
        print(f"  {p:6.1%}  {name}")

print("OK - restart the backend to use the model.")
