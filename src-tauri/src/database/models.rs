//! Data models for database entities (PRD Section 12).

use chrono::NaiveDateTime;
use serde::{Deserialize, Serialize};

/// Common timestamp format used in SQLite.
pub const DATETIME_FMT: &str = "%Y-%m-%d %H:%M:%S";

/// Parse a datetime string from SQLite.
pub fn parse_datetime(s: &str) -> Option<NaiveDateTime> {
    NaiveDateTime::parse_from_str(s, DATETIME_FMT).ok()
}

/// Generate a new UUID v4 string.
pub fn new_id() -> String {
    uuid::Uuid::new_v4().to_string()
}

// ── Scene ─────────────────────────────────────────────────────────

/// Scene entity (PRD Section 12: scenes table).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Scene {
    pub id: String,
    pub name: String,
    pub description: String,
    pub thumbnail: Option<String>,
    pub layout_mode: String,
    pub monitor_id: Option<String>,
    pub background_config: String,
    pub automation_config: String,
    pub is_default: bool,
    pub enabled: bool,
    pub created_at: String,
    pub updated_at: String,
}

/// Create scene input.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateSceneInput {
    pub name: String,
    pub description: Option<String>,
    pub layout_mode: Option<String>,
    pub monitor_id: Option<String>,
    pub background_config: Option<String>,
    pub automation_config: Option<String>,
    pub is_default: Option<bool>,
}

/// Update scene input — all fields optional.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateSceneInput {
    pub name: Option<String>,
    pub description: Option<String>,
    pub thumbnail: Option<String>,
    pub layout_mode: Option<String>,
    pub monitor_id: Option<String>,
    pub background_config: Option<String>,
    pub automation_config: Option<String>,
    pub is_default: Option<bool>,
    pub enabled: Option<bool>,
}
