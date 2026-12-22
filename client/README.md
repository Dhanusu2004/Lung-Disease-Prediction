# Lung Disease Prediction — Client

React (Vite) frontend for the AI-assisted chest X-ray screening app.

## Quick start

```bash
cd client
cp .env.example .env      # then set VITE_API_URL to your backend
npm install
npm run dev               # http://localhost:5173
```

Production build:

```bash
npm run build             # outputs to dist/
npm run preview
```

Rollup uses its WebAssembly build instead of a native Windows binary, so Vite
can run on machines where Application Control blocks native modules.

## Environment

| Variable         | Description                              | Default                   |
| ---------------- | ---------------------------------------- | ------------------------- |
| `VITE_API_URL`   | Base URL of the backend API              | `http://localhost:5000`   |

## Structure

```
src/
├─ api/          One API layer: axios instance (JWT interceptor + 401 logout),
│                auth/scans services, response normalisers
├─ context/      AuthContext — token in localStorage, /api/auth/me bootstrap
├─ utils/        cx, constants (disclaimer, limits), formatters, prediction helpers
├─ components/   AppLayout, Navbar, Footer, ProtectedRoute, LoadingState, EmptyState,
│                ErrorState, Badge, DisclaimerBanner, FileDropzone, ProbabilityBar,
│                ConfirmModal, Pagination, StatCard, Spinner
└─ pages/        Landing, Login, Register, Dashboard, NewScan, Result, History, Profile
```

## Routes

| Path            | Access    | Page                        |
| --------------- | --------- | --------------------------- |
| `/`             | public    | Landing (what/how/disclaimer) |
| `/login`        | public    | Login (JWT)                 |
| `/register`     | public    | Register                    |
| `/dashboard`    | protected | Stats, chart, recent results |
| `/scans/new`    | protected | Patient details + upload    |
| `/scans/:id`    | protected | Result (image, probabilities, heatmap, PDF) |
| `/scans`        | protected | History (search/filter/paginate/delete) |
| `/profile`      | protected | Profile                     |

## Behaviour notes

- **401 handling** — any response with status 401 (except login/register) clears the
  token and redirects to `/login`.
- **Auth'd downloads** — `/api/scans/:id/image` and `/api/scans/:id/report` are fetched
  as blobs with the `Authorization` header and turned into object URLs (revoked on unmount).
- **Disclaimer** — "Screening support only, not a medical diagnosis. Consult a doctor."
  appears on New Scan, Result and next to the report button (plus the footer).
- **Demo results** — `isMock: true` renders an amber "Demo result" badge.
- **Defensive parsing** — `/api/stats` and list endpoints accept several plausible
  payload shapes; the dashboard falls back to aggregating `/api/scans`.
