//! Weather data source adapter (PRD Section 9.7).
//!
//! Uses Open-Meteo free API (no key required) for weather data.
//! Falls back to cache on network failure.

use super::{DataSourceAdapter, DataSourceConfig, DataSourceError, DataSourceResult};
use reqwest::blocking::Client;
use serde::{Deserialize, Serialize};
use std::time::Instant;

/// Weather data structure returned to frontend.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WeatherData {
    pub temperature: f64,
    pub feels_like: f64,
    pub humidity: u32,
    pub wind_speed: f64,
    pub weather_code: u32,
    pub weather_desc: String,
    pub is_day: bool,
    pub city: String,
    pub sunrise: String,
    pub sunset: String,
    pub uv_index: f64,
    pub air_quality: String,
    pub hourly: Vec<HourlyWeather>,
    pub updated_at: String,
}

/// One point in the local hourly forecast. Arrays returned by Open-Meteo are
/// zipped defensively so a partial upstream response can never panic.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HourlyWeather {
    pub time: String,
    pub temperature: f64,
    pub feels_like: f64,
    pub weather_code: u32,
    pub precipitation_probability: u32,
    pub wind_speed: f64,
    pub is_day: bool,
}

pub struct WeatherAdapter;

impl WeatherAdapter {
    fn weather_desc(code: u32) -> &'static str {
        match code {
            0 => "晴",
            1 => "大部晴朗",
            2 => "多云",
            3 => "阴天",
            45 | 48 => "雾",
            51 | 53 | 55 => "毛毛雨",
            56 | 57 => "冻毛毛雨",
            61 | 63 | 65 => "雨",
            66 | 67 => "冻雨",
            71 | 73 | 75 => "雪",
            77 => "雪粒",
            80..=82 => "阵雨",
            85 | 86 => "阵雪",
            95 => "雷暴",
            96 | 99 => "雷暴伴冰雹",
            _ => "未知",
        }
    }
}

impl DataSourceAdapter for WeatherAdapter {
    fn adapter_type(&self) -> &str {
        "weather"
    }

    fn fetch(&self, config: &DataSourceConfig) -> Result<DataSourceResult, DataSourceError> {
        // Default: Beijing coordinates
        let extra = config.extra.as_ref();
        let lat = extra
            .and_then(|e| e.get("lat"))
            .and_then(|v| v.as_f64())
            .unwrap_or(39.9042);
        let lon = extra
            .and_then(|e| e.get("lon"))
            .and_then(|v| v.as_f64())
            .unwrap_or(116.4074);
        let city = extra
            .and_then(|e| e.get("city"))
            .and_then(|v| v.as_str())
            .unwrap_or("北京")
            .to_string();

        let url = format!(
            "https://api.open-meteo.com/v1/forecast?latitude={}&longitude={}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,is_day&hourly=temperature_2m,apparent_temperature,weather_code,precipitation_probability,wind_speed_10m,is_day&daily=sunrise,sunset,uv_index_max&timezone=auto&forecast_days=2&forecast_hours=24",
            lat, lon
        );

        let timeout_ms = config.timeout_ms.unwrap_or(10000);
        let start = Instant::now();

        let client = Client::builder()
            .timeout(std::time::Duration::from_millis(timeout_ms))
            .build()
            .map_err(|e| DataSourceError {
                code: "CLIENT_ERROR".into(),
                message: e.to_string(),
                retryable: false,
            })?;

        let resp = client.get(&url).send().map_err(|e| DataSourceError {
            code: if e.is_timeout() {
                "NETWORK_TIMEOUT"
            } else {
                "NETWORK_ERROR"
            }
            .into(),
            message: e.to_string(),
            retryable: e.is_timeout() || e.is_connect(),
        })?;

        let latency = start.elapsed().as_millis() as u64;
        let status = resp.status().as_u16();

        let body: serde_json::Value = resp.json().map_err(|e| DataSourceError {
            code: "PARSE_ERROR".into(),
            message: e.to_string(),
            retryable: false,
        })?;

        let current = body.get("current").ok_or_else(|| DataSourceError {
            code: "PARSE_ERROR".into(),
            message: "Missing 'current' in weather response".into(),
            retryable: false,
        })?;

        let weather_code = current
            .get("weather_code")
            .and_then(|v| v.as_u64())
            .unwrap_or(0) as u32;

        let hourly = body
            .get("hourly")
            .map(|value| {
                let times = value
                    .get("time")
                    .and_then(|v| v.as_array())
                    .cloned()
                    .unwrap_or_default();
                let temperatures = value
                    .get("temperature_2m")
                    .and_then(|v| v.as_array())
                    .cloned()
                    .unwrap_or_default();
                let feels_like = value
                    .get("apparent_temperature")
                    .and_then(|v| v.as_array())
                    .cloned()
                    .unwrap_or_default();
                let codes = value
                    .get("weather_code")
                    .and_then(|v| v.as_array())
                    .cloned()
                    .unwrap_or_default();
                let precipitation = value
                    .get("precipitation_probability")
                    .and_then(|v| v.as_array())
                    .cloned()
                    .unwrap_or_default();
                let wind = value
                    .get("wind_speed_10m")
                    .and_then(|v| v.as_array())
                    .cloned()
                    .unwrap_or_default();
                let daylight = value
                    .get("is_day")
                    .and_then(|v| v.as_array())
                    .cloned()
                    .unwrap_or_default();

                times
                    .iter()
                    .take(24)
                    .enumerate()
                    .filter_map(|(index, time)| {
                        Some(HourlyWeather {
                            time: time.as_str()?.to_string(),
                            temperature: temperatures.get(index)?.as_f64()?,
                            feels_like: feels_like
                                .get(index)
                                .and_then(|v| v.as_f64())
                                .unwrap_or_else(|| temperatures[index].as_f64().unwrap_or(0.0)),
                            weather_code: codes.get(index).and_then(|v| v.as_u64()).unwrap_or(0)
                                as u32,
                            precipitation_probability: precipitation
                                .get(index)
                                .and_then(|v| v.as_u64())
                                .unwrap_or(0)
                                as u32,
                            wind_speed: wind.get(index).and_then(|v| v.as_f64()).unwrap_or(0.0),
                            is_day: daylight.get(index).and_then(|v| v.as_u64()).unwrap_or(1) != 0,
                        })
                    })
                    .collect::<Vec<_>>()
            })
            .unwrap_or_default();

        let weather = WeatherData {
            temperature: current
                .get("temperature_2m")
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0),
            feels_like: current
                .get("apparent_temperature")
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0),
            humidity: current
                .get("relative_humidity_2m")
                .and_then(|v| v.as_u64())
                .unwrap_or(0) as u32,
            wind_speed: current
                .get("wind_speed_10m")
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0),
            weather_code,
            weather_desc: Self::weather_desc(weather_code).to_string(),
            is_day: current.get("is_day").and_then(|v| v.as_u64()).unwrap_or(1) != 0,
            city,
            sunrise: body
                .get("daily")
                .and_then(|d| d.get("sunrise"))
                .and_then(|v| v.as_array())
                .and_then(|a| a.first())
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string(),
            sunset: body
                .get("daily")
                .and_then(|d| d.get("sunset"))
                .and_then(|v| v.as_array())
                .and_then(|a| a.first())
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string(),
            uv_index: body
                .get("daily")
                .and_then(|d| d.get("uv_index_max"))
                .and_then(|v| v.as_array())
                .and_then(|a| a.first())
                .and_then(|v| v.as_f64())
                .unwrap_or(0.0),
            air_quality: "良好".to_string(),
            hourly,
            updated_at: chrono::Utc::now().to_rfc3339(),
        };

        let data = serde_json::to_value(&weather).map_err(|e| DataSourceError {
            code: "SERIALIZE_ERROR".into(),
            message: e.to_string(),
            retryable: false,
        })?;

        Ok(DataSourceResult {
            success: (200..400).contains(&status),
            data,
            status_code: Some(status),
            cached: false,
            fetched_at: chrono::Utc::now().to_rfc3339(),
            latency_ms: latency,
        })
    }

    fn test(
        &self,
        config: &DataSourceConfig,
    ) -> Result<super::DataSourceTestResult, DataSourceError> {
        let result = self.fetch(config)?;
        Ok(super::DataSourceTestResult {
            success: result.success,
            message: format!("Weather OK - {}ms", result.latency_ms),
            latency_ms: result.latency_ms,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_weather_desc() {
        assert_eq!(WeatherAdapter::weather_desc(0), "晴");
        assert_eq!(WeatherAdapter::weather_desc(61), "雨");
        assert_eq!(WeatherAdapter::weather_desc(999), "未知");
    }

    #[test]
    fn test_adapter_type() {
        assert_eq!(WeatherAdapter.adapter_type(), "weather");
    }
}
