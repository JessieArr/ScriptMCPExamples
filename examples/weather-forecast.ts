interface GeocodingResult {
  name: string;
  country?: string;
  latitude: number;
  longitude: number;
}

interface ForecastResponse {
  daily: {
    time: string[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    weather_code: number[];
  };
  current?: {
    temperature_2m: number;
    weather_code: number;
  };
}

const WEATHER_DESCRIPTIONS: Record<number, string> = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Foggy",
  48: "Depositing rime fog",
  51: "Light drizzle",
  53: "Moderate drizzle",
  55: "Dense drizzle",
  61: "Slight rain",
  63: "Moderate rain",
  65: "Heavy rain",
  71: "Slight snow",
  73: "Moderate snow",
  75: "Heavy snow",
  80: "Slight rain showers",
  81: "Moderate rain showers",
  82: "Violent rain showers",
  95: "Thunderstorm",
  96: "Thunderstorm with slight hail",
  99: "Thunderstorm with heavy hail",
};

function describeWeather(code: number): string {
  return WEATHER_DESCRIPTIONS[code] ?? `Weather code ${code}`;
}

async function geocodeCity(city: string): Promise<GeocodingResult> {
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.searchParams.set("name", city);
  url.searchParams.set("count", "1");
  url.searchParams.set("language", "en");
  url.searchParams.set("format", "json");

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Geocoding failed: ${response.status} ${response.statusText}`);
  }

  const data = (await response.json()) as { results?: GeocodingResult[] };
  if (!data.results?.length) {
    throw new Error(`No results found for "${city}"`);
  }

  return data.results[0];
}

export default {
  name: "weather-forecast",

  description:
    "Get the weather forecast for a city using Open-Meteo. Use when the user asks about current conditions or upcoming weather for a location.",

  inputSchema: {
    type: "object",
    properties: {
      city: {
        type: "string",
        description: "City name (e.g. London, Tokyo)",
      },
      days: {
        type: "number",
        description: "Number of forecast days (1-16, default 7)",
      },
    },
    required: ["city"],
  },

  permissions: {
    net: ["geocoding-api.open-meteo.com", "api.open-meteo.com"],
  },

  annotations: {
    readOnlyHint: true,
    openWorldHint: true,
  },

  async run({ city, days = 7 }: { city: string; days?: number }) {
    const trimmed = city.trim();
    if (!trimmed) {
      throw new Error("City name is required");
    }

    const forecastDays = Math.min(16, Math.max(1, Math.floor(days)));
    const location = await geocodeCity(trimmed);

    const forecastUrl = new URL("https://api.open-meteo.com/v1/forecast");
    forecastUrl.searchParams.set("latitude", String(location.latitude));
    forecastUrl.searchParams.set("longitude", String(location.longitude));
    forecastUrl.searchParams.set("current", "temperature_2m,weather_code");
    forecastUrl.searchParams.set(
      "daily",
      "temperature_2m_max,temperature_2m_min,weather_code",
    );
    forecastUrl.searchParams.set("forecast_days", String(forecastDays));
    forecastUrl.searchParams.set("timezone", "auto");

    const response = await fetch(forecastUrl);
    if (!response.ok) {
      throw new Error(`Forecast failed: ${response.status} ${response.statusText}`);
    }

    const forecast = (await response.json()) as ForecastResponse;
    const place = location.country
      ? `${location.name}, ${location.country}`
      : location.name;

    const lines: string[] = [`Weather forecast for ${place}`, ""];

    if (forecast.current) {
      lines.push(
        `Current: ${forecast.current.temperature_2m}°C, ${describeWeather(forecast.current.weather_code)}`,
        "",
        `Next ${forecastDays} day(s):`,
      );
    } else {
      lines.push(`Next ${forecastDays} day(s):`);
    }

    for (let i = 0; i < forecast.daily.time.length; i++) {
      const date = forecast.daily.time[i];
      const max = forecast.daily.temperature_2m_max[i];
      const min = forecast.daily.temperature_2m_min[i];
      const code = forecast.daily.weather_code[i];
      lines.push(`  ${date}: ${min}°C – ${max}°C, ${describeWeather(code)}`);
    }

    return lines.join("\n");
  },
};
