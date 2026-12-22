"""DenseNet121 inference.

Transfer-learning setup matches train.py exactly: pretrained DenseNet121
with the classifier head replaced by a 2-class linear layer, grayscale
X-rays expanded to 3 channels and ImageNet-normalised.

The checkpoint is loaded lazily and cached; a missing file raises
ModelNotFoundError so main.py can answer 503 instead of inventing a result.
"""

import io
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
from PIL import Image
from torchvision import models

from app import config

CLASSES = ["Normal", "Pneumonia"]

# Same normalisation train.py uses — train/serve must not drift.
IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)

_model: nn.Module | None = None


class ModelNotFoundError(RuntimeError):
    """Raised when MOCK_MODE is off and no usable checkpoint exists."""


def build_model() -> nn.Module:
    """Architecture only — no weights downloaded, no file touched."""
    model = models.densenet121(weights=None)
    model.classifier = nn.Linear(model.classifier.in_features, len(CLASSES))
    return model


def is_loaded() -> bool:
    return _model is not None


def reset() -> None:
    """Drop the cached model (used by tests)."""
    global _model
    _model = None


def get_model() -> nn.Module:
    global _model
    if _model is not None:
        return _model

    path: Path = config.model_path()
    if not path.is_file():
        raise ModelNotFoundError(
            f"Model checkpoint not found at {path}. "
            "Run train.py to create it, or set MOCK_MODE=true."
        )

    model = build_model()
    try:
        state = torch.load(path, map_location="cpu", weights_only=True)
    except TypeError:
        # Older torch without weights_only support.
        state = torch.load(path, map_location="cpu")

    # train.py saves {"model_state_dict": ..., ...}; accept a bare dict too.
    if isinstance(state, dict) and "model_state_dict" in state:
        state = state["model_state_dict"]
    model.load_state_dict(state)
    model.eval()

    _model = model
    return model


def load_image(data: bytes) -> Image.Image:
    """Decode bytes and prove they really are a JPEG or PNG."""
    image = Image.open(io.BytesIO(data))
    image.load()  # forces decode; raises on truncated/garbage data
    if image.format not in ("JPEG", "PNG"):
        raise ValueError(f"unsupported image format: {image.format}")
    return image


def preprocess(image: Image.Image, size: int | None = None) -> torch.Tensor:
    size = size or config.image_size()
    rgb = image.convert("RGB").resize((size, size), Image.BILINEAR)
    array = np.asarray(rgb, dtype=np.float32) / 255.0
    array = (array - IMAGENET_MEAN) / IMAGENET_STD
    return torch.from_numpy(array).permute(2, 0, 1).unsqueeze(0)


def predict_tensor(
    model: nn.Module, tensor: torch.Tensor
) -> tuple[str, float, dict[str, float]]:
    with torch.no_grad():
        logits = model(tensor)
        probabilities = torch.softmax(logits, dim=1)[0]

    values = [float(v) for v in probabilities.tolist()]
    best = int(np.argmax(values))
    return CLASSES[best], values[best], {name: values[i] for i, name in enumerate(CLASSES)}
