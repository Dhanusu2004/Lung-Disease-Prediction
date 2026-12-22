"""Response contract.

Mirrors the Zod schema the Express server validates against
(server/src/mlSchema.js):

    { prediction, confidence, probabilities, heatmap, isMock }

confidence and every probability are 0..1; heatmap is a raw base64 PNG
string (no `data:` prefix) or null.
"""

from pydantic import BaseModel, Field, field_validator


class PredictResponse(BaseModel):
    prediction: str = Field(min_length=1, max_length=60)
    confidence: float = Field(ge=0.0, le=1.0)
    probabilities: dict[str, float] = Field(default_factory=dict)
    heatmap: str | None = None
    isMock: bool = False

    @field_validator("probabilities")
    @classmethod
    def _probabilities_in_range(cls, value: dict[str, float]) -> dict[str, float]:
        for key, prob in value.items():
            if not 0.0 <= prob <= 1.0:
                raise ValueError(f"probability for {key!r} must be between 0 and 1")
        return value


class HealthResponse(BaseModel):
    status: str
    mockMode: bool
    modelLoaded: bool
