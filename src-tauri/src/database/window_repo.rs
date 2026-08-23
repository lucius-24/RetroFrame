//! Window state repository — persist window positions/sizes.

use crate::error::{AppError, AppResult};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};

/// Window state entity (PRD Section 13.3: position restore, DPI, multi-monitor).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WindowState {
    pub window_id: String,
    pub window_type: String,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub monitor_id: Option<String>,
    pub always_on_top: bool,
    pub always_on_bottom: bool,
    pub skip_taskbar: bool,
    pub decorations: bool,
    pub transparent: bool,
    pub fullscreen: bool,
    pub maximized: bool,
    pub minimized: bool,
    pub locked: bool,
    pub visible: bool,
    pub config: String,
    pub created_at: String,
    pub updated_at: String,
}

/// Input for saving/updating window state.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct SaveWindowState {
    pub window_id: String,
    pub window_type: String,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub monitor_id: Option<String>,
    pub always_on_top: Option<bool>,
    pub always_on_bottom: Option<bool>,
    pub skip_taskbar: Option<bool>,
    pub decorations: Option<bool>,
    pub transparent: Option<bool>,
    pub fullscreen: Option<bool>,
    pub maximized: Option<bool>,
    pub minimized: Option<bool>,
    pub locked: Option<bool>,
    pub visible: Option<bool>,
    pub config: Option<String>,
}

fn row_to_window(row: &rusqlite::Row) -> rusqlite::Result<WindowState> {
    Ok(WindowState {
        window_id: row.get(0)?,
        window_type: row.get(1)?,
        x: row.get(2)?,
        y: row.get(3)?,
        width: row.get(4)?,
        height: row.get(5)?,
        monitor_id: row.get(6)?,
        always_on_top: row.get::<_, i32>(7)? != 0,
        always_on_bottom: row.get::<_, i32>(8)? != 0,
        skip_taskbar: row.get::<_, i32>(9)? != 0,
        decorations: row.get::<_, i32>(10)? != 0,
        transparent: row.get::<_, i32>(11)? != 0,
        fullscreen: row.get::<_, i32>(12)? != 0,
        maximized: row.get::<_, i32>(13)? != 0,
        minimized: row.get::<_, i32>(14)? != 0,
        locked: row.get::<_, i32>(15)? != 0,
        visible: row.get::<_, i32>(16)? != 0,
        config: row.get(17)?,
        created_at: row.get(18)?,
        updated_at: row.get(19)?,
    })
}

const SELECT_COLS: &str = "window_id, window_type, x, y, width, height, monitor_id, \
    always_on_top, always_on_bottom, skip_taskbar, decorations, transparent, \
    fullscreen, maximized, minimized, locked, visible, config, created_at, updated_at";

const RETIRED_WIDGET_TYPES: &[&str] = &[
    "com.retroframe.media.palette",
    "com.retroframe.productivity.water",
    "com.retroframe.productivity.calculator",
    "com.retroframe.dev.unit",
    "com.retroframe.dev.json",
    "com.retroframe.dev.regex",
    "com.retroframe.game.snake",
    "com.retroframe.game.life",
    "com.retroframe.game.particle",
    "com.retroframe.dev.qrcode",
    "com.retroframe.dev.timestamp",
    "com.retroframe.productivity.habit",
    "com.retroframe.productivity.note",
    "com.retroframe.rss",
];

/// Get window state by ID.
pub fn get(conn: &Connection, window_id: &str) -> AppResult<WindowState> {
    conn.query_row(
        &format!(
            "SELECT {} FROM window_states WHERE window_id = ?1",
            SELECT_COLS
        ),
        params![window_id],
        row_to_window,
    )
    .map_err(|e| match e {
        rusqlite::Error::QueryReturnedNoRows => {
            AppError::WindowNotFound(format!("Window state not found: {}", window_id))
        }
        _ => AppError::DatabaseError(format!("Get window state: {}", e)),
    })
}

/// List all window states.
pub fn list(conn: &Connection) -> AppResult<Vec<WindowState>> {
    let mut stmt = conn
        .prepare(&format!(
            "SELECT {} FROM window_states ORDER BY window_type, window_id",
            SELECT_COLS
        ))
        .map_err(|e| AppError::DatabaseError(format!("Prepare list windows: {}", e)))?;

    let rows = stmt
        .query_map([], row_to_window)
        .map_err(|e| AppError::DatabaseError(format!("Query list windows: {}", e)))?;

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| AppError::DatabaseError(format!("Collect windows: {}", e)))
}

/// Save (upsert) window state.
pub fn save(conn: &Connection, input: &SaveWindowState) -> AppResult<()> {
    conn.execute(
        "INSERT INTO window_states (window_id, window_type, x, y, width, height, monitor_id,
            always_on_top, always_on_bottom, skip_taskbar, decorations, transparent,
            fullscreen, maximized, minimized, locked, visible, config)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18)
         ON CONFLICT(window_id) DO UPDATE SET
            x = ?3, y = ?4, width = ?5, height = ?6, monitor_id = ?7,
            always_on_top = ?8, always_on_bottom = ?9, skip_taskbar = ?10,
            decorations = ?11, transparent = ?12, fullscreen = ?13,
            maximized = ?14, minimized = ?15, locked = ?16, visible = ?17,
            config = ?18, updated_at = datetime('now')",
        params![
            input.window_id,
            input.window_type,
            input.x,
            input.y,
            input.width,
            input.height,
            input.monitor_id,
            input.always_on_top.unwrap_or(false) as i32,
            input.always_on_bottom.unwrap_or(false) as i32,
            input.skip_taskbar.unwrap_or(false) as i32,
            input.decorations.unwrap_or(true) as i32,
            input.transparent.unwrap_or(false) as i32,
            input.fullscreen.unwrap_or(false) as i32,
            input.maximized.unwrap_or(false) as i32,
            input.minimized.unwrap_or(false) as i32,
            input.locked.unwrap_or(false) as i32,
            input.visible.unwrap_or(true) as i32,
            input.config.clone().unwrap_or_else(|| "{}".to_string()),
        ],
    )
    .map_err(|e| AppError::DatabaseError(format!("Save window state: {}", e)))?;
    Ok(())
}

/// Update only the JSON metadata for a window state.  Display recovery uses
/// this narrow write to heal a copied monitor profile without touching the
/// user's current position, visibility, or window-layer settings.
pub fn update_config(conn: &Connection, window_id: &str, config: &str) -> AppResult<()> {
    conn.execute(
        "UPDATE window_states SET config = ?2, updated_at = datetime('now') WHERE window_id = ?1",
        params![window_id, config],
    )
    .map_err(|e| AppError::DatabaseError(format!("Update window config: {}", e)))?;
    Ok(())
}

/// Delete window state.
pub fn delete(conn: &Connection, window_id: &str) -> AppResult<()> {
    let rows = conn
        .execute(
            "DELETE FROM window_states WHERE window_id = ?1",
            params![window_id],
        )
        .map_err(|e| AppError::DatabaseError(format!("Delete window state: {}", e)))?;
    if rows == 0 {
        return Err(AppError::WindowNotFound(format!(
            "Window not found: {}",
            window_id
        )));
    }
    Ok(())
}

/// List window states by type.
pub fn list_by_type(conn: &Connection, window_type: &str) -> AppResult<Vec<WindowState>> {
    let mut stmt = conn
        .prepare(&format!(
            "SELECT {} FROM window_states WHERE window_type = ?1 ORDER BY window_id",
            SELECT_COLS
        ))
        .map_err(|e| AppError::DatabaseError(format!("Prepare list windows by type: {}", e)))?;

    let rows = stmt
        .query_map(params![window_type], row_to_window)
        .map_err(|e| AppError::DatabaseError(format!("Query list windows by type: {}", e)))?;

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| AppError::DatabaseError(format!("Collect windows by type: {}", e)))
}

/// Return only standalone widgets that the user left open for the next launch.
/// Legacy/test records without the explicit opt-in flag are intentionally ignored.
pub fn list_restorable_widgets(conn: &Connection) -> AppResult<Vec<WindowState>> {
    Ok(list_by_type(conn, "widget")?
        .into_iter()
        .filter(|state| {
            state.visible
                && serde_json::from_str::<serde_json::Value>(&state.config)
                    .ok()
                    .and_then(|config| {
                        config
                            .get("restore_on_start")
                            .and_then(|value| value.as_bool())
                    })
                    .unwrap_or(false)
        })
        .collect())
}

/// Clean up all invalid window records (non-main windows with missing/invalid config).
/// - For "widget" type: requires non-empty widget_type in config
/// - For other types: requires valid JSON config with at least a "mode" field
/// - Always preserves the "main" window
///
/// Returns the number of deleted records.
pub fn cleanup_invalid_windows(conn: &Connection) -> AppResult<usize> {
    let mut stmt = conn
        .prepare(
            "SELECT window_id, window_type, config FROM window_states WHERE window_id != 'main'",
        )
        .map_err(|e| AppError::DatabaseError(format!("Prepare cleanup: {}", e)))?;

    let rows = stmt
        .query_map([], |row| {
            let id: String = row.get(0)?;
            let wtype: String = row.get(1)?;
            let config: String = row.get(2)?;
            Ok((id, wtype, config))
        })
        .map_err(|e| AppError::DatabaseError(format!("Query cleanup: {}", e)))?;

    let mut to_delete = Vec::new();
    for row in rows {
        let (id, wtype, config) =
            row.map_err(|e| AppError::DatabaseError(format!("Row cleanup: {}", e)))?;
        let is_valid = serde_json::from_str::<serde_json::Value>(&config)
            .ok()
            .map(|v| {
                if wtype == "widget" {
                    // Widget windows must have a non-empty widget_type
                    v.get("widget_type")
                        .and_then(|t| t.as_str())
                        .map(|s| !s.trim().is_empty() && !RETIRED_WIDGET_TYPES.contains(&s))
                        .unwrap_or(false)
                } else {
                    // Other window types must have at least a "mode" field
                    v.get("mode").is_some()
                }
            })
            .unwrap_or(false);
        if !is_valid {
            to_delete.push(id);
        }
    }

    let count = to_delete.len();
    for id in &to_delete {
        tracing::warn!(window_id = %id, "清理无效窗口记录");
        conn.execute(
            "DELETE FROM window_states WHERE window_id = ?1",
            params![id],
        )
        .map_err(|e| AppError::DatabaseError(format!("Delete invalid window {}: {}", id, e)))?;
    }
    Ok(count)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::migration;
    use rusqlite::Connection;

    fn setup_db() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        migration::run_migrations(&conn).unwrap();
        conn
    }

    #[test]
    fn test_save_and_get_window() {
        let conn = setup_db();
        save(
            &conn,
            &SaveWindowState {
                window_id: "main".into(),
                window_type: "main".into(),
                x: 100.0,
                y: 200.0,
                width: 1200.0,
                height: 800.0,
                monitor_id: None,
                always_on_top: Some(false),
                decorations: Some(true),
                ..Default::default()
            },
        )
        .unwrap();

        let ws = get(&conn, "main").unwrap();
        assert_eq!(ws.window_id, "main");
        assert_eq!(ws.x, 100.0);
        assert_eq!(ws.width, 1200.0);
        assert!(ws.decorations);
    }

    #[test]
    fn test_upsert_window() {
        let conn = setup_db();
        save(
            &conn,
            &SaveWindowState {
                window_id: "w1".into(),
                window_type: "widget".into(),
                x: 0.0,
                y: 0.0,
                width: 200.0,
                height: 200.0,
                ..Default::default()
            },
        )
        .unwrap();
        save(
            &conn,
            &SaveWindowState {
                window_id: "w1".into(),
                window_type: "widget".into(),
                x: 50.0,
                y: 50.0,
                width: 300.0,
                height: 300.0,
                ..Default::default()
            },
        )
        .unwrap();

        let ws = get(&conn, "w1").unwrap();
        assert_eq!(ws.x, 50.0);
        assert_eq!(ws.width, 300.0);
    }

    #[test]
    fn test_list_by_type() {
        let conn = setup_db();
        save(
            &conn,
            &SaveWindowState {
                window_id: "main".into(),
                window_type: "main".into(),
                x: 0.0,
                y: 0.0,
                width: 800.0,
                height: 600.0,
                ..Default::default()
            },
        )
        .unwrap();
        save(
            &conn,
            &SaveWindowState {
                window_id: "w1".into(),
                window_type: "widget".into(),
                x: 0.0,
                y: 0.0,
                width: 200.0,
                height: 200.0,
                ..Default::default()
            },
        )
        .unwrap();

        let widgets = list_by_type(&conn, "widget").unwrap();
        assert_eq!(widgets.len(), 1);
        assert_eq!(widgets[0].window_id, "w1");
    }

    #[test]
    fn test_delete_window() {
        let conn = setup_db();
        save(
            &conn,
            &SaveWindowState {
                window_id: "del".into(),
                window_type: "widget".into(),
                x: 0.0,
                y: 0.0,
                width: 100.0,
                height: 100.0,
                ..Default::default()
            },
        )
        .unwrap();
        delete(&conn, "del").unwrap();
        assert!(get(&conn, "del").is_err());
    }

    #[test]
    fn cleanup_removes_retired_widget_windows() {
        let conn = setup_db();
        for (window_id, widget_type) in [
            (
                "widget-calculator",
                "com.retroframe.productivity.calculator",
            ),
            ("widget-rss", "com.retroframe.rss"),
        ] {
            save(
                &conn,
                &SaveWindowState {
                    window_id: window_id.into(),
                    window_type: "widget".into(),
                    width: 380.0,
                    height: 240.0,
                    config: Some(format!(r#"{{"widget_type":"{}"}}"#, widget_type)),
                    ..Default::default()
                },
            )
            .unwrap();
        }

        assert_eq!(cleanup_invalid_windows(&conn).unwrap(), 2);
        assert!(get(&conn, "widget-calculator").is_err());
        assert!(get(&conn, "widget-rss").is_err());
    }

    #[test]
    fn lists_only_user_widgets_left_open_for_startup() {
        let conn = setup_db();
        for (id, visible, config) in [
            (
                "widget-weather",
                true,
                r#"{"widget_type":"com.retroframe.weather","restore_on_start":true}"#,
            ),
            (
                "widget-closed",
                false,
                r#"{"widget_type":"com.retroframe.clock.digital","restore_on_start":false}"#,
            ),
            (
                "widget-legacy-test-record",
                true,
                r#"{"widget_type":"com.retroframe.clock.digital"}"#,
            ),
        ] {
            save(
                &conn,
                &SaveWindowState {
                    window_id: id.into(),
                    window_type: "widget".into(),
                    width: 380.0,
                    height: 240.0,
                    visible: Some(visible),
                    config: Some(config.into()),
                    ..Default::default()
                },
            )
            .unwrap();
        }

        let states = list_restorable_widgets(&conn).unwrap();
        assert_eq!(states.len(), 1);
        assert_eq!(states[0].window_id, "widget-weather");
    }
}
