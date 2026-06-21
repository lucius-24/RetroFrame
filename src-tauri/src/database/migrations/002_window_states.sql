-- Migration 002: Window state persistence (PRD Section 7, 13.3)
-- Stores window positions/sizes so they survive app restarts.

CREATE TABLE window_states (
    window_id TEXT PRIMARY KEY NOT NULL,     -- stable ID: "main", "stage", "widget-<uuid>"
    window_type TEXT NOT NULL,               -- main, stage, widget, preview
    x REAL NOT NULL DEFAULT 0,
    y REAL NOT NULL DEFAULT 0,
    width REAL NOT NULL DEFAULT 800,
    height REAL NOT NULL DEFAULT 600,
    monitor_id TEXT,                         -- which display
    always_on_top INTEGER NOT NULL DEFAULT 0,
    always_on_bottom INTEGER NOT NULL DEFAULT 0,
    skip_taskbar INTEGER NOT NULL DEFAULT 0,
    decorations INTEGER NOT NULL DEFAULT 1,  -- window border
    transparent INTEGER NOT NULL DEFAULT 0,
    fullscreen INTEGER NOT NULL DEFAULT 0,
    maximized INTEGER NOT NULL DEFAULT 0,
    minimized INTEGER NOT NULL DEFAULT 0,
    locked INTEGER NOT NULL DEFAULT 0,       -- position locked
    visible INTEGER NOT NULL DEFAULT 1,
    config TEXT NOT NULL DEFAULT '{}',       -- extra JSON config
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_window_states_type ON window_states(window_type);

-- Update schema version
UPDATE app_settings SET value = '2', updated_at = datetime('now') WHERE key = 'schemaVersion';
