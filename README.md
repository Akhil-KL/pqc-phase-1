# PQC System — Phase 1

**Product Quality Check** — CAD-to-image alignment pipeline with React Native mobile app.

## Repository Structure

```
phase-1/
├── phase/              # Python alignment pipeline + Flask API server
└── PQC-MOBILE-APP/     # React Native / Expo mobile app
```

See [DOCUMENTATION.md](phase/DOCUMENTATION.md) for full setup, usage, and API reference.

## Quick Start

**1. Start the API server**
```cmd
cd phase
pip install -r requirements.txt
pip install flask flask-cors pillow
python server.py
```

**2. Start the mobile app**
```cmd
cd PQC-MOBILE-APP
npm install
npx expo start --clear
```

Set `SERVER_IP` in `PQC-MOBILE-APP/App.js` to your PC's local IP (`ipconfig`).
