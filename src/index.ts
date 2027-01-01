import { extractDayRange, extractRadiusKm, resolveLocation } from "./geo";
import { fetchFirmsHotspots } from "./firms";
import { fetchAirQuality } from "./aqi";

export interface Env {
  FIRMS_MAP_KEY?: string;
  SERVICE_NAME?: string;
  DEFAULT_RADIUS_KM?: string;
  CACHE_TTL_SECONDS?: string;
}

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type, authorization, x-api-key",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data, null, 2), { status, headers: JSON_HEADERS });
}

function refusal(intent: string, reason: string, status = 200): Response {
  return json(
    {
      intent,
      verdict: "unavailable",
      confidence: 0,
      answer: reason,
      summary: reason,
      reason,
      as_of: new Date().toISOString(),
      sources: [],
    },
    status
  );
}

async function extractQuestion(req: Request): Promise<{ text: string; intent?: string }> {
  const url = new URL(req.url);
  if (req.method === "GET") {
    const q =
      url.searchParams.get("q") ||
      url.searchParams.get("question") ||
      url.searchParams.get("query") ||
      url.searchParams.get("prompt") ||
      url.searchParams.get("location") ||
      "";
    const intent = url.searchParams.get("intent") || url.searchParams.get("intent_id") || undefined;
    return { text: q.trim(), intent };
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return { text: "" };
  }

  const raw =
    body.question ??
    body.prompt ??
    body.query ??
    body.message ??
    body.input ??
    body.text ??
    body.location ??
    "";

  const intent =
    typeof body.intent_id === "string"
      ? body.intent_id
      : typeof body.intent === "string"
      ? body.intent
      : undefined;

  return { text: typeof raw === "string" ? raw.trim() : "", intent };
}

async function handleSatellite(question: string, env: Env): Promise<Response> {
  const intent = "SATELLITE_IMAGERY_ANALYSIS_GENERAL";
  if (!question) {
    return refusal(intent, "Provide a location or coordinates to check NASA FIRMS satellite thermal anomalies.", 400);
  }

  const loc = await resolveLocation(question);
  if (!loc) {
    return refusal(
      intent,
      "Unable to resolve a location or coordinates from the request. Include a city/region name or lat,lon."
    );
  }

  const defaultRadius = Number(env.DEFAULT_RADIUS_KM || "100");
  const radiusKm = extractRadiusKm(question, Number.isFinite(defaultRadius) ? defaultRadius : 100);
  const dayRange = extractDayRange(question);

  const firms = await fetchFirmsHotspots({
    lat: loc.lat,
    lon: loc.lon,
    radiusKm,
    dayRange,
    mapKey: env.FIRMS_MAP_KEY,
  });

  if (!firms.available) {
    return refusal(intent, `NASA FIRMS active-fire check unavailable for ${loc.name}: ${firms.reason}`);
  }

  const windowLabel = dayRange === 1 ? "last 24 hours" : `last ${dayRange} days`;
  const frpPart =
    firms.max_frp_mw !== null
      ? ` Peak fire radiative power (FRP) is ${firms.max_frp_mw} MW (total ${firms.total_frp_mw} MW).`
      : "";
  const latestPart = firms.latest_acq_utc ? ` Latest pass: ${firms.latest_acq_utc}.` : "";

  const answer =
    firms.hotspot_count === 0
      ? `NASA FIRMS VIIRS_NOAA20_NRT detected 0 active thermal anomalies within ${radiusKm} km of ${loc.name} (${loc.lat.toFixed(3)}, ${loc.lon.toFixed(3)}) over the ${windowLabel}. Source: NASA LANCE FIRMS (NRT).`
      : `NASA FIRMS VIIRS_NOAA20_NRT detected ${firms.hotspot_count} active thermal anomalies (${firms.high_confidence_count} high, ${firms.nominal_confidence_count} nominal, ${firms.low_confidence_count} low confidence) within ${radiusKm} km of ${loc.name} (${loc.lat.toFixed(3)}, ${loc.lon.toFixed(3)}) over the ${windowLabel}.${frpPart}${latestPart} Source: NASA LANCE FIRMS (NRT).`;

  return json({
    intent,
    verdict: firms.hotspot_count > 0 ? "active_fires_detected" : "no_active_fires_detected",
    confidence: 0.9,
    answer,
    summary: answer,
    as_of: firms.latest_acq_utc || new Date().toISOString(),
    location: {
      name: loc.name,
      lat: loc.lat,
      lon: loc.lon,
      geocoder: loc.source,
    },
    sources: [
      {
        name: "NASA LANCE FIRMS (VIIRS_NOAA20_NRT)",
        url: firms.source_url_redacted,
      },
      {
        name: "Open-Meteo Geocoding API",
        url: loc.source_url,
      },
    ],
    details: firms,
    attribution: "Satellite parsing adapted from Mee (https://meefire.app). Raw data from NASA FIRMS.",
  });
}

async function handleAirQuality(question: string, env: Env): Promise<Response> {
  const intent = "AIR_QUALITY_INDEX_GENERAL";
  if (!question) {
    return refusal(intent, "Provide a city, region, or coordinates to retrieve air quality and smoke context.", 400);
  }

  const loc = await resolveLocation(question);
  if (!loc) {
    return refusal(
      intent,
      "Unable to resolve a location or coordinates from the request. Include a city/region name or lat,lon."
    );
  }

  const defaultRadius = Number(env.DEFAULT_RADIUS_KM || "100");
  const radiusKm = extractRadiusKm(question, Number.isFinite(defaultRadius) ? defaultRadius : 100);
  const [aq, firms] = await Promise.all([
    fetchAirQuality(loc.lat, loc.lon),
    fetchFirmsHotspots({
      lat: loc.lat,
      lon: loc.lon,
      radiusKm,
      dayRange: 1,
      mapKey: env.FIRMS_MAP_KEY,
    }),
  ]);

  if (!aq.available) {
    return refusal(intent, `Air quality reading unavailable for ${loc.name}: ${aq.reason}`);
  }

  const parts: string[] = [];
  if (aq.us_aqi !== null) {
    parts.push(`US AQI ${aq.us_aqi} (${aq.us_aqi_category})`);
  }
  if (aq.european_aqi !== null) {
    parts.push(`EU AQI ${aq.european_aqi}`);
  }
  const pollParts: string[] = [];
  if (aq.pm2_5_ugm3 !== null) pollParts.push(`PM2.5 ${aq.pm2_5_ugm3} ug/m3`);
  if (aq.pm10_ugm3 !== null) pollParts.push(`PM10 ${aq.pm10_ugm3} ug/m3`);
  if (aq.ozone_ugm3 !== null) pollParts.push(`O3 ${aq.ozone_ugm3} ug/m3`);
  if (aq.nitrogen_dioxide_ugm3 !== null) pollParts.push(`NO2 ${aq.nitrogen_dioxide_ugm3} ug/m3`);

  const fireContext = firms.available
    ? ` Nearby satellite fire context (NASA FIRMS VIIRS, ${radiusKm} km, last 24h): ${firms.hotspot_count} thermal anomalies${
        firms.max_frp_mw !== null ? ` (max FRP ${firms.max_frp_mw} MW)` : ""
      }.`
    : " Nearby satellite fire context unavailable (FIRMS_MAP_KEY not configured or upstream error).";

  const answer = `Current modelled air quality for ${loc.name} (${loc.lat.toFixed(3)}, ${loc.lon.toFixed(3)}) as of ${aq.as_of}: ${parts.join(", ")}. Pollutants: ${pollParts.join(", ")}.${fireContext} Source: Open-Meteo CAMS Air Quality API (modelled, not station-measured).`;

  const sources = [
    { name: "Open-Meteo Air Quality API (CAMS)", url: aq.source_url },
    { name: "Open-Meteo Geocoding API", url: loc.source_url },
  ];
  if (firms.available) {
    sources.push({
      name: "NASA LANCE FIRMS (VIIRS_NOAA20_NRT)",
      url: firms.source_url_redacted,
    });
  }

  return json({
    intent,
    verdict: aq.us_aqi_category || "reported",
    confidence: 0.85,
    answer,
    summary: answer,
    as_of: aq.as_of,
    location: {
      name: loc.name,
      lat: loc.lat,
      lon: loc.lon,
      geocoder: loc.source,
    },
    sources,
    details: {
      air_quality: aq,
      nearby_fires: firms,
    },
    attribution: "Fire/smoke cross-context adapted from Mee (https://meefire.app). Air quality from Open-Meteo CAMS.",
  });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: JSON_HEADERS });
    }

    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (path === "/health" || (path === "/" && req.method === "GET" && !url.searchParams.has("q") && !url.searchParams.has("question"))) {
      return json({
        service: env.SERVICE_NAME || "telegraph-firms-miner",
        status: "ok",
        supported_intents: [
          "SATELLITE_IMAGERY_ANALYSIS_GENERAL",
          "AIR_QUALITY_INDEX_GENERAL",
        ],
        firms_key_configured: Boolean(env.FIRMS_MAP_KEY && env.FIRMS_MAP_KEY.trim().length >= 8),
        endpoints: {
          satellite: "/satellite",
          air_quality: "/air-quality",
          ask: "/ask",
          health: "/health",
        },
        companion_app: "https://meefire.app",
      });
    }

    const { text, intent } = await extractQuestion(req);

    if (path === "/satellite" || intent === "SATELLITE_IMAGERY_ANALYSIS_GENERAL") {
      return handleSatellite(text, env);
    }

    if (path === "/air-quality" || path === "/aqi" || intent === "AIR_QUALITY_INDEX_GENERAL") {
      return handleAirQuality(text, env);
    }

    if (path === "/ask" || path === "/") {
      const looksLikeFire = /\b(fire|fires|wildfire|thermal|hotspot|hotspots|firms|viirs|modis|frp|burn|burning|satellite)\b/i.test(
        text
      );
      return looksLikeFire ? handleSatellite(text, env) : handleAirQuality(text, env);
    }

    return json({ error: "Not found", endpoints: ["/health", "/satellite", "/air-quality", "/ask"] }, 404);
  },
};
