-- Migration 003: Seed built-in widget definitions (PRD Section 9.4 - 9.14)
-- MVP widgets: clock, date, image, gif, cpu, memory, countdown

-- Time & Date
INSERT INTO widget_definitions (id, name, category, version, source, manifest, default_config) VALUES
('com.retroframe.clock.digital', '数字时钟', 'time_date', '1.0.0', 'builtin',
 '{"description":"24/12小时制数字时钟","default_size":[300,120],"refresh_interval_ms":1000}',
 '{"format":"24h","show_seconds":true,"timezone":"local","font":"monospace"}'),

('com.retroframe.clock.flip', '翻页时钟', 'time_date', '1.0.0', 'builtin',
 '{"description":"复古翻页时钟动画","default_size":[400,160],"refresh_interval_ms":1000}',
 '{"format":"24h","show_seconds":true,"flip_sound":true}'),

('com.retroframe.date.calendar', '日期', 'time_date', '1.0.0', 'builtin',
 '{"description":"当前日期和星期","default_size":[280,80],"refresh_interval_ms":60000}',
 '{"date_format":"YYYY-MM-DD","show_weekday":true,"show_lunar":false}'),

('com.retroframe.countdown', '倒计时', 'time_date', '1.0.0', 'builtin',
 '{"description":"目标日期倒计时","default_size":[300,100],"refresh_interval_ms":1000}',
 '{"target_date":"","label":"Countdown","show_days":true,"show_hours":true}');

-- Album & Media
INSERT INTO widget_definitions (id, name, category, version, source, manifest, default_config) VALUES
('com.retroframe.album.image', '图片相册', 'album_media', '1.0.0', 'builtin',
 '{"description":"本地图片轮播","default_size":[400,300],"refresh_interval_ms":5000}',
 '{"source_dirs":[],"mode":"random","interval_sec":10,"transition":"fade","show_info":false}'),

('com.retroframe.album.gif', 'GIF播放器', 'album_media', '1.0.0', 'builtin',
 '{"description":"GIF/APNG动画播放","default_size":[200,200],"refresh_interval_ms":0}',
 '{"source":"","loop":true,"speed":1.0}');

-- System Monitor
INSERT INTO widget_definitions (id, name, category, version, source, manifest, default_config) VALUES
('com.retroframe.system.cpu', 'CPU使用率', 'system_monitor', '1.0.0', 'builtin',
 '{"description":"CPU使用率监控","default_size":[240,120],"refresh_interval_ms":1000}',
 '{"show_chart":true,"chart_history":60,"color":"#00ff41","alert_threshold":90}'),

('com.retroframe.system.memory', '内存使用率', 'system_monitor', '1.0.0', 'builtin',
 '{"description":"内存使用率监控","default_size":[240,120],"refresh_interval_ms":1000}',
 '{"show_chart":true,"chart_history":60,"color":"#00bfff","show_detail":true}'),

('com.retroframe.system.network', '网络速率', 'system_monitor', '1.0.0', 'builtin',
 '{"description":"网络上传/下载速率","default_size":[260,100],"refresh_interval_ms":1000}',
 '{"show_upload":true,"show_download":true,"unit":"auto"}');

-- Update schema version
UPDATE app_settings SET value = '3', updated_at = datetime('now') WHERE key = 'schemaVersion';
