"""CNN classifier (ONNX). Works without a model file: it just reports itself as unavailable."""
import json

import numpy as np
from PIL import Image
import onnxruntime as ort
from .config import CLASS_NAMES_PATH, MODEL_PATH

MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)




class CNNClassifier:
    def __init__(self):
        self.session = None
        self.class_names = []
        if MODEL_PATH.exists() and CLASS_NAMES_PATH.exists():
            

            self.session = ort.InferenceSession(str(MODEL_PATH), providers=["CPUExecutionProvider"])
            self.class_names = json.loads(CLASS_NAMES_PATH.read_text())
            print(f"[cnn] loaded {MODEL_PATH.name} with {len(self.class_names)} classes")
        else:
            print("[cnn] no model found in backend/ml/ - every image will go to the VLM")

    @property
    def available(self) -> bool:
        return self.session is not None

    def predict(self, image: Image.Image, top_k: int = 3):
        """Return [(class_name, probability), ...] sorted best first."""
        img = image.convert("RGB").resize((224, 224))
        x = (np.asarray(img, dtype=np.float32) / 255.0 - MEAN) / STD
        inp = self.session.get_inputs()[0]
        # PyTorch exports use NCHW; Keras exports use NHWC.
        x = x.transpose(2, 0, 1)[None] if inp.shape[1] == 3 else x[None]

        input_name = inp.name
        logits = self.session.run(None, {input_name: x})[0][0]
        probs = np.exp(logits - logits.max())
        probs /= probs.sum()

        idx = probs.argsort()[::-1][:top_k]
        return [(self.class_names[i], float(probs[i])) for i in idx]
