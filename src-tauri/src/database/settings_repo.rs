//! App settings repository — key-value store for app_settings table.

use crate::error::{AppError, AppResult};
use rusqlite::{params, Connection};

/// Get a setting value as JSON string.
pub fn get(conn: &Connection, key: &str) -> AppResult<Option<String>> {
    let result = conn.query_row(
        "SELECT value FROM app_settings WHERE key = ?1",
        params![key],
        |row| row.get::<_, String>(0),
    );

    match result {
        Ok(val) => Ok(Some(val)),
        Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
        Err(e) => Err(AppError::DatabaseError(format!("Get setting: {}", e))),
    }
}

/// Read a boolean setting while accepting both native JSON booleans and the
/// legacy JSON-string representation written by early frontend versions.
pub fn get_bool(conn: &Connection, key: &str, default: bool) -> AppResult<bool> {
    let Some(value) = get(conn, key)? else {
        return Ok(default);
    };

    if let Ok(parsed) = serde_json::from_str::<bool>(&value) {
        return Ok(parsed);
    }
    if let Ok(parsed) = serde_json::from_str::<String>(&value) {
        return Ok(match parsed.as_str() {
            "true" => true,
            "false" => false,
            _ => default,
        });
    }
    Ok(default)
}

/// Set a setting value (upsert).
pub fn set(conn: &Connection, key: &str, value: &str) -> AppResult<()> {
    conn.execute(
        "INSERT INTO app_settings (key, value, updated_at) VALUES (?1, ?2, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value = ?2, updated_at = datetime('now')",
        params![key, value],
    )
    .map_err(|e| AppError::DatabaseError(format!("Set setting: {}", e)))?;
    Ok(())
}

/// Delete a setting.
pub fn delete(conn: &Connection, key: &str) -> AppResult<()> {
    conn.execute("DELETE FROM app_settings WHERE key = ?1", params![key])
        .map_err(|e| AppError::DatabaseError(format!("Delete setting: {}", e)))?;
    Ok(())
}

/// Get all settings.
pub fn list_all(conn: &Connection) -> AppResult<Vec<(String, String)>> {
    let mut stmt = conn
        .prepare("SELECT key, value FROM app_settings ORDER BY key")
        .map_err(|e| AppError::DatabaseError(format!("Prepare list settings: {}", e)))?;

    let rows = stmt
        .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))
        .map_err(|e| AppError::DatabaseError(format!("Query list settings: {}", e)))?;

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| AppError::DatabaseError(format!("Collect settings: {}", e)))
}

/// Get schema version.
pub fn schema_version(conn: &Connection) -> AppResult<i32> {
    let val = get(conn, "schemaVersion")?;
    match val {
        Some(v) => {
            let parsed: i32 = serde_json::from_str(&v)
                .map_err(|e| AppError::DatabaseError(format!("Parse schemaVersion: {}", e)))?;
            Ok(parsed)
        }
        None => Ok(0),
    }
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
    fn test_get_set_setting() {
        let conn = setup_db();
        set(&conn, "test_key", "\"hello\"").unwrap();
        let val = get(&conn, "test_key").unwrap();
        assert_eq!(val, Some("\"hello\"".to_string()));
    }

    #[test]
    fn test_get_nonexistent() {
        let conn = setup_db();
        let val = get(&conn, "nonexistent").unwrap();
        assert_eq!(val, None);
    }

    #[test]
    fn test_get_bool_supports_current_and_legacy_values() {
        let conn = setup_db();
        set(&conn, "native", "true").unwrap();
        set(&conn, "legacy", "\"false\"").unwrap();
        set(&conn, "invalid", "\"unknown\"").unwrap();

        assert!(get_bool(&conn, "native", false).unwrap());
        assert!(!get_bool(&conn, "legacy", true).unwrap());
        assert!(get_bool(&conn, "invalid", true).unwrap());
        assert!(!get_bool(&conn, "missing", false).unwrap());
    }

    #[test]
    fn test_upsert_setting() {
        let conn = setup_db();
        set(&conn, "key1", "\"v1\"").unwrap();
        set(&conn, "key1", "\"v2\"").unwrap();
        let val = get(&conn, "key1").unwrap();
        assert_eq!(val, Some("\"v2\"".to_string()));
    }

    #[test]
    fn test_schema_version() {
        let conn = setup_db();
        let version = schema_version(&conn).unwrap();
        assert_eq!(version, 5);
    }

    #[test]
    fn test_list_all() {
        let conn = setup_db();
        let all = list_all(&conn).unwrap();
        assert!(all.len() >= 4); // schemaVersion, app_version, theme, language
    }
}
