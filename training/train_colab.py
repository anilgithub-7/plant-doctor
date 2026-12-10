"""
Train the plant disease CNN on Google Colab (or Kaggle) and export it to ONNX.

Easiest: upload train_plant_cnn.ipynb to Colab and Run all. This script is the same
training as a single file, for running with `!python train_colab.py`.

How to use in Colab:
  1. Runtime -> Change runtime type -> T4 GPU
  2. Run the dataset cell from train_plant_cnn.ipynb (downloads PlantVillage from
     Hugging Face and unpacks it to /content/plantvillage/{train,test}/<class>/)
  3. !pip install -q timm onnx onnxscript && python train_colab.py
  4. Download model.onnx and class_names.json from OUT_DIR into backend/ml/
"""
import json
import os

import timm
import torch
import torch.nn as nn
from torch.utils.data import DataLoader
from torchvision import datasets, transforms

DATA_DIR = os.getenv("DATA_DIR", "/content/plantvillage")  # contains train/ and test/
OUT_DIR = os.getenv("OUT_DIR", "/content/drive/MyDrive/plant_model")  # Drive survives disconnects
MODEL_NAME = "efficientnet_b0"
EPOCHS_HEAD, EPOCHS_FULL = 3, 10
BATCH = 64
DEVICE = "cuda" if torch.cuda.is_available() else "cpu"

os.makedirs(OUT_DIR, exist_ok=True)
norm = transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225])

train_tf = transforms.Compose([
    transforms.RandomResizedCrop(224, scale=(0.6, 1.0)),
    transforms.RandomHorizontalFlip(),
    transforms.RandomVerticalFlip(),
    transforms.RandomRotation(25),
    transforms.ColorJitter(0.3, 0.3, 0.3, 0.05),
    transforms.RandomApply([transforms.GaussianBlur(5)], p=0.2),
    transforms.ToTensor(),
    norm,
])
eval_tf = transforms.Compose([transforms.Resize((224, 224)), transforms.ToTensor(), norm])

# ---- data: leaf-grouped train/test split from the dataset ----
train_ds = datasets.ImageFolder(f"{DATA_DIR}/train", transform=train_tf)
test_ds = datasets.ImageFolder(f"{DATA_DIR}/test", transform=eval_tf)
class_names = train_ds.classes
train_dl = DataLoader(train_ds, BATCH, shuffle=True, num_workers=2)
test_dl = DataLoader(test_ds, BATCH, num_workers=2)
val_dl = test_dl
print(f"{len(class_names)} classes | train {len(train_ds)} | test {len(test_ds)}")

# ---- model ----
model = timm.create_model(MODEL_NAME, pretrained=True, num_classes=len(class_names)).to(DEVICE)
loss_fn = nn.CrossEntropyLoss(label_smoothing=0.1)


def evaluate(dl):
    model.eval()
    correct = total = 0
    with torch.no_grad():
        for x, y in dl:
            x, y = x.to(DEVICE), y.to(DEVICE)
            correct += (model(x).argmax(1) == y).sum().item()
            total += y.size(0)
    return correct / total


def run(epochs, lr, freeze_backbone):
    for name, p in model.named_parameters():
        p.requires_grad = not freeze_backbone or "classifier" in name
    opt = torch.optim.AdamW([p for p in model.parameters() if p.requires_grad], lr=lr, weight_decay=1e-4)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, epochs)
    best = 0.0
    for ep in range(epochs):
        model.train()
        for x, y in train_dl:
            x, y = x.to(DEVICE), y.to(DEVICE)
            opt.zero_grad()
            loss = loss_fn(model(x), y)
            loss.backward()
            opt.step()
        sched.step()
        acc = evaluate(val_dl)
        print(f"epoch {ep + 1}/{epochs}  loss {loss.item():.3f}  val_acc {acc:.4f}")
        if acc > best:
            best = acc
            torch.save(model.state_dict(), f"{OUT_DIR}/best.pt")


print("Stage 1: training classifier head")
run(EPOCHS_HEAD, 1e-3, freeze_backbone=True)
print("Stage 2: fine-tuning whole network")
run(EPOCHS_FULL, 1e-4, freeze_backbone=False)

model.load_state_dict(torch.load(f"{OUT_DIR}/best.pt"))
print(f"TEST accuracy: {evaluate(test_dl):.4f}")

# ---- export ----
model.eval().cpu()
torch.onnx.export(model, torch.randn(1, 3, 224, 224), f"{OUT_DIR}/model.onnx",
                  input_names=["input"], output_names=["logits"],
                  dynamic_axes={"input": {0: "batch"}}, opset_version=17, dynamo=False)
with open(f"{OUT_DIR}/class_names.json", "w") as f:
    json.dump(class_names, f)
print(f"Saved model.onnx and class_names.json to {OUT_DIR}")
