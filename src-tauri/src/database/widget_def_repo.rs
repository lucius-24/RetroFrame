//! Widget definition repository — CRUD for widget_definitions table.
//!
//! Widget definitions describe available widget types (builtin or plugin).
//! Each definition has a manifest, default config, and category.

use crate::error::{AppError, AppResult};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};

/// Widget definition entity (PRD Section 12: widget_definitions table).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WidgetDefinition {
    pub id: String,
    pub name: String,
    pub category: String,
    pub version: String,
    pub source: String,
    pub manifest: String,
    pub default_config: String,
    pub installed_at: String,
}

/// Widget categories (PRD Section 9.2).
pub const CATEGORIES: &[&str] = &[
    "time_date",
    "album_media",
    "weather_life",
    "efficiency",
    "finance",
    "system_monitor",
    "developer",
    "network_security",
    "entertainment",
    "custom",
];

fn row_to_def(row: &rusqlite::Row) -> rusqlite::Result<WidgetDefinition> {
    Ok(WidgetDefinition {
        id: row.get(0)?,
        name: row.get(1)?,
        category: row.get(2)?,
        version: row.get(3)?,
        source: row.get(4)?,
        manifest: row.get(5)?,
        default_config: row.get(6)?,
        installed_at: row.get(7)?,
    })
}

const SELECT_COLS: &str =
    "id, name, category, version, source, manifest, default_config, installed_at";

/// List all widget definitions.
pub fn list(conn: &Connection) -> AppResult<Vec<WidgetDefinition>> {
    let mut stmt = conn
        .prepare(&format!(
            "SELECT {} FROM widget_definitions ORDER BY category, name",
            SELECT_COLS
        ))
        .map_err(|e| AppError::DatabaseError(format!("Prepare list defs: {}", e)))?;

    let rows = stmt
        .query_map([], row_to_def)
        .map_err(|e| AppError::DatabaseError(format!("Query list defs: {}", e)))?;

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| AppError::DatabaseError(format!("Collect defs: {}", e)))
}

/// List widget definitions by category.
pub fn list_by_category(conn: &Connection, category: &str) -> AppResult<Vec<WidgetDefinition>> {
    let mut stmt = conn
        .prepare(&format!(
            "SELECT {} FROM widget_definitions WHERE category = ?1 ORDER BY name",
            SELECT_COLS
        ))
        .map_err(|e| AppError::DatabaseError(format!("Prepare list defs by cat: {}", e)))?;

    let rows = stmt
        .query_map(params![category], row_to_def)
        .map_err(|e| AppError::DatabaseError(format!("Query list defs by cat: {}", e)))?;

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| AppError::DatabaseError(format!("Collect defs by cat: {}", e)))
}

/// Get a widget definition by ID.
pub fn get_by_id(conn: &Connection, id: &str) -> AppResult<WidgetDefinition> {
    conn.query_row(
        &format!(
            "SELECT {} FROM widget_definitions WHERE id = ?1",
            SELECT_COLS
        ),
        params![id],
        row_to_def,
    )
    .map_err(|e| match e {
        rusqlite::Error::QueryReturnedNoRows => {
            AppError::WidgetError(format!("Widget definition not found: {}", id))
        }
        _ => AppError::DatabaseError(format!("Get widget def: {}", e)),
    })
}

/// Input for registering a widget definition.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RegisterWidgetInput {
    pub id: String,
    pub name: String,
    pub category: String,
    pub version: String,
    pub source: String,
    pub manifest: String,
    pub default_config: String,
}

/// Register (upsert) a widget definition.
pub fn register(conn: &Connection, input: &RegisterWidgetInput) -> AppResult<()> {
    conn.execute(
        "INSERT INTO widget_definitions (id, name, category, version, source, manifest, default_config)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
         ON CONFLICT(id) DO UPDATE SET
            name = ?2, category = ?3, version = ?4, source = ?5,
            manifest = ?6, default_config = ?7",
        params![
            input.id,
            input.name,
            input.category,
            input.version,
            input.source,
            input.manifest,
            input.default_config,
        ],
    )
    .map_err(|e| AppError::DatabaseError(format!("Register widget def: {}", e)))?;
    Ok(())
}

/// Delete a widget definition.
pub fn delete(conn: &Connection, id: &str) -> AppResult<()> {
    let rows = conn
        .execute("DELETE FROM widget_definitions WHERE id = ?1", params![id])
        .map_err(|e| AppError::DatabaseError(format!("Delete widget def: {}", e)))?;
    if rows == 0 {
        return Err(AppError::WidgetError(format!(
            "Widget definition not found: {}",
            id
        )));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::migration;

    fn setup_db() -> Connection {
        let conn = rusqlite::Connection::open_in_memory().unwrap();
        migration::run_migrations(&conn).unwrap();
        conn
    }

    fn reg(id: &str, name: &str, category: &str) -> RegisterWidgetInput {
        RegisterWidgetInput {
            id: id.into(),
            name: name.into(),
            category: category.into(),
            version: "1.0.0".into(),
            source: "builtin".into(),
            manifest: "{}".into(),
            default_config: "{}".into(),
        }
    }

    #[test]
    fn test_register_and_get() {
        let conn = setup_db();
        register(
            &conn,
            &RegisterWidgetInput {
                id: "com.retroframe.clock.digital".into(),
                name: "Digital Clock".into(),
                category: "time_date".into(),
                version: "1.0.0".into(),
                source: "builtin".into(),
                manifest: r#"{"format":"24h","show_seconds":true}"#.into(),
                default_config: r#"{"format":"24h","show_seconds":true,"timezone":"local"}"#.into(),
            },
        )
        .unwrap();

        let def = get_by_id(&conn, "com.retroframe.clock.digital").unwrap();
        assert_eq!(def.name, "Digital Clock");
        assert_eq!(def.category, "time_date");
        assert_eq!(def.source, "builtin");
    }

    #[test]
    fn test_list_by_category() {
        let conn = setup_db();
        register(&conn, &reg("c1", "Clock", "time_date")).unwrap();
        register(&conn, &reg("c2", "Weather", "weather_life")).unwrap();
        register(&conn, &reg("c3", "Calendar", "time_date")).unwrap();

        let time_defs = list_by_category(&conn, "time_date").unwrap();
        assert_eq!(time_defs.len(), 6); // 2 test + 4 seeded
    }

    #[test]
    fn test_upsert() {
        let conn = setup_db();
        let mut input = reg("w1", "Old", "custom");
        register(&conn, &input).unwrap();
        input.name = "New".into();
        input.version = "2.0.0".into();
        input.source = "plugin".into();
        register(&conn, &input).unwrap();

        let def = get_by_id(&conn, "w1").unwrap();
        assert_eq!(def.name, "New");
        assert_eq!(def.version, "2.0.0");
    }

    #[test]
    fn test_delete() {
        let conn = setup_db();
        register(&conn, &reg("d1", "Del", "custom")).unwrap();
        delete(&conn, "d1").unwrap();
        assert!(get_by_id(&conn, "d1").is_err());
    }
}
