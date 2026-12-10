Put your trained model files here (from `training/train_colab.py`):

- `model.onnx`
- `class_names.json`

Without them the app still works: every image is sent to the local VLM (Ollama).

`disease_info.json` holds reviewed advice for each CNN class. Classes missing from it get advice written by the VLM.
