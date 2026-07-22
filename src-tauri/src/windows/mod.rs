//! Window management module (PRD Section 7, 13.3).
//!
//! Five display modes: normal, frameless, widget, embedded, fullscreen.
//! Each mode has different window properties.

use serde::{Deserialize, Serialize};

/// Moves a standalone widget between the regular window stack and the Windows
/// desktop host. Desktop-hosted widgets stay above desktop icons, below normal
/// applications, and are not minimized by the shell's "Show desktop" action.
#[tauri::command]
pub fn set_widget_desktop_layer(
    app: tauri::AppHandle,
    window_label: String,
    enabled: bool,
) -> Result<(), String> {
    use tauri::Manager;

    if !window_label.starts_with("widget-") {
        return Err("Desktop layer is restricted to standalone widget windows".into());
    }
    let window = app
        .get_webview_window(&window_label)
        .ok_or_else(|| format!("Widget window not found: {window_label}"))?;
    set_window_desktop_layer(&window, enabled)
}

/// Reapplies native compositor attributes that Windows can drop after display,
/// DPI, Explorer, or session transitions.
#[tauri::command]
pub fn refresh_widget_native_surface(
    app: tauri::AppHandle,
    window_label: String,
) -> Result<(), String> {
    use tauri::Manager;

    if !window_label.starts_with("widget-") {
        return Err("Native widget surface is restricted to standalone widget windows".into());
    }
    let window = app
        .get_webview_window(&window_label)
        .ok_or_else(|| format!("Widget window not found: {window_label}"))?;
    configure_widget_native_surface(&window)
}

#[cfg(not(windows))]
pub fn configure_widget_native_surface(_window: &tauri::WebviewWindow) -> Result<(), String> {
    Ok(())
}

#[cfg(windows)]
pub fn configure_widget_native_surface(window: &tauri::WebviewWindow) -> Result<(), String> {
    use std::ffi::c_void;
    use std::mem::size_of;
    use windows::Win32::Graphics::Dwm::{
        DwmSetWindowAttribute, DWMWA_BORDER_COLOR, DWMWA_COLOR_NONE,
        DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_DONOTROUND,
    };

    let hwnd = window
        .hwnd()
        .map_err(|error| format!("Get widget HWND failed: {error}"))?;
    unsafe {
        // These attributes are available from Windows 11. Older Windows builds
        // return an unsupported-attribute error, in which case the CSS soft
        // mask remains the complete fallback.
        // The WebView owns the one visible rounded silhouette. Asking DWM to
        // round top-level windows as well creates a second transparent arc in
        // normal/topmost layers, while desktop-hosted child windows do not get
        // that arc. Disable it so all three layers render identically.
        let preference = DWMWCP_DONOTROUND;
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_WINDOW_CORNER_PREFERENCE,
            &preference as *const _ as *const c_void,
            size_of_val(&preference) as u32,
        );
        let border_color = DWMWA_COLOR_NONE;
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_BORDER_COLOR,
            &border_color as *const _ as *const c_void,
            size_of::<u32>() as u32,
        );
    }
    Ok(())
}

#[cfg(not(windows))]
pub fn set_window_desktop_layer(
    _window: &tauri::WebviewWindow,
    enabled: bool,
) -> Result<(), String> {
    if enabled {
        Err("Desktop layer is currently available on Windows only".into())
    } else {
        Ok(())
    }
}

#[cfg(windows)]
pub fn set_window_desktop_layer(
    window: &tauri::WebviewWindow,
    enabled: bool,
) -> Result<(), String> {
    use windows::Win32::Foundation::{POINT, RECT};
    use windows::Win32::Graphics::Gdi::ScreenToClient;
    use windows::Win32::UI::WindowsAndMessaging::{
        GetParent, GetWindowLongPtrW, GetWindowRect, SetParent, SetWindowLongPtrW, SetWindowPos,
        GWL_STYLE, HWND_NOTOPMOST, HWND_TOP, SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_SHOWWINDOW,
        WS_CHILD, WS_POPUP,
    };

    configure_widget_native_surface(window)?;
    let hwnd = window
        .hwnd()
        .map_err(|error| format!("Get widget HWND failed: {error}"))?;
    let mut rect = RECT::default();
    unsafe { GetWindowRect(hwnd, &mut rect) }
        .map_err(|error| format!("Read widget bounds failed: {error}"))?;
    let width = rect.right - rect.left;
    let height = rect.bottom - rect.top;

    unsafe {
        let style = GetWindowLongPtrW(hwnd, GWL_STYLE) as u32;

        if enabled {
            let host = find_desktop_host()?;
            let mut origin = POINT {
                x: rect.left,
                y: rect.top,
            };
            if !ScreenToClient(host, &mut origin).as_bool() {
                return Err("Convert widget position to desktop coordinates failed".into());
            }

            SetWindowLongPtrW(
                hwnd,
                GWL_STYLE,
                ((style & !WS_POPUP.0) | WS_CHILD.0) as isize,
            );
            // SetParent returns the previous parent; a null previous parent is
            // valid for a top-level window, so verify the resulting parent.
            let _ = SetParent(hwnd, Some(host));
            if GetParent(hwnd).ok() != Some(host) {
                return Err("Attach widget to the Windows desktop host failed".into());
            }
            SetWindowPos(
                hwnd,
                Some(HWND_TOP),
                origin.x,
                origin.y,
                width,
                height,
                SWP_NOACTIVATE | SWP_FRAMECHANGED | SWP_SHOWWINDOW,
            )
            .map_err(|error| format!("Position desktop widget failed: {error}"))?;
        } else {
            SetWindowLongPtrW(
                hwnd,
                GWL_STYLE,
                ((style & !WS_CHILD.0) | WS_POPUP.0) as isize,
            );
            let _ = SetParent(hwnd, None);
            if GetParent(hwnd).is_ok() {
                return Err("Detach widget from the Windows desktop host failed".into());
            }
            SetWindowPos(
                hwnd,
                Some(HWND_NOTOPMOST),
                rect.left,
                rect.top,
                width,
                height,
                SWP_NOACTIVATE | SWP_FRAMECHANGED | SWP_SHOWWINDOW,
            )
            .map_err(|error| format!("Restore widget window position failed: {error}"))?;
        }
    }

    configure_widget_native_surface(window)?;
    Ok(())
}

#[cfg(windows)]
fn find_desktop_host() -> Result<windows::Win32::Foundation::HWND, String> {
    use windows::core::{w, PCWSTR};
    use windows::Win32::Foundation::{HWND, LPARAM, WPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{
        FindWindowExW, FindWindowW, SendMessageTimeoutW, SMTO_NORMAL,
    };

    unsafe {
        let progman = FindWindowW(w!("Progman"), PCWSTR::null())
            .map_err(|error| format!("Find Windows desktop manager failed: {error}"))?;

        // Ask Explorer to materialize its WorkerW hierarchy. This message is
        // ignored harmlessly when the hierarchy already exists.
        let _ = SendMessageTimeoutW(
            progman,
            0x052C,
            WPARAM(0),
            LPARAM(0),
            SMTO_NORMAL,
            1_000,
            None,
        );

        // The desktop icon view can be hosted by Progman or by a WorkerW,
        // depending on the Explorer version. Its direct parent is the correct
        // desktop layer: our child is placed above the icon view while normal
        // application windows remain above the entire desktop hierarchy.
        let mut candidate: Option<HWND> = None;
        loop {
            candidate = FindWindowExW(None, candidate, PCWSTR::null(), PCWSTR::null()).ok();
            let Some(parent) = candidate else {
                break;
            };
            if FindWindowExW(Some(parent), None, w!("SHELLDLL_DefView"), PCWSTR::null()).is_ok() {
                return Ok(parent);
            }
        }

        Ok(progman)
    }
}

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
