//! SQLite database module (PRD Section 12, 21.9).
//!
//! - All modifications via migration
//! - No runtime schema changes
//! - Migrations are testable
//! - Use transactions
//! - Batch operations, no per-row commits
//! - Config JSON must have schemaVersion

pub mod album_repo;
pub mod data_source_repo;
pub mod media_repo;
pub mod migration;
pub mod models;
pub mod scene_repo;
pub mod settings_repo;
pub mod widget_def_repo;
pub mod widget_repo;
pub mod window_repo;

use rusqlite::Connection;
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;

use crate::error::{AppError, AppResult};

/// Database manager — holds a single connection wrapped in Mutex for thread safety.
pub struct Database {
    conn: Mutex<Connection>,
    path: PathBuf,
}

impl Database {
    /// Open or create the database at the default application data path.
    pub fn open() -> AppResult<Self> {
        let db_path = Self::default_db_path();
        Self::open_at(&db_path)
    }

    /// Open database at a specific path (useful for testing).
    pub fn open_at(path: &PathBuf) -> AppResult<Self> {
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).map_err(|e| {
                AppError::DatabaseError(format!("Failed to create db directory: {}", e))
            })?;
        }

        let conn = Connection::open(path)
            .map_err(|e| AppError::DatabaseError(format!("Failed to open database: {}", e)))?;

        conn.execute_batch("PRAGMA journal_mode=WAL;")
            .map_err(|e| AppError::DatabaseError(format!("Failed to set WAL mode: {}", e)))?;

        conn.execute_batch("PRAGMA foreign_keys=ON;").map_err(|e| {
            AppError::DatabaseError(format!("Failed to enable foreign keys: {}", e))
        })?;

        let db = Self {
            conn: Mutex::new(conn),
            path: path.clone(),
        };

        db.run_migrations()?;

        tracing::info!(path = %path.display(), "Database opened");
        Ok(db)
    }

    fn default_db_path() -> PathBuf {
        let app_data = std::env::var("APPDATA").unwrap_or_else(|_| ".".to_string());
        PathBuf::from(app_data)
            .join("RetroFrame")
            .join("retroframe.db")
    }

    fn run_migrations(&self) -> AppResult<()> {
        let conn = self
            .conn
            .lock()
            .map_err(|e| AppError::DatabaseError(format!("Lock poisoned: {}", e)))?;
        migration::run_migrations(&conn)
    }

    /// Execute a closure with a locked connection.
    pub fn with_conn<F, R>(&self, f: F) -> AppResult<R>
    where
        F: FnOnce(&Connection) -> AppResult<R>,
    {
        let conn = self
            .conn
            .lock()
            .map_err(|e| AppError::DatabaseError(format!("Lock poisoned: {}", e)))?;
        f(&conn)
    }

    pub fn path(&self) -> &PathBuf {
        &self.path
    }
}
