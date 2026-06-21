//! Automation rules engine (PRD Section 9.17).
//!
//! Trigger conditions → Execute actions.
//! Supports: time, weekday, event, threshold, webhook, manual.

use serde::{Deserialize, Serialize};

/// Automation rule.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AutomationRule {
    pub id: String,
    pub name: String,
    pub enabled: bool,
    pub trigger: TriggerConfig,
    pub action: ActionConfig,
}

/// Trigger configuration.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", content = "config")]
pub enum TriggerConfig {
    #[serde(rename = "time")]
    Time {
        time: String,
        weekdays: Option<Vec<u8>>,
    },
    #[serde(rename = "event")]
    Event { event: String },
    #[serde(rename = "threshold")]
    Threshold {
        metric: String,
        op: String,
        value: f64,
    },
    #[serde(rename = "manual")]
    Manual,
}

/// Action configuration.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", content = "config")]
pub enum ActionConfig {
    #[serde(rename = "switch_scene")]
    SwitchScene { scene_id: String },
    #[serde(rename = "show_widget")]
    ShowWidget { widget_id: String },
    #[serde(rename = "hide_widget")]
    HideWidget { widget_id: String },
    #[serde(rename = "send_notification")]
    SendNotification { title: String, body: String },
}

/// Evaluate if a time trigger matches now.
pub fn matches_time_trigger(time: &str, weekdays: &Option<Vec<u8>>) -> bool {
    let now = chrono::Local::now();
    let current_time = now.format("%H:%M").to_string();

    if current_time != time {
        return false;
    }

    if let Some(days) = weekdays {
        let weekday = now.format("%u").to_string().parse::<u8>().unwrap_or(0);
        return days.contains(&weekday);
    }

    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_trigger_serialization() {
        let trigger = TriggerConfig::Time {
            time: "09:00".into(),
            weekdays: Some(vec![1, 2, 3, 4, 5]),
        };
        let json = serde_json::to_string(&trigger).unwrap();
        assert!(json.contains("time"));
        assert!(json.contains("09:00"));
    }

    #[test]
    fn test_action_serialization() {
        let action = ActionConfig::SwitchScene {
            scene_id: "scene-1".into(),
        };
        let json = serde_json::to_string(&action).unwrap();
        assert!(json.contains("switch_scene"));
    }
}
