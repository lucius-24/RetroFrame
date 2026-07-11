//! HTTP data source adapter.
//!
//! Generic HTTP GET/POST data source with JSON response parsing.

use super::{DataSourceAdapter, DataSourceConfig, DataSourceError, DataSourceResult};
use reqwest::blocking::Client;
use std::time::Instant;

pub struct HttpAdapter;

impl DataSourceAdapter for HttpAdapter {
    fn adapter_type(&self) -> &str {
        "http"
    }

    fn fetch(&self, config: &DataSourceConfig) -> Result<DataSourceResult, DataSourceError> {
        let url = config.url.as_deref().ok_or_else(|| DataSourceError {
            code: "INVALID_CONFIG".into(),
            message: "URL is required for HTTP data source".into(),
            retryable: false,
        })?;
        let url = crate::security::validate_http_url(url).map_err(|message| DataSourceError {
            code: "INVALID_CONFIG".into(),
            message,
            retryable: false,
        })?;

        let timeout_ms = config.timeout_ms.unwrap_or(10000);
        let method = config.method.as_deref().unwrap_or("GET");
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

        let mut req = match method.to_uppercase().as_str() {
            "POST" => client.post(url.clone()),
            _ => client.get(url),
        };

        if let Some(headers) = &config.headers {
            for (k, v) in headers {
                req = req.header(k.as_str(), v.as_str());
            }
        }

        if let Some(body) = &config.body {
            req = req.body(body.clone());
        }

        let resp = req.send().map_err(|e| DataSourceError {
            code: if e.is_timeout() {
                "NETWORK_TIMEOUT"
            } else {
                "NETWORK_ERROR"
            }
            .into(),
            message: e.to_string(),
            retryable: e.is_timeout() || e.is_connect(),
        })?;

        let status = resp.status().as_u16();
        let latency = start.elapsed().as_millis() as u64;

        let body = resp.text().map_err(|e| DataSourceError {
            code: "READ_ERROR".into(),
            message: e.to_string(),
            retryable: false,
        })?;

        let data: serde_json::Value =
            serde_json::from_str(&body).unwrap_or_else(|_| serde_json::json!({ "raw": body }));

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
        let adapter = HttpAdapter;
        assert_eq!(adapter.adapter_type(), "http");
    }

    #[test]
    fn test_missing_url() {
        let adapter = HttpAdapter;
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
        let result = adapter.fetch(&config);
        assert!(result.is_err());
        assert_eq!(result.unwrap_err().code, "INVALID_CONFIG");
    }

    #[test]
    fn test_rejects_non_http_url() {
        let adapter = HttpAdapter;
        let config = DataSourceConfig {
            url: Some("file:///C:/secret.txt".into()),
            method: None,
            headers: None,
            body: None,
            timeout_ms: None,
            cache_ttl_ms: None,
            retry_count: None,
            extra: None,
        };
        let error = adapter.fetch(&config).unwrap_err();
        assert_eq!(error.code, "INVALID_CONFIG");
    }
}
