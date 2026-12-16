# RoadRakshak AI

> **From Road Damage Detection to Intelligent Road Maintenance.**

RoadRakshak AI turns scattered citizen complaints, live dashcam frames, and inspection videos into a **ranked, explainable repair queue** for municipal road crews using AI damage classification, 20 m geospatial clustering, weather intelligence, and a **Living Urgency Score**.

---

## Architecture Diagram

```text
+-----------------------------------+        +--------------------------------------------------+
|         React 18 + Vite           |  HTTP  |               Node.js 20 + Express               |
|         (/web :5173)              | -----> |                 (/api :5000)                     |
|                                   |        |                                                  |
| - Leaflet OSM Map + Text Pins     |        |  - JWT Auth (citizen | authority)                |
| - 200 m Hotspot Heatmap Layer     |        |  - Zod validation + Helmet + CORS + Rate Limit   |
| - Report Sheet + Live Camera      |  SSE   |  - Living Urgency Engine (urgency.config.js)     |
| - Priority Queue + Detail Modal   | <----- |  - 20 m Cluster Merge ($geoNear + atomic inc)    |
| - Recharts Authority Dashboard    | /api/  |  - Daily Aging Cron (node-cron)                  |
+-----------------------------------+ stream |  - Weather Cache (Open-Meteo, 30 min TTL)        |
                                             |  - Tier 2: Repair SSIM & 200 m Hotspots          |
                                             +------------------+-------------------+-----------+
                                                                |                   |
                                                    REST/Multipart                  | Mongoose
                                                     (retry + 503)                  | (2dsphere)
                                                                v                   v
                                             +----------------------------+  +------------------+
                                             | Python 3.11 + FastAPI      |  |    MongoDB 7+    |
                                             | (/ai-service :8000)        |  |   (:27017)       |
                                             |                            |  |                  |
                                             | - Level 1: Deterministic   |  | - users          |
                                             |   SIMULATED mode (SHA-256) |  | - reports (geo)  |
                                             | - Level 2: Ultralytics YOLO|  | - camerasessions |
                                             |   (RDD2022 custom weights) |  | - statushistories|
                                             | - OpenCV depth/contrast    |  | - notifications  |
                                             | - Video sampler & SSIM     |  +------------------+
                                             +----------------------------+
                                                                |
                                                                v
                                             +----------------------------+
                                             | Open-Meteo Forecast API    |
                                             | (no API key required)      |
                                             +----------------------------+
```

---

## Signature Feature: Living Urgency Score

### What It Is
Existing civic apps collect complaints and leave them static until someone manually reads a list. RoadRakshak AI computes a **Living Urgency Score (`0–100`)** that grows automatically as duplicate reports merge, days pass without repair, and rain threatens — and stores a plain-English `urgencyBreakdown` alongside every hazard.

### Who It Helps
- **Municipal crews & engineers:** Receive an always-current Priority Queue (`GET /api/queue`) showing *which hazard to fix first today and why*.
- **Citizens:** Repeated complaints about the same pothole merge into a single clustered hazard and visibly raise its priority instead of getting lost as duplicates.
- **Two-wheeler riders & commuters:** Water-filled potholes on busy corridors escalate ahead of dry, low-traffic cracks.

### Why We Built It
Complaints today arrive across disconnected channels without standardized severity, traffic weighting, or aging visibility. Making urgency **alive** and **explainable** bridges raw defect detection to actionable road triage.

---

## Urgency Formula & Worked Example

All weights live in [api/src/config/urgency.config.js](api/src/config/urgency.config.js):

```text
baseUrgency  = round(((severityWeight * 0.6 + trafficWeight * 0.4) / 3) * 100)
               where Low = 1, Medium = 2, High = 3

finalUrgency = min(100, baseUrgency + 5 * (reportCount - 1) + daysOpen + rainBonus)
               where rainBonus = 10 when rain is forecast (or manual override is ON)
```

### Worked Example
Suppose a **Medium** severity pothole (`severityWeight = 2`) on a **Low** traffic lane (`trafficWeight = 1`) has **4 merged reports** (`reportCount = 4`), has stayed open for **6 days** (`daysOpen = 6`), and rain is forecast (`rainBonus = 10`):

1. `baseUrgency = round(((2 * 0.6 + 1 * 0.4) / 3) * 100) = round(53.33) = 53`
2. `clusterBoost = 5 * (4 - 1) = 15`
3. `aging = 6`
4. `rainBonus = 10`
5. `finalUrgency = min(100, 53 + 15 + 6 + 10) = 84`

Stored `urgencyBreakdown`:
```text
"Base 53 + 15 (4 reports) + 6 (6 days open) + 10 (rain) = 84"
```

---

## AI Approach (Level 1 vs Level 2) & Tier 2 Features

- **Level 1 — Deterministic Simulated Mode (Default Baseline):** When `YOLO_WEIGHTS` is missing (or points to an invalid/COCO checkpoint), `/ai-service` automatically starts in `simulated` mode. It hashes the uploaded image bytes with SHA-256 so the same image always yields identical detections, defect class, confidence, and per-class breakdown, while still running real OpenCV ROI darkness & contrast calculations for the severity depth proxy.
- **Level 2 — Custom Ultralytics YOLO (RDD2022):** Standard COCO pretrained weights do **not** detect potholes or road cracks, so `detector.py` explicitly refuses COCO weights and requires fine-tuned RDD2022 weights. The AI service detects 5 classes (`Pothole`, `Longitudinal Crack`, `Alligator Crack`, `Transverse Crack`, `Surface Deterioration`), and the API merges `Alligator Crack` + `Transverse Crack` into `Alligator/Transverse Crack`.
- **Tier 2 Extensions:**
  - **SSIM Repair Verification:** `POST /compare-repair` (AI) + `POST /api/reports/:id/verify-repair` (API + Authority modal UI) compares the before/after road photos using Structural Similarity Index (SSIM) and re-scans the after-photo before optionally marking the hazard `Fixed`.
  - **200 m Recurring Hotspots Heatmap:** `GET /api/hotspots` aggregates historical complaints into ~200 m grid cells, rendered as a toggleable heatmap layer in `MapView`.

---

## One-Command Backend Setup + Web Client

Start MongoDB, Python AI service, and Node API with Docker Compose:

```bash
docker compose up --build
```

In a second terminal, seed the 10 Nagpur demo hazards and start the React frontend:

```bash
docker compose exec api npm run seed
cd web && npm install && npm run dev
```

Open `http://localhost:5173`.

---

## Manual Setup (Local Development)

### 1. MongoDB
Run MongoDB 7+ locally on `mongodb://localhost:27017/roadrakshak`.

### 2. Python AI Service (`/ai-service`)
```bash
cd ai-service
cp .env.example .env
python -m venv .venv
# Windows: .venv\Scripts\activate  |  Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 3. Node.js API (`/api`)
```bash
cd api
cp .env.example .env
npm install
npm run seed   # Seeds 10 Nagpur reports + citizen@roadrakshak.in & authority@roadrakshak.in
npm run dev
```

### 4. React Web Frontend (`/web`)
```bash
cd web
cp .env.example .env
npm install
npm run dev
```

---

## Environment Variables

### `/api/.env.example`
| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `5000` | Express API port |
| `NODE_ENV` | `development` | `development`, `test`, or `production` |
| `LOG_LEVEL` | `info` | Pino log level |
| `MONGO_URI` | `mongodb://localhost:27017/roadrakshak` | MongoDB connection URI |
| `JWT_SECRET` | *(change in prod)* | Secret used to sign/verify JWT tokens |
| `JWT_EXPIRES_IN` | `7d` | JWT expiration window |
| `AI_SERVICE_URL` | `http://127.0.0.1:8000` | FastAPI inference service base URL |
| `AI_TIMEOUT_MS` | `8000` | Primary AI request timeout (ms) |
| `AI_RETRY_TIMEOUT_MS` | `4000` | Single-retry timeout (ms) before returning `503` |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed frontend origin(s) |
| `UPLOAD_DIR` | `uploads` | Local storage folder for originals & thumbnails |
| `MAX_IMAGE_SIZE_MB` | `10` | Max image upload size |
| `MAX_VIDEO_SIZE_MB` | `50` | Max video upload size |
| `WEATHER_CACHE_TTL_MS` | `1800000` | Open-Meteo cache TTL (30 min) |
| `RAIN_OVERRIDE` | `false` | Default manual rain override flag |
| `AGING_CRON_SCHEDULE` | `5 0 * * *` | Daily `node-cron` schedule |
| `AGING_CRON_ENABLED` | `true` | Enable/disable daily aging cron |

### `/ai-service/.env.example`
| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `8000` | Uvicorn port |
| `LOG_LEVEL` | `INFO` | Python logging level |
| `YOLO_WEIGHTS` | `/app/weights/roadrakshak_yolo.pt` | Path to custom RDD2022 `.pt` weights; missing file triggers `simulated` mode |
| `MODEL_VERSION` | `roadrakshak-yolov8s-rdd2022-v1` | Reported model version string |
| `CONFIDENCE_THRESHOLD` | `0.25` | YOLO confidence cutoff |
| `IOU_THRESHOLD` | `0.45` | YOLO NMS IoU threshold |
| `MAX_DETECTIONS` | `25` | Max boxes per frame |
| `VIDEO_SAMPLE_INTERVAL_SEC` | `2.0` | Default video sampling interval |
| `VIDEO_MAX_SAMPLED_FRAMES` | `30` | Cap on sampled video frames |

### `/web/.env.example`
| Variable | Default | Description |
| :--- | :--- | :--- |
| `VITE_API_URL` | *(empty)* | Blank uses Vite dev proxy (`/api`, `/uploads`); set full API URL in standalone deployments |
| `VITE_USE_MOCK` | `false` | Dev-only fallback returning static mock data when running UI without a backend |

---

## Plugging In YOLO Weights & Training on RDD2022

1. Download the **RDD2022** dataset and organize images/labels under `ai-service/datasets/rdd2022/` (`images/train`, `images/val`, `labels/train`, `labels/val`).
2. Generate `data.yaml`:
   ```bash
   cd ai-service
   python train.py --create-yaml datasets/rdd2022/data.yaml --dataset-root datasets/rdd2022
   ```
3. Fine-tune YOLOv8:
   ```bash
   python train.py --data datasets/rdd2022/data.yaml --model yolov8s.pt --epochs 50 --imgsz 640 --batch 16
   ```
4. Set `YOLO_WEIGHTS=runs/roadrakshak/rdd2022-v1/weights/best.pt` (or mount to `/app/weights/roadrakshak_yolo.pt` in Docker) and restart `ai-service`. Confirm `"engine": "yolo"` at `GET /health`.

---

## 5-Minute Demo Script

Demo credentials created by `npm run seed`:
- **Citizen:** `citizen@roadrakshak.in` / `Citizen@123`
- **Authority:** `authority@roadrakshak.in` / `Authority@123`

1. **Map & Seed Pins (0:45):** Open `http://localhost:5173`. Point out the 10 Nagpur seed pins color-coded with text labels (`>=75` red, `50–74` amber, `<50` green, `Fixed` gray). Click a pin to show **"Why this score?"** and the per-class breakdown.
2. **Sign In & Analyze Report (1:00):** Sign in as **Citizen Demo**. Upload a road photo, set GPS (or click **Drop Pin**), choose `Low` traffic, and click **Analyze Road Condition** to show the `SIMULATED`/`YOLO` badge and confidence breakdown, then click **Submit Hazard Report**.
3. **20 m Cluster Merge (1:00):** Submit 3 more reports at the same spot. Show each returning `"Merged into existing hazard ..."` (`2`, `3`, `4 reports`) with the score rising `+5` per report.
4. **Rain Toggle & Queue Re-rank (0:45):** Click **Rain Forecast Override: OFF** → **ON (+10)** and watch open hazard scores jump by `+10` and re-rank in the **Priority Queue**.
5. **Authority Workflow & Citizen Notification (1:00):** Sign in as **Authority Demo**, open the **Dashboard** (Recharts + live SSE feed) or hazard modal, update the hazard's status to `Scheduled`, then sign back in as **Citizen Demo** and open the header notification bell to show the status-change alert.
6. **Live Mode / Tier 2 Bonus (0:30):** Switch to **Live Mode** (1–2 fps frame detection with bounding-box overlay) or toggle the **200 m Heatmap** layer on the map.

---

## Limitations & Known Bugs (Honest Status)

### Limitations
- **Level 1 Simulated Classifier:** Without trained RDD2022 `.pt` weights mounted at `YOLO_WEIGHTS`, detections are deterministic SHA-256 simulations paired with real OpenCV ROI darkness/contrast severity grading—not true neural pothole recognition.
- **Local Media Storage:** Uploaded photos and thumbnails are stored on local disk (`/uploads`) rather than object storage (S3/GCS).
- **Offline Weather Fallback:** If `api.open-meteo.com` is unreachable, the API gracefully falls back to `rainForecast: false` unless the manual rain override is toggled ON.
- **No Automated Reverse Geocoding:** The `area` label defaults to `"Nagpur"` unless entered by the user.

### Known Bugs / Unverified Items
- **Docker Compose Runtime Not Executed Locally:** `docker compose config --quiet` passed, but the local Windows Docker Desktop engine was not running during verification, so live multi-container startup via `docker compose up` was not run here (end-to-end verification ran against local MongoDB 8.0 + FastAPI + Express + Vite).
- **Interactive Headless/Desktop Browser & Camera Hardware:** Chrome DevTools remote debugging was not active in this environment, so live Chrome DOM rendering at `375px` mobile width and physical `getUserMedia` webcam hardware streams were not interactively exercised in a browser (the 6-step API/Vite-proxy walkthrough, `vite build`, and all API/AI tests passed).
#   R O A D R A K S H A K 2  
 #   R O A D R A K S H A K - A I  
 