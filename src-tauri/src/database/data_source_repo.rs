//! Data source repository — CRUD operations for data_sources table (PRD Section 12, 6.4).

use super::models::new_id;
use crate::error::{AppError, AppResult};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};

/// Data source entity (PRD 12: data_sources table).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DataSource {
    pub id: String,
    #[serde(rename = "type")]
    pub source_type: String, // http, rss, weather, github, etc.
    pub name: String,
    pub config: String, // JSON
    pub credential_ref: Option<String>,
    pub refresh_interval: i64, // seconds
    pub last_success_at: Option<String>,
    pub last_error: Option<String>,
    pub enabled: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateDataSourceInput {
    #[serde(rename = "type")]
    pub source_type: String,
    pub name: String,
    pub config: Option<String>,
    pub refresh_interval: Option<i64>,
    pub enabled: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateDataSourceInput {
    pub name: Option<String>,
    pub config: Option<String>,
    pub refresh_interval: Option<i64>,
    pub enabled: Option<bool>,
}

const SELECT_COLS: &str = "id, type, name, config, credential_ref, refresh_interval, \
    last_success_at, last_error, enabled, created_at, updated_at";

fn row_to_ds(row: &rusqlite::Row) -> rusqlite::Result<DataSource> {
    Ok(DataSource {
        id: row.get(0)?,
        source_type: row.get(1)?,
        name: row.get(2)?,
        config: row.get(3)?,
        credential_ref: row.get(4)?,
        refresh_interval: row.get(5)?,
        last_success_at: row.get(6)?,
        last_error: row.get(7)?,
        enabled: row.get::<_, i32>(8)? != 0,
        created_at: row.get(9)?,
        updated_at: row.get(10)?,
    })
}

fn contains_sensitive_key(value: &serde_json::Value) -> bool {
    match value {
        serde_json::Value::Object(map) => map.iter().any(|(key, value)| {
            let normalized: String = key
                .chars()
                .filter(|character| character.is_ascii_alphanumeric())
                .flat_map(char::to_lowercase)
                .collect();
            matches!(
                normalized.as_str(),
                "apikey"
                    | "token"
                    | "accesstoken"
                    | "secret"
                    | "password"
                    | "authorization"
                    | "cookie"
                    | "privatekey"
                    | "accesskey"
            ) || contains_sensitive_key(value)
        }),
        serde_json::Value::Array(values) => values.iter().any(contains_sensitive_key),
        _ => false,
    }
}

fn validate_fields(name: &str, config: &str, refresh: i64) -> AppResult<()> {
    if name.trim().is_empty() || name.chars().count() > 100 {
        return Err(AppError::InvalidConfig(
            "数据源名称长度必须为 1-100 个字符".into(),
        ));
    }
    if !(5..=86_400).contains(&refresh) {
        return Err(AppError::InvalidConfig("刷新间隔必须为 5-86400 秒".into()));
    }
    if config.len() > 1024 * 1024 {
        return Err(AppError::InvalidConfig("数据源配置不能超过 1 MB".into()));
    }
    let value: serde_json::Value = serde_json::from_str(config)
        .map_err(|error| AppError::InvalidConfig(format!("数据源配置 JSON 无效: {}", error)))?;
    if !value.is_object() {
        return Err(AppError::InvalidConfig("数据源配置必须是 JSON 对象".into()));
    }
    if contains_sensitive_key(&value) {
        return Err(AppError::InvalidConfig(
            "配置中包含敏感凭据字段；当前版本不允许明文保存凭据".into(),
        ));
    }
    Ok(())
}

/// List all data sources.
pub fn list(conn: &Connection) -> AppResult<Vec<DataSource>> {
    let mut stmt = conn
        .prepare(&format!(
            "SELECT {} FROM data_sources ORDER BY name",
            SELECT_COLS
        ))
        .map_err(|e| AppError::DatabaseError(format!("Prepare list data_sources: {}", e)))?;
    let rows = stmt
        .query_map([], row_to_ds)
        .map_err(|e| AppError::DatabaseError(format!("Query list data_sources: {}", e)))?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| AppError::DatabaseError(format!("Collect data_sources: {}", e)))
}

/// Get a data source by ID.
pub fn get_by_id(conn: &Connection, id: &str) -> AppResult<DataSource> {
    conn.query_row(
        &format!("SELECT {} FROM data_sources WHERE id = ?1", SELECT_COLS),
        params![id],
        row_to_ds,
    )
    .map_err(|e| AppError::DatabaseError(format!("Get data_source: {}", e)))
}

/// Create a new data source.
pub fn create(conn: &Connection, input: CreateDataSourceInput) -> AppResult<DataSource> {
    let id = new_id();
    let config = input.config.unwrap_or_else(|| "{}".to_string());
    let refresh = input.refresh_interval.unwrap_or(60);
    validate_fields(&input.name, &config, refresh)?;
    let enabled = input.enabled.unwrap_or(true) as i32;
    conn.execute(
        "INSERT INTO data_sources (id, type, name, config, refresh_interval, enabled)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![id, input.source_type, input.name, config, refresh, enabled],
    )
    .map_err(|e| AppError::DatabaseError(format!("Create data_source: {}", e)))?;
    get_by_id(conn, &id)
}

/// Update a data source.
pub fn update(conn: &Connection, id: &str, input: UpdateDataSourceInput) -> AppResult<DataSource> {
    let current = get_by_id(conn, id)?;
    let name = input.name.unwrap_or(current.name);
    let config = input.config.unwrap_or(current.config);
    let refresh = input.refresh_interval.unwrap_or(current.refresh_interval);
    validate_fields(&name, &config, refresh)?;
    let enabled = input.enabled.unwrap_or(current.enabled) as i32;
    conn.execute(
        "UPDATE data_sources SET name=?2, config=?3, refresh_interval=?4, enabled=?5,
         updated_at=datetime('now') WHERE id=?1",
        params![id, name, config, refresh, enabled],
    )
    .map_err(|e| AppError::DatabaseError(format!("Update data_source: {}", e)))?;
    get_by_id(conn, id)
}

/// Delete a data source.
pub fn delete(conn: &Connection, id: &str) -> AppResult<()> {
    conn.execute("DELETE FROM data_sources WHERE id=?1", params![id])
        .map_err(|e| AppError::DatabaseError(format!("Delete data_source: {}", e)))?;
    Ok(())
}

/// Record a successful fetch (update last_success_at, clear last_error).
pub fn record_success(conn: &Connection, id: &str) -> AppResult<()> {
    conn.execute(
        "UPDATE data_sources SET last_success_at=datetime('now'), last_error=NULL WHERE id=?1",
        params![id],
    )
    .map_err(|e| AppError::DatabaseError(format!("Record success: {}", e)))?;
    Ok(())
}

/// Record a fetch error (update last_error).
pub fn record_error(conn: &Connection, id: &str, error: &str) -> AppResult<()> {
    conn.execute(
        "UPDATE data_sources SET last_error=?2 WHERE id=?1",
        params![id, error],
    )
    .map_err(|e| AppError::DatabaseError(format!("Record error: {}", e)))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_safe_config() {
        assert!(validate_fields("Public API", r#"{"url":"https://example.com"}"#, 60).is_ok());
    }

    #[test]
    fn rejects_credentials_and_invalid_bounds() {
        assert!(validate_fields(
            "API",
            r#"{"headers":{"Authorization":"Bearer secret"}}"#,
            60
        )
        .is_err());
        assert!(validate_fields("API", r#"{"api_key":"secret"}"#, 60).is_err());
        assert!(validate_fields("", "{}", 60).is_err());
        assert!(validate_fields("API", "[]", 60).is_err());
        assert!(validate_fields("API", "{}", 1).is_err());
    }
}
