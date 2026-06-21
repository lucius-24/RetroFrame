//! Widget instance repository — CRUD for widget_instances table.

use super::models::new_id;
use crate::error::{AppError, AppResult};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};

/// Widget instance entity.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WidgetInstance {
    pub id: String,
    pub scene_id: String,
    pub widget_type: String,
    pub plugin_id: Option<String>,
    pub name: String,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub z_index: i32,
    pub rotation: f64,
    pub style_config: String,
    pub data_config: String,
    pub behavior_config: String,
    pub window_config: String,
    pub enabled: bool,
    pub created_at: String,
    pub updated_at: String,
}

/// Create widget instance input.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateWidgetInput {
    pub scene_id: String,
    pub widget_type: String,
    pub plugin_id: Option<String>,
    pub name: Option<String>,
    pub x: Option<f64>,
    pub y: Option<f64>,
    pub width: Option<f64>,
    pub height: Option<f64>,
    pub z_index: Option<i32>,
    pub style_config: Option<String>,
    pub data_config: Option<String>,
    pub behavior_config: Option<String>,
    pub window_config: Option<String>,
}

/// Update widget instance input.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateWidgetInput {
    pub name: Option<String>,
    pub x: Option<f64>,
    pub y: Option<f64>,
    pub width: Option<f64>,
    pub height: Option<f64>,
    pub z_index: Option<i32>,
    pub rotation: Option<f64>,
    pub style_config: Option<String>,
    pub data_config: Option<String>,
    pub behavior_config: Option<String>,
    pub window_config: Option<String>,
    pub enabled: Option<bool>,
}

/// List all widget instances for a scene.
pub fn list_by_scene(conn: &Connection, scene_id: &str) -> AppResult<Vec<WidgetInstance>> {
    let mut stmt = conn
        .prepare(
            "SELECT id, scene_id, widget_type, plugin_id, name, x, y, width, height,
                    z_index, rotation, style_config, data_config, behavior_config,
                    window_config, enabled, created_at, updated_at
             FROM widget_instances WHERE scene_id = ?1 ORDER BY z_index",
        )
        .map_err(|e| AppError::DatabaseError(format!("Prepare list widgets: {}", e)))?;

    let rows = stmt
        .query_map(params![scene_id], |row| {
            Ok(WidgetInstance {
                id: row.get(0)?,
                scene_id: row.get(1)?,
                widget_type: row.get(2)?,
                plugin_id: row.get(3)?,
                name: row.get(4)?,
                x: row.get(5)?,
                y: row.get(6)?,
                width: row.get(7)?,
                height: row.get(8)?,
                z_index: row.get(9)?,
                rotation: row.get(10)?,
                style_config: row.get(11)?,
                data_config: row.get(12)?,
                behavior_config: row.get(13)?,
                window_config: row.get(14)?,
                enabled: row.get::<_, i32>(15)? != 0,
                created_at: row.get(16)?,
                updated_at: row.get(17)?,
            })
        })
        .map_err(|e| AppError::DatabaseError(format!("Query list widgets: {}", e)))?;

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| AppError::DatabaseError(format!("Collect widgets: {}", e)))
}

/// Get a single widget instance by ID.
pub fn get_by_id(conn: &Connection, id: &str) -> AppResult<WidgetInstance> {
    conn.query_row(
        "SELECT id, scene_id, widget_type, plugin_id, name, x, y, width, height,
                z_index, rotation, style_config, data_config, behavior_config,
                window_config, enabled, created_at, updated_at
         FROM widget_instances WHERE id = ?1",
        params![id],
        |row| {
            Ok(WidgetInstance {
                id: row.get(0)?,
                scene_id: row.get(1)?,
                widget_type: row.get(2)?,
                plugin_id: row.get(3)?,
                name: row.get(4)?,
                x: row.get(5)?,
                y: row.get(6)?,
                width: row.get(7)?,
                height: row.get(8)?,
                z_index: row.get(9)?,
                rotation: row.get(10)?,
                style_config: row.get(11)?,
                data_config: row.get(12)?,
                behavior_config: row.get(13)?,
                window_config: row.get(14)?,
                enabled: row.get::<_, i32>(15)? != 0,
                created_at: row.get(16)?,
                updated_at: row.get(17)?,
            })
        },
    )
    .map_err(|e| match e {
        rusqlite::Error::QueryReturnedNoRows => {
            AppError::WidgetError(format!("Widget not found: {}", id))
        }
        _ => AppError::DatabaseError(format!("Get widget: {}", e)),
    })
}

/// Create a new widget instance.
pub fn create(conn: &Connection, input: CreateWidgetInput) -> AppResult<WidgetInstance> {
    let id = new_id();
    let name = input.name.unwrap_or_default();
    let x = input.x.unwrap_or(0.0);
    let y = input.y.unwrap_or(0.0);
    let width = input.width.unwrap_or(200.0);
    let height = input.height.unwrap_or(200.0);
    let z_index = input.z_index.unwrap_or(0);
    let style_config = input.style_config.unwrap_or_else(|| "{}".to_string());
    let data_config = input.data_config.unwrap_or_else(|| "{}".to_string());
    let behavior_config = input.behavior_config.unwrap_or_else(|| "{}".to_string());
    let window_config = input.window_config.unwrap_or_else(|| "{}".to_string());

    conn.execute(
        "INSERT INTO widget_instances (id, scene_id, widget_type, plugin_id, name,
                                       x, y, width, height, z_index,
                                       style_config, data_config, behavior_config, window_config)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)",
        params![
            id,
            input.scene_id,
            input.widget_type,
            input.plugin_id,
            name,
            x,
            y,
            width,
            height,
            z_index,
            style_config,
            data_config,
            behavior_config,
            window_config,
        ],
    )
    .map_err(|e| AppError::DatabaseError(format!("Insert widget: {}", e)))?;

    get_by_id(conn, &id)
}

/// Update a widget instance.
pub fn update(conn: &Connection, id: &str, input: UpdateWidgetInput) -> AppResult<WidgetInstance> {
    let _existing = get_by_id(conn, id)?;

    if let Some(v) = &input.name {
        conn.execute(
            "UPDATE widget_instances SET name = ?1, updated_at = datetime('now') WHERE id = ?2",
            params![v, id],
        )
        .map_err(|e| AppError::DatabaseError(format!("Update widget name: {}", e)))?;
    }
    if let Some(v) = input.x {
        conn.execute(
            "UPDATE widget_instances SET x = ?1, updated_at = datetime('now') WHERE id = ?2",
            params![v, id],
        )
        .map_err(|e| AppError::DatabaseError(format!("Update widget x: {}", e)))?;
    }
    if let Some(v) = input.y {
        conn.execute(
            "UPDATE widget_instances SET y = ?1, updated_at = datetime('now') WHERE id = ?2",
            params![v, id],
        )
        .map_err(|e| AppError::DatabaseError(format!("Update widget y: {}", e)))?;
    }
    if let Some(v) = input.width {
        conn.execute(
            "UPDATE widget_instances SET width = ?1, updated_at = datetime('now') WHERE id = ?2",
            params![v, id],
        )
        .map_err(|e| AppError::DatabaseError(format!("Update widget width: {}", e)))?;
    }
    if let Some(v) = input.height {
        conn.execute(
            "UPDATE widget_instances SET height = ?1, updated_at = datetime('now') WHERE id = ?2",
            params![v, id],
        )
        .map_err(|e| AppError::DatabaseError(format!("Update widget height: {}", e)))?;
    }
    if let Some(v) = input.z_index {
        conn.execute(
            "UPDATE widget_instances SET z_index = ?1, updated_at = datetime('now') WHERE id = ?2",
            params![v, id],
        )
        .map_err(|e| AppError::DatabaseError(format!("Update widget z_index: {}", e)))?;
    }
    if let Some(v) = input.rotation {
        conn.execute(
            "UPDATE widget_instances SET rotation = ?1, updated_at = datetime('now') WHERE id = ?2",
            params![v, id],
        )
        .map_err(|e| AppError::DatabaseError(format!("Update widget rotation: {}", e)))?;
    }
    if let Some(v) = &input.style_config {
        conn.execute("UPDATE widget_instances SET style_config = ?1, updated_at = datetime('now') WHERE id = ?2", params![v, id])
            .map_err(|e| AppError::DatabaseError(format!("Update widget style: {}", e)))?;
    }
    if let Some(v) = &input.data_config {
        conn.execute("UPDATE widget_instances SET data_config = ?1, updated_at = datetime('now') WHERE id = ?2", params![v, id])
            .map_err(|e| AppError::DatabaseError(format!("Update widget data: {}", e)))?;
    }
    if let Some(v) = &input.behavior_config {
        conn.execute("UPDATE widget_instances SET behavior_config = ?1, updated_at = datetime('now') WHERE id = ?2", params![v, id])
            .map_err(|e| AppError::DatabaseError(format!("Update widget behavior: {}", e)))?;
    }
    if let Some(v) = &input.window_config {
        conn.execute("UPDATE widget_instances SET window_config = ?1, updated_at = datetime('now') WHERE id = ?2", params![v, id])
            .map_err(|e| AppError::DatabaseError(format!("Update widget window: {}", e)))?;
    }
    if let Some(v) = input.enabled {
        conn.execute(
            "UPDATE widget_instances SET enabled = ?1, updated_at = datetime('now') WHERE id = ?2",
            params![if v { 1 } else { 0 }, id],
        )
        .map_err(|e| AppError::DatabaseError(format!("Update widget enabled: {}", e)))?;
    }

    get_by_id(conn, id)
}

/// Delete a widget instance.
pub fn delete(conn: &Connection, id: &str) -> AppResult<()> {
    let rows = conn
        .execute("DELETE FROM widget_instances WHERE id = ?1", params![id])
        .map_err(|e| AppError::DatabaseError(format!("Delete widget: {}", e)))?;
    if rows == 0 {
        return Err(AppError::WidgetError(format!("Widget not found: {}", id)));
    }
    Ok(())
}
