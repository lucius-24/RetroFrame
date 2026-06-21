-- RetroFrame Initial Schema (PRD Section 12)
-- Migration 001: Create all core tables

-- Scenes: group of widgets, windows, automation rules
CREATE TABLE scenes (
    id TEXT PRIMARY KEY NOT NULL,           -- UUID
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    thumbnail TEXT,                          -- path to preview image
    layout_mode TEXT NOT NULL DEFAULT 'free', -- free, grid, flex
    monitor_id TEXT,                         -- target display
    background_config TEXT NOT NULL DEFAULT '{}',  -- JSON
    automation_config TEXT NOT NULL DEFAULT '{}',  -- JSON
    is_default INTEGER NOT NULL DEFAULT 0,   -- boolean
    enabled INTEGER NOT NULL DEFAULT 1,      -- boolean
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Widget definitions: available widget types (installed or built-in)
CREATE TABLE widget_definitions (
    id TEXT PRIMARY KEY NOT NULL,            -- e.g. "com.retroframe.clock.digital"
    name TEXT NOT NULL,
    category TEXT NOT NULL,                  -- time_date, album_media, weather, etc.
    version TEXT NOT NULL DEFAULT '1.0.0',
    source TEXT NOT NULL DEFAULT 'builtin',  -- builtin, plugin, imported
    manifest TEXT NOT NULL DEFAULT '{}',     -- JSON manifest
    default_config TEXT NOT NULL DEFAULT '{}', -- JSON default config
    installed_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Widget instances: placed widgets in scenes
CREATE TABLE widget_instances (
    id TEXT PRIMARY KEY NOT NULL,            -- UUID
    scene_id TEXT NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
    widget_type TEXT NOT NULL REFERENCES widget_definitions(id),
    plugin_id TEXT,                          -- nullable, for plugin widgets
    name TEXT NOT NULL DEFAULT '',
    x REAL NOT NULL DEFAULT 0,
    y REAL NOT NULL DEFAULT 0,
    width REAL NOT NULL DEFAULT 200,
    height REAL NOT NULL DEFAULT 200,
    z_index INTEGER NOT NULL DEFAULT 0,
    rotation REAL NOT NULL DEFAULT 0,
    style_config TEXT NOT NULL DEFAULT '{}',    -- JSON
    data_config TEXT NOT NULL DEFAULT '{}',     -- JSON
    behavior_config TEXT NOT NULL DEFAULT '{}', -- JSON
    window_config TEXT NOT NULL DEFAULT '{}',   -- JSON
    enabled INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Data sources: external data providers
CREATE TABLE data_sources (
    id TEXT PRIMARY KEY NOT NULL,            -- UUID
    type TEXT NOT NULL,                      -- http, websocket, rss, local, system
    name TEXT NOT NULL,
    config TEXT NOT NULL DEFAULT '{}',       -- JSON config
    credential_ref TEXT,                     -- reference to secure storage
    refresh_interval INTEGER NOT NULL DEFAULT 60, -- seconds
    last_success_at TEXT,
    last_error TEXT,
    enabled INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Albums: photo/video collections
CREATE TABLE albums (
    id TEXT PRIMARY KEY NOT NULL,            -- UUID
    name TEXT NOT NULL,
    source_type TEXT NOT NULL DEFAULT 'local', -- local, url, webdav
    source_config TEXT NOT NULL DEFAULT '{}',  -- JSON: paths, URLs
    playback_config TEXT NOT NULL DEFAULT '{}', -- JSON: mode, interval, effects
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Media items: individual files in albums
CREATE TABLE media_items (
    id TEXT PRIMARY KEY NOT NULL,            -- UUID
    album_id TEXT NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
    file_path TEXT NOT NULL,
    media_type TEXT NOT NULL,                -- image, video, gif
    file_hash TEXT,                          -- for dedup
    width INTEGER,
    height INTEGER,
    duration REAL,                           -- seconds, for video
    captured_at TEXT,                        -- EXIF date
    metadata TEXT NOT NULL DEFAULT '{}',     -- JSON: tags, description, location
    favorite INTEGER NOT NULL DEFAULT 0,
    hidden INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Schedules: automation rules
CREATE TABLE schedules (
    id TEXT PRIMARY KEY NOT NULL,            -- UUID
    name TEXT NOT NULL,
    trigger_type TEXT NOT NULL,              -- time, weekday, event, threshold, webhook
    trigger_config TEXT NOT NULL DEFAULT '{}', -- JSON
    action_type TEXT NOT NULL,               -- switch_scene, show_widget, etc.
    action_config TEXT NOT NULL DEFAULT '{}', -- JSON
    enabled INTEGER NOT NULL DEFAULT 1,
    last_run_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Themes: visual style definitions
CREATE TABLE themes (
    id TEXT PRIMARY KEY NOT NULL,            -- UUID or builtin name
    name TEXT NOT NULL,
    version TEXT NOT NULL DEFAULT '1.0.0',
    source TEXT NOT NULL DEFAULT 'builtin',  -- builtin, imported
    theme_config TEXT NOT NULL DEFAULT '{}', -- JSON: colors, fonts, borders, etc.
    installed_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Plugins: installed extensions
CREATE TABLE plugins (
    id TEXT PRIMARY KEY NOT NULL,            -- e.g. "com.retroframe.example"
    name TEXT NOT NULL,
    version TEXT NOT NULL DEFAULT '1.0.0',
    type TEXT NOT NULL,                      -- widget, datasource, theme, automation
    manifest TEXT NOT NULL DEFAULT '{}',     -- JSON
    permissions TEXT NOT NULL DEFAULT '[]',  -- JSON array
    enabled INTEGER NOT NULL DEFAULT 1,
    installed_at TEXT NOT NULL DEFAULT (datetime('now')),
    last_error TEXT
);

-- App settings: key-value configuration
CREATE TABLE app_settings (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL,                     -- JSON value
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Indexes for common queries
CREATE INDEX idx_widget_instances_scene ON widget_instances(scene_id);
CREATE INDEX idx_widget_instances_type ON widget_instances(widget_type);
CREATE INDEX idx_media_items_album ON media_items(album_id);
CREATE INDEX idx_media_items_favorite ON media_items(favorite) WHERE favorite = 1;
CREATE INDEX idx_schedules_enabled ON schedules(enabled) WHERE enabled = 1;
CREATE INDEX idx_data_sources_type ON data_sources(type);

-- Insert default app settings
INSERT INTO app_settings (key, value) VALUES ('schemaVersion', '1');
INSERT INTO app_settings (key, value) VALUES ('app_version', '"0.1.0"');
INSERT INTO app_settings (key, value) VALUES ('theme', '"retro-70"');
INSERT INTO app_settings (key, value) VALUES ('language', '"zh-CN"');
