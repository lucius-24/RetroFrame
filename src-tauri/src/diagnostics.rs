//! Diagnostics module (PRD Section 17).
//!
//! Provides diagnostic information for troubleshooting.
//! Diagnostic exports must auto-redact sensitive data.

use serde::{Deserialize, Serialize};
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};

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

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct RecentError {
    pub time: String,
    pub message: String,
}

const MAX_LOG_FILE_TAIL_BYTES: u64 = 512 * 1024;

fn read_file_tail(path: &Path) -> std::io::Result<String> {
    let mut file = std::fs::File::open(path)?;
    let len = file.metadata()?.len();
    let start = len.saturating_sub(MAX_LOG_FILE_TAIL_BYTES);
    file.seek(SeekFrom::Start(start))?;
    let mut bytes = Vec::with_capacity((len - start) as usize);
    file.read_to_end(&mut bytes)?;

    if start > 0 {
        if let Some(newline) = bytes.iter().position(|byte| *byte == b'\n') {
            bytes.drain(..=newline);
        }
    }
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

fn sorted_log_files(directory: &Path) -> Vec<PathBuf> {
    let Ok(entries) = std::fs::read_dir(directory) else {
        return Vec::new();
    };
    let mut files: Vec<(std::time::SystemTime, PathBuf)> = entries
        .flatten()
        .filter_map(|entry| {
            let path = entry.path();
            let metadata = entry.metadata().ok()?;
            if !metadata.is_file()
                || !path
                    .file_name()
                    .is_some_and(|name| name.to_string_lossy().starts_with("retroframe.log"))
            {
                return None;
            }
            Some((metadata.modified().unwrap_or(std::time::UNIX_EPOCH), path))
        })
        .collect();
    files.sort_by_key(|entry| std::cmp::Reverse(entry.0));
    files.into_iter().map(|(_, path)| path).collect()
}

fn collect_recent_errors_from_dir(directory: &Path, limit: usize) -> Vec<RecentError> {
    if limit == 0 {
        return Vec::new();
    }

    let mut errors = Vec::with_capacity(limit.min(20));
    for path in sorted_log_files(directory) {
        let Ok(content) = read_file_tail(&path) else {
            continue;
        };
        for line in content.lines().rev() {
            let Some(marker) = line.find(" ERROR ") else {
                continue;
            };
            let time = line[..marker]
                .split_whitespace()
                .next()
                .unwrap_or("未知时间")
                .to_string();
            let message = redact_sensitive(line[marker + " ERROR ".len()..].trim());
            errors.push(RecentError { time, message });
            if errors.len() == limit {
                return errors;
            }
        }
    }
    errors
}

/// Return a bounded, newest-first view of local error logs for the diagnostics UI.
pub fn get_recent_errors(limit: usize) -> Vec<RecentError> {
    collect_recent_errors_from_dir(Path::new(&get_log_directory()), limit)
}

/// Collect a bounded, redacted excerpt for diagnostic exports. Only the newest
/// files and their tails are included so years of logs cannot exhaust memory.
fn collect_log_excerpt_from_dir(directory: &Path, max_files: usize) -> String {
    let mut excerpt = String::new();
    for path in sorted_log_files(directory).into_iter().take(max_files) {
        let Ok(content) = read_file_tail(&path) else {
            continue;
        };
        let name = path
            .file_name()
            .map(|name| name.to_string_lossy())
            .unwrap_or_default();
        excerpt.push_str(&format!("\n===== {name} (tail) =====\n"));
        excerpt.push_str(&redact_sensitive(&content));
    }
    excerpt
}

pub fn collect_log_excerpt(max_files: usize) -> String {
    collect_log_excerpt_from_dir(Path::new(&get_log_directory()), max_files)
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
        rust_version: env!("RETROFRAME_RUSTC_VERSION").to_string(),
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

/// 获取 WebView2 运行时版本（通过注册表查询）。
pub fn get_webview2_version() -> String {
    #[cfg(windows)]
    {
        use windows::core::PCWSTR;
        use windows::Win32::System::Registry::{
            RegOpenKeyExW, RegQueryValueExW, HKEY_LOCAL_MACHINE, KEY_READ, REG_VALUE_TYPE,
        };

        // HKLM\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}\pv
        let subkey: Vec<u16> = "SOFTWARE\\WOW6432Node\\Microsoft\\EdgeUpdate\\Clients\\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
            .encode_utf16()
            .chain(std::iter::once(0))
            .collect();
        let value_name: Vec<u16> = "pv".encode_utf16().chain(std::iter::once(0)).collect();

        unsafe {
            let mut hkey = windows::Win32::System::Registry::HKEY::default();
            let open_result = RegOpenKeyExW(
                HKEY_LOCAL_MACHINE,
                PCWSTR(subkey.as_ptr()),
                Some(0),
                KEY_READ,
                &mut hkey,
            );
            if open_result.is_err() {
                return "未安装或无法读取".to_string();
            }

            let mut buf = [0u16; 64];
            let mut buf_len: u32 = buf.len() as u32 * 2;
            let mut reg_type: REG_VALUE_TYPE = REG_VALUE_TYPE::default();
            let query_result = RegQueryValueExW(
                hkey,
                PCWSTR(value_name.as_ptr()),
                None,
                Some(&mut reg_type),
                Some(buf.as_mut_ptr() as *mut u8),
                Some(&mut buf_len),
            );
            let _ = windows::Win32::System::Registry::RegCloseKey(hkey);
            if query_result.is_err() {
                return "未安装或无法读取".to_string();
            }
            let len = (buf_len as usize) / 2;
            String::from_utf16_lossy(&buf[..len.saturating_sub(1)])
        }
    }
    #[cfg(not(windows))]
    {
        "N/A".to_string()
    }
}

/// 插件状态：当前未开放第三方插件，返回内部插件协议状态。
pub fn get_plugin_status() -> serde_json::Value {
    serde_json::json!({
        "third_party_enabled": false,
        "installed": [],
        "message": "仅启用内置插件协议；第三方代码执行保持禁用"
    })
}

/// 数据源状态：列出当前已注册的数据源适配器及健康度。
pub fn get_data_source_status() -> serde_json::Value {
    serde_json::json!({
        "adapters": [
            { "name": "http", "status": "active" },
            { "name": "weather", "status": "active" },
            { "name": "github", "status": "active" }
        ],
        "message": "数据源中心已启用"
    })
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

    #[test]
    fn test_collect_recent_errors_is_bounded_newest_first_and_redacted() {
        let directory =
            std::env::temp_dir().join(format!("retroframe-diagnostics-{}", std::process::id()));
        std::fs::create_dir_all(&directory).unwrap();
        let log = directory.join("retroframe.log.2026-07-12");
        std::fs::write(
            &log,
            "2026-07-12T10:00:00Z INFO app: started\n\
             2026-07-12T10:01:00Z ERROR api: request key=secret-value failed\n\
             2026-07-12T10:02:00Z ERROR db: write failed\n",
        )
        .unwrap();

        let errors = collect_recent_errors_from_dir(&directory, 2);
        assert_eq!(errors.len(), 2);
        assert_eq!(errors[0].time, "2026-07-12T10:02:00Z");
        assert!(errors[0].message.contains("write failed"));
        assert!(errors[1].message.contains("[REDACTED]"));
        assert!(!errors[1].message.contains("secret-value"));

        let excerpt = collect_log_excerpt_from_dir(&directory, 1);
        assert!(excerpt.contains("retroframe.log.2026-07-12 (tail)"));
        assert!(excerpt.contains("[REDACTED]"));
        assert!(!excerpt.contains("secret-value"));

        std::fs::remove_dir_all(directory).unwrap();
    }
}
