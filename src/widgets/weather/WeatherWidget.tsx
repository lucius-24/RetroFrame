/**
 * Weather Widget (PRD Section 9.7).
 * City search, air quality, sunrise/sunset, UV index.
 */

import { useState, useEffect, useCallback, useRef } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { useScheduler } from "../../shared/useScheduler";
import { cacheLocation, getAutoLocation } from "./weatherLocation";

interface WeatherData {
  temperature: number;
  feels_like: number;
  humidity: number;
  wind_speed: number;
  weather_code: number;
  weather_desc: string;
  is_day: boolean;
  city: string;
  sunrise: string;
  sunset: string;
  uv_index: number;
  air_quality: string;
}

interface WeatherWidgetProps {
  city?: string;
  lat?: number;
  lon?: number;
  className?: string;
  configurable?: boolean;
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
};

interface GeoResult {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  country: string;
  admin1?: string;
}

export function WeatherWidget({
  city: propCity,
  lat: propLat,
  lon: propLon,
  className = "",
  configurable = true,
}: WeatherWidgetProps) {
  const hasConfiguredLocation = Number.isFinite(propLat) && Number.isFinite(propLon);
  const [selectedCity, setSelectedCity] = useState(propCity || "正在定位");
  const [lat, setLat] = useState<number | null>(hasConfiguredLocation ? propLat! : null);
  const [lon, setLon] = useState<number | null>(hasConfiguredLocation ? propLon! : null);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<GeoResult[]>([]);
  const [searching, setSearching] = useState(false);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(
    () => () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (hasConfiguredLocation) return;
    let cancelled = false;
    getAutoLocation()
      .then((location) => {
        if (cancelled) return;
        setSelectedCity(location.city);
        setLat(location.lat);
        setLon(location.lon);
      })
      .catch(() => {
        if (cancelled) return;
        setSelectedCity("北京");
        setLat(39.9042);
        setLon(116.4074);
      });
    return () => {
      cancelled = true;
    };
  }, [hasConfiguredLocation]);

  const fetchWeather = useCallback(async () => {
    if (lat == null || lon == null) return;
    if (!isTauri()) {
      setError("天气数据仅在桌面应用中可用");
      return;
    }
    try {
      const result = await invoke<WeatherData>("fetch_weather", {
        config: { url: null, timeout_ms: 10000, extra: { lat, lon, city: selectedCity } },
      });
      setWeather(result);
      setError(null);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : typeof err === "string" ? err : "天气数据获取失败";
      setError(msg);
    }
  }, [lat, lon, selectedCity]);

  useEffect(() => {
    fetchWeather();
  }, [fetchWeather]);
  useScheduler(fetchWeather, 600000);

  const searchCities = useCallback((query: string) => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    if (!query || query.length < 2) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    searchTimer.current = setTimeout(async () => {
      try {
        const resp = await fetch(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=8&language=zh`,
        );
        const data = await resp.json();
        setSearchResults(data.results || []);
      } catch {
        setSearchResults([]);
      }
      setSearching(false);
    }, 300);
  }, []);

  const selectCity = (geo: GeoResult) => {
    setSelectedCity(geo.name);
    setLat(geo.latitude);
    setLon(geo.longitude);
    setShowSearch(false);
    setSearchQuery("");
    setSearchResults([]);
    cacheLocation({
      city: geo.name,
      lat: geo.latitude,
      lon: geo.longitude,
      source: "manual",
      savedAt: Date.now(),
    });
  };

  const cityPicker = configurable ? (
    <div className="weather-city-picker">
      <button
        type="button"
        className="weather-city widget-card-title"
        aria-expanded={showSearch}
        onClick={() => setShowSearch(!showSearch)}
      >
        {selectedCity} ▾
      </button>
      {showSearch && (
        <div className="weather-search-dropdown">
          <input
            className="weather-search-input"
            aria-label="搜索天气城市"
            placeholder="搜索城市..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              searchCities(e.target.value);
            }}
            autoFocus
          />
          {searching && <div className="weather-search-status">搜索中...</div>}
          {searchResults.length > 0 && (
            <div className="weather-search-results">
              {searchResults.map((geo) => (
                <button
                  type="button"
                  key={geo.id}
                  className="weather-search-item"
                  onClick={() => selectCity(geo)}
                >
                  <span className="geo-name">{geo.name}</span>
                  <span className="geo-region">
                    {geo.admin1 ? `${geo.admin1}, ` : ""}
                    {geo.country}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  ) : (
    <span className="weather-city widget-card-title">{selectedCity}</span>
  );

  if (error)
    return (
      <div className={`weather-widget weather-state ${className}`}>
        <div className="weather-error" role="alert">
          ⚠ {error}
        </div>
        {cityPicker}
        <button type="button" className="weather-retry" onClick={() => fetchWeather()}>
          重新加载
        </button>
      </div>
    );
  if (!weather)
    return (
      <div className={`weather-widget weather-state ${className}`}>
        <div className="weather-loading">
          {selectedCity === "正在定位" ? "正在定位..." : "加载天气..."}
        </div>
      </div>
    );

  const icon = WEATHER_ICONS[weather.weather_code] || "🌡";
  const formatTime = (iso: string) => {
    if (!iso) return "—";
    try {
      const d = new Date(iso);
      return d.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false });
    } catch {
      return iso;
    }
  };

  return (
    <div className={`weather-widget ${className}`}>
      <div className="weather-main">
        <span className="weather-icon">{icon}</span>
        <span className="weather-temp">{Math.round(weather.temperature)}°</span>
      </div>
      <div className="weather-info">
        <span className="weather-desc">{weather.weather_desc}</span>
        {cityPicker}
      </div>
      <div className="weather-details">
        <span>体感 {Math.round(weather.feels_like)}°</span>
        <span>湿度 {weather.humidity}%</span>
        <span>风速 {weather.wind_speed} km/h</span>
      </div>
      <div className="weather-extra">
        <span>🌅 {formatTime(weather.sunrise)}</span>
        <span>🌇 {formatTime(weather.sunset)}</span>
        <span>☀ UV {weather.uv_index.toFixed(1)}</span>
        <span>💨 {weather.air_quality}</span>
      </div>
    </div>
  );
}
