import { useCallback, useEffect, useMemo, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { useScheduler } from "../../shared/useScheduler";
import { getAutoLocation } from "./weatherLocation";

interface HourlyWeather {
  time: string;
  temperature: number;
  feels_like: number;
  weather_code: number;
  precipitation_probability: number;
  wind_speed: number;
  is_day: boolean;
}

interface HourlyWeatherData {
  city: string;
  temperature: number;
  weather_code: number;
  weather_desc: string;
  updated_at: string;
  hourly: HourlyWeather[];
}

interface HourlyWeatherWidgetProps {
  city?: string;
  lat?: number;
  lon?: number;
  className?: string;
}

const WEATHER_ICONS: Record<number, string> = {
  0: "☀",
  1: "🌤",
  2: "⛅",
  3: "☁",
  45: "🌫",
  48: "🌫",
  51: "🌦",
  53: "🌦",
  55: "🌧",
  61: "🌧",
  63: "🌧",
  65: "🌧",
  71: "❄",
  73: "❄",
  75: "❄",
  80: "🌦",
  81: "🌧",
  82: "⛈",
  95: "⛈",
  96: "⛈",
  99: "⛈",
};

function weatherIcon(code: number, isDay = true) {
  if (code === 0 && !isDay) return "☾";
  return WEATHER_ICONS[code] || "◌";
}

function formatHour(value: string, index: number) {
  if (index === 0) return "现在";
  const time = value.split("T")[1]?.slice(0, 5);
  return time || value;
}

export function HourlyWeatherWidget({
  city: propCity,
  lat: propLat,
  lon: propLon,
  className = "",
}: HourlyWeatherWidgetProps) {
  const configured = Number.isFinite(propLat) && Number.isFinite(propLon);
  const [location, setLocation] = useState({
    city: propCity || "正在定位",
    lat: configured ? propLat! : null,
    lon: configured ? propLon! : null,
  });
  const [weather, setWeather] = useState<HourlyWeatherData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (configured) return;
    let cancelled = false;
    getAutoLocation()
      .then((next) => {
        if (!cancelled) setLocation({ city: next.city, lat: next.lat, lon: next.lon });
      })
      .catch(() => {
        if (!cancelled) setLocation({ city: "北京", lat: 39.9042, lon: 116.4074 });
      });
    return () => {
      cancelled = true;
    };
  }, [configured]);

  const fetchForecast = useCallback(async () => {
    if (location.lat == null || location.lon == null) return;
    if (!isTauri()) {
      setError("分时天气仅在桌面应用中可用");
      return;
    }
    try {
      const result = await invoke<HourlyWeatherData>("fetch_weather", {
        config: {
          url: null,
          timeout_ms: 10000,
          extra: { lat: location.lat, lon: location.lon, city: location.city },
        },
      });
      setWeather(result);
      setError(result.hourly?.length ? null : "暂时没有分时预报");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  }, [location]);

  useEffect(() => {
    void fetchForecast();
  }, [fetchForecast]);
  useScheduler(fetchForecast, 10 * 60 * 1000);

  const hours = useMemo(() => weather?.hourly?.slice(0, 12) ?? [], [weather]);

  if (error) {
    return (
      <div className={`hourly-weather hourly-weather--state ${className}`}>
        <span className="hw-state-icon" aria-hidden="true">
          ☁
        </span>
        <strong>分时天气不可用</strong>
        <span>{error}</span>
        <button type="button" onClick={() => void fetchForecast()}>
          重新加载
        </button>
      </div>
    );
  }

  if (!weather) {
    return (
      <div className={`hourly-weather hourly-weather--state ${className}`} role="status">
        <span className="hw-pulse" aria-hidden="true" />
        <span>{location.city === "正在定位" ? "正在定位…" : "正在加载分时天气…"}</span>
      </div>
    );
  }

  return (
    <div className={`hourly-weather ${className}`}>
      <header className="hw-header">
        <div className="hw-heading">
          <span className="hw-kicker widget-card-title">24H FORECAST</span>
          <strong className="hw-city">{weather.city || location.city}</strong>
        </div>
        <div className="hw-current" aria-label={`当前 ${Math.round(weather.temperature)} 度`}>
          <span className="hw-current-icon" aria-hidden="true">
            {weatherIcon(weather.weather_code)}
          </span>
          <span className="hw-current-temp">{Math.round(weather.temperature)}°</span>
          <span className="hw-current-desc">{weather.weather_desc}</span>
        </div>
      </header>

      <div className="hw-track" aria-label="未来逐小时天气">
        {hours.map((hour, index) => (
          <article className="hw-hour" key={hour.time}>
            <time className="hw-time" dateTime={hour.time}>
              {formatHour(hour.time, index)}
            </time>
            <span className="hw-icon" aria-hidden="true">
              {weatherIcon(hour.weather_code, hour.is_day)}
            </span>
            <strong className="hw-temp">{Math.round(hour.temperature)}°</strong>
            <span className="hw-rain" title="降水概率">
              ⌁ {hour.precipitation_probability}%
            </span>
            <span className="hw-wind" title="风速">
              {Math.round(hour.wind_speed)} km/h
            </span>
          </article>
        ))}
      </div>
    </div>
  );
}
