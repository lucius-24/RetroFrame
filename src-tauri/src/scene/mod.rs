//! Scene runtime — loads scene with widget instances (PRD Section 6.3, 9.15).

use crate::database::widget_repo::WidgetInstance;
use serde::{Deserialize, Serialize};

/// A scene with all its widget instances, ready for rendering.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SceneWithWidgets {
    pub scene_id: String,
    pub scene_name: String,
    pub description: String,
    pub layout_mode: String,
    pub monitor_id: Option<String>,
    pub background_config: String,
    pub widgets: Vec<WidgetInstance>,
}

/// Scene activation state.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum SceneState {
    Inactive,
    Loading,
    Active,
    Error,
}
