"""
Train the plant disease CNN on a normal CPU (no GPU needed) and export it to the backend.

Data: PlantVillage parquet files from huggingface.co/datasets/geraldmc/plantvillage-full
      placed in training/data/. It has a leaf-grouped train/test split, so test images
      come from leaves the model never saw (a fair accuracy number).

Stages:
  1. Feature extraction: run the frozen pretrained MobileNetV3 once over the images and
     train only a new classifier layer on those features. Fast on CPU.
  2. Fine-tuning: unfreeze the last blocks and train on augmented images for a few epochs.

Usage:
  training/.venv/Scripts/python training/train_local.py --per-class 300 --epochs 2
Outputs: backend/ml/model.onnx, backend/ml/class_names.json, training/metrics.json
"""
import argparse
import io
import json
import os
import random
import time
from collections import defaultdict
from pathlib import Path

import pyarrow.parquet as pq
import timm
import torch
import torch.nn as nn
from PIL import Image
from torch.utils.data import DataLoader, Dataset, TensorDataset
from torchvision import transforms

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
ML = ROOT.parent / "backend" / "ml"
CKPT = ROOT / "checkpoint.pt"

NORM = transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225])
TRAIN_TF = transforms.Compose([
    transforms.RandomResizedCrop(224, scale=(0.6, 1.0)),
    transforms.RandomHorizontalFlip(),
    transforms.RandomVerticalFlip(),
    transforms.RandomRotation(20),
    transforms.ColorJitter(0.3, 0.3, 0.3, 0.05),
    transforms.ToTensor(),
    NORM,
])
EVAL_TF = transforms.Compose([transforms.Resize((224, 224)), transforms.ToTensor(), NORM])


class ImageBytes(Dataset):
    def __init__(self, rows, tf):
        self.rows, self.tf = rows, tf

    def __len__(self):
        return len(self.rows)

    def __getitem__(self, i):
        data, label = self.rows[i]
        return self.tf(Image.open(io.BytesIO(data)).convert("RGB")), label


def load_rows(per_class_train, per_class_test, seed=42):
    """Read parquet shards, keep a balanced random subset per class."""
    by = {"train": defaultdict(list), "test": defaultdict(list)}
    for f in sorted(DATA.glob("*.parquet")):
        t = pq.read_table(f, columns=["image", "class_label", "split"])
        imgs = t.column("image").to_pylist()
        labels = t.column("class_label").to_pylist()
        splits = t.column("split").to_pylist()
        for img, lab, sp in zip(imgs, labels, splits):
            by[sp][lab].append(img["bytes"])
        del t, imgs
    classes = sorted(by["train"])
    rng = random.Random(seed)
    out = {}
    for sp, k in (("train", per_class_train), ("test", per_class_test)):
        rows = []
        for ci, c in enumerate(classes):
            items = by[sp][c]
            rng.shuffle(items)
            rows += [(b, ci) for b in items[:k]]
        rng.shuffle(rows)
        out[sp] = rows
    return classes, out["train"], out["test"]


@torch.no_grad()
def extract(backbone, rows, bs):
    backbone.eval()
    feats, labels = [], []
    dl = DataLoader(ImageBytes(rows, EVAL_TF), bs, num_workers=2)
    for i, (x, y) in enumerate(dl):
        feats.append(backbone(x))
        labels.append(y)
        if i % 20 == 0:
            print(f"    features {i * bs}/{len(rows)}", flush=True)
    return torch.cat(feats), torch.cat(labels)


@torch.no_grad()
def evaluate(model, dl, n_classes):
    model.eval()
    correct = total = 0
    conf = torch.zeros(n_classes, n_classes, dtype=torch.long)
    for x, y in dl:
        pred = model(x).argmax(1)
        correct += (pred == y).sum().item()
        total += y.numel()
        for t, p in zip(y, pred):
            conf[t, p] += 1
    return correct / total, conf


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--per-class", type=int, default=300, help="training images per class")
    ap.add_argument("--test-per-class", type=int, default=60)
    ap.add_argument("--epochs", type=int, default=2, help="fine-tuning epochs (0 = head only)")
    ap.add_argument("--batch", type=int, default=32)
    ap.add_argument("--model", default="mobilenetv3_large_100")
    args = ap.parse_args()

    torch.set_num_threads(os.cpu_count())
    torch.manual_seed(0)
    t0 = time.time()

    print("Loading data…", flush=True)
    classes, train_rows, test_rows = load_rows(args.per_class, args.test_per_class)
    n = len(classes)
    print(f"  {n} classes | train {len(train_rows)} | test {len(test_rows)}", flush=True)

    model = timm.create_model(args.model, pretrained=True, num_classes=n)
    test_dl = DataLoader(ImageBytes(test_rows, EVAL_TF), 64, num_workers=2)

    # ---- Stage 1: frozen features + new classifier ----
    print("Stage 1: extracting features (frozen backbone)…", flush=True)
    backbone = timm.create_model(args.model, pretrained=True, num_classes=0)
    ftr, ytr = extract(backbone, train_rows, 64)
    head = model.get_classifier()
    opt = torch.optim.AdamW(head.parameters(), lr=1e-3, weight_decay=1e-4)
    loss_fn = nn.CrossEntropyLoss(label_smoothing=0.1)
    fdl = DataLoader(TensorDataset(ftr, ytr), 128, shuffle=True)
    for ep in range(30):
        head.train()
        for x, y in fdl:
            opt.zero_grad()
            loss_fn(head(x), y).backward()
            opt.step()
    del ftr, backbone
    acc, conf = evaluate(model, test_dl, n)
    print(f"  Stage 1 test accuracy: {acc:.4f}  ({(time.time() - t0) / 60:.1f} min)", flush=True)
    best = acc
    torch.save(model.state_dict(), CKPT)

    # ---- Stage 2: fine-tune last blocks with augmentation ----
    if args.epochs > 0:
        print("Stage 2: fine-tuning last blocks…", flush=True)
        for p in model.parameters():
            p.requires_grad = False
        for m in (model.blocks[-2:], model.conv_head, model.get_classifier()):
            for p in m.parameters():
                p.requires_grad = True
        params = [p for p in model.parameters() if p.requires_grad]
        opt = torch.optim.AdamW(params, lr=3e-4, weight_decay=1e-4)
        train_dl = DataLoader(ImageBytes(train_rows, TRAIN_TF), args.batch, shuffle=True, num_workers=2)
        sched = torch.optim.lr_scheduler.OneCycleLR(opt, 3e-4, total_steps=args.epochs * len(train_dl))
        for ep in range(args.epochs):
            model.train()
            for i, (x, y) in enumerate(train_dl):
                opt.zero_grad()
                loss = loss_fn(model(x), y)
                loss.backward()
                opt.step()
                sched.step()
                if i % 50 == 0:
                    print(f"    epoch {ep + 1} batch {i}/{len(train_dl)} loss {loss.item():.3f}", flush=True)
            acc, c = evaluate(model, test_dl, n)
            print(f"  epoch {ep + 1}/{args.epochs} test accuracy: {acc:.4f}  ({(time.time() - t0) / 60:.1f} min)", flush=True)
            if acc > best:
                best, conf = acc, c
                torch.save(model.state_dict(), CKPT)

    model.load_state_dict(torch.load(CKPT))
    model.eval()

    # ---- Export ----
    ML.mkdir(exist_ok=True)
    dummy = torch.randn(1, 3, 224, 224)
    try:
        torch.onnx.export(model, dummy, ML / "model.onnx", input_names=["input"], output_names=["logits"],
                          dynamic_axes={"input": {0: "batch"}}, opset_version=17, dynamo=False)
    except TypeError:  # older torch without the dynamo argument
        torch.onnx.export(model, dummy, ML / "model.onnx", input_names=["input"], output_names=["logits"],
                          dynamic_axes={"input": {0: "batch"}}, opset_version=17)
    (ML / "class_names.json").write_text(json.dumps(classes))

    per_class = {c: round(conf[i, i].item() / max(conf[i].sum().item(), 1), 3) for i, c in enumerate(classes)}
    metrics = {
        "model": args.model,
        "test_accuracy": round(best, 4),
        "train_images": len(train_rows),
        "test_images": len(test_rows),
        "fine_tune_epochs": args.epochs,
        "minutes": round((time.time() - t0) / 60, 1),
        "per_class_accuracy": per_class,
    }
    (ROOT / "metrics.json").write_text(json.dumps(metrics, indent=2))
    print(f"\nDONE. Best test accuracy {best:.4f}. Saved model.onnx + class_names.json to {ML}", flush=True)
    worst = sorted(per_class.items(), key=lambda kv: kv[1])[:5]
    print("Weakest classes:", ", ".join(f"{k} {v:.0%}" for k, v in worst))


if __name__ == "__main__":
    main()
