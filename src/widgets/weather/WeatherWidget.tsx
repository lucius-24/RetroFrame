/**
 * Weather Widget (PRD Section 9.7).
 * City search, air quality, sunrise/sunset, UV index.
 */

import { useState, useEffect, useCallback, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";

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
  0: "☀", 1: "🌤", 2: "⛅", 3: "☁",
  45: "🌫", 48: "🌫",
  51: "🌦", 53: "🌦", 55: "🌧",
  61: "🌧", 63: "🌧", 65: "🌧",
  71: "❄", 73: "❄", 75: "❄",
  80: "🌦", 81: "🌧", 82: "⛈",
  95: "⛈", 96: "⛈",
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
  city: propCity = "北京",
  lat: propLat,
  lon: propLon,
  className = "",
  configurable = true,
}: WeatherWidgetProps) {
  const [selectedCity, setSelectedCity] = useState(propCity);
  const [lat, setLat] = useState(propLat || 39.9042);
  const [lon, setLon] = useState(propLon || 116.4074);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<GeoResult[]>([]);
  const [searching, setSearching] = useState(false);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const fetchWeather = useCallback(async () => {
    try {
      const result = await invoke<WeatherData>("fetch_weather", {
        config: { url: null, timeout_ms: 10000, extra: { lat, lon, city: selectedCity } },
      });
      setWeather(result);
      setError(null);
    } catch (err) {
      const msg = typeof err === "object" && err !== null && "message" in err
        ? (err as any).message
        : typeof err === "string" ? err : "天气数据获取失败";
      setError(msg);
    }
  }, [lat, lon, selectedCity]);

  useEffect(() => {
    fetchWeather();
    const timer = setInterval(fetchWeather, 600000);
    return () => clearInterval(timer);
  }, [fetchWeather]);

  const searchCities = useCallback((query: string) => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    if (!query || query.length < 2) { setSearchResults([]); return; }
    setSearching(true);
    searchTimer.current = setTimeout(async () => {
      try {
        const resp = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=8&language=zh`);
        const data = await resp.json();
        setSearchResults(data.results || []);
      } catch { setSearchResults([]); }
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
  };

  if (error) return <div className={`weather-widget ${className}`}><div className="weather-error">⚠ {error}</div></div>;
  if (!weather) return <div className={`weather-widget ${className}`}><div className="weather-loading">加载中...</div></div>;

  const icon = WEATHER_ICONS[weather.weather_code] || "🌡";
  const formatTime = (iso: string) => {
    if (!iso) return "—";
    try {
      const d = new Date(iso);
      return d.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false });
    } catch { return iso; }
  };

  return (
    <div className={`weather-widget ${className}`}>
      <div className="weather-main">
        <span className="weather-icon">{icon}</span>
        <span className="weather-temp">{Math.round(weather.temperature)}°</span>
      </div>
      <div className="weather-info">
        <span className="weather-desc">{weather.weather_desc}</span>
        <div className="weather-city-picker">
          {configurable ? (
            <>
              <span className="weather-city" onClick={() => setShowSearch(!showSearch)} style={{ cursor: "pointer" }}>
                {selectedCity} ▾
              </span>
              {showSearch && (
                <div className="weather-search-dropdown">
                  <input className="weather-search-input" placeholder="搜索城市..." value={searchQuery}
                    onChange={(e) => { setSearchQuery(e.target.value); searchCities(e.target.value); }} autoFocus />
                  {searching && <div className="weather-search-status">搜索中...</div>}
                  {searchResults.length > 0 && (
                    <div className="weather-search-results">
                      {searchResults.map((geo) => (
                        <div key={geo.id} className="weather-search-item" onClick={() => selectCity(geo)}>
                          <span className="geo-name">{geo.name}</span>
                          <span className="geo-region">{geo.admin1 ? `${geo.admin1}, ` : ""}{geo.country}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <span className="weather-city">{selectedCity}</span>
          )}
        </div>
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
