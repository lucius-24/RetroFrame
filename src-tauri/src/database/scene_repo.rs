//! Scene repository — CRUD operations for scenes table.

use super::models::{new_id, CreateSceneInput, Scene, UpdateSceneInput};
use crate::error::{AppError, AppResult};
use rusqlite::{params, Connection};

/// List all scenes, ordered by name.
pub fn list(conn: &Connection) -> AppResult<Vec<Scene>> {
    let mut stmt = conn
        .prepare(
            "SELECT id, name, description, thumbnail, layout_mode, monitor_id,
                    background_config, automation_config, is_default, enabled,
                    created_at, updated_at
             FROM scenes ORDER BY name",
        )
        .map_err(|e| AppError::DatabaseError(format!("Prepare list scenes: {}", e)))?;

    let rows = stmt
        .query_map([], |row| {
            Ok(Scene {
                id: row.get(0)?,
                name: row.get(1)?,
                description: row.get(2)?,
                thumbnail: row.get(3)?,
                layout_mode: row.get(4)?,
                monitor_id: row.get(5)?,
                background_config: row.get(6)?,
                automation_config: row.get(7)?,
                is_default: row.get::<_, i32>(8)? != 0,
                enabled: row.get::<_, i32>(9)? != 0,
                created_at: row.get(10)?,
                updated_at: row.get(11)?,
            })
        })
        .map_err(|e| AppError::DatabaseError(format!("Query list scenes: {}", e)))?;

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| AppError::DatabaseError(format!("Collect scenes: {}", e)))
}

/// Get a single scene by ID.
pub fn get_by_id(conn: &Connection, id: &str) -> AppResult<Scene> {
    conn.query_row(
        "SELECT id, name, description, thumbnail, layout_mode, monitor_id,
                background_config, automation_config, is_default, enabled,
                created_at, updated_at
         FROM scenes WHERE id = ?1",
        params![id],
        |row| {
            Ok(Scene {
                id: row.get(0)?,
                name: row.get(1)?,
                description: row.get(2)?,
                thumbnail: row.get(3)?,
                layout_mode: row.get(4)?,
                monitor_id: row.get(5)?,
                background_config: row.get(6)?,
                automation_config: row.get(7)?,
                is_default: row.get::<_, i32>(8)? != 0,
                enabled: row.get::<_, i32>(9)? != 0,
                created_at: row.get(10)?,
                updated_at: row.get(11)?,
            })
        },
    )
    .map_err(|e| match e {
        rusqlite::Error::QueryReturnedNoRows => {
            AppError::WindowNotFound(format!("Scene not found: {}", id))
        }
        _ => AppError::DatabaseError(format!("Get scene: {}", e)),
    })
}

/// Create a new scene.
pub fn create(conn: &Connection, input: CreateSceneInput) -> AppResult<Scene> {
    let id = new_id();
    let layout_mode = input.layout_mode.unwrap_or_else(|| "free".to_string());
    let description = input.description.unwrap_or_default();
    let background_config = input.background_config.unwrap_or_else(|| "{}".to_string());
    let automation_config = input.automation_config.unwrap_or_else(|| "{}".to_string());
    let is_default = if input.is_default.unwrap_or(false) {
        1
    } else {
        0
    };

    conn.execute(
        "INSERT INTO scenes (id, name, description, layout_mode, monitor_id,
                             background_config, automation_config, is_default)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![
            id,
            input.name,
            description,
            layout_mode,
            input.monitor_id,
            background_config,
            automation_config,
            is_default,
        ],
    )
    .map_err(|e| AppError::DatabaseError(format!("Insert scene: {}", e)))?;

    get_by_id(conn, &id)
}

/// Update an existing scene.
pub fn update(conn: &Connection, id: &str, input: UpdateSceneInput) -> AppResult<Scene> {
    // First check if scene exists
    let _existing = get_by_id(conn, id)?;

    if let Some(name) = &input.name {
        conn.execute(
            "UPDATE scenes SET name = ?1, updated_at = datetime('now') WHERE id = ?2",
            params![name, id],
        )
        .map_err(|e| AppError::DatabaseError(format!("Update scene name: {}", e)))?;
    }
    if let Some(desc) = &input.description {
        conn.execute(
            "UPDATE scenes SET description = ?1, updated_at = datetime('now') WHERE id = ?2",
            params![desc, id],
        )
        .map_err(|e| AppError::DatabaseError(format!("Update scene desc: {}", e)))?;
    }
    if let Some(thumb) = &input.thumbnail {
        conn.execute(
            "UPDATE scenes SET thumbnail = ?1, updated_at = datetime('now') WHERE id = ?2",
            params![thumb, id],
        )
        .map_err(|e| AppError::DatabaseError(format!("Update scene thumbnail: {}", e)))?;
    }
    if let Some(mode) = &input.layout_mode {
        conn.execute(
            "UPDATE scenes SET layout_mode = ?1, updated_at = datetime('now') WHERE id = ?2",
            params![mode, id],
        )
        .map_err(|e| AppError::DatabaseError(format!("Update scene layout: {}", e)))?;
    }
    if let Some(mid) = &input.monitor_id {
        conn.execute(
            "UPDATE scenes SET monitor_id = ?1, updated_at = datetime('now') WHERE id = ?2",
            params![mid, id],
        )
        .map_err(|e| AppError::DatabaseError(format!("Update scene monitor: {}", e)))?;
    }
    if let Some(bg) = &input.background_config {
        conn.execute(
            "UPDATE scenes SET background_config = ?1, updated_at = datetime('now') WHERE id = ?2",
            params![bg, id],
        )
        .map_err(|e| AppError::DatabaseError(format!("Update scene bg: {}", e)))?;
    }
    if let Some(auto) = &input.automation_config {
        conn.execute(
            "UPDATE scenes SET automation_config = ?1, updated_at = datetime('now') WHERE id = ?2",
            params![auto, id],
        )
        .map_err(|e| AppError::DatabaseError(format!("Update scene auto: {}", e)))?;
    }
    if let Some(def) = input.is_default {
        conn.execute(
            "UPDATE scenes SET is_default = ?1, updated_at = datetime('now') WHERE id = ?2",
            params![if def { 1 } else { 0 }, id],
        )
        .map_err(|e| AppError::DatabaseError(format!("Update scene default: {}", e)))?;
    }
    if let Some(en) = input.enabled {
        conn.execute(
            "UPDATE scenes SET enabled = ?1, updated_at = datetime('now') WHERE id = ?2",
            params![if en { 1 } else { 0 }, id],
        )
        .map_err(|e| AppError::DatabaseError(format!("Update scene enabled: {}", e)))?;
    }

    get_by_id(conn, id)
}

/// Delete a scene and all its widget instances (CASCADE).
pub fn delete(conn: &Connection, id: &str) -> AppResult<()> {
    let rows = conn
        .execute("DELETE FROM scenes WHERE id = ?1", params![id])
        .map_err(|e| AppError::DatabaseError(format!("Delete scene: {}", e)))?;

    if rows == 0 {
        return Err(AppError::WindowNotFound(format!("Scene not found: {}", id)));
    }
    Ok(())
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
    fn test_create_and_get_scene() {
        let conn = setup_db();
        let scene = create(
            &conn,
            CreateSceneInput {
                name: "Test Scene".into(),
                description: Some("A test scene".into()),
                layout_mode: None,
                monitor_id: None,
                background_config: None,
                automation_config: None,
                is_default: None,
            },
        )
        .unwrap();

        assert_eq!(scene.name, "Test Scene");
        assert_eq!(scene.description, "A test scene");
        assert_eq!(scene.layout_mode, "free");
        assert!(!scene.is_default);

        let fetched = get_by_id(&conn, &scene.id).unwrap();
        assert_eq!(fetched.id, scene.id);
    }

    #[test]
    fn test_list_scenes() {
        let conn = setup_db();
        create(
            &conn,
            CreateSceneInput {
                name: "Scene B".into(),
                description: None,
                layout_mode: None,
                monitor_id: None,
                background_config: None,
                automation_config: None,
                is_default: None,
            },
        )
        .unwrap();
        create(
            &conn,
            CreateSceneInput {
                name: "Scene A".into(),
                description: None,
                layout_mode: None,
                monitor_id: None,
                background_config: None,
                automation_config: None,
                is_default: None,
            },
        )
        .unwrap();

        let scenes = list(&conn).unwrap();
        assert_eq!(scenes.len(), 2);
        assert_eq!(scenes[0].name, "Scene A"); // ordered by name
    }

    #[test]
    fn test_update_scene() {
        let conn = setup_db();
        let scene = create(
            &conn,
            CreateSceneInput {
                name: "Old Name".into(),
                description: None,
                layout_mode: None,
                monitor_id: None,
                background_config: None,
                automation_config: None,
                is_default: None,
            },
        )
        .unwrap();

        let updated = update(
            &conn,
            &scene.id,
            UpdateSceneInput {
                name: Some("New Name".into()),
                description: None,
                thumbnail: None,
                layout_mode: None,
                monitor_id: None,
                background_config: None,
                automation_config: None,
                is_default: None,
                enabled: None,
            },
        )
        .unwrap();

        assert_eq!(updated.name, "New Name");
    }

    #[test]
    fn test_delete_scene() {
        let conn = setup_db();
        let scene = create(
            &conn,
            CreateSceneInput {
                name: "To Delete".into(),
                description: None,
                layout_mode: None,
                monitor_id: None,
                background_config: None,
                automation_config: None,
                is_default: None,
            },
        )
        .unwrap();

        delete(&conn, &scene.id).unwrap();
        assert!(get_by_id(&conn, &scene.id).is_err());
    }

    #[test]
    fn test_get_nonexistent_scene() {
        let conn = setup_db();
        let result = get_by_id(&conn, "nonexistent-id");
        assert!(result.is_err());
    }
}
