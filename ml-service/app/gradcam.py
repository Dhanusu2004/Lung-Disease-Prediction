"""Grad-CAM heatmaps as base64 PNG strings.

Returns raw base64 (no `data:` prefix) exactly as the Express server and
the React client expect. Any failure degrades to `null` — a missing
heatmap must never break a prediction the model already made.
"""

import base64
import io

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from PIL import Image

from app import config


def last_conv_layer(model: nn.Module) -> nn.Module:
    """Last Conv2d in the network — for DenseNet121 this is
    features.denseblock4.denselayer16.conv2."""
    found = None
    for module in model.modules():
        if isinstance(module, nn.Conv2d):
            found = module
    if found is None:
        raise RuntimeError("model has no convolutional layers")
    return found


def _jet(values: np.ndarray) -> np.ndarray:
    """Classic MATLAB 'jet' colormap for values in 0..1 -> (..., 3) float 0..1."""
    r = np.clip(1.5 - np.abs(4.0 * values - 3.0), 0.0, 1.0)
    g = np.clip(1.5 - np.abs(4.0 * values - 2.0), 0.0, 1.0)
    b = np.clip(1.5 - np.abs(4.0 * values - 1.0), 0.0, 1.0)
    return np.stack([r, g, b], axis=-1)


def _encode_png(array: np.ndarray) -> str:
    buffer = io.BytesIO()
    Image.fromarray(array).save(buffer, format="PNG")
    return base64.b64encode(buffer.getvalue()).decode("ascii")


def blend(image: Image.Image, cam: np.ndarray, size: int, strength: float = 0.55) -> np.ndarray:
    """Blend the jet heatmap over the grayscale X-ray for context."""
    gray = np.asarray(
        image.convert("L").resize((size, size), Image.BILINEAR), dtype=np.float32
    ) / 255.0
    gray_rgb = np.stack([gray, gray, gray], axis=-1)

    jet = _jet(cam)
    alpha = (cam * strength)[..., None]
    blended = gray_rgb * (1.0 - alpha) + jet * alpha
    return (np.clip(blended, 0.0, 1.0) * 255).astype(np.uint8)


def compute_heatmap(
    model: nn.Module,
    tensor: torch.Tensor,
    image: Image.Image,
    size: int | None = None,
) -> str | None:
    """Run Grad-CAM for the predicted class. Returns base64 PNG or None."""
    size = size or config.image_size()
    target = last_conv_layer(model)

    activations: dict[str, torch.Tensor] = {}
    gradients: dict[str, torch.Tensor] = {}

    handle_forward = target.register_forward_hook(
        lambda _module, _inputs, output: activations.__setitem__("value", output)
    )
    handle_backward = target.register_full_backward_hook(
        lambda _module, _grad_input, grad_output: gradients.__setitem__("value", grad_output[0])
    )

    try:
        model.eval()
        inputs = tensor.clone().requires_grad_(True)

        logits = model(inputs)
        class_index = int(torch.argmax(logits, dim=1).item())

        model.zero_grad(set_to_none=True)
        logits[0, class_index].backward()

        activation = activations["value"][0]  # (C, h, w)
        gradient = gradients["value"][0]      # (C, h, w)

        # Global-average-pool the gradients -> channel weights -> weighted sum.
        weights = gradient.mean(dim=(1, 2))
        cam = torch.relu((weights[:, None, None] * activation).sum(dim=0))

        cam = F.interpolate(
            cam[None, None], size=(size, size), mode="bilinear", align_corners=False
        )[0, 0]

        cam_np = cam.detach().cpu().numpy()
        peak = float(cam_np.max())
        if not np.isfinite(peak) or peak <= 0:
            return None
        cam_np = np.clip(cam_np / peak, 0.0, 1.0)

        return _encode_png(blend(image, cam_np, size))
    except Exception:
        # A heatmap is an explanation, not the answer — never fail the request.
        return None
    finally:
        handle_forward.remove()
        handle_backward.remove()
