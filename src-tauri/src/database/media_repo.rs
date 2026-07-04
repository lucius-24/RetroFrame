//! Media item repository — CRUD for media_items table (PRD Section 9.5).

use crate::error::{AppError, AppResult};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};

/// Media item entity.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MediaItem {
    pub id: String,
    pub album_id: String,
    pub file_path: String,
    pub media_type: String,
    pub file_hash: Option<String>,
    pub width: Option<i32>,
    pub height: Option<i32>,
    pub duration: Option<f64>,
    pub captured_at: Option<String>,
    pub metadata: String,
    pub favorite: bool,
    pub hidden: bool,
    pub created_at: String,
}

fn row_to_item(row: &rusqlite::Row) -> rusqlite::Result<MediaItem> {
    Ok(MediaItem {
        id: row.get(0)?,
        album_id: row.get(1)?,
        file_path: row.get(2)?,
        media_type: row.get(3)?,
        file_hash: row.get(4)?,
        width: row.get(5)?,
        height: row.get(6)?,
        duration: row.get(7)?,
        captured_at: row.get(8)?,
        metadata: row.get(9)?,
        favorite: row.get::<_, i32>(10)? != 0,
        hidden: row.get::<_, i32>(11)? != 0,
        created_at: row.get(12)?,
    })
}

const COLS: &str = "id, album_id, file_path, media_type, file_hash, width, height, \
    duration, captured_at, metadata, favorite, hidden, created_at";

/// List media items in an album.
pub fn list_by_album(conn: &Connection, album_id: &str) -> AppResult<Vec<MediaItem>> {
    let mut stmt = conn
        .prepare(&format!(
            "SELECT {} FROM media_items WHERE album_id = ?1 AND hidden = 0 ORDER BY captured_at DESC, file_path",
            COLS
        ))
        .map_err(|e| AppError::DatabaseError(format!("Prepare list media: {}", e)))?;
    let rows = stmt
        .query_map(params![album_id], row_to_item)
        .map_err(|e| AppError::DatabaseError(format!("Query list media: {}", e)))?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| AppError::DatabaseError(format!("Collect media: {}", e)))
}

/// List favorite media items in an album.
pub fn list_favorites(conn: &Connection, album_id: &str) -> AppResult<Vec<MediaItem>> {
    let mut stmt = conn
        .prepare(&format!(
            "SELECT {} FROM media_items WHERE album_id = ?1 AND favorite = 1 ORDER BY captured_at DESC",
            COLS
        ))
        .map_err(|e| AppError::DatabaseError(format!("Prepare list fav: {}", e)))?;
    let rows = stmt
        .query_map(params![album_id], row_to_item)
        .map_err(|e| AppError::DatabaseError(format!("Query list fav: {}", e)))?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| AppError::DatabaseError(format!("Collect fav: {}", e)))
}

/// Get a single media item.
pub fn get_by_id(conn: &Connection, id: &str) -> AppResult<MediaItem> {
    conn.query_row(
        &format!("SELECT {} FROM media_items WHERE id = ?1", COLS),
        params![id],
        row_to_item,
    )
    .map_err(|e| match e {
        rusqlite::Error::QueryReturnedNoRows => {
            AppError::FileNotAccessible(format!("Media item not found: {}", id))
        }
        _ => AppError::DatabaseError(format!("Get media: {}", e)),
    })
}

/// Insert a media item.
pub fn insert(conn: &Connection, item: &MediaItem) -> AppResult<()> {
    conn.execute(
        "INSERT OR IGNORE INTO media_items
         (id, album_id, file_path, media_type, file_hash, width, height,
          duration, captured_at, metadata, favorite, hidden)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
        params![
            item.id,
            item.album_id,
            item.file_path,
            item.media_type,
            item.file_hash,
            item.width,
            item.height,
            item.duration,
            item.captured_at,
            item.metadata,
            item.favorite as i32,
            item.hidden as i32,
        ],
    )
    .map_err(|e| AppError::DatabaseError(format!("Insert media: {}", e)))?;
    Ok(())
}

/// 批量插入 media items（PRD 21.9: "Batch operations, no per-row commits"）。
///
/// 用单次事务 + prepared statement 循环 execute，比逐条 insert 快 10-100 倍，
/// 且 DB Mutex 持有时间最短，避免阻塞其他 IPC 命令。
pub fn insert_batch(conn: &Connection, items: &[MediaItem]) -> AppResult<()> {
    if items.is_empty() {
        return Ok(());
    }
    let tx = conn
        .unchecked_transaction()
        .map_err(|e| AppError::DatabaseError(format!("Begin tx: {}", e)))?;
    {
        let mut stmt = tx
            .prepare(
                "INSERT OR IGNORE INTO media_items
                 (id, album_id, file_path, media_type, file_hash, width, height,
                  duration, captured_at, metadata, favorite, hidden)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
            )
            .map_err(|e| AppError::DatabaseError(format!("Prepare insert_batch: {}", e)))?;
        for item in items {
            stmt.execute(params![
                item.id,
                item.album_id,
                item.file_path,
                item.media_type,
                item.file_hash,
                item.width,
                item.height,
                item.duration,
                item.captured_at,
                item.metadata,
                item.favorite as i32,
                item.hidden as i32,
            ])
            .map_err(|e| AppError::DatabaseError(format!("Insert_batch execute: {}", e)))?;
        }
    }
    tx.commit()
        .map_err(|e| AppError::DatabaseError(format!("Commit insert_batch: {}", e)))?;
    Ok(())
}

/// Toggle favorite status.
pub fn toggle_favorite(conn: &Connection, id: &str) -> AppResult<bool> {
    let current = get_by_id(conn, id)?;
    let new_val = !current.favorite;
    conn.execute(
        "UPDATE media_items SET favorite = ?1 WHERE id = ?2",
        params![new_val as i32, id],
    )
    .map_err(|e| AppError::DatabaseError(format!("Toggle fav: {}", e)))?;
    Ok(new_val)
}

/// Delete a media item from the album (not from disk).
pub fn delete(conn: &Connection, id: &str) -> AppResult<()> {
    let rows = conn
        .execute("DELETE FROM media_items WHERE id = ?1", params![id])
        .map_err(|e| AppError::DatabaseError(format!("Delete media: {}", e)))?;
    if rows == 0 {
        return Err(AppError::FileNotAccessible(format!(
            "Media not found: {}",
            id
        )));
    }
    Ok(())
}

/// Count items in an album.
pub fn count_by_album(conn: &Connection, album_id: &str) -> AppResult<i64> {
    conn.query_row(
        "SELECT COUNT(*) FROM media_items WHERE album_id = ?1",
        params![album_id],
        |row| row.get(0),
    )
    .map_err(|e| AppError::DatabaseError(format!("Count media: {}", e)))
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

    fn make_item(album_id: &str, path: &str) -> MediaItem {
        MediaItem {
            id: super::super::models::new_id(),
            album_id: album_id.into(),
            file_path: path.into(),
            media_type: "image".into(),
            file_hash: None,
            width: Some(1920),
            height: Some(1080),
            duration: None,
            captured_at: None,
            metadata: "{}".into(),
            favorite: false,
            hidden: false,
            created_at: String::new(),
        }
    }

    #[test]
    fn test_insert_and_list() {
        let c = db();
        // Create an album first
        super::super::album_repo::create(
            &c,
            super::super::album_repo::CreateAlbumInput {
                name: "Test".into(),
                source_type: None,
                source_config: None,
                playback_config: None,
            },
        )
        .unwrap();

        let albums = super::super::album_repo::list(&c).unwrap();
        let album_id = &albums[0].id;

        insert(&c, &make_item(album_id, "/a/1.jpg")).unwrap();
        insert(&c, &make_item(album_id, "/a/2.jpg")).unwrap();

        let items = list_by_album(&c, album_id).unwrap();
        assert_eq!(items.len(), 2);
    }

    #[test]
    fn test_favorite() {
        let c = db();
        super::super::album_repo::create(
            &c,
            super::super::album_repo::CreateAlbumInput {
                name: "Fav".into(),
                source_type: None,
                source_config: None,
                playback_config: None,
            },
        )
        .unwrap();
        let albums = super::super::album_repo::list(&c).unwrap();
        let item = make_item(&albums[0].id, "/a/1.jpg");
        let item_id = item.id.clone();
        insert(&c, &item).unwrap();

        let new_fav = toggle_favorite(&c, &item_id).unwrap();
        assert!(new_fav);

        let favs = list_favorites(&c, &albums[0].id).unwrap();
        assert_eq!(favs.len(), 1);
    }
}
