//! Data source adapter module (PRD Section 9.4, 13.4).
//!
//! Unified data source interface with caching, retry, and timeout.
//! All data sources follow the DataSourceAdapter trait.

pub mod cache;
pub mod codex_usage;
pub mod http_adapter;
pub mod http_monitor;
pub mod retry;
pub mod weather;

use serde::{Deserialize, Serialize};

/// Data source adapter trait (PRD Section 13.4).
///
/// All data source implementations must implement this trait.
/// Provides unified timeout, retry, cache, and error handling.
pub trait DataSourceAdapter: Send + Sync {
    /// Unique adapter type identifier.
    fn adapter_type(&self) -> &str;

    /// Fetch data from the source.
    fn fetch(&self, config: &DataSourceConfig) -> Result<DataSourceResult, DataSourceError>;

    /// Test the connection/configuration.
    fn test(&self, config: &DataSourceConfig) -> Result<DataSourceTestResult, DataSourceError>;
}

/// Data source configuration.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DataSourceConfig {
    pub url: Option<String>,
    pub method: Option<String>,
    pub headers: Option<std::collections::HashMap<String, String>>,
    pub body: Option<String>,
    pub timeout_ms: Option<u64>,
    pub cache_ttl_ms: Option<u64>,
    pub retry_count: Option<u32>,
    pub extra: Option<serde_json::Value>,
}

/// Data source fetch result.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DataSourceResult {
    pub success: bool,
    pub data: serde_json::Value,
    pub status_code: Option<u16>,
    pub cached: bool,
    pub fetched_at: String,
    pub latency_ms: u64,
}

/// Data source test result.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DataSourceTestResult {
    pub success: bool,
    pub message: String,
    pub latency_ms: u64,
}

/// Data source error.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DataSourceError {
    pub code: String,
    pub message: String,
    pub retryable: bool,
}

impl std::fmt::Display for DataSourceError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "[{}] {}", self.code, self.message)
    }
}

impl std::error::Error for DataSourceError {}

impl From<reqwest::Error> for DataSourceError {
    fn from(err: reqwest::Error) -> Self {
        let retryable = err.is_timeout() || err.is_connect();
        DataSourceError {
            code: if err.is_timeout() {
                "NETWORK_TIMEOUT"
            } else {
                "NETWORK_ERROR"
            }
            .to_string(),
            message: err.to_string(),
            retryable,
        }
    }
}
