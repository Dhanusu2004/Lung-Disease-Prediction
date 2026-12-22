"""API contract tests for POST /predict.

These assert exactly what the Express server validates before saving a
scan (server/src/mlSchema.js): { prediction, confidence, probabilities,
heatmap, isMock } with 0..1 values and a raw base64 PNG or null.
"""

import base64

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app import config, predictor
from app.main import app

client = TestClient(app)

PNG_MAGIC = b"\x89PNG\r\n\x1a\n"


def make_image(fmt: str = "PNG", size=(96, 96)) -> bytes:
    import io

    buffer = io.BytesIO()
    Image.new("RGB", size, color=(120, 130, 140)).save(buffer, format=fmt)
    return buffer.getvalue()


@pytest.fixture(autouse=True)
def clean_state(monkeypatch):
    """Every test starts with no cached model and MOCK_MODE off unless it says so."""
    monkeypatch.setenv("MOCK_MODE", "false")
    predictor.reset()
    yield
    predictor.reset()


def post_png(content=make_image(), content_type="image/png", filename="xray.png"):
    return client.post("/predict", files={"file": (filename, content, content_type)})


def assert_valid_contract(body: dict):
    assert set(body) == {"prediction", "confidence", "probabilities", "heatmap", "isMock"}
    assert body["prediction"] in ("Normal", "Pneumonia")
    assert 0.0 <= body["confidence"] <= 1.0
    assert set(body["probabilities"]) == {"Normal", "Pneumonia"}
    assert all(0.0 <= p <= 1.0 for p in body["probabilities"].values())
    # The winning probability IS the confidence.
    assert body["probabilities"][body["prediction"]] == pytest.approx(body["confidence"], abs=1e-3)
    if body["heatmap"] is not None:
        decoded = base64.b64decode(body["heatmap"])
        assert decoded.startswith(PNG_MAGIC)
        assert not body["heatmap"].startswith("data:")  # raw base64 only


def test_health_reports_mode(monkeypatch):
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["mockMode"] is False
    assert isinstance(body["modelLoaded"], bool)


def test_mock_mode_returns_demo_result(monkeypatch):
    monkeypatch.setenv("MOCK_MODE", "true")

    res = post_png()

    assert res.status_code == 200
    body = res.json()
    assert_valid_contract(body)
    assert body["isMock"] is True  # demo results are always flagged
    assert body["heatmap"] is not None


def test_mock_mode_is_deterministic_for_the_same_image(monkeypatch):
    monkeypatch.setenv("MOCK_MODE", "true")

    first = post_png().json()
    second = post_png().json()

    assert first["prediction"] == second["prediction"]
    assert first["confidence"] == second["confidence"]


def test_mock_mode_handles_jpeg_too(monkeypatch):
    monkeypatch.setenv("MOCK_MODE", "true")

    res = post_png(content=make_image("JPEG"), content_type="image/jpeg", filename="xray.jpg")

    assert res.status_code == 200
    assert res.json()["isMock"] is True


def test_real_mode_without_checkpoint_is_503(monkeypatch, tmp_path):
    monkeypatch.setenv("MOCK_MODE", "false")
    monkeypatch.setenv("MODEL_PATH", str(tmp_path / "missing.pt"))

    res = post_png()

    # Missing weights are an error — never an invented prediction.
    assert res.status_code == 503
    detail = res.json()["detail"]
    assert "checkpoint" in detail.lower()


def test_real_mode_with_checkpoint_runs_inference_and_gradcam(monkeypatch, tmp_path):
    """Full real path with a fixed-seed checkpoint: proves the model loads,
    inference runs and Grad-CAM produces a valid heatmap."""
    checkpoint = tmp_path / "random.pt"
    import torch

    torch.manual_seed(0)
    torch.save(predictor.build_model().state_dict(), checkpoint)

    monkeypatch.setenv("MOCK_MODE", "false")
    monkeypatch.setenv("MODEL_PATH", str(checkpoint))

    res = post_png()

    assert res.status_code == 200
    body = res.json()
    assert_valid_contract(body)
    assert body["isMock"] is False
    assert body["heatmap"] is not None  # Grad-CAM works even on untrained weights


def test_gradcam_pipeline_produces_a_png():
    """Deterministic unit test for the CAM math itself: a tiny model with
    all-positive weights guarantees a non-zero, non-degenerate heatmap."""
    import torch
    import torch.nn as nn

    from app.gradcam import compute_heatmap

    class TinyModel(nn.Module):
        def __init__(self):
            super().__init__()
            self.conv = nn.Conv2d(3, 4, kernel_size=3, padding=1)
            self.pool = nn.AdaptiveAvgPool2d(1)
            self.fc = nn.Linear(4, 2)
            with torch.no_grad():
                self.conv.weight.fill_(0.1)
                self.conv.bias.fill_(0.5)
                self.fc.weight.fill_(0.5)
                self.fc.bias.zero_()

        def forward(self, x):
            features = torch.relu(self.conv(x))
            return self.fc(self.pool(features).flatten(1))

    model = TinyModel().eval()
    image = Image.new("RGB", (64, 64), color=(120, 130, 140))
    tensor = predictor.preprocess(image, 64)

    heatmap = compute_heatmap(model, tensor, image, 64)

    assert heatmap is not None
    assert not heatmap.startswith("data:")
    assert base64.b64decode(heatmap).startswith(PNG_MAGIC)


def test_rejects_non_image_content_type(monkeypatch):
    monkeypatch.setenv("MOCK_MODE", "true")

    res = post_png(content=b"not an image at all", content_type="text/plain", filename="notes.txt")

    assert res.status_code == 400
    assert "JPG or PNG" in res.json()["detail"]


def test_rejects_garbage_with_an_image_content_type(monkeypatch):
    monkeypatch.setenv("MOCK_MODE", "true")

    res = post_png(content=b"definitely not png bytes, just text", content_type="image/png")

    assert res.status_code == 400
    assert "real JPG or PNG" in res.json()["detail"]


def test_rejects_empty_file(monkeypatch):
    monkeypatch.setenv("MOCK_MODE", "true")

    res = post_png(content=b"")

    assert res.status_code == 400


def test_rejects_oversized_file(monkeypatch):
    monkeypatch.setenv("MOCK_MODE", "true")

    # Valid PNG header padded past the 10 MB limit.
    payload = make_image() + b"\0" * (config.max_image_bytes() + 1024)
    res = post_png(content=payload)

    assert res.status_code == 400
    assert "too large" in res.json()["detail"].lower()


def test_missing_file_is_422():
    res = client.post("/predict")
    assert res.status_code == 422
