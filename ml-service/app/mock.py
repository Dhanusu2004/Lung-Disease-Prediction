"""Deterministic mock predictions — used ONLY when MOCK_MODE=true.

`isMock` is always True here so the UI can badge the result as a demo.
The Express server rejects mock-looking output when it comes from the
real path, and main.py never reaches this module with MOCK_MODE off.
"""

import hashlib

import numpy as np
from PIL import Image

from app import config
from app.gradcam import _jet, _encode_png
from app.predictor import CLASSES


def _seed_for(image: Image.Image) -> int:
    """Same image -> same demo result, every time."""
    digest = hashlib.sha256()
    digest.update(image.convert("L").tobytes())
    return int(digest.hexdigest()[:16], 16)


def _synthetic_heatmap(seed: int, size: int) -> str:
    """A plausible-looking jet blob so the heatmap UI can be exercised in demo mode."""
    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32) / max(size - 1, 1)

    cx, cy = float(rng.uniform(0.25, 0.75)), float(rng.uniform(0.25, 0.75))
    radius = float(rng.uniform(0.12, 0.28))
    blob = np.exp(-(((xx - cx) ** 2 + (yy - cy) ** 2) / (2 * radius**2)))
    blob += 0.15 * np.exp(-(((xx - 1 + cx) ** 2 + (yy - cy) ** 2) / (2 * (radius * 0.7) ** 2)))
    blob = np.clip(blob, 0.0, 1.0)
    blob /= float(blob.max()) or 1.0

    # Blend the jet blob over a flat grey "X-ray" background.
    grey = np.full((size, size, 3), 0.72, dtype=np.float32)
    alpha = (blob * 0.6)[..., None]
    blended = grey * (1.0 - alpha) + _jet(blob) * alpha
    return _encode_png((np.clip(blended, 0, 1) * 255).astype(np.uint8))


def mock_prediction(image: Image.Image) -> dict:
    seed = _seed_for(image)
    rng = np.random.default_rng(seed)

    winner = int(rng.integers(0, len(CLASSES)))
    confidence = float(rng.uniform(0.62, 0.97))

    other = 1.0 - confidence
    probabilities = {
        CLASSES[winner]: confidence,
        CLASSES[1 - winner]: other,
    }

    return {
        "prediction": CLASSES[winner],
        "confidence": round(confidence, 4),
        "probabilities": {k: round(v, 4) for k, v in probabilities.items()},
        "heatmap": _synthetic_heatmap(seed, config.image_size()),
        "isMock": True,
    }
