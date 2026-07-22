//! System integration module (PRD Section 9.10).

use serde::{Deserialize, Serialize};
use std::sync::Mutex;

/// System metrics snapshot.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemMetrics {
    pub cpu_usage: f32,
    pub memory_total: u64,
    pub memory_used: u64,
    pub memory_usage: f32,
    pub network_rx: u64,
    pub network_tx: u64,
    pub uptime: u64,
    pub timestamp: String,
}

/// Memory info for display.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MemoryInfo {
    pub total: u64,
    pub used: u64,
    pub usage: f32,
    pub total_display: String,
    pub used_display: String,
}

/// Format bytes to human-readable string.
pub fn format_bytes(bytes: u64) -> String {
    const KB: u64 = 1024;
    const MB: u64 = KB * 1024;
    const GB: u64 = MB * 1024;

    if bytes >= GB {
        format!("{:.1} GB", bytes as f64 / GB as f64)
    } else if bytes >= MB {
        format!("{:.1} MB", bytes as f64 / MB as f64)
    } else if bytes >= KB {
        format!("{:.1} KB", bytes as f64 / KB as f64)
    } else {
        format!("{} B", bytes)
    }
}

/// Cached sysinfo System instance used to sample CPU usage without
/// reallocating a fresh `System` on every call.
static CPU_SYS: Mutex<Option<sysinfo::System>> = Mutex::new(None);

// ── 后台 metrics 采样器（PRD 21.13: 避免每次 IPC 都 sleep 200ms 测 CPU）──
//
// 之前 `get_cpu_usage` 每次调用都 sleep 200ms 等待 CPU 测量，导致
// SystemMonitor 每 2s 触发一次 200ms 的 worker 占用，多窗口叠加时
// IPC worker 占空比高达 20-60%。改为后台 2s 一次采样，IPC 命令
// 直接返回缓存值 (<1ms)。

struct CachedMetrics {
    metrics: SystemMetrics,
    last_sampled_at: std::time::Instant,
}

static CACHED_METRICS: Mutex<Option<CachedMetrics>> = Mutex::new(None);

/// 启动后台 metrics 采样器（在 setup 中调用一次）。
///
/// 每 2 秒采样一次 CPU/内存，写入全局缓存。IPC 命令读取缓存即可，
/// 不再触发 200ms sleep。
pub fn start_metrics_sampler() {
    std::thread::Builder::new()
        .name("metrics-sampler".into())
        .spawn(|| loop {
            let sample = sample_metrics_blocking();
            {
                let mut guard = CACHED_METRICS.lock().expect("CACHED_METRICS poisoned");
                *guard = Some(CachedMetrics {
                    metrics: sample,
                    last_sampled_at: std::time::Instant::now(),
                });
            }
            std::thread::sleep(std::time::Duration::from_secs(2));
        })
        .expect("Failed to spawn metrics sampler thread");
}

/// 阻塞式采样一次完整 metrics（含 200ms CPU 测量 sleep）。
/// 仅在后台线程中调用。
fn sample_metrics_blocking() -> SystemMetrics {
    let mem = get_memory_info();
    // CPU 测量需要 200ms 间隔
    let cpu = {
        {
            let mut guard = CPU_SYS.lock().expect("CPU_SYS mutex poisoned");
            let sys = guard.get_or_insert_with(sysinfo::System::new);
            sys.refresh_cpu_all();
        }
        std::thread::sleep(std::time::Duration::from_millis(200));
        let mut guard = CPU_SYS.lock().expect("CPU_SYS mutex poisoned");
        let sys = guard.get_or_insert_with(sysinfo::System::new);
        sys.refresh_cpu_all();
        sys.global_cpu_usage()
    };
    SystemMetrics {
        cpu_usage: cpu,
        memory_total: mem.total,
        memory_used: mem.used,
        memory_usage: mem.usage,
        network_rx: 0,
        network_tx: 0,
        uptime: get_uptime(),
        timestamp: chrono::Utc::now().to_rfc3339(),
    }
}

/// 从缓存读取最近一次 metrics 采样。
/// 若缓存超过 10s 视为过期，触发一次同步采样（fallback）。
pub fn get_cached_metrics() -> SystemMetrics {
    {
        let guard = CACHED_METRICS.lock().expect("CACHED_METRICS poisoned");
        if let Some(cached) = guard.as_ref() {
            if cached.last_sampled_at.elapsed() < std::time::Duration::from_secs(10) {
                return cached.metrics.clone();
            }
        }
    }
    // 缓存为空或过期：同步采样一次（fallback，<1% 概率发生）
    sample_metrics_blocking()
}

/// Get CPU usage percentage using a cached sysinfo System instance.
///
/// Uses `tokio::time::sleep` instead of `std::thread::sleep` so the
/// Tauri IPC worker thread is not blocked during the measurement delay.
pub async fn get_cpu_usage() -> f32 {
    {
        let mut guard = CPU_SYS.lock().expect("CPU_SYS mutex poisoned");
        let sys = guard.get_or_insert_with(sysinfo::System::new);
        sys.refresh_cpu_all();
    }
    // Wait a bit for accurate measurement without blocking the worker thread.
    tokio::time::sleep(std::time::Duration::from_millis(200)).await;
    {
        let mut guard = CPU_SYS.lock().expect("CPU_SYS mutex poisoned");
        let sys = guard.get_or_insert_with(sysinfo::System::new);
        sys.refresh_cpu_all();
        sys.global_cpu_usage()
    }
}

/// Collect current system metrics.
///
/// 优先返回缓存值（<1ms），fallback 时才执行 200ms 采样的完整路径。
/// 缓存由 `start_metrics_sampler` 启动的后台线程每 2s 刷新。
pub async fn collect_metrics() -> SystemMetrics {
    get_cached_metrics()
}

/// Get memory info.
pub fn get_memory_info() -> MemoryInfo {
    #[cfg(target_os = "windows")]
    {
        use windows::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};

        unsafe {
            let mut mem_info: MEMORYSTATUSEX = std::mem::zeroed();
            mem_info.dwLength = std::mem::size_of::<MEMORYSTATUSEX>() as u32;

            if GlobalMemoryStatusEx(&mut mem_info).is_ok() {
                let total = mem_info.ullTotalPhys;
                let used = total - mem_info.ullAvailPhys;
                let usage = (used as f64 / total as f64 * 100.0) as f32;

                return MemoryInfo {
                    total,
                    used,
                    usage,
                    total_display: format_bytes(total),
                    used_display: format_bytes(used),
                };
            }
        }
    }

    // Fallback
    MemoryInfo {
        total: 0,
        used: 0,
        usage: 0.0,
        total_display: "未知".to_string(),
        used_display: "未知".to_string(),
    }
}

/// Get system uptime in seconds.
pub fn get_uptime() -> u64 {
    #[cfg(target_os = "windows")]
    {
        unsafe { windows::Win32::System::SystemInformation::GetTickCount64() / 1000 }
    }
    #[cfg(not(target_os = "windows"))]
    {
        0
    }
}

/// Get CPU core count.
pub fn get_cpu_cores() -> u32 {
    std::thread::available_parallelism()
        .map(|p| p.get() as u32)
        .unwrap_or(1)
}

/// 列出所有显示器信息（用于诊断页面）。
///
/// 返回每个显示器的名称、分辨率、位置。失败时返回空数组。
pub fn list_monitors() -> Vec<serde_json::Value> {
    // 使用 Windows EnumDisplayMonitors API 获取显示器列表
    #[cfg(windows)]
    {
        use std::sync::Mutex;
        use windows::core::BOOL;
        use windows::Win32::Foundation::{LPARAM, RECT, TRUE};
        use windows::Win32::Graphics::Gdi::{EnumDisplayMonitors, HDC};

        static MONITORS: Mutex<Vec<serde_json::Value>> = Mutex::new(Vec::new());

        // 清空上次结果
        {
            let mut m = MONITORS.lock().unwrap();
            m.clear();
        }

        unsafe extern "system" fn enum_proc(
            _hmon: windows::Win32::Graphics::Gdi::HMONITOR,
            _hdc: HDC,
            lprc: *mut RECT,
            lparam: LPARAM,
        ) -> BOOL {
            let rect = if lprc.is_null() {
                RECT {
                    left: 0,
                    top: 0,
                    right: 0,
                    bottom: 0,
                }
            } else {
                *lprc
            };
            let monitors: &Mutex<Vec<serde_json::Value>> =
                &*(lparam.0 as *const Mutex<Vec<serde_json::Value>>);
            if let Ok(mut m) = monitors.lock() {
                let idx = m.len() + 1;
                m.push(serde_json::json!({
                    "name": format!("显示器 {}", idx),
                    "x": rect.left,
                    "y": rect.top,
                    "width": rect.right - rect.left,
                    "height": rect.bottom - rect.top,
                    "primary": rect.left == 0 && rect.top == 0,
                }));
            }
            TRUE
        }

        let monitors_ptr = &MONITORS as *const Mutex<Vec<serde_json::Value>>;
        let _ = unsafe {
            EnumDisplayMonitors(None, None, Some(enum_proc), LPARAM(monitors_ptr as isize))
        };

        return MONITORS.lock().unwrap().clone();
    }
    #[cfg(not(windows))]
    {
        Vec::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_format_bytes() {
        assert_eq!(format_bytes(1024), "1.0 KB");
        assert_eq!(format_bytes(1048576), "1.0 MB");
        assert_eq!(format_bytes(1073741824), "1.0 GB");
    }

    #[test]
    fn test_memory_info() {
        let mem = get_memory_info();
        assert!(mem.total > 0);
        assert!(mem.used > 0);
        assert!(mem.usage > 0.0);
    }

    #[test]
    fn test_cpu_cores() {
        let cores = get_cpu_cores();
        assert!(cores > 0);
    }

    #[test]
    fn test_uptime() {
        let uptime = get_uptime();
        assert!(uptime > 0);
    }
}
