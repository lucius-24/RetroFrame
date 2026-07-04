//! Crash recovery module (PRD Section 10).
//!
//! Handles application state persistence and recovery after crashes.
//! - Save window positions before exit
//! - Detect unclean shutdown
//! - Restore last known state on startup

use serde::{Deserialize, Serialize};
use std::path::PathBuf;

/// Recovery state saved to disk.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RecoveryState {
    pub version: u32,
    pub last_clean_shutdown: bool,
    pub active_scene_id: Option<String>,
    pub window_positions: Vec<WindowPosition>,
    pub saved_at: String,
}

/// Window position for recovery.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WindowPosition {
    pub window_id: String,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

/// Get the recovery state file path.
fn recovery_path() -> PathBuf {
    let app_data = std::env::var("APPDATA").unwrap_or_else(|_| ".".to_string());
    PathBuf::from(app_data)
        .join("RetroFrame")
        .join("recovery.json")
}

/// Save recovery state to disk.
pub fn save_state(state: &RecoveryState) -> Result<(), String> {
    let path = recovery_path();
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let json = serde_json::to_string_pretty(state).map_err(|e| e.to_string())?;
    std::fs::write(&path, json).map_err(|e| e.to_string())?;
    Ok(())
}

/// Load recovery state from disk.
pub fn load_state() -> Option<RecoveryState> {
    let path = recovery_path();
    let content = std::fs::read_to_string(path).ok()?;
    serde_json::from_str(&content).ok()
}

/// Check if the last shutdown was clean.
pub fn was_clean_shutdown() -> bool {
    match load_state() {
        Some(state) => state.last_clean_shutdown,
        None => true, // No state = first run
    }
}

/// Mark shutdown as clean.
pub fn mark_clean_shutdown() {
    if let Some(mut state) = load_state() {
        state.last_clean_shutdown = true;
        let _ = save_state(&state);
    }
}

/// Mark shutdown as dirty (call on startup to detect unclean shutdown next time).
///
/// 注意：必须保留上次保存的 window_positions 和 active_scene_id，
/// 仅翻转 `last_clean_shutdown` 标志，否则会丢失上次保存的恢复数据。
pub fn mark_running() {
    let mut state = load_state().unwrap_or_else(|| RecoveryState {
        version: 1,
        last_clean_shutdown: true,
        active_scene_id: None,
        window_positions: Vec::new(),
        saved_at: chrono::Utc::now().to_rfc3339(),
    });
    state.last_clean_shutdown = false;
    state.saved_at = chrono::Utc::now().to_rfc3339();
    let _ = save_state(&state);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_recovery_state_serialization() {
        let state = RecoveryState {
            version: 1,
            last_clean_shutdown: true,
            active_scene_id: Some("scene-1".into()),
            window_positions: vec![WindowPosition {
                window_id: "main".into(),
                x: 100.0,
                y: 200.0,
                width: 1200.0,
                height: 800.0,
            }],
            saved_at: "2024-01-01T00:00:00Z".into(),
        };

        let json = serde_json::to_string(&state).unwrap();
        let parsed: RecoveryState = serde_json::from_str(&json).unwrap();
        assert_eq!(parsed.version, 1);
        assert!(parsed.last_clean_shutdown);
        assert_eq!(parsed.window_positions.len(), 1);
    }
}
