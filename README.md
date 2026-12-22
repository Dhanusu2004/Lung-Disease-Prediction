# Lung Disease Prediction

AI-assisted chest X-ray screening: a React frontend, an Express/ MongoDB API
and a FastAPI + PyTorch ML service.

> **Screening support only, not a medical diagnosis. Consult a doctor.**

```
Lung Disease Prediction/
├─ client/       React (Vite + Tailwind) SPA          → http://localhost:5173
├─ server/       Express REST API (JWT, MongoDB)      → http://localhost:5000
└─ ml-service/   FastAPI + PyTorch inference          → http://localhost:8000
```

The browser never talks to the ML service directly. The React app calls the
Express API, and the API calls the ML service server-to-server.

---

## Prerequisites

| Tool | Version | Used by |
|---|---|---|
| Node.js | 20.19+ | `client`, `server` |
| MongoDB | 6+ (or a free Atlas cluster) | `server` |
| Python | 3.12+ | `ml-service` |
| Kaggle account | — | dataset download for `train.py` |

---

## 1. Client (`client/`)

```bash
cd client
cp .env.example .env      # Windows: copy .env.example .env
npm install
npm run dev               # http://localhost:5173
```

`.env`:

```
VITE_API_URL=http://localhost:5000
```

Production build: `npm run build` (outputs `client/dist`).

---

## 2. Server (`server/`)

```bash
cd server
cp .env.example .env      # Windows: copy .env.example .env
npm install
```

`.env` — required values:

```
MONGO_URI=mongodb://localhost:27017/lung-disease-prediction
JWT_SECRET=<long random string>     # e.g. node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Everything else has sensible defaults (see `server/.env.example`): port `5000`,
allowed CORS origins, ML service URL, upload folder, login rate limit.

```bash
npm test      # Jest + Supertest against an in-memory MongoDB (no DB setup needed)
npm run dev   # API on http://localhost:5000
npm start     # production
```

**Endpoints**

| Method | Path | Notes |
|---|---|---|
| POST | `/api/auth/register` | `{ name, email, password }` → `{ token, user }` |
| POST | `/api/auth/login` | `{ email, password }` → `{ token, user }` (rate-limited) |
| GET/PUT | `/api/auth/me` | current user / update profile |
| POST | `/api/scans` | multipart: `image` (JPG/PNG ≤10 MB) + patient details |
| GET | `/api/scans` | `?page&limit&search&result&from&to` → `{ scans, total, page, limit }` |
| GET | `/api/scans/:id` | single scan |
| GET | `/api/scans/:id/image` | original image (auth required) |
| GET | `/api/scans/:id/report` | generated PDF report |
| DELETE | `/api/scans/:id` | deletes scan + stored image |
| GET | `/api/stats` | `{ totalScans, byClass, recent }` |
| GET | `/api/health` | liveness probe |

Security: helmet, CORS allowlist, per-IP login rate limiting, Zod validation,
JWT auth on every scan/stats route, magic-byte file validation (extension and
MIME type are not trusted), uploads stored in `server/storage/uploads/` which
is never served statically, and users can only ever see their own scans —
another user's scan ID returns `404`.

---

## 3. ML service (`ml-service/`)

```bash
cd ml-service
python -m venv .venv
.venv\Scripts\activate            # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

### Mock mode (no model needed)

```
MOCK_MODE=true
```

```bash
uvicorn app.main:app --port 8000
```

Every response is a deterministic demo result with `isMock: true`.

### Real mode (train the model first)

1. Download the Kaggle dataset
   [Chest X-Ray Pneumonia](https://www.kaggle.com/datasets/paultimothymooney/chest-xray-pneumonia)
   (requires the Kaggle CLI: `pip install kaggle`, API token in `~/.kaggle/kaggle.json`):

   ```bash
   kaggle datasets download -d paultimothymooney/chest-xray-pneumonia
   unzip chest-xray-pneumonia.zip -d data
   # the archive creates data/chest_xray/{train,test,val}
   ```

2. Train DenseNet121 (transfer learning, two phases: frozen head → full
   fine-tune). It prints accuracy, per-class precision/recall/F1 and the
   confusion matrix on the **test set**, then writes the checkpoint:

   ```bash
   python train.py --data-dir data/chest_xray --out models/densenet121_chestxray.pt
   ```

3. Run the service with `MOCK_MODE=false` (the default):

   ```bash
   uvicorn app.main:app --port 8000
   ```

**Contract** — `POST /predict` (multipart field `file`):

```json
{
  "prediction": "Pneumonia",
  "confidence": 0.93,
  "probabilities": { "Normal": 0.07, "Pneumonia": 0.93 },
  "heatmap": "<base64 PNG, no data: prefix, or null>",
  "isMock": false
}
```

With `MOCK_MODE=false` and no checkpoint, `/predict` returns **503** — it
never falls back to a fake result. `isMock` is `true` only in mock mode.

Tests:

```bash
pytest
```

---

## Running everything

Three terminals:

```bash
# 1 — ML service
cd ml-service && .venv\Scripts\activate && uvicorn app.main:app --port 8000

# 2 — API
cd server && npm run dev                      # needs MongoDB running

# 3 — frontend
cd client && npm run dev                      # http://localhost:5173
```

Health checks: `GET :5000/api/health` and `GET :8000/health`.

---

## Tests

| Where | Command | Covers |
|---|---|---|
| `server/` | `npm test` | auth, ownership isolation, upload validation (magic bytes, 10 MB), filters/pagination, image & PDF delivery, stats shape — runs on an in-memory MongoDB |
| `ml-service/` | `pytest` | mock mode contract, determinism, real-mode 503, Grad-CAM output, upload rejection |
| `client/` | `npm run build` | production build |

---

## Troubleshooting

**`ImportError: DLL load failed ... An Application Control policy has blocked this file`
when importing torch (Windows)** — this machine has **Smart App Control**
enforced, which blocks unsigned DLLs that lack cloud reputation. Options:

1. Use an older, widely installed torch build (`pip install "torch==2.6.0+cpu"
   "torchvision==0.21.0+cpu" --index-url https://download.pytorch.org/whl/cpu`) —
   usually enough, because those binaries already have reputation.
2. Or turn Smart App Control **off** (Windows Security → App & browser control →
   Smart App Control). Note: Microsoft only allows re-enabling it by resetting
   Windows, so this is a one-way decision.

**CORS errors in the browser** — add your exact dev origin to `CLIENT_ORIGINS`
in `server/.env`. `localhost` and `127.0.0.1` are different browser origins.

**`The screening service is unreachable` on upload** — the API cannot reach the
ML service; check `ML_SERVICE_URL` in `server/.env` and that uvicorn is running.

---

## Deploy to Render

A `render.yaml` blueprint at the repo root defines all three services as
Infrastructure-as-Code. See **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** for
the full step-by-step guide.

Quick summary:

```bash
git push origin main          # push to GitHub
# Render Dashboard → New + → Blueprint → select repo → Apply
```

| Service | Render type | Root dir |
|---|---|---|
| `lung-client` | Static site | `client/` |
| `lung-api` | Web service (Node) | `server/` |
| `lung-ml-service` | Web service (Python) | `ml-service/` |

You'll also need a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster
for the API's `MONGO_URI`.

---

## Disclaimer

This tool provides screening support only. It is **not** a medical diagnosis
and must not replace professional medical advice. Consult a doctor.
