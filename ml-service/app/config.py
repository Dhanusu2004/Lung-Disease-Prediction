"""Runtime configuration.

A tiny .env loader keeps the dependency list small; real environment
variables always win over values read from the file. Every getter is a
function so tests (and ops) can flip MOCK_MODE / MODEL_PATH at any time.
"""

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def _load_env_file(path: Path) -> None:
    if not path.is_file():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        # Existing environment always takes precedence.
        os.environ.setdefault(key, value)


_load_env_file(ROOT / ".env")

_TRUTHY = {"1", "true", "yes", "on"}


def mock_mode() -> bool:
    """True only when MOCK_MODE is explicitly enabled."""
    return os.getenv("MOCK_MODE", "false").strip().lower() in _TRUTHY


def model_path() -> Path:
    raw = os.getenv("MODEL_PATH", "models/densenet121_chestxray.pt")
    path = Path(raw)
    return path if path.is_absolute() else ROOT / path


def image_size() -> int:
    try:
        return int(os.getenv("IMAGE_SIZE", "224"))
    except ValueError:
        return 224


def max_image_bytes() -> int:
    try:
        return int(os.getenv("MAX_IMAGE_BYTES", str(10 * 1024 * 1024)))
    except ValueError:
        return 10 * 1024 * 1024
