//! HTTP status monitor adapter (PRD Section 9.11).
//!
//! Checks HTTP endpoint availability, response time, and SSL status.

use super::{DataSourceAdapter, DataSourceConfig, DataSourceError, DataSourceResult};
use reqwest::blocking::Client;
use serde::{Deserialize, Serialize};
use std::time::Instant;

/// HTTP monitor result.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HttpMonitorResult {
    pub url: String,
    pub status_code: u16,
    pub is_up: bool,
    pub response_time_ms: u64,
    pub error: Option<String>,
    pub checked_at: String,
}

pub struct HttpMonitorAdapter;

impl DataSourceAdapter for HttpMonitorAdapter {
    fn adapter_type(&self) -> &str {
        "http_monitor"
    }

    fn fetch(&self, config: &DataSourceConfig) -> Result<DataSourceResult, DataSourceError> {
        let url = config.url.as_deref().ok_or_else(|| DataSourceError {
            code: "INVALID_CONFIG".into(),
            message: "URL is required for HTTP monitor".into(),
            retryable: false,
        })?;
        let url = crate::security::validate_http_url(url).map_err(|message| DataSourceError {
            code: "INVALID_CONFIG".into(),
            message,
            retryable: false,
        })?;

        let timeout_ms = config.timeout_ms.unwrap_or(10000);
        let start = Instant::now();

        let client = Client::builder()
            .timeout(std::time::Duration::from_millis(timeout_ms))
            .redirect(reqwest::redirect::Policy::limited(3))
            .build()
            .map_err(|e| DataSourceError {
                code: "CLIENT_ERROR".into(),
                message: e.to_string(),
                retryable: false,
            })?;

        let result = client.get(url.clone()).send();
        let latency = start.elapsed().as_millis() as u64;

        let (status_code, is_up, error) = match result {
            Ok(resp) => {
                let code = resp.status().as_u16();
                (code, (200..400).contains(&code), None)
            }
            Err(e) => {
                let err_msg = e.to_string();
                let retryable = e.is_timeout() || e.is_connect();
                return Err(DataSourceError {
                    code: if e.is_timeout() {
                        "NETWORK_TIMEOUT"
                    } else {
                        "NETWORK_ERROR"
                    }
                    .into(),
                    message: err_msg,
                    retryable,
                });
            }
        };

        let monitor = HttpMonitorResult {
            url: url.to_string(),
            status_code,
            is_up,
            response_time_ms: latency,
            error,
            checked_at: chrono::Utc::now().to_rfc3339(),
        };

        let data = serde_json::to_value(&monitor).map_err(|e| DataSourceError {
            code: "SERIALIZE_ERROR".into(),
            message: e.to_string(),
            retryable: false,
        })?;

        Ok(DataSourceResult {
            success: is_up,
            data,
            status_code: Some(status_code),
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
            message: format!(
                "HTTP {} - {}ms",
                result.status_code.unwrap_or(0),
                result.latency_ms
            ),
            latency_ms: result.latency_ms,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_adapter_type() {
        assert_eq!(HttpMonitorAdapter.adapter_type(), "http_monitor");
    }

    #[test]
    fn test_missing_url() {
        let config = DataSourceConfig {
            url: None,
            method: None,
            headers: None,
            body: None,
            timeout_ms: None,
            cache_ttl_ms: None,
            retry_count: None,
            extra: None,
        };
        let result = HttpMonitorAdapter.fetch(&config);
        assert!(result.is_err());
    }

    #[test]
    fn test_rejects_url_credentials() {
        let config = DataSourceConfig {
            url: Some("https://user:pass@example.com".into()),
            method: None,
            headers: None,
            body: None,
            timeout_ms: None,
            cache_ttl_ms: None,
            retry_count: None,
            extra: None,
        };
        let error = HttpMonitorAdapter.fetch(&config).unwrap_err();
        assert_eq!(error.code, "INVALID_CONFIG");
    }
}
