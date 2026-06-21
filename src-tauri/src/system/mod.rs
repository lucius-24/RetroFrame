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

/// CPU state for delta calculation.
struct CpuState {
    prev_idle: u64,
    prev_total: u64,
}

static CPU_STATE: Mutex<Option<CpuState>> = Mutex::new(None);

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

/// Get CPU usage percentage using sysinfo.
pub fn get_cpu_usage() -> f32 {
    use sysinfo::System;
    let mut sys = System::new();
    sys.refresh_cpu_all();
    // Wait a bit for accurate measurement
    std::thread::sleep(std::time::Duration::from_millis(200));
    sys.refresh_cpu_all();
    sys.global_cpu_usage()
}

/// Collect current system metrics.
pub fn collect_metrics() -> SystemMetrics {
    let mem = get_memory_info();
    let cpu = get_cpu_usage();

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
