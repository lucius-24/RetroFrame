-- Automation rules are owned by the typed automation service and persisted in
-- app_settings under `automation_rules`. The original schedules table never
-- had a repository or runtime consumer and represented a misleading second
-- source of truth.
DROP TABLE IF EXISTS schedules;

UPDATE app_settings
SET value = '5', updated_at = datetime('now')
WHERE key = 'schemaVersion';
