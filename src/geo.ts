export interface ResolvedLocation {
  name: string;
  country?: string;
  lat: number;
  lon: number;
  source: "coordinates" | "open-meteo-geocoding";
  source_url: string;
}

const STOP_WORDS = new Set([
  "today",
  "now",
  "currently",
  "right now",
  "this week",
  "last 24 hours",
  "past 24 hours",
  "yesterday",
  "tonight",
  "active fires",
  "thermal anomalies",
  "air quality",
  "pm2.5",
  "aqi",
  "the",
  "a",
  "an",
  "last",
  "past",
  "all",
  "any",
  "next",
  "this",
]);

export function parseCoordinates(text: string): { lat: number; lon: number } | null {
  const match = text.match(/(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)/);
  if (!match) return null;
  const lat = Number(match[1]);
  const lon = Number(match[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  // Avoid mistaking a date or year like "2026-12" or "24 hours" for coordinates
  if (Math.abs(lat) > 85 && Math.abs(lon) > 180) return null;
  if (!text.includes(",") && !text.includes(".") && (lat > 60 || lat < -60)) return null;
  return { lat, lon };
}

export function extractRadiusKm(text: string, fallback = 100): number {
  const m = text.match(/(\d{1,3})\s*(?:km|kilometers?|kilometres?)\b/i);
  if (!m) return fallback;
  const n = Number(m[1]);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(25, Math.min(500, Math.round(n)));
}

export function extractDayRange(text: string): 1 | 2 | 3 {
  if (/last\s*3\s*days?|past\s*3\s*days?|72\s*h/i.test(text)) return 3;
  if (/last\s*2\s*days?|past\s*2\s*days?|48\s*h/i.test(text)) return 2;
  return 1;
}

export function extractPlaceCandidate(text: string): string | null {
  const cleaned = text
    .replace(/\s+/g, " ")
    .replace(/[?!.;:]+$/g, "")
    .trim();

  if (!cleaned) return null;

  // Match phrases after prepositions like "in Chiang Mai, Thailand" or "near Yangon"
  const prepRegex =
    /\b(?:in|for|near|around|at|over|of)\s+([A-Za-z][A-Za-z\s,'-]{1,60}?)(?=\s+(?:today|now|currently|right|this|last|past|within|over|during|on|from|for|and|or|with|aqi|air|pm|fire|fires|smoke|thermal|hotspot|hotspots|satellite|wildfire|viirs|modis|frp|index|level|quality|reading|readings)\b|$)/gi;

  const candidates: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = prepRegex.exec(cleaned)) !== null) {
    const raw = match[1].replace(/,\s*$/, "").replace(/^the\s+/i, "").trim();
    if (raw.length >= 3 && !STOP_WORDS.has(raw.toLowerCase())) {
      candidates.push(raw);
    }
  }
  if (candidates.length > 0) {
    return candidates[candidates.length - 1];
  }

  // If the user passed a short bare place string like "Yangon" or "Chiang Mai, Thailand"
  if (/^[A-Za-z][A-Za-z\s,'-]{1,48}$/.test(cleaned) && !STOP_WORDS.has(cleaned.toLowerCase())) {
    return cleaned;
  }
  return null;
}

export async function resolveLocation(queryText: string): Promise<ResolvedLocation | null> {
  const coords = parseCoordinates(queryText);
  if (coords) {
    return {
      name: `${coords.lat.toFixed(3)}, ${coords.lon.toFixed(3)}`,
      lat: coords.lat,
      lon: coords.lon,
      source: "coordinates",
      source_url: `https://firms.modaps.eosdis.nasa.gov/map/#d:24hrs;@${coords.lon.toFixed(3)},${coords.lat.toFixed(3)},8z`,
    };
  }

  const place = extractPlaceCandidate(queryText);
  if (!place) return null;

  const searchName = place.split(",")[0].trim();
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    searchName
  )}&count=5&language=en&format=json`;

  const res = await fetch(url, {
    headers: { "User-Agent": "telegraph-firms-miner/1.0 (+https://meefire.app)" },
  });
  if (!res.ok) return null;

  const data = (await res.json()) as {
    results?: Array<{
      name: string;
      country?: string;
      admin1?: string;
      latitude: number;
      longitude: number;
    }>;
  };
  const results = data.results || [];
  if (results.length === 0) return null;

  // Prefer country hint if caller wrote "City, Country"
  const countryHint = place.includes(",") ? place.split(",").slice(1).join(",").trim().toLowerCase() : "";
  const best =
    (countryHint
      ? results.find((r) => (r.country || "").toLowerCase().includes(countryHint))
      : undefined) || results[0];

  const label = [best.name, best.country].filter(Boolean).join(", ");
  return {
    name: label,
    country: best.country,
    lat: best.latitude,
    lon: best.longitude,
    source: "open-meteo-geocoding",
    source_url: url,
  };
}
