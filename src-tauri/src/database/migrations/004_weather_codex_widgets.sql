-- Register the hourly weather and Codex usage widgets for standalone windows
-- and editor/library consumers backed by widget_definitions.
INSERT OR IGNORE INTO widget_definitions
    (id, name, category, version, source, manifest, default_config)
VALUES
    ('com.retroframe.weather.hourly', '分时天气', 'weather_life', '1.0.0', 'builtin',
     '{"description":"未来24小时逐时天气轨道","default_size":[640,240],"refresh_interval_ms":600000}',
     '{}'),
    ('com.retroframe.codex.usage', 'Codex 用量', 'developer_tools', '1.0.0', 'builtin',
     '{"description":"Codex额度窗口与重置卡状态","default_size":[380,240],"refresh_interval_ms":60000}',
     '{}');

UPDATE app_settings
SET value = '4', updated_at = datetime('now')
WHERE key = 'schemaVersion';
