"""Train DenseNet121 on the Kaggle Chest X-Ray Pneumonia dataset.

Transfer learning in two phases:
  1. freeze the backbone, train the new 2-class head
  2. unfreeze everything and fine-tune at a lower learning rate

At the end it evaluates on the TEST set and prints accuracy, per-class
precision / recall / F1 and the confusion matrix, then saves a checkpoint
the API service can load (see app/predictor.py).

Dataset layout (the Kaggle "chest-xray-pneumonia" archive):

    data/
      train/NORMAL/*.jpeg      train/PNEUMONIA/*.jpeg
      test/NORMAL/*.jpeg       test/PNEUMONIA/*.jpeg
      val/NORMAL/*.jpeg        val/PNEUMONIA/*.jpeg

Usage:
    python train.py --data-dir data --out models/densenet121_chestxray.pt
"""

import argparse
import time
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
from torch.utils.data import DataLoader
from torchvision import datasets, models, transforms

CLASSES = ["Normal", "Pneumonia"]

IMAGENET_MEAN = [0.485, 0.456, 0.406]
IMAGENET_STD = [0.229, 0.224, 0.225]


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--data-dir", default="data", help="root containing train/ test/ val/ folders")
    parser.add_argument("--out", default="models/densenet121_chestxray.pt", help="checkpoint path to write")
    parser.add_argument("--image-size", type=int, default=224)
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--workers", type=int, default=0, help=0 is safest on Windows)
    parser.add_argument("--head-epochs", type=int, default=3, help="epochs training the frozen backbone's head")
    parser.add_argument("--epochs", type=int, default=5, help="fine-tuning epochs")
    parser.add_argument("--head-lr", type=float, default=1e-3)
    parser.add_argument("--lr", type=float, default=1e-4)
    return parser.parse_args()


def make_loaders(data_dir: Path, batch_size: int, image_size: int, workers: int):
    train_tf = transforms.Compose(
        [
            transforms.Resize(int(image_size * 1.15)),
            transforms.RandomResizedCrop(image_size, scale=(0.7, 1.0)),
            transforms.RandomHorizontalFlip(),
            transforms.ToTensor(),
            transforms.Normalize(IMAGENET_MEAN, IMAGENET_STD),
        ]
    )
    eval_tf = transforms.Compose(
        [
            transforms.Resize((image_size, image_size)),
            transforms.ToTensor(),
            transforms.Normalize(IMAGENET_MEAN, IMAGENET_STD),
        ]
    )

    def folder(split: str, tfm, required: bool):
        path = data_dir / split
        if not path.is_dir():
            if required:
                raise SystemExit(
                    f"Missing dataset folder: {path}\n"
                    "Download it first:\n"
                    "  kaggle datasets download -d paultimothymooney/chest-xray-pneumonia\n"
                    "  unzip chest-xray-pneumonia.zip -d data\n"
                    "  (the archive creates data/chest_xray/{train,test,val} — point --data-dir there)"
                )
            return None
        return datasets.ImageFolder(path, transform=tfm)

    train_set = folder("train", train_tf, required=True)
    test_set = folder("test", eval_tf, required=True)
    val_set = folder("val", eval_tf, required=False)

    # ImageFolder sorts folder names alphabetically: NORMAL -> 0, PNEUMONIA -> 1.
    if train_set.classes != ["NORMAL", "PNEUMONIA"]:
        raise SystemExit(
            f"Expected class folders NORMAL/ and PNEUMONIA/, found {train_set.classes}"
        )

    common = dict(batch_size=batch_size, num_workers=workers, pin_memory=torch.cuda.is_available())
    train_loader = DataLoader(train_set, shuffle=True, drop_last=False, **common)
    test_loader = DataLoader(test_set, shuffle=False, **common)
    val_loader = DataLoader(val_set, shuffle=False, **common) if val_set else None
    return train_loader, test_loader, val_loader, len(train_set)


def class_weights(train_set) -> torch.Tensor:
    """Inverse-frequency weights — PNEUMONIA outnumbers NORMAL in this dataset."""
    counts = np.bincount(np.array(train_set.targets), minlength=len(CLASSES)).astype(np.float64)
    counts = np.maximum(counts, 1)
    weights = counts.sum() / (len(CLASSES) * counts)
    return torch.tensor(weights, dtype=torch.float32)


def run_epochs(model, loader, criterion, optimizer, device, epochs: int, label: str) -> None:
    model.train()
    for epoch in range(1, epochs + 1):
        started = time.time()
        total = correct = running = 0
        for images, targets in loader:
            images, targets = images.to(device), targets.to(device)

            optimizer.zero_grad(set_to_none=True)
            outputs = model(images)
            loss = criterion(outputs, targets)
            loss.backward()
            optimizer.step()

            running += loss.item() * images.size(0)
            correct += int((outputs.argmax(dim=1) == targets).sum())
            total += images.size(0)

        print(
            f"  [{label}] epoch {epoch}/{epochs}  "
            f"loss {running / max(total, 1):.4f}  acc {correct / max(total, 1):.4f}  "
            f"({time.time() - started:.1f}s)"
        )


@torch.no_grad()
def collect_predictions(model, loader, device):
    model.eval()
    y_true, y_pred = [], []
    for images, targets in loader:
        outputs = model(images.to(device))
        y_pred.extend(outputs.argmax(dim=1).cpu().tolist())
        y_true.extend(targets.tolist())
    return np.asarray(y_true), np.asarray(y_pred)


def classification_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict:
    """Accuracy, per-class precision/recall/F1, macro averages and the
    confusion matrix — computed directly so scikit-learn isn't required."""
    n = len(CLASSES)
    confusion = np.zeros((n, n), dtype=np.int64)
    for truth, pred in zip(y_true, y_pred):
        confusion[truth, pred] += 1

    accuracy = float((y_true == y_pred).mean()) if len(y_true) else 0.0

    per_class = {}
    for i, name in enumerate(CLASSES):
        tp = float(confusion[i, i])
        fp = float(confusion[:, i].sum() - tp)
        fn = float(confusion[i, :].sum() - tp)
        support = int(confusion[i, :].sum())
        precision = tp / (tp + fp) if (tp + fp) else 0.0
        recall = tp / (tp + fn) if (tp + fn) else 0.0
        f1 = 2 * precision * recall / (precision + recall) if (precision + recall) else 0.0
        per_class[name] = {
            "precision": precision,
            "recall": recall,
            "f1": f1,
            "support": support,
        }

    macro = {
        key: float(np.mean([per_class[name][key] for name in CLASSES]))
        for key in ("precision", "recall", "f1")
    }

    return {
        "accuracy": accuracy,
        "perClass": per_class,
        "macro": macro,
        "confusionMatrix": confusion.tolist(),
        "support": int(len(y_true)),
    }


def print_report(metrics: dict) -> None:
    print("\n" + "=" * 64)
    print("TEST SET RESULTS")
    print("=" * 64)
    print(f"Accuracy: {metrics['accuracy']:.4f}   (n={metrics['support']})")
    print(f"Macro precision: {metrics['macro']['precision']:.4f}  "
          f"recall: {metrics['macro']['recall']:.4f}  F1: {metrics['macro']['f1']:.4f}")

    print("\nConfusion matrix (rows = actual, cols = predicted):")
    header = f"{'':>12}" + "".join(f"{c:>12}" for c in CLASSES)
    print(header)
    for i, name in enumerate(CLASSES):
        row = "".join(f"{v:>12}" for v in metrics["confusionMatrix"][i])
        print(f"{name:>12}{row}")

    print("\nPer-class metrics:")
    print(f"{'class':>12} {'precision':>10} {'recall':>10} {'f1':>10} {'support':>9}")
    for name in CLASSES:
        m = metrics["perClass"][name]
        print(f"{name:>12} {m['precision']:>10.4f} {m['recall']:>10.4f} {m['f1']:>10.4f} {m['support']:>9}")
    print("=" * 64)


def main() -> None:
    args = parse_args()
    data_dir = Path(args.data_dir)
    out_path = Path(args.out)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"device: {device}")

    train_loader, test_loader, val_loader, train_size = make_loaders(
        data_dir, args.batch_size, args.image_size, args.workers
    )
    train_set = train_loader.dataset
    print(f"train images: {train_size}  test images: {len(test_loader.dataset)}")

    model = models.densenet121(weights=models.DenseNet121_Weights.IMAGENET1K_V1)
    model.classifier = nn.Linear(model.classifier.in_features, len(CLASSES))
    model = model.to(device)

    criterion = nn.CrossEntropyLoss(weight=class_weights(train_set).to(device))

    # Phase 1 — frozen backbone, train only the new head.
    print(f"\nphase 1: head only ({args.head_epochs} epochs, lr={args.head_lr})")
    for param in model.features.parameters():
        param.requires_grad = False
    head_params = [p for p in model.parameters() if p.requires_grad]
    run_epochs(
        model,
        train_loader,
        criterion,
        torch.optim.Adam(head_params, lr=args.head_lr),
        device,
        args.head_epochs,
        "head",
    )

    # Phase 2 — unfreeze and fine-tune the whole network.
    print(f"\nphase 2: fine-tune all layers ({args.epochs} epochs, lr={args.lr})")
    for param in model.parameters():
        param.requires_grad = True
    run_epochs(
        model,
        train_loader,
        criterion,
        torch.optim.Adam(model.parameters(), lr=args.lr),
        device,
        args.epochs,
        "finetune",
    )

    # Final evaluation on the held-out test set.
    y_true, y_pred = collect_predictions(model, test_loader, device)
    metrics = classification_metrics(y_true, y_pred)
    print_report(metrics)

    if val_loader is not None and len(val_loader.dataset):
        v_true, v_pred = collect_predictions(model, val_loader, device)
        val_metrics = classification_metrics(v_true, v_pred)
        print(f"\n(validation split accuracy: {val_metrics['accuracy']:.4f} — "
              f"n={val_metrics['support']}, kept for reference only)")

    out_path.parent.mkdir(parents=True, exist_ok=True)
    torch.save(
        {
            "model_state_dict": model.state_dict(),
            "classes": CLASSES,
            "image_size": args.image_size,
            "metrics": metrics,
            "trainedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        },
        out_path,
    )
    print(f"\nsaved checkpoint -> {out_path}")


if __name__ == "__main__":
    main()
