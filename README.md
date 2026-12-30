# telegraph-firms-miner

Telegraph Protocol Season II Part 2 miner (Mission 06: Resources & Agriculture) serving two canonical Intents from a single Cloudflare Worker:

1. **`SATELLITE_IMAGERY_ANALYSIS_GENERAL`** (`/satellite`) — Live NASA FIRMS (`VIIRS_SNPP_NRT`) active-fire and thermal anomaly detections within a requested radius (default `100 km`, clamped `25–500 km`) and window (`1–3` days). Returns hotspot count, confidence breakdown (`high` / `nominal` / `low`), peak and total FRP (MW), latest UTC acquisition timestamp, and top hotspots.
2. **`AIR_QUALITY_INDEX_GENERAL`** (`/air-quality`) — Live modelled US AQI, EPA category, European AQI, PM2.5, PM10, O3, NO2, dust, and aerosol optical depth from Open-Meteo CAMS, enriched with nearby NASA FIRMS active-fire counts when `FIRMS_MAP_KEY` is set.

## Attribution & Data Sources
- Satellite active-fire parsing adapted from my prior open-source app **Mee** (`https://meefire.app`).
- Active fire data: **NASA LANCE FIRMS** (`VIIRS_SNPP_NRT`, typical ~3h NRT latency).
- Air quality and geocoding: **Open-Meteo Air Quality (CAMS) & Geocoding API** (CC BY 4.0).

## Quick Deploy (Cloudflare Workers)
```bash
npm install
npm test
npx wrangler secret put FIRMS_MAP_KEY
npx wrangler deploy
```

Update `base_url` in `miner.yaml` to your deployed `*.workers.dev` URL before registering on Anjoman (`/dashboard/earn`).

## Endpoints
- `GET /health` — status, supported intents, and `firms_key_configured` boolean (never exposes the key)
- `POST /satellite` — `{"question": "Active fires near Chiang Mai, Thailand within 150 km?"}`
- `POST /air-quality` — `{"question": "Current air quality in Yangon?"}`
- `POST /ask` — auto-routes to `/satellite` or `/air-quality` based on intent or keywords

## Honest Limitations
- Unresolved locations or unreachable upstream feeds fail closed with `verdict: "unavailable"` and `confidence: 0`.
- Open-Meteo air quality values are **modelled** (CAMS), not station-measured.
- NASA FIRMS NRT detections have typical ~3 hour latency and require a server-side `FIRMS_MAP_KEY`.

## License
MIT
