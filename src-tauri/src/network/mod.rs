//! Network speed monitoring (PRD Section 9.10).
//!
//! Uses sysinfo crate for cross-platform network counter reading.

use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use std::time::Instant;

/// Network speed snapshot.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NetworkSpeed {
    pub rx_bytes_per_sec: u64,
    pub tx_bytes_per_sec: u64,
    pub rx_display: String,
    pub tx_display: String,
    pub total_rx: u64,
    pub total_tx: u64,
}

/// Previous sample for delta calculation.
struct PrevSample {
    rx: u64,
    tx: u64,
    time: Instant,
}

static PREV: Mutex<Option<PrevSample>> = Mutex::new(None);

/// Get current network speed using sysinfo.
pub fn get_network_speed() -> NetworkSpeed {
    use sysinfo::Networks;

    let networks = Networks::new_with_refreshed_list();

    let mut total_rx: u64 = 0;
    let mut total_tx: u64 = 0;

    for (_name, data) in &networks {
        total_rx += data.total_received();
        total_tx += data.total_transmitted();
    }

    let mut prev = PREV.lock().unwrap_or_else(|e| e.into_inner());

    let speed = if let Some(ref p) = *prev {
        let elapsed = p.time.elapsed().as_secs_f64();
        if elapsed > 0.5 {
            let rx_delta = total_rx.saturating_sub(p.rx);
            let tx_delta = total_tx.saturating_sub(p.tx);
            (
                (rx_delta as f64 / elapsed) as u64,
                (tx_delta as f64 / elapsed) as u64,
            )
        } else {
            (0, 0)
        }
    } else {
        (0, 0)
    };

    *prev = Some(PrevSample {
        rx: total_rx,
        tx: total_tx,
        time: Instant::now(),
    });

    NetworkSpeed {
        rx_bytes_per_sec: speed.0,
        tx_bytes_per_sec: speed.1,
        rx_display: format_speed(speed.0),
        tx_display: format_speed(speed.1),
        total_rx,
        total_tx,
    }
}

fn format_speed(bytes_per_sec: u64) -> String {
    if bytes_per_sec < 1024 {
        format!("{} B/s", bytes_per_sec)
    } else if bytes_per_sec < 1024 * 1024 {
        format!("{:.1} KB/s", bytes_per_sec as f64 / 1024.0)
    } else {
        format!("{:.1} MB/s", bytes_per_sec as f64 / 1024.0 / 1024.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_network_speed() {
        let _speed = get_network_speed();
        std::thread::sleep(std::time::Duration::from_millis(200));
        let speed2 = get_network_speed();
        // Should have valid display strings
        assert!(speed2.rx_display.ends_with("/s"));
        assert!(speed2.tx_display.ends_with("/s"));
    }
}
