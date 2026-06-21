//! System integration module (PRD Section 9.10).

use serde::{Deserialize, Serialize};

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

/// Collect current system metrics.
pub fn collect_metrics() -> SystemMetrics {
    let mem = get_memory_info();

    SystemMetrics {
        cpu_usage: 0.0,
        memory_total: mem.total,
        memory_used: mem.used,
        memory_usage: mem.usage,
        network_rx: 0,
        network_tx: 0,
        uptime: get_uptime(),
        timestamp: chrono::Utc::now().to_rfc3339(),
    }
}

/// Get memory information using Windows GlobalMemoryStatusEx.
pub fn get_memory_info() -> MemoryInfo {
    #[cfg(windows)]
    {
        unsafe {
            use windows::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};

            let mut mem_info: MEMORYSTATUSEX = std::mem::zeroed();
            mem_info.dwLength = std::mem::size_of::<MEMORYSTATUSEX>() as u32;
            if GlobalMemoryStatusEx(&mut mem_info).is_ok() {
                let total = mem_info.ullTotalPhys;
                let avail = mem_info.ullAvailPhys;
                let used = total - avail;
                let usage = if total > 0 { (used as f64 / total as f64 * 100.0) as f32 } else { 0.0 };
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

    MemoryInfo {
        total: 0,
        used: 0,
        usage: 0.0,
        total_display: "N/A".to_string(),
        used_display: "N/A".to_string(),
    }
}

/// Get CPU core count.
pub fn cpu_cores() -> usize {
    std::thread::available_parallelism()
        .map(|p| p.get())
        .unwrap_or(1)
}

/// Get system uptime in seconds.
pub fn get_uptime() -> u64 {
    #[cfg(windows)]
    {
        unsafe {
            use windows::Win32::System::SystemInformation::GetTickCount64;
            GetTickCount64() / 1000
        }
    }
    #[cfg(not(windows))]
    {
        0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_memory_info() {
        let info = get_memory_info();
        assert!(info.total > 0);
        assert!(info.usage >= 0.0 && info.usage <= 100.0);
    }

    #[test]
    fn test_cpu_cores() {
        let cores = cpu_cores();
        assert!(cores > 0);
    }

    #[test]
    fn test_collect_metrics() {
        let m = collect_metrics();
        assert!(m.memory_total > 0);
        assert!(!m.timestamp.is_empty());
    }

    #[test]
    fn test_format_bytes() {
        assert_eq!(format_bytes(1024), "1.0 KB");
        assert_eq!(format_bytes(1048576), "1.0 MB");
        assert_eq!(format_bytes(1073741824), "1.0 GB");
    }
}
