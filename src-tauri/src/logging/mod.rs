//! Logging module (PRD Section 21.15).
//!
//! Uses tracing with rolling file appender.
//! Production default: INFO. Debug: DEBUG.
//! Sensitive data (tokens, keys) stripped before logging.

use tracing_appender::rolling;
use tracing_subscriber::{fmt, layer::SubscriberExt, util::SubscriberInitExt, EnvFilter};

pub fn init_logging() {
    let log_dir = get_log_directory();
    let file_appender = rolling::daily(&log_dir, "retroframe.log");
    let (non_blocking, _guard) = tracing_appender::non_blocking(file_appender);
    std::mem::forget(_guard);

    let file_layer = fmt::layer()
        .with_writer(non_blocking)
        .with_ansi(false)
        .with_target(true)
        .with_file(true)
        .with_line_number(true);

    let filter = EnvFilter::try_from_default_env().unwrap_or_else(|_| {
        if cfg!(debug_assertions) {
            EnvFilter::new("retroframe=debug,tauri=info")
        } else {
            EnvFilter::new("retroframe=info,tauri=warn")
        }
    });

    let registry = tracing_subscriber::registry().with(filter).with(file_layer);

    #[cfg(debug_assertions)]
    {
        let stdout_layer = fmt::layer()
            .with_target(true)
            .with_file(true)
            .with_line_number(true);
        registry.with(stdout_layer).init();
    }

    #[cfg(not(debug_assertions))]
    {
        registry.init();
    }

    tracing::info!("RetroFrame logging initialized");
}

pub fn get_log_directory() -> String {
    let app_data = std::env::var("APPDATA").unwrap_or_else(|_| ".".to_string());
    format!("{}\\RetroFrame\\logs", app_data)
}

pub fn sanitize_log_message(message: &str) -> String {
    let mut result = message.to_string();
    for pattern in &["key=", "token=", "password=", "secret=", "api_key="] {
        if let Some(pos) = result.find(pattern) {
            let after = pos + pattern.len();
            if let Some(end) = result[after..].find(|c: char| c.is_whitespace() || c == '&') {
                let masked_end = after + end;
                result = format!("{}[REDACTED]{}", &result[..after], &result[masked_end..]);
            }
        }
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_sanitize_api_key() {
        let msg = "Request failed with key=abc123def456 and status 401";
        let sanitized = sanitize_log_message(msg);
        assert!(sanitized.contains("[REDACTED]"));
        assert!(!sanitized.contains("abc123def456"));
    }

    #[test]
    fn test_no_sensitive_data() {
        let msg = "Connection timeout after 30s";
        assert_eq!(sanitize_log_message(msg), msg);
    }
}
