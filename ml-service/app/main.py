"""FastAPI service exposing POST /predict.

Contract (validated by the Express server before anything is saved):

    { prediction, confidence, probabilities, heatmap, isMock }

MOCK_MODE=true  -> deterministic demo result, isMock always true.
MOCK_MODE=false -> real DenseNet121 inference; a missing checkpoint is a
                   503, never an invented prediction.
"""

from fastapi import FastAPI, File, HTTPException, UploadFile

from app import config, mock, predictor
from app.gradcam import compute_heatmap
from app.schemas import HealthResponse, PredictResponse

ALLOWED_TYPES = {"image/jpeg", "image/png"}

app = FastAPI(
    title="Lung Disease Prediction — ML service",
    version="1.0.0",
    description="DenseNet121 chest X-ray screening with Grad-CAM heatmaps.",
)


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(
        status="ok",
        mockMode=config.mock_mode(),
        modelLoaded=predictor.is_loaded(),
    )


@app.post("/predict", response_model=PredictResponse)
async def predict(file: UploadFile = File(...)) -> PredictResponse:
    # --- Validate the upload before anything touches the model ---
    content_type = (file.content_type or "").lower()
    if content_type not in ALLOWED_TYPES:
        raise HTTPException(status_code=400, detail="Only JPG or PNG images are supported.")

    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="The uploaded file is empty.")
    if len(data) > config.max_image_bytes():
        raise HTTPException(status_code=400, detail="Image is too large. The maximum is 10 MB.")

    try:
        image = predictor.load_image(data)
    except Exception:
        # Covers truncated files, wrong magic bytes and non-image payloads.
        raise HTTPException(status_code=400, detail="That file is not a real JPG or PNG image.")

    # --- Demo mode: always flagged, never silent ---
    if config.mock_mode():
        return PredictResponse(**mock.mock_prediction(image))

    # --- Real mode: missing weights are an error, not a fallback ---
    try:
        model = predictor.get_model()
    except predictor.ModelNotFoundError as exc:
        raise HTTPException(status_code=503, detail=str(exc))

    size = config.image_size()
    tensor = predictor.preprocess(image, size)
    prediction, confidence, probabilities = predictor.predict_tensor(model, tensor)
    heatmap = compute_heatmap(model, tensor, image, size)

    return PredictResponse(
        prediction=prediction,
        confidence=confidence,
        probabilities=probabilities,
        heatmap=heatmap,
        isMock=False,
    )
