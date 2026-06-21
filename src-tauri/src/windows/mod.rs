//! Window management module (PRD Section 7, 13.3).
//!
//! Five display modes: normal, frameless, widget, embedded, fullscreen.
//! Each mode has different window properties.

use serde::{Deserialize, Serialize};

/// Window display mode (PRD Section 7).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum WindowMode {
    /// Standard window with title bar.
    Normal,
    /// Hidden title bar, keep shadow, free resize.
    Frameless,
    /// Independent transparent widget window.
    Widget,
    /// Embedded below desktop icons (experimental).
    Embedded,
    /// Fullscreen borderless on specified monitor.
    Fullscreen,
}

/// Configuration for creating a new window.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateWindowConfig {
    /// Stable window ID (e.g., "main", "stage", "widget-<uuid>").
    pub window_id: String,
    /// Display mode.
    pub mode: WindowMode,
    /// Window title.
    pub title: Option<String>,
    /// URL path to load (e.g., "/widget/clock").
    pub url: Option<String>,
    /// Initial X position.
    pub x: Option<f64>,
    /// Initial Y position.
    pub y: Option<f64>,
    /// Window width.
    pub width: Option<f64>,
    /// Window height.
    pub height: Option<f64>,
    /// Minimum width.
    pub min_width: Option<f64>,
    /// Minimum height.
    pub min_height: Option<f64>,
    /// Always on top of other windows.
    pub always_on_top: Option<bool>,
    /// Always below other windows.
    pub always_on_bottom: Option<bool>,
    /// Ignore mouse events (click-through).
    pub ignore_cursor: Option<bool>,
    /// Lock position (prevent dragging).
    pub locked: Option<bool>,
    /// Show in taskbar.
    pub show_in_taskbar: Option<bool>,
    /// Window transparency (0.0 - 1.0).
    pub opacity: Option<f64>,
    /// Background color (hex, for transparency).
    pub background_color: Option<String>,
    /// Target monitor index.
    pub monitor: Option<u32>,
    /// Allow resizing.
    pub resizable: Option<bool>,
    /// Show window decorations (title bar, borders).
    pub decorations: Option<bool>,
    /// Center window on screen.
    pub center: Option<bool>,
    /// Fullscreen mode.
    pub fullscreen: Option<bool>,
}

/// Configuration for updating window properties.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateWindowConfig {
    pub always_on_top: Option<bool>,
    pub always_on_bottom: Option<bool>,
    pub ignore_cursor: Option<bool>,
    pub locked: Option<bool>,
    pub visible: Option<bool>,
    pub opacity: Option<f64>,
    pub fullscreen: Option<bool>,
    pub title: Option<String>,
    pub x: Option<f64>,
    pub y: Option<f64>,
    pub width: Option<f64>,
    pub height: Option<f64>,
}

/// Get default config for a window mode.
pub fn defaults_for_mode(mode: &WindowMode) -> CreateWindowConfig {
    match mode {
        WindowMode::Normal => CreateWindowConfig {
            window_id: String::new(),
            mode: WindowMode::Normal,
            title: Some("RetroFrame".into()),
            url: None,
            x: None,
            y: None,
            width: Some(1200.0),
            height: Some(800.0),
            min_width: Some(600.0),
            min_height: Some(400.0),
            always_on_top: Some(false),
            always_on_bottom: Some(false),
            ignore_cursor: Some(false),
            locked: Some(false),
            show_in_taskbar: Some(true),
            opacity: Some(1.0),
            background_color: None,
            monitor: None,
            resizable: Some(true),
            decorations: Some(true),
            center: Some(true),
            fullscreen: Some(false),
        },
        WindowMode::Frameless => CreateWindowConfig {
            window_id: String::new(),
            mode: WindowMode::Frameless,
            title: Some("RetroFrame".into()),
            url: None,
            x: None,
            y: None,
            width: Some(1200.0),
            height: Some(800.0),
            min_width: Some(400.0),
            min_height: Some(300.0),
            always_on_top: Some(false),
            always_on_bottom: Some(false),
            ignore_cursor: Some(false),
            locked: Some(false),
            show_in_taskbar: Some(true),
            opacity: Some(1.0),
            background_color: None,
            monitor: None,
            resizable: Some(true),
            decorations: Some(false),
            center: Some(true),
            fullscreen: Some(false),
        },
        WindowMode::Widget => CreateWindowConfig {
            window_id: String::new(),
            mode: WindowMode::Widget,
            title: Some("RetroFrame Widget".into()),
            url: None,
            x: Some(100.0),
            y: Some(100.0),
            width: Some(300.0),
            height: Some(200.0),
            min_width: Some(100.0),
            min_height: Some(100.0),
            always_on_top: Some(true),
            always_on_bottom: Some(false),
            ignore_cursor: Some(false),
            locked: Some(false),
            show_in_taskbar: Some(false),
            opacity: Some(1.0),
            background_color: Some("#0a1020".into()),
            monitor: None,
            resizable: Some(true),
            decorations: Some(false),
            center: Some(false),
            fullscreen: Some(false),
        },
        WindowMode::Fullscreen => CreateWindowConfig {
            window_id: String::new(),
            mode: WindowMode::Fullscreen,
            title: Some("RetroFrame".into()),
            url: None,
            x: None,
            y: None,
            width: None,
            height: None,
            min_width: None,
            min_height: None,
            always_on_top: Some(true),
            always_on_bottom: Some(false),
            ignore_cursor: Some(false),
            locked: Some(true),
            show_in_taskbar: Some(false),
            opacity: Some(1.0),
            background_color: Some("#000000".into()),
            monitor: None,
            resizable: Some(false),
            decorations: Some(false),
            center: Some(false),
            fullscreen: Some(true),
        },
        WindowMode::Embedded => {
            // Embedded uses widget defaults as base
            let mut cfg = defaults_for_mode(&WindowMode::Widget);
            cfg.mode = WindowMode::Embedded;
            cfg
        }
    }
}
