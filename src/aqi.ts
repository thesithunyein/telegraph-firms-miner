export interface AirQualityReading {
  available: boolean;
  reason?: string;
  as_of: string | null;
  us_aqi: number | null;
  us_aqi_category: string | null;
  european_aqi: number | null;
  pm2_5_ugm3: number | null;
  pm10_ugm3: number | null;
  ozone_ugm3: number | null;
  nitrogen_dioxide_ugm3: number | null;
  carbon_monoxide_ugm3: number | null;
  dust_ugm3: number | null;
  aerosol_optical_depth: number | null;
  source_url: string;
}

export function usAqiCategory(aqi: number | null): string | null {
  if (aqi === null || !Number.isFinite(aqi)) return null;
  if (aqi <= 50) return "Good";
  if (aqi <= 100) return "Moderate";
  if (aqi <= 150) return "Unhealthy for Sensitive Groups";
  if (aqi <= 200) return "Unhealthy";
  if (aqi <= 300) return "Very Unhealthy";
  return "Hazardous";
}

export async function fetchAirQuality(lat: number, lon: number): Promise<AirQualityReading> {
  const url =
    `https://air-quality-api.open-meteo.com/v1/air-quality` +
    `?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
    `&current=us_aqi,european_aqi,pm2_5,pm10,ozone,nitrogen_dioxide,carbon_monoxide,dust,aerosol_optical_depth` +
    `&timezone=GMT`;

  const res = await fetch(url, {
    headers: { "User-Agent": "telegraph-firms-miner/1.0 (+https://meefire.app)" },
  });

  if (!res.ok) {
    return {
      available: false,
      reason: `Open-Meteo Air Quality API returned HTTP ${res.status}.`,
      as_of: null,
      us_aqi: null,
      us_aqi_category: null,
      european_aqi: null,
      pm2_5_ugm3: null,
      pm10_ugm3: null,
      ozone_ugm3: null,
      nitrogen_dioxide_ugm3: null,
      carbon_monoxide_ugm3: null,
      dust_ugm3: null,
      aerosol_optical_depth: null,
      source_url: url,
    };
  }

  const data = (await res.json()) as {
    current?: {
      time?: string;
      us_aqi?: number | null;
      european_aqi?: number | null;
      pm2_5?: number | null;
      pm10?: number | null;
      ozone?: number | null;
      nitrogen_dioxide?: number | null;
      carbon_monoxide?: number | null;
      dust?: number | null;
      aerosol_optical_depth?: number | null;
    };
  };

  const c = data.current;
  if (!c) {
    return {
      available: false,
      reason: "Open-Meteo returned no current air quality block.",
      as_of: null,
      us_aqi: null,
      us_aqi_category: null,
      european_aqi: null,
      pm2_5_ugm3: null,
      pm10_ugm3: null,
      ozone_ugm3: null,
      nitrogen_dioxide_ugm3: null,
      carbon_monoxide_ugm3: null,
      dust_ugm3: null,
      aerosol_optical_depth: null,
      source_url: url,
    };
  }

  const usAqi = typeof c.us_aqi === "number" ? c.us_aqi : null;
  return {
    available: true,
    as_of: c.time ? `${c.time}Z` : new Date().toISOString(),
    us_aqi: usAqi,
    us_aqi_category: usAqiCategory(usAqi),
    european_aqi: typeof c.european_aqi === "number" ? c.european_aqi : null,
    pm2_5_ugm3: typeof c.pm2_5 === "number" ? c.pm2_5 : null,
    pm10_ugm3: typeof c.pm10 === "number" ? c.pm10 : null,
    ozone_ugm3: typeof c.ozone === "number" ? c.ozone : null,
    nitrogen_dioxide_ugm3: typeof c.nitrogen_dioxide === "number" ? c.nitrogen_dioxide : null,
    carbon_monoxide_ugm3: typeof c.carbon_monoxide === "number" ? c.carbon_monoxide : null,
    dust_ugm3: typeof c.dust === "number" ? c.dust : null,
    aerosol_optical_depth: typeof c.aerosol_optical_depth === "number" ? c.aerosol_optical_depth : null,
    source_url: url,
  };
}
