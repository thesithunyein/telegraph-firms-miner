export interface FirmsHotspot {
  latitude: number;
  longitude: number;
  brightness_ti4: number | null;
  frp_mw: number | null;
  acq_date: string;
  acq_time: string;
  acq_utc: string;
  satellite: string;
  confidence: string;
  daynight: string;
}

export interface FirmsSummary {
  available: boolean;
  reason?: string;
  bbox: string;
  radius_km: number;
  day_range: number;
  dataset: string;
  hotspot_count: number;
  high_confidence_count: number;
  nominal_confidence_count: number;
  low_confidence_count: number;
  max_frp_mw: number | null;
  total_frp_mw: number | null;
  latest_acq_utc: string | null;
  satellites: string[];
  top_hotspots: FirmsHotspot[];
  source_url_redacted: string;
}

export function buildBbox(lat: number, lon: number, radiusKm: number): string {
  const latDelta = radiusKm / 111.0;
  const cosLat = Math.max(0.15, Math.cos((lat * Math.PI) / 180));
  const lonDelta = radiusKm / (111.0 * cosLat);
  const west = Math.max(-180, lon - lonDelta).toFixed(4);
  const south = Math.max(-90, lat - latDelta).toFixed(4);
  const east = Math.min(180, lon + lonDelta).toFixed(4);
  const north = Math.min(90, lat + latDelta).toFixed(4);
  return `${west},${south},${east},${north}`;
}

function toNum(v: string | undefined): number | null {
  if (v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function formatAcqUtc(dateStr: string, timeStr: string): string {
  const padded = (timeStr || "").padStart(4, "0");
  const hh = padded.slice(0, 2);
  const mm = padded.slice(2, 4);
  return dateStr ? `${dateStr}T${hh}:${mm}:00Z` : "";
}

export function parseFirmsCsv(csvText: string): FirmsHotspot[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
  const idx = (name: string) => headers.indexOf(name);

  const iLat = idx("latitude");
  const iLon = idx("longitude");
  const iBright = idx("bright_ti4") >= 0 ? idx("bright_ti4") : idx("brightness");
  const iFrp = idx("frp");
  const iDate = idx("acq_date");
  const iTime = idx("acq_time");
  const iSat = idx("satellite");
  const iConf = idx("confidence");
  const iDn = idx("daynight");

  if (iLat < 0 || iLon < 0) return [];

  const out: FirmsHotspot[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(",");
    const lat = toNum(cols[iLat]);
    const lon = toNum(cols[iLon]);
    if (lat === null || lon === null) continue;
    const acqDate = (cols[iDate] || "").trim();
    const acqTime = (cols[iTime] || "").trim();
    out.push({
      latitude: Number(lat.toFixed(4)),
      longitude: Number(lon.toFixed(4)),
      brightness_ti4: toNum(cols[iBright]),
      frp_mw: toNum(cols[iFrp]),
      acq_date: acqDate,
      acq_time: acqTime,
      acq_utc: formatAcqUtc(acqDate, acqTime),
      satellite: (cols[iSat] || "VIIRS").trim(),
      confidence: (cols[iConf] || "n").trim().toLowerCase(),
      daynight: (cols[iDn] || "").trim().toUpperCase(),
    });
  }
  return out;
}

export async function fetchFirmsHotspots(params: {
  lat: number;
  lon: number;
  radiusKm: number;
  dayRange: 1 | 2 | 3;
  mapKey?: string;
}): Promise<FirmsSummary> {
  const dataset = "VIIRS_NOAA20_NRT";
  const bbox = buildBbox(params.lat, params.lon, params.radiusKm);
  const redactedUrl = `https://firms.modaps.eosdis.nasa.gov/api/area/csv/<MAP_KEY>/${dataset}/${bbox}/${params.dayRange}`;

  if (!params.mapKey || params.mapKey.trim().length < 8) {
    return {
      available: false,
      reason: "FIRMS_MAP_KEY is not configured on this Worker instance.",
      bbox,
      radius_km: params.radiusKm,
      day_range: params.dayRange,
      dataset,
      hotspot_count: 0,
      high_confidence_count: 0,
      nominal_confidence_count: 0,
      low_confidence_count: 0,
      max_frp_mw: null,
      total_frp_mw: null,
      latest_acq_utc: null,
      satellites: [],
      top_hotspots: [],
      source_url_redacted: redactedUrl,
    };
  }

  const realUrl = `https://firms.modaps.eosdis.nasa.gov/api/area/csv/${encodeURIComponent(
    params.mapKey.trim()
  )}/${dataset}/${bbox}/${params.dayRange}`;

  const res = await fetch(realUrl, {
    headers: { "User-Agent": "telegraph-firms-miner/1.0 (+https://meefire.app)" },
  });

  if (!res.ok) {
    return {
      available: false,
      reason: `NASA FIRMS upstream returned HTTP ${res.status}.`,
      bbox,
      radius_km: params.radiusKm,
      day_range: params.dayRange,
      dataset,
      hotspot_count: 0,
      high_confidence_count: 0,
      nominal_confidence_count: 0,
      low_confidence_count: 0,
      max_frp_mw: null,
      total_frp_mw: null,
      latest_acq_utc: null,
      satellites: [],
      top_hotspots: [],
      source_url_redacted: redactedUrl,
    };
  }

  const text = await res.text();
  if (/invalid map_key|error/i.test(text) && !text.includes("latitude")) {
    return {
      available: false,
      reason: "NASA FIRMS rejected the API response or MAP_KEY.",
      bbox,
      radius_km: params.radiusKm,
      day_range: params.dayRange,
      dataset,
      hotspot_count: 0,
      high_confidence_count: 0,
      nominal_confidence_count: 0,
      low_confidence_count: 0,
      max_frp_mw: null,
      total_frp_mw: null,
      latest_acq_utc: null,
      satellites: [],
      top_hotspots: [],
      source_url_redacted: redactedUrl,
    };
  }

  const hotspots = parseFirmsCsv(text);
  let high = 0;
  let nominal = 0;
  let low = 0;
  let maxFrp: number | null = null;
  let totalFrp = 0;
  let hasFrp = false;
  let latest = "";
  const satSet = new Set<string>();

  for (const h of hotspots) {
    if (h.confidence === "h" || h.confidence === "high") high++;
    else if (h.confidence === "l" || h.confidence === "low") low++;
    else nominal++;

    if (h.frp_mw !== null) {
      hasFrp = true;
      totalFrp += h.frp_mw;
      if (maxFrp === null || h.frp_mw > maxFrp) maxFrp = h.frp_mw;
    }
    if (h.acq_utc && h.acq_utc > latest) latest = h.acq_utc;
    if (h.satellite) satSet.add(h.satellite);
  }

  const topHotspots = [...hotspots]
    .sort((a, b) => (b.frp_mw ?? -1) - (a.frp_mw ?? -1))
    .slice(0, 5);

  return {
    available: true,
    bbox,
    radius_km: params.radiusKm,
    day_range: params.dayRange,
    dataset,
    hotspot_count: hotspots.length,
    high_confidence_count: high,
    nominal_confidence_count: nominal,
    low_confidence_count: low,
    max_frp_mw: maxFrp !== null ? Number(maxFrp.toFixed(2)) : null,
    total_frp_mw: hasFrp ? Number(totalFrp.toFixed(2)) : null,
    latest_acq_utc: latest || null,
    satellites: [...satSet],
    top_hotspots: topHotspots,
    source_url_redacted: redactedUrl,
  };
}
