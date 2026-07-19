//! Authoritative automation model, persistence, commands, and scheduler.
//!
//! Rules are stored as one typed JSON document in `app_settings`. Legacy
//! frontend rules are migrated on first read. The scheduler records the exact
//! scheduled occurrence it handled, so restarts and short sleep periods can be
//! recovered without duplicate executions.

use crate::database::{settings_repo, Database};
use crate::error::{AppError, AppResult};
use chrono::{DateTime, Datelike, Duration, Local, NaiveDate, NaiveTime, TimeZone, Utc};
use serde::{Deserialize, Serialize};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Mutex,
};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_opener::OpenerExt;

const RULES_KEY: &str = "automation_rules";
const CHECK_INTERVAL_SECONDS: u64 = 15;
const CATCH_UP_HOURS: i64 = 12;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AutomationRule {
    pub id: String,
    pub name: String,
    pub trigger: TriggerConfig,
    pub action: ActionConfig,
    pub enabled: bool,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub last_run_at: Option<String>,
    #[serde(default)]
    pub last_scheduled_for: Option<String>,
    #[serde(default)]
    pub last_status: Option<RunStatus>,
    #[serde(default)]
    pub last_message: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum TriggerConfig {
    Schedule {
        time: String,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        weekdays: Option<Vec<u8>>,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum ActionConfig {
    SwitchScene {
        #[serde(rename = "sceneId")]
        scene_id: String,
    },
    Notification {
        message: String,
    },
    OpenUrl {
        url: String,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum RunStatus {
    Success,
    Failed,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AutomationRuleInput {
    pub id: Option<String>,
    pub name: String,
    pub trigger: TriggerConfig,
    pub action: ActionConfig,
    pub enabled: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AutomationRuleView {
    #[serde(flatten)]
    pub rule: AutomationRule,
    pub next_run_at: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RuleExecution {
    pub rule_id: String,
    pub status: RunStatus,
    pub message: String,
    pub executed_at: String,
    pub scheduled_for: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct NotificationPayload {
    title: String,
    message: String,
}

pub struct AutomationRuntimeState {
    running: AtomicBool,
    last_check_at: Mutex<Option<String>>,
}

impl Default for AutomationRuntimeState {
    fn default() -> Self {
        Self {
            running: AtomicBool::new(false),
            last_check_at: Mutex::new(None),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AutomationRuntimeStatus {
    running: bool,
    last_check_at: Option<String>,
    check_interval_seconds: u64,
    catch_up_hours: i64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LegacyRule {
    id: String,
    name: String,
    trigger_type: String,
    trigger_config: String,
    action_type: String,
    action_config: String,
    enabled: bool,
}

fn now_string() -> String {
    Utc::now().to_rfc3339()
}

fn parse_timestamp(value: &str) -> Option<DateTime<Utc>> {
    DateTime::parse_from_rfc3339(value)
        .ok()
        .map(|timestamp| timestamp.with_timezone(&Utc))
}

fn parse_time(value: &str) -> Result<NaiveTime, String> {
    NaiveTime::parse_from_str(value, "%H:%M").map_err(|_| "触发时间必须使用 HH:MM 格式".to_string())
}

fn validate_trigger(trigger: &TriggerConfig) -> Result<(), String> {
    match trigger {
        TriggerConfig::Schedule { time, weekdays } => {
            parse_time(time)?;
            if let Some(days) = weekdays {
                if days.is_empty() || days.iter().any(|day| !(1..=7).contains(day)) {
                    return Err("星期必须在周一至周日之间".into());
                }
            }
            Ok(())
        }
    }
}

fn validate_action(action: &ActionConfig) -> Result<(), String> {
    match action {
        ActionConfig::SwitchScene { scene_id } if scene_id.trim().is_empty() => {
            Err("请选择目标场景".into())
        }
        ActionConfig::Notification { message } if message.trim().is_empty() => {
            Err("通知内容不能为空".into())
        }
        ActionConfig::OpenUrl { url } => crate::security::validate_http_url(url)
            .map(|_| ())
            .map_err(|error| error.to_string()),
        _ => Ok(()),
    }
}

fn validate_input(input: &AutomationRuleInput) -> Result<(), String> {
    if input.name.trim().is_empty() {
        return Err("规则名称不能为空".into());
    }
    validate_trigger(&input.trigger)?;
    validate_action(&input.action)
}

fn scene_exists(app: &AppHandle, scene_id: &str) -> Result<bool, String> {
    const BUILT_IN_SCENES: &[&str] = &[
        "default",
        "stock-ticker",
        "space-capsule",
        "crt-monitor",
        "pixel-weather",
    ];
    if BUILT_IN_SCENES.contains(&scene_id) {
        return Ok(true);
    }
    let db = app.state::<Database>();
    let raw = db
        .with_conn(|connection| settings_repo::get(connection, "custom_scenes"))
        .map_err(|error| error.to_string())?
        .unwrap_or_else(|| "[]".into());
    let scenes: Vec<serde_json::Value> = serde_json::from_str(&raw).unwrap_or_default();
    Ok(scenes
        .iter()
        .any(|scene| scene.get("id").and_then(|value| value.as_str()) == Some(scene_id)))
}

fn validate_action_for_app(app: &AppHandle, action: &ActionConfig) -> Result<(), String> {
    validate_action(action)?;
    if let ActionConfig::SwitchScene { scene_id } = action {
        if !scene_exists(app, scene_id)? {
            return Err("目标场景不存在或已被删除".into());
        }
    }
    Ok(())
}

fn load_rules(connection: &rusqlite::Connection) -> AppResult<(Vec<AutomationRule>, bool)> {
    let raw = settings_repo::get(connection, RULES_KEY)?.unwrap_or_else(|| "[]".into());
    decode_rules(&raw).map_err(AppError::InvalidConfig)
}

fn store_rules(connection: &rusqlite::Connection, rules: &[AutomationRule]) -> AppResult<()> {
    let value = serde_json::to_string(rules)?;
    settings_repo::set(connection, RULES_KEY, &value)
}

fn convert_legacy_rule(rule: LegacyRule) -> Option<AutomationRule> {
    let trigger_value: serde_json::Value = serde_json::from_str(&rule.trigger_config).ok()?;
    let action_value: serde_json::Value = serde_json::from_str(&rule.action_config).ok()?;
    let time = trigger_value.get("time")?.as_str()?.to_string();
    let trigger = match rule.trigger_type.as_str() {
        "time" => TriggerConfig::Schedule {
            time,
            weekdays: None,
        },
        "weekday" => {
            let weekdays = trigger_value
                .get("days")
                .and_then(|value| value.as_str())
                .unwrap_or("")
                .split(',')
                .filter_map(|day| day.trim().parse::<u8>().ok())
                .collect::<Vec<_>>();
            TriggerConfig::Schedule {
                time,
                weekdays: Some(weekdays),
            }
        }
        _ => return None,
    };
    let action = match rule.action_type.as_str() {
        "switch_scene" => ActionConfig::SwitchScene {
            scene_id: action_value.get("scene_id")?.as_str()?.to_string(),
        },
        "notify" => ActionConfig::Notification {
            message: action_value.get("message")?.as_str()?.to_string(),
        },
        "open_url" => ActionConfig::OpenUrl {
            url: action_value.get("url")?.as_str()?.to_string(),
        },
        _ => return None,
    };
    if validate_trigger(&trigger).is_err() || validate_action(&action).is_err() {
        return None;
    }
    let timestamp = now_string();
    Some(AutomationRule {
        id: rule.id,
        name: rule.name,
        trigger,
        action,
        enabled: rule.enabled,
        created_at: timestamp.clone(),
        updated_at: timestamp,
        last_run_at: None,
        last_scheduled_for: None,
        last_status: None,
        last_message: Some("已从旧版规则迁移".into()),
    })
}

fn decode_rules(raw: &str) -> Result<(Vec<AutomationRule>, bool), String> {
    if raw.trim().is_empty() {
        return Ok((Vec::new(), false));
    }
    if let Ok(rules) = serde_json::from_str::<Vec<AutomationRule>>(raw) {
        return Ok((rules, false));
    }
    let legacy = serde_json::from_str::<Vec<LegacyRule>>(raw)
        .map_err(|error| format!("自动化规则数据无法解析: {error}"))?;
    let legacy_count = legacy.len();
    let migrated = legacy
        .into_iter()
        .filter_map(convert_legacy_rule)
        .collect::<Vec<_>>();
    tracing::info!(
        legacy_count,
        migrated_count = migrated.len(),
        "Migrated legacy automation rules"
    );
    Ok((migrated, true))
}

fn read_rules(app: &AppHandle) -> Result<Vec<AutomationRule>, String> {
    let db = app.state::<Database>();
    db.with_conn(|connection| {
        let (rules, migrated) = load_rules(connection)?;
        if migrated {
            store_rules(connection, &rules)?;
        }
        Ok(rules)
    })
    .map_err(|error| error.to_string())
}

/// Mutate and persist the rules document while holding the database mutex for
/// the complete read-modify-write cycle. This prevents the scheduler from
/// overwriting a concurrent save, delete, or enable operation with a stale
/// snapshot.
fn update_rules<T>(
    app: &AppHandle,
    update: impl FnOnce(&mut Vec<AutomationRule>) -> Result<T, String>,
) -> Result<T, String> {
    let db = app.state::<Database>();
    db.with_conn(|connection| {
        let (mut rules, _) = load_rules(connection)?;
        let result = update(&mut rules).map_err(AppError::InvalidConfig)?;
        store_rules(connection, &rules)?;
        Ok(result)
    })
    .map_err(|error| error.to_string())
}

fn is_allowed_weekday(date: NaiveDate, weekdays: &Option<Vec<u8>>) -> bool {
    weekdays
        .as_ref()
        .map(|days| days.contains(&(date.weekday().number_from_monday() as u8)))
        .unwrap_or(true)
}

fn local_datetime(date: NaiveDate, time: NaiveTime) -> Option<DateTime<Local>> {
    let naive = date.and_time(time);
    Local
        .from_local_datetime(&naive)
        .single()
        .or_else(|| Local.from_local_datetime(&naive).earliest())
}

fn next_occurrence(trigger: &TriggerConfig, after: DateTime<Local>) -> Option<DateTime<Local>> {
    let TriggerConfig::Schedule { time, weekdays } = trigger;
    let time = parse_time(time).ok()?;
    for offset in 0..=7 {
        let date = after.date_naive() + Duration::days(offset);
        if !is_allowed_weekday(date, weekdays) {
            continue;
        }
        let candidate = local_datetime(date, time)?;
        if candidate > after {
            return Some(candidate);
        }
    }
    None
}

fn latest_occurrence(trigger: &TriggerConfig, now: DateTime<Local>) -> Option<DateTime<Local>> {
    let TriggerConfig::Schedule { time, weekdays } = trigger;
    let time = parse_time(time).ok()?;
    for offset in 0..=7 {
        let date = now.date_naive() - Duration::days(offset);
        if !is_allowed_weekday(date, weekdays) {
            continue;
        }
        let candidate = local_datetime(date, time)?;
        if candidate <= now {
            return Some(candidate);
        }
    }
    None
}

fn scheduled_due(rule: &AutomationRule, now: DateTime<Local>) -> Option<DateTime<Local>> {
    if !rule.enabled {
        return None;
    }
    let occurrence = latest_occurrence(&rule.trigger, now)?;
    if now.signed_duration_since(occurrence) > Duration::hours(CATCH_UP_HOURS) {
        return None;
    }
    let created_at = parse_timestamp(&rule.created_at)?;
    if occurrence.with_timezone(&Utc) < created_at {
        return None;
    }
    if rule
        .last_scheduled_for
        .as_deref()
        .and_then(parse_timestamp)
        .is_some_and(|last| last >= occurrence.with_timezone(&Utc))
    {
        return None;
    }
    Some(occurrence)
}

fn view(rule: AutomationRule) -> AutomationRuleView {
    let next_run_at = rule
        .enabled
        .then(|| next_occurrence(&rule.trigger, Local::now()))
        .flatten()
        .map(|time| time.to_rfc3339());
    AutomationRuleView { rule, next_run_at }
}

fn execute_action(app: &AppHandle, rule: &AutomationRule) -> Result<String, String> {
    match &rule.action {
        ActionConfig::SwitchScene { scene_id } => {
            if !scene_exists(app, scene_id)? {
                return Err("目标场景不存在或已被删除".into());
            }
            let value = serde_json::to_string(scene_id).map_err(|error| error.to_string())?;
            let db = app.state::<Database>();
            db.with_conn(|connection| settings_repo::set(connection, "current_scene", &value))
                .map_err(|error| error.to_string())?;
            app.emit("automation-switch-scene", scene_id)
                .map_err(|error| error.to_string())?;
            Ok(format!("已切换到场景 {scene_id}"))
        }
        ActionConfig::Notification { message } => {
            app.notification()
                .builder()
                .title(&rule.name)
                .body(message)
                .show()
                .map_err(|error| error.to_string())?;
            let _ = app.emit(
                "automation-notify",
                NotificationPayload {
                    title: rule.name.clone(),
                    message: message.clone(),
                },
            );
            Ok("系统通知已发送".into())
        }
        ActionConfig::OpenUrl { url } => {
            let validated =
                crate::security::validate_http_url(url).map_err(|error| error.to_string())?;
            app.opener()
                .open_url(validated.as_str(), None::<&str>)
                .map_err(|error| error.to_string())?;
            Ok(format!("已打开 {validated}"))
        }
    }
}

fn record_execution(
    app: &AppHandle,
    rule_id: &str,
    execution: &RuleExecution,
) -> Result<(), String> {
    update_rules(app, |rules| {
        if let Some(rule) = rules.iter_mut().find(|rule| rule.id == rule_id) {
            rule.last_run_at = Some(execution.executed_at.clone());
            if execution.scheduled_for.is_some() {
                rule.last_scheduled_for = execution.scheduled_for.clone();
            }
            rule.last_status = Some(execution.status.clone());
            rule.last_message = Some(execution.message.clone());
            rule.updated_at = execution.executed_at.clone();
        }
        Ok(())
    })?;
    let _ = app.emit("automation-rules-changed", ());
    Ok(())
}

fn execute_rule(
    app: &AppHandle,
    rule: &AutomationRule,
    scheduled_for: Option<DateTime<Local>>,
) -> RuleExecution {
    let executed_at = now_string();
    let result = execute_action(app, rule);
    let execution = match result {
        Ok(message) => RuleExecution {
            rule_id: rule.id.clone(),
            status: RunStatus::Success,
            message,
            executed_at,
            scheduled_for: scheduled_for.map(|time| time.with_timezone(&Utc).to_rfc3339()),
        },
        Err(message) => RuleExecution {
            rule_id: rule.id.clone(),
            status: RunStatus::Failed,
            message,
            executed_at,
            scheduled_for: scheduled_for.map(|time| time.with_timezone(&Utc).to_rfc3339()),
        },
    };
    if let Err(error) = record_execution(app, &rule.id, &execution) {
        tracing::error!(rule_id = %rule.id, %error, "Failed to persist automation execution");
    }
    execution
}

fn evaluate_due_rules(app: &AppHandle) {
    if let Ok(mut last_check_at) = app.state::<AutomationRuntimeState>().last_check_at.lock() {
        *last_check_at = Some(now_string());
    }
    let rules = match read_rules(app) {
        Ok(rules) => rules,
        Err(error) => {
            tracing::error!(%error, "Failed to load automation rules");
            return;
        }
    };
    let now = Local::now();
    for rule in rules {
        let Some(scheduled_for) = scheduled_due(&rule, now) else {
            continue;
        };
        let execution = execute_rule(app, &rule, Some(scheduled_for));
        tracing::info!(
            rule_id = %rule.id,
            status = ?execution.status,
            message = %execution.message,
            "Automation rule executed"
        );
    }
}

pub fn start_runner(app: AppHandle) {
    tracing::info!(
        interval_seconds = CHECK_INTERVAL_SECONDS,
        catch_up_hours = CATCH_UP_HOURS,
        "Starting automation runner"
    );
    app.state::<AutomationRuntimeState>()
        .running
        .store(true, Ordering::Release);
    tauri::async_runtime::spawn(async move {
        loop {
            evaluate_due_rules(&app);
            tokio::time::sleep(std::time::Duration::from_secs(CHECK_INTERVAL_SECONDS)).await;
        }
    });
}

#[tauri::command]
pub fn list_automation_rules(app: AppHandle) -> Result<Vec<AutomationRuleView>, String> {
    read_rules(&app).map(|rules| rules.into_iter().map(view).collect())
}

#[tauri::command]
pub fn save_automation_rule(
    app: AppHandle,
    input: AutomationRuleInput,
) -> Result<AutomationRuleView, String> {
    validate_input(&input)?;
    validate_action_for_app(&app, &input.action)?;
    let timestamp = now_string();
    let rule = update_rules(&app, move |rules| {
        let rule = if let Some(id) = input.id.as_deref() {
            let existing = rules
                .iter_mut()
                .find(|rule| rule.id == id)
                .ok_or_else(|| "规则不存在或已被删除".to_string())?;
            let schedule_changed =
                existing.trigger != input.trigger || existing.action != input.action;
            existing.name = input.name.trim().to_string();
            existing.trigger = input.trigger;
            existing.action = input.action;
            existing.enabled = input.enabled;
            if schedule_changed {
                // Editing a rule after today's scheduled time must not backfill an
                // occurrence that belonged to the previous configuration.
                existing.last_scheduled_for = Some(timestamp.clone());
            }
            existing.updated_at = timestamp;
            existing.clone()
        } else {
            let rule = AutomationRule {
                id: uuid::Uuid::new_v4().to_string(),
                name: input.name.trim().to_string(),
                trigger: input.trigger,
                action: input.action,
                enabled: input.enabled,
                created_at: timestamp.clone(),
                updated_at: timestamp,
                last_run_at: None,
                last_scheduled_for: None,
                last_status: None,
                last_message: None,
            };
            rules.push(rule.clone());
            rule
        };
        Ok(rule)
    })?;
    let _ = app.emit("automation-rules-changed", ());
    Ok(view(rule))
}

#[tauri::command]
pub fn delete_automation_rule(app: AppHandle, id: String) -> Result<(), String> {
    update_rules(&app, move |rules| {
        let previous_len = rules.len();
        rules.retain(|rule| rule.id != id);
        if rules.len() == previous_len {
            return Err("规则不存在或已被删除".into());
        }
        Ok(())
    })?;
    let _ = app.emit("automation-rules-changed", ());
    Ok(())
}

#[tauri::command]
pub fn set_automation_rule_enabled(
    app: AppHandle,
    id: String,
    enabled: bool,
) -> Result<AutomationRuleView, String> {
    let updated = update_rules(&app, move |rules| {
        let rule = rules
            .iter_mut()
            .find(|rule| rule.id == id)
            .ok_or_else(|| "规则不存在或已被删除".to_string())?;
        let timestamp = now_string();
        if enabled && !rule.enabled {
            // Enabling starts from now. Users can use "Run now" when they want an
            // immediate execution instead of an implicit catch-up.
            rule.last_scheduled_for = Some(timestamp.clone());
        }
        rule.enabled = enabled;
        rule.updated_at = timestamp;
        Ok(rule.clone())
    })?;
    let _ = app.emit("automation-rules-changed", ());
    Ok(view(updated))
}

#[tauri::command]
pub fn run_automation_rule(app: AppHandle, id: String) -> Result<RuleExecution, String> {
    let rule = read_rules(&app)?
        .into_iter()
        .find(|rule| rule.id == id)
        .ok_or_else(|| "规则不存在或已被删除".to_string())?;
    Ok(execute_rule(&app, &rule, None))
}

#[tauri::command]
pub fn get_automation_runtime_status(
    state: State<'_, AutomationRuntimeState>,
) -> AutomationRuntimeStatus {
    AutomationRuntimeStatus {
        running: state.running.load(Ordering::Acquire),
        last_check_at: state
            .last_check_at
            .lock()
            .ok()
            .and_then(|last_check| last_check.clone()),
        check_interval_seconds: CHECK_INTERVAL_SECONDS,
        catch_up_hours: CATCH_UP_HOURS,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn migrates_frontend_camel_case_rules_into_the_authoritative_model() {
        let raw = r#"[{
          "id":"legacy-1","name":"工作日提醒","triggerType":"weekday",
          "triggerConfig":"{\"time\":\"18:00\",\"days\":\"1,2,3,4,5\"}",
          "actionType":"notify","actionConfig":"{\"message\":\"下班了\"}","enabled":true
        }]"#;
        let (rules, migrated) = decode_rules(raw).unwrap();
        assert!(migrated);
        assert_eq!(rules.len(), 1);
        assert_eq!(
            rules[0].trigger,
            TriggerConfig::Schedule {
                time: "18:00".into(),
                weekdays: Some(vec![1, 2, 3, 4, 5])
            }
        );
        assert_eq!(
            rules[0].action,
            ActionConfig::Notification {
                message: "下班了".into()
            }
        );
        let encoded = serde_json::to_string(&rules).unwrap();
        assert!(encoded.contains("createdAt"));
        assert!(!encoded.contains("triggerConfig"));
    }

    #[test]
    fn accepts_the_exact_typed_contract_sent_by_the_rules_page() {
        let raw = r#"{
          "id":null,
          "name":"每日切换场景",
          "trigger":{"type":"schedule","time":"09:00","weekdays":[1,2,3,4,5]},
          "action":{"type":"switch_scene","sceneId":"default"},
          "enabled":true
        }"#;
        let input: AutomationRuleInput = serde_json::from_str(raw).unwrap();
        validate_input(&input).unwrap();
        assert_eq!(
            input.action,
            ActionConfig::SwitchScene {
                scene_id: "default".into()
            }
        );
        assert_eq!(
            input.trigger,
            TriggerConfig::Schedule {
                time: "09:00".into(),
                weekdays: Some(vec![1, 2, 3, 4, 5])
            }
        );
    }

    #[test]
    fn drops_legacy_rules_that_never_had_an_execution_path() {
        let raw = r#"[{
          "id":"legacy-2","name":"开机组件","triggerType":"startup",
          "triggerConfig":"{}","actionType":"show_widget",
          "actionConfig":"{\"widget_id\":\"clock\"}","enabled":true
        }]"#;
        let (rules, migrated) = decode_rules(raw).unwrap();
        assert!(migrated);
        assert!(rules.is_empty());
    }

    #[test]
    fn catches_up_one_missed_occurrence_but_never_duplicates_it() {
        let now = Local::now();
        let scheduled = now - Duration::hours(1);
        let rule = AutomationRule {
            id: "rule-1".into(),
            name: "test".into(),
            trigger: TriggerConfig::Schedule {
                time: scheduled.format("%H:%M").to_string(),
                weekdays: None,
            },
            action: ActionConfig::Notification {
                message: "test".into(),
            },
            enabled: true,
            created_at: (now - Duration::hours(2)).with_timezone(&Utc).to_rfc3339(),
            updated_at: now.with_timezone(&Utc).to_rfc3339(),
            last_run_at: None,
            last_scheduled_for: None,
            last_status: None,
            last_message: None,
        };
        let due = scheduled_due(&rule, now).expect("missed run should be recovered");
        let mut completed = rule;
        completed.last_scheduled_for = Some(due.with_timezone(&Utc).to_rfc3339());
        assert!(scheduled_due(&completed, now).is_none());
    }

    #[test]
    fn does_not_replay_stale_or_pre_creation_occurrences() {
        let now = Local::now();
        let stale = now - Duration::hours(CATCH_UP_HOURS + 1);
        let base = AutomationRule {
            id: "rule-2".into(),
            name: "test".into(),
            trigger: TriggerConfig::Schedule {
                time: stale.format("%H:%M").to_string(),
                weekdays: None,
            },
            action: ActionConfig::Notification {
                message: "test".into(),
            },
            enabled: true,
            created_at: (now - Duration::days(2)).with_timezone(&Utc).to_rfc3339(),
            updated_at: now.with_timezone(&Utc).to_rfc3339(),
            last_run_at: None,
            last_scheduled_for: None,
            last_status: None,
            last_message: None,
        };
        assert!(scheduled_due(&base, now).is_none());

        let recent = now - Duration::hours(1);
        let mut created_after = base;
        created_after.trigger = TriggerConfig::Schedule {
            time: recent.format("%H:%M").to_string(),
            weekdays: None,
        };
        created_after.created_at = now.with_timezone(&Utc).to_rfc3339();
        assert!(scheduled_due(&created_after, now).is_none());
    }

    #[test]
    fn rejects_invalid_time_weekday_and_action_values() {
        assert!(validate_trigger(&TriggerConfig::Schedule {
            time: "25:99".into(),
            weekdays: None,
        })
        .is_err());
        assert!(validate_trigger(&TriggerConfig::Schedule {
            time: "09:00".into(),
            weekdays: Some(vec![0, 8]),
        })
        .is_err());
        assert!(validate_action(&ActionConfig::Notification { message: "".into() }).is_err());
        assert!(validate_action(&ActionConfig::OpenUrl {
            url: "file:///secret".into()
        })
        .is_err());
    }
}
