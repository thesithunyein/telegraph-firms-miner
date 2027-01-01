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

## Live Registry Proof (`Reg #7862`)

- **Status:** `LIVE` (`activation_status: "active"`, `routable: true`, `rejection_reason: null`)
- **Registered Intent:** `SATELLITE_IMAGERY_ANALYSIS_GENERAL`
- **Price Floor:** `$0.01/call` (`min_price_usdc: 10000`)
- **Fee Address:** `0x7a35f63f81357dade2cff8f5699b935786aa9da2`
- **Pinned YAML:** `https://raw.githubusercontent.com/thesithunyein/telegraph-firms-miner/bff4588/miner.yaml`
- **YAML SHA-256:** `82cda3c890b4b63e65010e353be83a951e19c1025f2fd31b291477d71bffe681`
- **Live Worker:** `https://telegraph-firms-miner.sithunyein-official.workers.dev`
- **Registry Check:** `https://devnode.telegraphprotocol.com/api/miners/7862`

### Verified Live Responses (2027-01-01 UTC)
| Endpoint | Input | Result | Timestamp (UTC) |
|---|---|---|---|
| `GET /health` | — | `status: "ok"`, `firms_key_configured: true` | `2027-01-01` |
| `POST /satellite` | `{"location":"Chiang Mai, Thailand"}` | `verdict: "no_active_fires_detected"`, `confidence: 0.9`, 0 anomalies (100 km) | `2027-01-01T06:16:19.732Z` |
| `POST /satellite` | `{"question":"Check active fires near 16.8661, 96.1951"}` | `verdict: "no_active_fires_detected"`, `geocoder: "coordinates"`, `confidence: 0.9` | `2027-01-01T06:20:41.811Z` |
| `POST /air-quality` *(bonus endpoint)* | `{"location":"Chiang Mai, Thailand"}` | `US AQI 96 (Moderate)`, `EU AQI 112`, `PM2.5 14.6 ug/m3` + 100 km FIRMS context | `2027-01-01T06:00Z` |

## Verified Live Active-Fire Detections (`VIIRS_NOAA20_NRT`, 2027-01-01 UTC)

> Migrated from retired `VIIRS_SNPP_NRT` (stopped delivering data Nov 2, 2026) to active **`VIIRS_NOAA20_NRT`** (commit `c5404ef`) and fixed preposition stop-word parsing in `src/geo.ts` (commit `51489d8`). `miner.yaml` at `bff4588` remains untouched so `Reg #7862` stays `LIVE`.

| Region (250 km, last 3 days) | Hotspots | High / Nominal / Low | Peak FRP | Total FRP | Latest Pass (UTC) |
|---|---:|---:|---:|---:|---|
| Chiang Mai, Thailand | 370 | 19 / 320 / 31 | 58.83 MW | 2,230.66 MW | `2026-12-31T19:34:00Z` |
| Bangui, Central African Republic | 4,949 | 6 / 4,276 / 667 | 89.07 MW | 28,649.04 MW | `2026-12-31T12:04:00Z` |
| Yangon, Myanmar | 218 | 1 / 189 / 28 | 45.52 MW | 1,169.39 MW | `2026-12-31T19:34:00Z` |
| Darwin, Australia | 16 | 0 / 16 / 0 | 15.84 MW | 133.47 MW | `2026-12-31T05:12:00Z` |
| Los Angeles, USA | 12 | 0 / 12 / 0 | 4.33 MW | 16.65 MW | `2026-12-31T09:19:00Z` |

## Live Marketplace Gap Receipt (Anjoman, 2027-01-01 UTC)

A live paid request on Anjoman for `"Check active fires within 250 km of Chiang Mai, Thailand over the last 3 days"` returned **no fire detections** ([shared receipt](https://anjoman.ai/shared/iAeAv3ciaMreQpRa20gL4Q)):

- The existing route hit a Sentinel-2 land-cover provider instead of an active-fire detector.
- The FIRMS fallback queried NASA's retired Suomi NPP (`VIIRS_SNPP_NRT`) CSV, which returned column headers only (Suomi NPP stopped delivering new FIRMS data on November 2, 2026).

For the exact same 250 km / 3-day Chiang Mai window, `firms-fire-aqi-miner` (`Reg #7862`, `VIIRS_NOAA20_NRT`) returned **370 live hotspots** (19 high, 320 nominal, 31 low; peak FRP `58.83 MW`; total FRP `2,230.66 MW`; latest pass `2026-12-31T19:34:00Z`). `miner.yaml` at commit `bff4588` remains untouched so `Reg #7862` stays `LIVE`.
