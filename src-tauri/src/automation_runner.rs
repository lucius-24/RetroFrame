//! Automation runner — background task that executes automation rules.
//!
//! Reads rules from app_settings (key: "automation_rules") as JSON.
//! Evaluates time/weekday triggers every 30s.
//! Executes: switch_scene, show_widget, hide_widget, notify, open_url.

use crate::database::settings_repo;
use chrono::{Datelike, Local};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_opener::OpenerExt;

/// 规则（与前端 AutomationPage 的 Rule 接口对齐）
#[derive(Debug, Clone, Serialize, Deserialize)]
struct Rule {
    id: String,
    name: String,
    trigger_type: String,
    trigger_config: String,
    action_type: String,
    action_config: String,
    enabled: bool,
}

/// 启动自动化运行器（后台 tokio task）
pub fn start_runner(app: AppHandle) {
    tracing::info!("Starting automation runner");
    tauri::async_runtime::spawn(async move {
        // 记录已触发的规则（同一分钟内不重复触发）
        let mut fired: std::collections::HashMap<String, String> = std::collections::HashMap::new();

        loop {
            tokio::time::sleep(std::time::Duration::from_secs(30)).await;

            // 从 app_settings 读取规则
            let rules_json = match read_setting(&app, "automation_rules") {
                Ok(Some(v)) => v,
                _ => continue,
            };
            let rules: Vec<Rule> = match serde_json::from_str(&rules_json) {
                Ok(r) => r,
                Err(_) => continue,
            };

            let now = Local::now();
            let current_time = now.format("%H:%M").to_string();
            let current_weekday = now.weekday().num_days_from_monday(); // 0=Monday

            for rule in rules {
                if !rule.enabled {
                    continue;
                }

                let should_fire = match rule.trigger_type.as_str() {
                    "time" => {
                        let cfg: serde_json::Value =
                            serde_json::from_str(&rule.trigger_config).unwrap_or_default();
                        let time = cfg.get("time").and_then(|v| v.as_str()).unwrap_or("");
                        time == current_time
                    }
                    "weekday" => {
                        let cfg: serde_json::Value =
                            serde_json::from_str(&rule.trigger_config).unwrap_or_default();
                        let time = cfg.get("time").and_then(|v| v.as_str()).unwrap_or("");
                        let days_str = cfg.get("days").and_then(|v| v.as_str()).unwrap_or("");
                        let days: HashSet<u8> = days_str
                            .split(',')
                            .filter_map(|s| s.trim().parse::<u8>().ok())
                            .collect();
                        time == current_time && days.contains(&(current_weekday as u8 + 1))
                    }
                    _ => false,
                };

                if !should_fire {
                    continue;
                }

                // 防止同一分钟内重复触发
                let fire_key = format!("{}-{}", rule.id, current_time);
                if fired.get(&rule.id).map(|s| s.as_str()) == Some(&fire_key) {
                    continue;
                }
                fired.insert(rule.id.clone(), fire_key);

                tracing::info!("Automation rule fired: {} ({})", rule.name, rule.id);
                execute_action(&app, &rule);
            }

            // 清理过期的 fired 记录（保留最近 5 分钟）
            fired.retain(|_, v| v.ends_with(&current_time));
        }
    });
}

/// 执行规则动作
fn execute_action(app: &AppHandle, rule: &Rule) {
    let cfg: serde_json::Value = serde_json::from_str(&rule.action_config).unwrap_or_default();

    match rule.action_type.as_str() {
        "switch_scene" => {
            let scene_id = cfg.get("scene_id").and_then(|v| v.as_str()).unwrap_or("");
            if !scene_id.is_empty() {
                // 通过 app_settings 持久化当前场景，前端 sceneStore 会读取
                let _ = write_setting(
                    app,
                    "current_scene",
                    &serde_json::to_string(scene_id).unwrap_or_default(),
                );
                // 通知前端切换场景
                let _ = app.emit("automation-switch-scene", scene_id);
                tracing::info!("Action: switch_scene to {}", scene_id);
            }
        }
        "show_widget" => {
            let widget_id = cfg.get("widget_id").and_then(|v| v.as_str()).unwrap_or("");
            if !widget_id.is_empty() {
                let _ = app.emit("automation-show-widget", widget_id);
                tracing::info!("Action: show_widget {}", widget_id);
            }
        }
        "hide_widget" => {
            let widget_id = cfg.get("widget_id").and_then(|v| v.as_str()).unwrap_or("");
            if !widget_id.is_empty() {
                let _ = app.emit("automation-hide-widget", widget_id);
                tracing::info!("Action: hide_widget {}", widget_id);
            }
        }
        "notify" => {
            let message = cfg
                .get("message")
                .and_then(|v| v.as_str())
                .unwrap_or("自动化通知");
            let _ = app.emit("automation-notify", &rule.name);
            tracing::info!("Action: notify '{}'", message);
            // 前端通知系统会处理显示
        }
        "open_url" => {
            let url = cfg.get("url").and_then(|v| v.as_str()).unwrap_or("");
            match crate::security::validate_http_url(url) {
                Ok(url) => {
                    let _ = app.opener().open_url(url.as_str(), None::<&str>);
                    tracing::info!("Action: open_url {}", url);
                }
                Err(error) if !url.is_empty() => {
                    tracing::warn!("Rejected automation URL: {}", error);
                }
                Err(_) => {}
            }
        }
        _ => {
            tracing::warn!("Unknown action type: {}", rule.action_type);
        }
    }
}

/// 读取 app_settings
fn read_setting(app: &AppHandle, key: &str) -> Result<Option<String>, String> {
    let db = app.state::<crate::database::Database>();
    db.with_conn(|c| settings_repo::get(c, key))
        .map_err(|e| e.to_string())
}

/// 写入 app_settings
fn write_setting(app: &AppHandle, key: &str, value: &str) -> Result<(), String> {
    let db = app.state::<crate::database::Database>();
    db.with_conn(|c| settings_repo::set(c, key, value))
        .map_err(|e| e.to_string())
}
