//! Database migration runner (PRD Section 21.9).
//!
//! All schema changes go through numbered migrations.
//! Migrations run inside transactions.
//! Each migration has an ID, name, and SQL content.

use crate::error::{AppError, AppResult};
use rusqlite::Connection;

/// A single migration definition.
struct Migration {
    id: i32,
    name: &'static str,
    sql: &'static str,
}

/// All migrations in order. Add new migrations at the end.
fn all_migrations() -> Vec<Migration> {
    vec![
        Migration {
            id: 1,
            name: "initial_schema",
            sql: include_str!("migrations/001_initial.sql"),
        },
        Migration {
            id: 2,
            name: "window_states",
            sql: include_str!("migrations/002_window_states.sql"),
        },
        Migration {
            id: 3,
            name: "seed_widgets",
            sql: include_str!("migrations/003_seed_widgets.sql"),
        },
        Migration {
            id: 4,
            name: "weather_codex_widgets",
            sql: include_str!("migrations/004_weather_codex_widgets.sql"),
        },
        Migration {
            id: 5,
            name: "remove_legacy_schedules",
            sql: include_str!("migrations/005_remove_legacy_schedules.sql"),
        },
    ]
}

/// Ensure the migrations tracking table exists.
fn ensure_migration_table(conn: &Connection) -> AppResult<()> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS _migrations (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            applied_at TEXT NOT NULL DEFAULT (datetime('now'))
        );",
    )
    .map_err(|e| AppError::DatabaseError(format!("Failed to create migration table: {}", e)))?;
    Ok(())
}

/// Get the IDs of already-applied migrations.
fn applied_migrations(conn: &Connection) -> AppResult<Vec<i32>> {
    ensure_migration_table(conn)?;

    let mut stmt = conn
        .prepare("SELECT id FROM _migrations ORDER BY id")
        .map_err(|e| AppError::DatabaseError(format!("Failed to query migrations: {}", e)))?;

    let ids = stmt
        .query_map([], |row| row.get::<_, i32>(0))
        .map_err(|e| AppError::DatabaseError(format!("Failed to read migrations: {}", e)))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| AppError::DatabaseError(format!("Failed to collect migrations: {}", e)))?;

    Ok(ids)
}

/// Run all pending migrations inside transactions.
pub fn run_migrations(conn: &Connection) -> AppResult<()> {
    let applied = applied_migrations(conn)?;
    let all = all_migrations();

    let pending: Vec<&Migration> = all.iter().filter(|m| !applied.contains(&m.id)).collect();

    if pending.is_empty() {
        tracing::debug!("No pending migrations");
        return Ok(());
    }

    for migration in &pending {
        tracing::info!(
            id = migration.id,
            name = migration.name,
            "Running migration"
        );

        conn.execute_batch("BEGIN TRANSACTION;")
            .map_err(|e| AppError::DatabaseError(format!("Failed to begin transaction: {}", e)))?;

        // Execute the migration SQL
        let result = conn.execute_batch(migration.sql);

        match result {
            Ok(()) => {
                // Record the migration
                conn.execute(
                    "INSERT INTO _migrations (id, name) VALUES (?1, ?2)",
                    rusqlite::params![migration.id, migration.name],
                )
                .map_err(|e| {
                    AppError::DatabaseError(format!("Failed to record migration: {}", e))
                })?;

                conn.execute_batch("COMMIT;").map_err(|e| {
                    AppError::DatabaseError(format!("Failed to commit migration: {}", e))
                })?;

                tracing::info!(
                    id = migration.id,
                    name = migration.name,
                    "Migration applied"
                );
            }
            Err(e) => {
                conn.execute_batch("ROLLBACK;").map_err(|rollback_err| {
                    AppError::DatabaseError(format!(
                        "Migration {} failed: {}; rollback also failed: {}",
                        migration.id, e, rollback_err
                    ))
                })?;

                return Err(AppError::DatabaseError(format!(
                    "Migration {} ({}) failed: {}",
                    migration.id, migration.name, e
                )));
            }
        }
    }

    tracing::info!(count = pending.len(), "Migrations completed");
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use rusqlite::Connection;

    #[test]
    fn test_migration_table_created() {
        let conn = Connection::open_in_memory().unwrap();
        ensure_migration_table(&conn).unwrap();

        // Verify table exists
        let count: i32 = conn
            .query_row("SELECT COUNT(*) FROM _migrations", [], |row| row.get(0))
            .unwrap();
        assert_eq!(count, 0);
    }

    #[test]
    fn test_initial_migration_applied() {
        let conn = Connection::open_in_memory().unwrap();
        run_migrations(&conn).unwrap();

        // Verify migration was recorded
        let applied = applied_migrations(&conn).unwrap();
        assert_eq!(applied, vec![1, 2, 3, 4, 5]);

        // Verify tables were created
        let tables: Vec<String> = {
            let mut stmt = conn
                .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
                .unwrap();
            stmt.query_map([], |row| row.get(0))
                .unwrap()
                .collect::<Result<Vec<_>, _>>()
                .unwrap()
        };

        assert!(tables.contains(&"scenes".to_string()));
        assert!(tables.contains(&"widget_instances".to_string()));
        assert!(tables.contains(&"widget_definitions".to_string()));
        assert!(tables.contains(&"data_sources".to_string()));
        assert!(tables.contains(&"albums".to_string()));
        assert!(tables.contains(&"media_items".to_string()));
        assert!(!tables.contains(&"schedules".to_string()));
        assert!(tables.contains(&"themes".to_string()));
        assert!(tables.contains(&"plugins".to_string()));
        assert!(tables.contains(&"app_settings".to_string()));
        assert!(tables.contains(&"window_states".to_string()));
    }

    #[test]
    fn test_migrations_are_idempotent() {
        let conn = Connection::open_in_memory().unwrap();
        run_migrations(&conn).unwrap();
        // Run again — should not fail
        run_migrations(&conn).unwrap();

        let applied = applied_migrations(&conn).unwrap();
        assert_eq!(applied.len(), 5);
    }
}
