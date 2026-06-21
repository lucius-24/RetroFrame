//! Retry logic with exponential backoff (PRD Section 21.14).
//!
//! All network requests must have:
//! - Connection timeout
//! - Total timeout
//! - Retry limit
//! - Exponential backoff

use super::DataSourceError;
use std::thread;
use std::time::Duration;

/// Retry configuration.
#[derive(Debug, Clone)]
pub struct RetryConfig {
    pub max_attempts: u32,
    pub base_delay_ms: u64,
    pub max_delay_ms: u64,
}

impl Default for RetryConfig {
    fn default() -> Self {
        Self {
            max_attempts: 3,
            base_delay_ms: 1000,
            max_delay_ms: 30000,
        }
    }
}

/// Execute a function with retry and exponential backoff.
///
/// Only retries if the error is marked as `retryable`.
pub fn with_retry<F, T>(config: &RetryConfig, mut f: F) -> Result<T, DataSourceError>
where
    F: FnMut() -> Result<T, DataSourceError>,
{
    let mut last_err: Option<DataSourceError> = None;

    for attempt in 0..config.max_attempts {
        match f() {
            Ok(result) => return Ok(result),
            Err(err) => {
                if !err.retryable || attempt == config.max_attempts - 1 {
                    return Err(err);
                }

                let delay = Duration::from_millis(std::cmp::min(
                    config.base_delay_ms * 2u64.saturating_pow(attempt),
                    config.max_delay_ms,
                ));

                tracing::warn!(
                    attempt = attempt + 1,
                    max = config.max_attempts,
                    delay_ms = delay.as_millis() as u64,
                    error = %err.message,
                    "Retrying after error"
                );

                last_err = Some(err);
                thread::sleep(delay);
            }
        }
    }

    Err(last_err.unwrap_or(DataSourceError {
        code: "RETRY_EXHAUSTED".into(),
        message: "All retry attempts failed".into(),
        retryable: false,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_success_first_try() {
        let config = RetryConfig::default();
        let result = with_retry(&config, || Ok(42));
        assert_eq!(result.unwrap(), 42);
    }

    #[test]
    fn test_retry_then_success() {
        let config = RetryConfig {
            max_attempts: 3,
            base_delay_ms: 1,
            max_delay_ms: 10,
        };
        let mut attempts = 0;
        let result = with_retry(&config, || {
            attempts += 1;
            if attempts < 3 {
                Err(DataSourceError {
                    code: "NETWORK_TIMEOUT".into(),
                    message: "timeout".into(),
                    retryable: true,
                })
            } else {
                Ok("success")
            }
        });
        assert_eq!(result.unwrap(), "success");
        assert_eq!(attempts, 3);
    }

    #[test]
    fn test_non_retryable_error() {
        let config = RetryConfig::default();
        let mut attempts = 0;
        let result: Result<(), _> = with_retry(&config, || {
            attempts += 1;
            Err(DataSourceError {
                code: "INVALID_CONFIG".into(),
                message: "bad config".into(),
                retryable: false,
            })
        });
        assert!(result.is_err());
        assert_eq!(attempts, 1); // Should not retry
    }
}
