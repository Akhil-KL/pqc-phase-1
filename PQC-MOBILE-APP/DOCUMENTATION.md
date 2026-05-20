# PQC System — Documentation

**Product Quality Check System**  
CAD-to-image alignment pipeline with React Native mobile app interface.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Repository Structure](#2-repository-structure)
3. [How It Works](#3-how-it-works)
4. [Prerequisites](#4-prerequisites)
5. [Setup & Installation](#5-setup--installation)
6. [Running the System](#6-running-the-system)
7. [Using the Mobile App](#7-using-the-mobile-app)
8. [API Reference](#8-api-reference)
9. [Adding New Parts](#9-adding-new-parts)
10. [Configuration](#10-configuration)
11. [Troubleshooting](#11-troubleshooting)

---

## 1. Project Overview

The PQC System takes a photo of a manufactured part, aligns it against a CAD blueprint, and verifies that all expected holes and features are physically present. Results are displayed in a mobile app with annotated output images.

**Two components:**

| Component | Location | Technology |
|---|---|---|
| Alignment pipeline + API server | `phase/` | Python, OpenCV, Flask |
| Mobile app | `PQC-MOBILE-APP/` | React Native, Expo |

---

## 2. Repository Structure

```
phase-int/
├── phase/                          # Alignment pipeline
│   ├── cad_image_alignment/
│   │   ├── alignment.py            # Core alignment logic
│   │   ├── constants.py            # Tunable parameters
│   │   └── __init__.py
│   ├── blueprints/                 # CAD reference images (PNG)
│   │   ├── box_front.png
│   │   ├── box_rear.png
│   │   ├── circular_rear.png
│   │   └── circular_top.png
│   ├── dxf/                        # DXF files for hole coordinates
│   │   ├── box_front.dxf
│   │   ├── box_rear.dxf
│   │   ├── circular_rear.dxf
│   │   └── circular_top.dxf
│   ├── inputs/                     # Test input images
│   ├── outputs/                    # Generated output images
│   ├── tests/                      # Unit tests
│   ├── quick_test.py               # Batch test runner (standalone)
│   ├── server.py                   # Flask API server
│   └── requirements.txt
│
└── PQC-MOBILE-APP/                 # Mobile app
    ├── App.js                      # Main app (single file)
    ├── assets/                     # Icons and splash screen
    ├── package.json
    └── app.json
```

---

## 3. How It Works

### Alignment Pipeline

The pipeline runs in two stages:

**Stage 1 — Coarse alignment**
- Downsamples both images to 50% for speed
- Extracts the primary contour from each image using PCA to estimate orientation
- Brute-force searches over 360° in 10° steps across a scale band (±10%)
- Refines to 1° steps around the best candidate
- Scores each candidate using IoU (Intersection over Union) of filled silhouettes

**Stage 2 — Fine alignment**
- Runs ORB feature detection on the coarsely-aligned result
- Matches features using brute-force Hamming distance
- Estimates a similarity transform via RANSAC
- Composes fine × coarse into a single final matrix

**Fallback chain:**
```
coarse + fine  →  coarse only  →  identity (no alignment)
```

### Feature Verification

After alignment, each expected hole/feature is mapped from DXF coordinates to image pixels through a 3-matrix chain:

```
DXF mm  →  blueprint px  →  edge-map px  →  real image px
```

Each feature is checked by comparing mean pixel intensity inside the feature region vs. the surrounding area. A ratio > 1.20 or < 0.80 indicates the feature is present.

### Mobile App Flow

```
User picks image(s)
       ↓
POST /analyze  (multipart upload)
       ↓
Flask server runs pipeline
       ↓
JSON response with:
  - alignment_score, coverage, strategy
  - verification_b64  (annotated photo, base64 PNG)
  - features[]        (per-feature found/missing status)
       ↓
App displays annotated photo + stats
```

---

## 4. Prerequisites

### Python side
- Python 3.10 or newer (tested on 3.13)
- pip

### Mobile app side
- Node.js **≥ 20.19.4** (LTS)  
  Download: https://nodejs.org/en/download
- Expo Go app on your phone  
  Android: https://play.google.com/store/apps/details?id=host.exp.exponent  
  iOS: https://apps.apple.com/app/expo-go/id982107779

### Network
- PC and phone must be on the **same Wi-Fi network**

---

## 5. Setup & Installation

### Python dependencies

```cmd
cd d:\phase-int\phase
pip install opencv-python>=4.5.0 numpy>=1.20.0 flask flask-cors pillow
```

Or using the requirements file:

```cmd
pip install -r requirements.txt
pip install flask flask-cors pillow
```

### Node dependencies

```cmd
cd d:\phase-int\PQC-MOBILE-APP
npm install
```

### Set your PC's local IP in the app

1. Find your IP:
   ```cmd
   ipconfig
   ```
   Look for **IPv4 Address** under your Wi-Fi adapter (e.g. `10.129.23.244`).

2. Open `PQC-MOBILE-APP/App.js` and update line 13:
   ```js
   const SERVER_IP = '10.129.23.244'   // ← your actual IP
   ```

---

## 6. Running the System

You need **two terminals** running simultaneously.

### Terminal 1 — Start the API server

```cmd
cd d:\phase-int\phase
python server.py
```

Expected output:
```
INFO Loaded blueprint: box_front.png  (28532 edge px)
INFO Loaded blueprint: box_rear.png   (17098 edge px)
INFO Loaded blueprint: circular_rear.png (33389 edge px)
INFO Loaded blueprint: circular_top.png  (45024 edge px)
INFO Templates ready: ['box_front', 'box_rear', 'circular_rear', 'circular_top']
 * Running on http://0.0.0.0:5000
```

The server loads all blueprints once at startup and keeps them in memory.

### Terminal 2 — Start the mobile app

```cmd
cd d:\phase-int\PQC-MOBILE-APP
npx expo start --clear
```

A QR code will appear in the terminal. Scan it with:
- **Android**: Expo Go app
- **iOS**: Camera app

### Running the batch test (no mobile app)

To test the pipeline directly on the images in `inputs/`:

```cmd
cd d:\phase-int\phase
python quick_test.py
```

Output images are saved to `outputs/<image_name>/`.

---

## 7. Using the Mobile App

1. **Upload images** — tap the FRONT VIEW or BACK VIEW upload slots to pick images from your phone's gallery. Both slots are optional; you can run with just one.

2. **Run Check** — tap the orange **RUN CHECK** button. A scanning animation plays while the server processes the image (typically 2–10 seconds depending on image size).

3. **View results** — the OUTPUT DATA card shows the annotated photo:
   - 🟢 **Green circles/outlines** — feature detected, hole present
   - 🔴 **Red circles/outlines** — feature missing or not detected

4. **Read statistics** — the OUTPUT STATISTICS card shows:
   - Alignment Score — IoU overlap between CAD and real image
   - Match Percentage — coverage of the real part by the aligned CAD
   - Identified Object — which blueprint was matched
   - Confidence — HIGH (≥80% IoU) or LOW

5. **Feature table** — the Feature Extraction section lists every expected hole/cutout with its detection status and intensity ratio.

6. **Reset** — tap RESET to clear all images and results and start over.

### Status indicator (top-right of navbar)

| Colour | Meaning |
|---|---|
| 🟢 SERVER OK | Server is reachable, ready to process |
| 🔴 NO SERVER | Cannot reach the server — check IP and that server.py is running |
| ⚪ CHECKING | Pinging server on app startup |

---

## 8. API Reference

Base URL: `http://<SERVER_IP>:5000`

### GET /health

Check server status and list loaded templates.

**Response:**
```json
{
  "status": "ok",
  "templates_loaded": ["box_front", "box_rear", "circular_rear", "circular_top"]
}
```

### POST /analyze

Run the alignment pipeline on one or both images.

**Request:** `multipart/form-data`

| Field | Type | Required | Description |
|---|---|---|---|
| `front` | image file | optional* | Front view photo |
| `back` | image file | optional* | Back/rear view photo |

*At least one of `front` or `back` must be provided.

**Response:**
```json
{
  "front": {
    "identified": true,
    "matched_template": "circular_top",
    "alignment_score": 94.7,
    "coverage": 89.3,
    "strategy": "homography",
    "high_confidence": true,
    "inlier_ratio": 12.6,
    "features_found": 19,
    "features_total": 19,
    "features_missing": 0,
    "proc_time_s": 3.241,
    "overlay_b64": "<base64 PNG>",
    "verification_b64": "<base64 PNG>",
    "features": [
      {
        "idx": 1,
        "kind": "circle",
        "label": "#1 hole",
        "found": true,
        "ratio": 0.25,
        "cx_px": 399,
        "cy_px": 590,
        "r_px": 8
      }
    ],
    "all_matches": [
      { "name": "circular_top", "rank": 1, "coverage": 89.3, "alignment_score": 94.7, "strategy": "homography" }
    ]
  },
  "back": { ... }
}
```

**Image fields:**
- `overlay_b64` — edge overlay (red = CAD, green = real edges) on black background
- `verification_b64` — the actual photo with green/red circles drawn on detected features

---

## 9. Adding New Parts

To add a new part type to the system:

### Step 1 — Add blueprint image

Place a rendered PNG of the CAD drawing in `phase/blueprints/`.  
Filename example: `my_part.png`

### Step 2 — Add DXF file

Place the corresponding DXF file in `phase/dxf/`.  
Filename must match the blueprint stem: `my_part.dxf`

### Step 3 — Define features (box-type parts only)

For parts with rectangular cutouts or non-DXF-circle features, add an entry to `BOX_FEATURES` in `phase/quick_test.py`:

```python
BOX_FEATURES = {
    ...
    "my_part": [
        {"kind": "circle", "cx": 150.0, "cy": 100.0, "r": 3.0, "label": "Hole A"},
        {"kind": "rect", "x1": 130.0, "y1": 90.0, "x2": 160.0, "y2": 120.0, "label": "Cutout B"},
    ],
}
```

Coordinates are in DXF millimetres.

### Step 4 — Restart the server

```cmd
python server.py
```

The new blueprint is picked up automatically.

---

## 10. Configuration

### Alignment parameters (`phase/cad_image_alignment/constants.py`)

| Parameter | Default | Description |
|---|---|---|
| `MIN_CONTOUR_AREA_FRACTION` | 0.01 | Minimum contour size as fraction of image area |
| `ORB_N_FEATURES` | 1000 | Max ORB keypoints for fine alignment |
| `MIN_MATCH_COUNT` | 8 | Minimum feature matches required |
| `MIN_INLIER_RATIO` | 0.10 | Minimum RANSAC inlier ratio (10%) |
| `SCALE_MIN` / `SCALE_MAX` | 0.5 / 2.0 | Valid scale range for fine transform |
| `HIGH_CONFIDENCE_THRESHOLD` | 0.80 | IoU threshold for HIGH confidence |
| `COVERAGE_THRESHOLD` | 0.85 | Coverage threshold for positive identification |

### Server (`phase/server.py`)

| Setting | Default | Description |
|---|---|---|
| `host` | `0.0.0.0` | Listens on all network interfaces |
| `port` | `5000` | HTTP port |

### Mobile app (`PQC-MOBILE-APP/App.js`)

| Setting | Default | Description |
|---|---|---|
| `SERVER_IP` | `10.129.23.244` | PC's local IP — **update this** |
| `SERVER_PORT` | `5000` | Must match server port |
| `DEMO_MODE` | `false` | Set `true` to test UI without a server |

---

## 11. Troubleshooting

### "NO SERVER" shown in app navbar
- Confirm `python server.py` is running in `phase/`
- Run `ipconfig` and make sure `SERVER_IP` in `App.js` matches your Wi-Fi IPv4 address
- Ensure phone and PC are on the same Wi-Fi network
- Check Windows Firewall — allow inbound connections on port 5000:
  ```cmd
  netsh advfirewall firewall add rule name="PQC Server" dir=in action=allow protocol=TCP localport=5000
  ```

### App shows "Server returned empty response"
- The uploaded image could not be decoded. Make sure it is a valid PNG or JPG.

### Low alignment score / wrong template matched
- Ensure the photo is well-lit and the part fills most of the frame
- The part should be on a contrasting background
- Check that the correct blueprint PNG exists in `phase/blueprints/`

### Expo "Cannot determine SDK version"
- Run `npm install` in `PQC-MOBILE-APP/` first
- Ensure Node.js ≥ 20.19.4 is installed

### Python import errors on server start
- Install all dependencies: `pip install flask flask-cors opencv-python numpy pillow`
- Run `server.py` from inside the `phase/` directory, not from the parent

### Output image shows black background instead of photo
- This means `verification_b64` was null — the DXF file for the matched template was not found
- Check that `phase/dxf/<matched_template>.dxf` exists
- Check that `phase/blueprints/<matched_template>.png` exists
