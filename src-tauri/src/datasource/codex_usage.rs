//! Read-only Codex usage adapter.
//!
//! Codex owns authentication. RetroFrame only speaks the documented app-server
//! JSONL protocol over a child process' stdin/stdout and never reads auth.json.

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::fs;
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::{mpsc, Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime};

const RESPONSE_TIMEOUT: Duration = Duration::from_secs(12);
const CACHE_TTL: Duration = Duration::from_secs(60);

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CodexRateLimitWindow {
    pub label: String,
    pub used_percent: u32,
    pub window_duration_mins: Option<u64>,
    pub resets_at: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CodexUsageSnapshot {
    pub available: bool,
    pub plan_type: Option<String>,
    pub windows: Vec<CodexRateLimitWindow>,
    pub reset_cards: Option<i64>,
    pub updated_at: String,
}

static USAGE_CACHE: OnceLock<Mutex<Option<(Instant, CodexUsageSnapshot)>>> = OnceLock::new();

fn cache() -> &'static Mutex<Option<(Instant, CodexUsageSnapshot)>> {
    USAGE_CACHE.get_or_init(|| Mutex::new(None))
}

fn candidate_modified(path: &Path) -> SystemTime {
    path.metadata()
        .and_then(|metadata| metadata.modified())
        .unwrap_or(SystemTime::UNIX_EPOCH)
}

fn find_codex_executable() -> Option<PathBuf> {
    if let Some(path) = std::env::var_os("RETROFRAME_CODEX_PATH").map(PathBuf::from) {
        if path.is_file() {
            return Some(path);
        }
    }

    #[cfg(target_os = "windows")]
    {
        if let Some(local_app_data) = std::env::var_os("LOCALAPPDATA") {
            let bin_root = PathBuf::from(local_app_data)
                .join("OpenAI")
                .join("Codex")
                .join("bin");
            let mut candidates = Vec::new();
            if let Ok(entries) = fs::read_dir(bin_root) {
                for entry in entries.flatten() {
                    let direct = entry.path().join("codex.exe");
                    if direct.is_file() {
                        candidates.push(direct);
                    }
                }
            }
            candidates.sort_by_key(|path| candidate_modified(path));
            if let Some(path) = candidates.pop() {
                return Some(path);
            }
        }
    }

    // PATH remains useful for standalone CLI installations on every platform.
    Some(PathBuf::from(if cfg!(target_os = "windows") {
        "codex.exe"
    } else {
        "codex"
    }))
}

fn receive_response(
    receiver: &mpsc::Receiver<String>,
    id: i64,
    timeout: Duration,
) -> Result<Value, String> {
    let deadline = Instant::now() + timeout;
    loop {
        let remaining = deadline.saturating_duration_since(Instant::now());
        if remaining.is_zero() {
            return Err("Codex 用量读取超时".into());
        }
        let line = receiver
            .recv_timeout(remaining)
            .map_err(|_| "Codex app-server 未响应".to_string())?;
        let message: Value =
            serde_json::from_str(&line).map_err(|_| "Codex 返回了无效数据".to_string())?;
        if message.get("id").and_then(Value::as_i64) == Some(id) {
            if let Some(error) = message.get("error") {
                let detail = error
                    .get("message")
                    .and_then(Value::as_str)
                    .unwrap_or("账户用量接口返回错误");
                return Err(detail.to_string());
            }
            return message
                .get("result")
                .cloned()
                .ok_or_else(|| "Codex 用量响应缺少 result".to_string());
        }
    }
}

fn window_label(duration: Option<u64>) -> String {
    match duration {
        Some(300) => "5 小时".into(),
        Some(10_080) => "周".into(),
        Some(1_440) => "日".into(),
        Some(minutes) if minutes % 1_440 == 0 => format!("{} 天", minutes / 1_440),
        Some(minutes) if minutes % 60 == 0 => format!("{} 小时", minutes / 60),
        Some(minutes) => format!("{} 分钟", minutes),
        None => "额度".into(),
    }
}

fn parse_window(value: Option<&Value>) -> Option<CodexRateLimitWindow> {
    let value = value?;
    let used_percent = value.get("usedPercent")?.as_u64()?.min(100) as u32;
    let duration = value.get("windowDurationMins").and_then(Value::as_u64);
    Some(CodexRateLimitWindow {
        label: window_label(duration),
        used_percent,
        window_duration_mins: duration,
        resets_at: value.get("resetsAt").and_then(Value::as_i64),
    })
}

fn parse_snapshot(result: Value) -> Result<CodexUsageSnapshot, String> {
    let bucket = result
        .get("rateLimitsByLimitId")
        .and_then(|value| value.get("codex"))
        .or_else(|| result.get("rateLimits"))
        .ok_or_else(|| "当前 Codex 账户未返回额度信息".to_string())?;

    let windows = ["primary", "secondary"]
        .iter()
        .filter_map(|key| parse_window(bucket.get(*key)))
        .collect::<Vec<_>>();
    let reset_cards = result
        .get("rateLimitResetCredits")
        .and_then(|value| value.get("availableCount"))
        .and_then(Value::as_i64);

    Ok(CodexUsageSnapshot {
        available: !windows.is_empty(),
        plan_type: bucket
            .get("planType")
            .and_then(Value::as_str)
            .map(str::to_string),
        windows,
        reset_cards,
        updated_at: chrono::Utc::now().to_rfc3339(),
    })
}

fn fetch_uncached() -> Result<CodexUsageSnapshot, String> {
    let executable = find_codex_executable().ok_or_else(|| "未找到 Codex CLI".to_string())?;
    let mut child = crate::platform_process::background_command(&executable)
        .args(["app-server", "--stdio"])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|error| format!("无法启动 Codex CLI：{error}"))?;

    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| "无法读取 Codex 输出".to_string())?;
    let (sender, receiver) = mpsc::channel();
    std::thread::spawn(move || {
        for line in BufReader::new(stdout).lines().map_while(Result::ok) {
            if sender.send(line).is_err() {
                break;
            }
        }
    });

    let result = (|| {
        let stdin = child
            .stdin
            .as_mut()
            .ok_or_else(|| "无法连接 Codex 输入".to_string())?;
        writeln!(
            stdin,
            "{}",
            json!({
                "id": 1,
                "method": "initialize",
                "params": {
                    "clientInfo": {
                        "name": "retroframe",
                        "title": "RetroFrame",
                        "version": env!("CARGO_PKG_VERSION")
                    },
                    "capabilities": { "experimentalApi": false }
                }
            })
        )
        .map_err(|error| format!("Codex 初始化失败：{error}"))?;
        stdin.flush().map_err(|error| error.to_string())?;
        receive_response(&receiver, 1, RESPONSE_TIMEOUT)?;

        writeln!(stdin, "{}", json!({ "method": "initialized" }))
            .map_err(|error| error.to_string())?;
        writeln!(
            stdin,
            "{}",
            json!({ "id": 2, "method": "account/rateLimits/read", "params": null })
        )
        .map_err(|error| error.to_string())?;
        stdin.flush().map_err(|error| error.to_string())?;

        parse_snapshot(receive_response(&receiver, 2, RESPONSE_TIMEOUT)?)
    })();

    let _ = child.kill();
    let _ = child.wait();
    result
}

pub fn fetch_codex_usage() -> Result<CodexUsageSnapshot, String> {
    let mut guard = cache()
        .lock()
        .map_err(|_| "Codex 用量缓存不可用".to_string())?;
    if let Some((cached_at, snapshot)) = guard.as_ref() {
        if cached_at.elapsed() < CACHE_TTL {
            return Ok(snapshot.clone());
        }
    }

    let snapshot = fetch_uncached()?;
    *guard = Some((Instant::now(), snapshot.clone()));
    Ok(snapshot)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn labels_known_and_custom_windows() {
        assert_eq!(window_label(Some(300)), "5 小时");
        assert_eq!(window_label(Some(10_080)), "周");
        assert_eq!(window_label(Some(180)), "3 小时");
    }

    #[test]
    fn parses_dynamic_account_windows() {
        let snapshot = parse_snapshot(json!({
            "rateLimits": {
                "planType": "plus",
                "primary": { "usedPercent": 42, "windowDurationMins": 300, "resetsAt": 123 },
                "secondary": { "usedPercent": 18, "windowDurationMins": 10080, "resetsAt": 456 }
            },
            "rateLimitResetCredits": { "availableCount": 2 }
        }))
        .unwrap();

        assert_eq!(snapshot.plan_type.as_deref(), Some("plus"));
        assert_eq!(snapshot.windows.len(), 2);
        assert_eq!(snapshot.windows[0].label, "5 小时");
        assert_eq!(snapshot.reset_cards, Some(2));
    }
}
