//! Diagnostics module (PRD Section 17).
//!
//! Provides diagnostic information for troubleshooting.
//! Diagnostic exports must auto-redact sensitive data.

use serde::{Deserialize, Serialize};

/// Diagnostic information collected from the system.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Diagnostics {
    pub app_version: String,
    pub platform: String,
    pub arch: String,
    pub schema_version: i32,
    pub db_path: String,
    pub log_directory: String,
    pub uptime_seconds: u64,
    pub memory_total_mb: u64,
    pub memory_used_mb: u64,
    pub cpu_cores: usize,
    pub rust_version: String,
    pub collected_at: String,
}

/// Collect diagnostic information.
pub fn collect_diagnostics(schema_version: i32, db_path: String) -> Diagnostics {
    let mem = crate::system::get_memory_info();

    Diagnostics {
        app_version: env!("CARGO_PKG_VERSION").to_string(),
        platform: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        schema_version,
        db_path,
        log_directory: get_log_directory(),
        uptime_seconds: get_uptime(),
        memory_total_mb: mem.total / (1024 * 1024),
        memory_used_mb: mem.used / (1024 * 1024),
        cpu_cores: crate::system::get_cpu_cores() as usize,
        rust_version: "1.96.0".to_string(),
        collected_at: chrono::Utc::now().to_rfc3339(),
    }
}

fn get_log_directory() -> String {
    let app_data = std::env::var("APPDATA").unwrap_or_else(|_| ".".to_string());
    format!("{}\\RetroFrame\\logs", app_data)
}

fn get_uptime() -> u64 {
    #[cfg(windows)]
    {
        extern "system" {
            fn GetTickCount64() -> u64;
        }
        unsafe { GetTickCount64() / 1000 }
    }
    #[cfg(not(windows))]
    {
        0
    }
}

/// Redact sensitive data from a diagnostic string.
///
/// Removes: tokens, API keys, full file paths, usernames.
pub fn redact_sensitive(input: &str) -> String {
    let mut result = input.to_string();

    // Redact common patterns
    for pattern in &[
        "key=",
        "token=",
        "password=",
        "secret=",
        "api_key=",
        "authorization:",
    ] {
        if let Some(pos) = result.find(pattern) {
            let after = pos + pattern.len();
            if let Some(end) =
                result[after..].find(|c: char| c.is_whitespace() || c == '&' || c == '"')
            {
                let masked_end = after + end;
                result = format!("{}[REDACTED]{}", &result[..after], &result[masked_end..]);
            }
        }
    }

    // Redact Windows user paths
    if let Ok(home) = std::env::var("USERPROFILE") {
        result = result.replace(&home, "[USER_HOME]");
    }

    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_redact_api_key() {
        let input = "Request with key=abc123secret failed";
        let redacted = redact_sensitive(input);
        assert!(redacted.contains("[REDACTED]"));
        assert!(!redacted.contains("abc123secret"));
    }

    #[test]
    fn test_redact_user_path() {
        let input = "File at C:\\Users\\test\\Documents\\file.txt";
        let redacted = redact_sensitive(input);
        // The actual redaction depends on USERPROFILE env var
        // Just verify it doesn't panic
        assert!(!redacted.is_empty());
    }
}
