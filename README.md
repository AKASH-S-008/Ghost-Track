# GhostTrack — Finding Vessels That Go Dark.

**Team VISION AQUA** | Supporting **UN Sustainable Development Goal 14: Life Below Water**

GhostTrack is a full-stack maritime surveillance platform designed to monitor vessel Automatic Identification System (AIS) broadcasts, detect unexplained communication gaps, calculate dead-reckoning ghost-track projections, and assist human operators in triaging potential dark vessels near Marine Protected Areas.

> **Operational Principle:** A missing AIS transmission does not prove illegal fishing or criminal intent. Signal gaps can result from equipment faults, atmospheric interference, or poor coverage. GhostTrack flags gaps as **suspected incidents requiring human verification**.

---

## Project Architecture

```text
GhostTrack (React + Vite + Leaflet + Chart.js)
        │
        ▼ REST API (/api/*)
Express Server (server.ts)
        ├── server/aisMonitor.ts      — AIS validation, 180s timer, MPA geofencing, recovery
        ├── server/ghostTrack.ts      — Great-circle dead-reckoning & uncertainty radius
        ├── server/alertEngine.ts     — Alert triage, review/resolve, demo notification adapter
        ├── server/patrolManager.ts   — Haversine distance & nearest patrol recommendation
        ├── server/simulator.ts       — Deterministic 16-vessel Indian Ocean simulation
        ├── server/reportGenerator.ts — PDFKit incident brief generator
        └── server/database.ts        — SQLite initialization (database/ghosttrack.db)
```

---

## Module Guide

- **`server/database.ts`**: Initializes SQLite (`database/ghosttrack.db`) with 8 relational tables (`vessels`, `ais_messages`, `alerts`, `ghost_tracks`, `patrol_units`, `incidents`, `protected_areas`, `system_settings`) and deterministic Indian Ocean seed data.
- **`server/aisMonitor.ts`**: Validates incoming AIS payloads (MMSI, coordinates, speed, heading), accounts for vessel-specific reporting intervals, starts the configurable 180-second verification countdown when a signal stops, and transitions vessels to `cleared` when transmissions resume.
- **`server/ghostTrack.ts`**: Uses spherical Earth great-circle navigation to project estimated waypoints and an expanding uncertainty radius (in nautical miles) whenever a vessel goes dark.
- **`server/patrolManager.ts`**: Computes Haversine distances from suspected vessels to registered patrol units and highlights the nearest available unit as a **recommendation only**.
- **`server/alertEngine.ts`**: Logs structured alerts (`AIS_GAP`, `DARK_VESSEL`, `PROTECTED_AREA`, `SIGNAL_RECOVERED`, `MAYDAY_VERIFIED`) and tracks operator review/resolution.
- **`server/reportGenerator.ts`**: Streams downloadable PDF incident reports (`GET /api/reports/:id/pdf`).

---

## Running Locally

1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the development server (Express API + Vite frontend on port 3000):
   ```bash
   npm run dev
   ```
3. Open `http://localhost:3000` in your browser.

---

## Demonstration Scenarios (Hackathon Walkthrough)

Use the **Demonstration Control Panel** on the Command Center Dashboard:
1. **Normal Vessel (Green):** Watch vessels move deterministically along their headings across the Indian Ocean.
2. **Temporary Signal Gap (Yellow):** Click **Trigger AIS Gap** to start a live 180-second verification countdown.
3. **Suspected Dark Vessel (Red):** Wait for the countdown to expire (or check *Instant expiry* / increase simulation speed in Settings) to generate a dashed dead-reckoning Ghost Track and uncertainty circle on the Live Map.
4. **Signal Recovery (Grey Cleared):** Click **Restore AIS Signal** to recover a dark/gap vessel and automatically log a cleared recovery incident.
5. **Mayday Distress (Blue):** Click **Trigger Mayday** to simulate a verified rescue broadcast and identify the nearest patrol unit.
6. **Protected Area Event:** Click **Trigger Protected Area Event** to simulate a fishing vessel entering the Gulf of Mannar Marine Biosphere Reserve.

---

## REST API Reference

- `GET /api/dashboard` — Live fleet stats, active verification timers, recent alerts, and AIS activity feed
- `GET /api/vessels` & `GET /api/vessels/:mmsi` — Searchable/sortable registry and vessel movement history
- `GET /api/alerts`, `POST /api/alerts/:id/review`, `POST /api/alerts/:id/resolve` — Alert triage workflow
- `GET /api/ghost-tracks` — Dead-reckoning tracks and uncertainty circles
- `GET /api/patrols` — Patrol positions and Haversine distances to a target vessel
- `GET /api/analytics` — Aggregated fleet, alert, trend, and patrol metrics
- `POST /api/reports/generate` & `GET /api/reports/:id/pdf` — Create and download PDF incident briefs
- `GET /api/settings` & `POST /api/settings` — Persist timeout, map, and simulation preferences
- `POST /api/simulation/*` — `start`, `pause`, `reset`, `trigger-gap`, `trigger-mayday`, `restore-signal`, `trigger-protected-area`
