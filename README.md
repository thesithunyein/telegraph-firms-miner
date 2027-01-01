# firms-fire-aqi-miner (Telegraph Reg #7862)

Live Cloudflare Workers miner providing real-time **NASA FIRMS active-fire detections (`VIIRS_NOAA20_NRT`)** and **Open-Meteo CAMS air-quality readings** for Telegraph Protocol.

- **Status:** `LIVE` (`activation_status: active`, `routable: true`)
- **Registered Intent:** `SATELLITE_IMAGERY_ANALYSIS_GENERAL` (`POST /satellite`)
- **Bonus Endpoint:** `POST /air-quality` (Open-Meteo CAMS, `AIR_QUALITY_INDEX_GENERAL`)
- **Registry:** [https://devnode.telegraphprotocol.com/api/miners/7862](https://devnode.telegraphprotocol.com/api/miners/7862)
- **Live Worker:** [https://telegraph-firms-miner.sithunyein-official.workers.dev](https://telegraph-firms-miner.sithunyein-official.workers.dev)
- **Pinned YAML (`bff4588`, untouched):** [https://raw.githubusercontent.com/thesithunyein/telegraph-firms-miner/bff4588/miner.yaml](https://raw.githubusercontent.com/thesithunyein/telegraph-firms-miner/bff4588/miner.yaml)
- **Live Anjoman Gap Receipt:** [https://anjoman.ai/shared/iAeAv3ciaMreQpRa20gL4Q](https://anjoman.ai/shared/iAeAv3ciaMreQpRa20gL4Q)

---

## For Judges (60-Second Verification)

1. **Check health & NASA key status:**
```bash
curl -s [https://telegraph-firms-miner.sithunyein-official.workers.dev/health](https://telegraph-firms-miner.sithunyein-official.workers.dev/health)
```
Expect `"status": "ok"` and `"firms_key_configured": true`.

2. **Test live active-fire detection (Chiang Mai, 250 km, last 3 days):**
```bash
curl -s -X POST [https://telegraph-firms-miner.sithunyein-official.workers.dev/satellite](https://telegraph-firms-miner.sithunyein-official.workers.dev/satellite) \
  -H "Content-Type: application/json" \
  -d '{"question":"Check active fires within 250 km of Chiang Mai, Thailand over the last 3 days"}'
```
Returns structured JSON with `hotspot_count`, confidence breakdown, `max_frp_mw`, `total_frp_mw`, radius, day range, latest UTC acquisition timestamp, and `VIIRS_NOAA20_NRT` metadata.

3. **Test live air-quality endpoint (bonus):**
```bash
curl -s -X POST [https://telegraph-firms-miner.sithunyein-official.workers.dev/air-quality](https://telegraph-firms-miner.sithunyein-official.workers.dev/air-quality) \
  -H "Content-Type: application/json" \
  -d '{"location":"Chiang Mai, Thailand"}'
```
Returns live US AQI, EU AQI, PM2.5, O3, and `as_of` UTC timestamp from Open-Meteo CAMS.

4. **Verify immutable registration record:**
Open [https://devnode.telegraphprotocol.com/api/miners/7862](https://devnode.telegraphprotocol.com/api/miners/7862) (`activation_status: "active"`, `routable: true`, `min_price_usdc: 10000`).

---

## The Problem

Active-fire queries in the marketplace fail today for two concrete reasons:

1. **NASA retired Suomi NPP (`VIIRS_SNPP_NRT`) on November 2, 2026.** Any miner or fallback still querying `VIIRS_SNPP_NRT` receives header-only empty CSV responses (zero fire detections globally).
2. **Routing mismatch.** On a live paid Anjoman request (`2027-01-01` UTC) for "Check active fires within 250 km of Chiang Mai, Thailand over the last 3 days" ([https://anjoman.ai/shared/iAeAv3ciaMreQpRa20gL4Q](https://anjoman.ai/shared/iAeAv3ciaMreQpRa20gL4Q)), the existing route hit a Sentinel-2 land-cover provider and NASA's retired Suomi NPP CSV, returning **no fire detections**.

For that exact same 250 km / 3-day Chiang Mai window, `firms-fire-aqi-miner` (`VIIRS_NOAA20_NRT`) returned **370 live hotspots** (19 high confidence, peak FRP `58.83 MW`, total FRP `2,230.66 MW`).

---

## Who It Is For

- **Resources & Agriculture teams:** Crop-residue burning, plantation fire risk, and regional smoke monitoring.
- **Commodities & supply-chain analysts:** Near-real-time thermal anomaly checks around mines, mills, ports, and transport corridors.
- **Science & Engineering agents:** Autonomous Telegraph Protocol callers needing structured, fail-closed satellite hotspot and CAMS air-quality JSON.
- **Emergency & forestry monitors:** Fast global bounding-circle checks by place name or raw `lat, lon` coordinates.

---

## Why This Miner

- **Active satellite feed (`VIIRS_NOAA20_NRT`):** Migrated off retired `VIIRS_SNPP_NRT` (`c5404ef`) so detections reflect live orbital passes.
- **Fixed natural-language geocoding:** Resolved the stop-word parsing bug (`51489d8`) where "over the last 3 days" falsely matched "the" to The Bronx. Supports free-text questions, place names, and raw coordinates.
- **Fail-closed accuracy:** Upstream errors return explicit error responses rather than fabricating zero-fire results.
- **Edge performance & caching:** Runs on Cloudflare Workers with a 10-minute cache TTL (`CACHE_TTL_SECONDS: 600`).
- **Dual mission utility:** Pairs active-fire detections (`POST /satellite`) with live Open-Meteo CAMS air-quality readings (`POST /air-quality`).

---

## Architecture

```mermaid
flowchart LR
    C["Caller (Telegraph / Agent / Reviewer)"] --> W["Cloudflare Worker (telegraph-firms-miner)"]
    W -->|"GET /health"| H["Health & Key Status"]
    W -->|"POST /satellite"| G["src/geo.ts (Coordinates or Open-Meteo Geocoding)"]
    G --> CA["10-Min Edge Cache (CACHE_TTL_SECONDS=600)"]
    CA --> F["NASA FIRMS API (VIIRS_NOAA20_NRT)"]
    F --> S["Fail-Closed JSON Summary (Hotspots, FRP, Confidence, UTC Pass)"]
    W -->|"POST /air-quality"| AQ["Open-Meteo CAMS API (US/EU AQI, PM2.5, O3)"]
```

---

## Endpoints & Parameters

| Endpoint | Method | Accepted Input | Output |
|---|---|---|---|
| `/health` | `GET` | None | Service status, `firms_key_configured`, supported intents |
| `/satellite` | `POST` | `{"question": "..."}`, `{"location": "..."}`, or raw `lat, lon` | Hotspot count, confidence breakdown, max/total FRP (MW), latest UTC pass |
| `/air-quality` | `POST` | `{"location": "..."}` or `{"question": "..."}` | US AQI, EU AQI, PM2.5, O3, `as_of` UTC timestamp |
| `/ask` | `POST` | General query JSON | Dispatches to active-fire or air-quality handler |

Default radius is `100 km` (clamped `25-500 km`). Day range is `1-3` days.

---

## Verified Live Active-Fire Detections (`VIIRS_NOAA20_NRT`, 2027-01-01 UTC)

> 250 km radius, last 3 days. `miner.yaml` at commit `bff4588` remains untouched so `Reg #7862` stays `LIVE`.

| Region (250 km, last 3 days) | Hotspots | High / Nominal / Low | Peak FRP | Total FRP | Latest Pass (UTC) |
|---|---:|---:|---:|---:|---|
| Chiang Mai, Thailand | 370 | 19 / 320 / 31 | 58.83 MW | 2,230.66 MW | `2026-12-31T19:34:00Z` |
| Bangui, Central African Republic | 4,949 | 6 / 4,276 / 667 | 89.07 MW | 28,649.04 MW | `2026-12-31T12:04:00Z` |
| Yangon, Myanmar | 218 | 1 / 189 / 28 | 45.52 MW | 1,169.39 MW | `2026-12-31T19:34:00Z` |
| Darwin, Australia | 16 | 0 / 16 / 0 | 15.84 MW | 133.47 MW | `2026-12-31T05:12:00Z` |
| Los Angeles, USA | 12 | 0 / 12 / 0 | 4.33 MW | 16.65 MW | `2026-12-31T09:19:00Z` |

**Bonus `/air-quality` check (Chiang Mai, Thailand, `2027-01-01T06:00Z`):** US AQI `96` (Moderate), EU AQI `112`, PM2.5 `14.6 ug/m3`, O3 `192 ug/m3`.

---

## Registration Details & Honest Limitations

- **Fee address:** `0x7a35f63f81357dade2cff8f5699b935786aa9da2`
- **Minimum price:** `10000` (`$0.01` USDC per call on Telegraph devnode)
- **Pinned `miner.yaml` commit:** `bff4588` (SHA-256 `82cda3c890b4b63e65010e353be83a951e19c1025f2fd31b291477d71bffe681`)
- **Code fix commits:** `c5404ef` (`VIIRS_NOAA20_NRT` migration), `51489d8` (`src/geo.ts` stop-word fix)
- **Known node warning:** `SATELLITE_IMAGERY_ANALYSIS_GENERAL` logs a warning for missing required param label `location` in the immutable `bff4588` YAML (the request builder maps it).
- **Current node stats:** As of `2027-01-01` UTC, devnode reports `asked: 0`, `graded: 0`, `validation: inconclusive`.

---

## Self-Hosting

1. Clone this repository and install dependencies (`npm install`).
2. Add your NASA FIRMS key as a Cloudflare Workers secret: `npx wrangler secret put FIRMS_MAP_KEY`.
3. Deploy: `npx wrangler deploy`.
