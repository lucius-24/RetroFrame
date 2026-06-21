//! Album repository — CRUD for albums table (PRD Section 9.5).

use crate::error::{AppError, AppResult};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};

/// Album entity.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Album {
    pub id: String,
    pub name: String,
    pub source_type: String,
    pub source_config: String,
    pub playback_config: String,
    pub created_at: String,
    pub updated_at: String,
}

/// Create album input.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateAlbumInput {
    pub name: String,
    pub source_type: Option<String>,
    pub source_config: Option<String>,
    pub playback_config: Option<String>,
}

/// Update album input.
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct UpdateAlbumInput {
    pub name: Option<String>,
    pub source_config: Option<String>,
    pub playback_config: Option<String>,
}

fn row_to_album(row: &rusqlite::Row) -> rusqlite::Result<Album> {
    Ok(Album {
        id: row.get(0)?,
        name: row.get(1)?,
        source_type: row.get(2)?,
        source_config: row.get(3)?,
        playback_config: row.get(4)?,
        created_at: row.get(5)?,
        updated_at: row.get(6)?,
    })
}

const COLS: &str = "id, name, source_type, source_config, playback_config, created_at, updated_at";

pub fn list(conn: &Connection) -> AppResult<Vec<Album>> {
    let mut stmt = conn
        .prepare(&format!("SELECT {} FROM albums ORDER BY name", COLS))
        .map_err(|e| AppError::DatabaseError(format!("Prepare list albums: {}", e)))?;
    let rows = stmt
        .query_map([], row_to_album)
        .map_err(|e| AppError::DatabaseError(format!("Query list albums: {}", e)))?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| AppError::DatabaseError(format!("Collect albums: {}", e)))
}

pub fn get_by_id(conn: &Connection, id: &str) -> AppResult<Album> {
    conn.query_row(
        &format!("SELECT {} FROM albums WHERE id = ?1", COLS),
        params![id],
        row_to_album,
    )
    .map_err(|e| match e {
        rusqlite::Error::QueryReturnedNoRows => {
            AppError::DataSourceError(format!("Album not found: {}", id))
        }
        _ => AppError::DatabaseError(format!("Get album: {}", e)),
    })
}

pub fn create(conn: &Connection, input: CreateAlbumInput) -> AppResult<Album> {
    let id = super::models::new_id();
    let source_type = input.source_type.unwrap_or_else(|| "local".into());
    let source_config = input.source_config.unwrap_or_else(|| "{}".into());
    let playback_config = input.playback_config.unwrap_or_else(|| "{}".into());

    conn.execute(
        "INSERT INTO albums (id, name, source_type, source_config, playback_config)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![id, input.name, source_type, source_config, playback_config],
    )
    .map_err(|e| AppError::DatabaseError(format!("Insert album: {}", e)))?;

    get_by_id(conn, &id)
}

pub fn update(conn: &Connection, id: &str, input: UpdateAlbumInput) -> AppResult<Album> {
    let _ = get_by_id(conn, id)?;
    if let Some(v) = &input.name {
        conn.execute(
            "UPDATE albums SET name = ?1, updated_at = datetime('now') WHERE id = ?2",
            params![v, id],
        )
        .map_err(|e| AppError::DatabaseError(format!("Update album name: {}", e)))?;
    }
    if let Some(v) = &input.source_config {
        conn.execute(
            "UPDATE albums SET source_config = ?1, updated_at = datetime('now') WHERE id = ?2",
            params![v, id],
        )
        .map_err(|e| AppError::DatabaseError(format!("Update album config: {}", e)))?;
    }
    if let Some(v) = &input.playback_config {
        conn.execute(
            "UPDATE albums SET playback_config = ?1, updated_at = datetime('now') WHERE id = ?2",
            params![v, id],
        )
        .map_err(|e| AppError::DatabaseError(format!("Update album playback: {}", e)))?;
    }
    get_by_id(conn, id)
}

pub fn delete(conn: &Connection, id: &str) -> AppResult<()> {
    let rows = conn
        .execute("DELETE FROM albums WHERE id = ?1", params![id])
        .map_err(|e| AppError::DatabaseError(format!("Delete album: {}", e)))?;
    if rows == 0 {
        return Err(AppError::DataSourceError(format!(
            "Album not found: {}",
            id
        )));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database::migration;

    fn db() -> Connection {
        let c = Connection::open_in_memory().unwrap();
        migration::run_migrations(&c).unwrap();
        c
    }

    #[test]
    fn test_crud() {
        let c = db();
        let a = create(
            &c,
            CreateAlbumInput {
                name: "Photos".into(),
                source_type: Some("local".into()),
                source_config: Some(r#"{"dirs":["/photos"]}"#.into()),
                playback_config: None,
            },
        )
        .unwrap();
        assert_eq!(a.name, "Photos");

        let a2 = update(
            &c,
            &a.id,
            UpdateAlbumInput {
                name: Some("My Photos".into()),
                ..Default::default()
            },
        )
        .unwrap();
        assert_eq!(a2.name, "My Photos");

        delete(&c, &a.id).unwrap();
        assert!(get_by_id(&c, &a.id).is_err());
    }
}
