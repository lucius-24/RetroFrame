//! Widget protocol — lifecycle, registration, config schema (PRD Section 6.1, 9.3).
//!
//! Defines the contract between the widget runtime and individual widgets.
//! Widgets register via widget_definitions table and follow lifecycle events.

use serde::{Deserialize, Serialize};

/// Widget lifecycle events (PRD Section 6.1).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum WidgetLifecycle {
    /// Widget is being created and initialized.
    Init,
    /// Widget is visible and actively rendering.
    Active,
    /// Widget is paused (window hidden, system suspended).
    Paused,
    /// Widget is being updated with new config or data.
    Update,
    /// Widget is being destroyed and resources released.
    Destroy,
    /// Widget encountered an error.
    Error,
}

/// Widget display mode (PRD Section 7).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum WidgetDisplayMode {
    /// Standard window with title bar.
    Window,
    /// Borderless window with optional shadow.
    Frameless,
    /// Independent transparent widget window.
    Widget,
    /// Embedded below desktop icons (experimental).
    Embedded,
    /// Fullscreen on specified monitor.
    Fullscreen,
}

/// Public properties for a widget instance (PRD Section 9.3).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WidgetProperties {
    // Layout
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub min_width: Option<f64>,
    pub min_height: Option<f64>,
    pub max_width: Option<f64>,
    pub max_height: Option<f64>,
    pub rotation: f64,
    pub z_index: i32,
    pub lock_ratio: bool,

    // Appearance
    pub bg_color: Option<String>,
    pub bg_opacity: f64,
    pub bg_image: Option<String>,
    pub border_radius: f64,
    pub border_width: f64,
    pub border_color: Option<String>,
    pub shadow: bool,
    pub blur: f64,
    pub glow: bool,
    pub noise: bool,
    pub scanlines: bool,
    pub crt_effect: bool,

    // Window behavior
    pub always_on_top: bool,
    pub always_on_bottom: bool,
    pub embedded: bool,
    pub ignore_cursor: bool,
    pub locked: bool,
    pub show_in_taskbar: bool,
    pub resizable: bool,
    pub opacity: f64,

    // Interaction
    pub on_click: Option<String>,
    pub on_double_click: Option<String>,
    pub on_hover: Option<String>,
    pub on_scroll: Option<String>,
    pub shortcut: Option<String>,
    pub auto_pause: bool,
    pub refresh_interval: u32,
}

impl Default for WidgetProperties {
    fn default() -> Self {
        Self {
            x: 0.0,
            y: 0.0,
            width: 200.0,
            height: 200.0,
            min_width: None,
            min_height: None,
            max_width: None,
            max_height: None,
            rotation: 0.0,
            z_index: 0,
            lock_ratio: false,
            bg_color: None,
            bg_opacity: 1.0,
            bg_image: None,
            border_radius: 0.0,
            border_width: 0.0,
            border_color: None,
            shadow: false,
            blur: 0.0,
            glow: false,
            noise: false,
            scanlines: false,
            crt_effect: false,
            always_on_top: false,
            always_on_bottom: false,
            embedded: false,
            ignore_cursor: false,
            locked: false,
            show_in_taskbar: true,
            resizable: true,
            opacity: 1.0,
            on_click: None,
            on_double_click: None,
            on_hover: None,
            on_scroll: None,
            shortcut: None,
            auto_pause: true,
            refresh_interval: 1000,
        }
    }
}

/// Config schema field — describes a single configuration field for a widget type.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConfigField {
    pub key: String,
    pub label: String,
    pub field_type: String, // string, number, boolean, select, color, font, file, directory
    pub default: serde_json::Value,
    pub required: bool,
    pub description: Option<String>,
    pub options: Option<Vec<ConfigOption>>, // for select type
    pub min: Option<f64>,                   // for number type
    pub max: Option<f64>,                   // for number type
}

/// Option for select-type config fields.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConfigOption {
    pub value: String,
    pub label: String,
}

/// Widget manifest — describes a widget type's capabilities.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WidgetManifest {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub version: String,
    pub category: String,
    pub author: Option<String>,
    pub icon: Option<String>,
    pub preview: Option<String>,
    pub min_size: Option<(f64, f64)>,
    pub max_size: Option<(f64, f64)>,
    pub default_size: (f64, f64),
    pub refresh_interval_ms: u32,
    pub supports_resize: bool,
    pub supports_rotate: bool,
    pub config_schema: Vec<ConfigField>,
}
