//! Window management module (PRD Section 7, 13.3).
//!
//! Five display modes: normal, frameless, widget, embedded, fullscreen.
//! Each mode has different window properties.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct PhysicalBounds {
    x: i32,
    y: i32,
    width: u32,
    height: u32,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SavedWorkArea {
    width: u32,
    height: u32,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SavedDisplayPlacement {
    monitor_name: Option<String>,
    monitor_scale_factor: f64,
    work_area: SavedWorkArea,
    normalized_x: f64,
    normalized_y: f64,
}

fn placement_matches_geometry(
    placement: &SavedDisplayPlacement,
    width: u32,
    height: u32,
    scale_factor: f64,
) -> bool {
    placement.work_area.width.abs_diff(width) <= 2
        && placement.work_area.height.abs_diff(height) <= 2
        && (placement.monitor_scale_factor - scale_factor).abs() <= 0.01
}

impl PhysicalBounds {
    fn right(self) -> i64 {
        self.x as i64 + self.width as i64
    }

    fn bottom(self) -> i64 {
        self.y as i64 + self.height as i64
    }
}

/// A widget is considered recoverable in place only when a useful grab area is
/// still visible. Checking the physical window rectangle avoids mixing the
/// logical coordinates persisted by the frontend with per-monitor DPI values.
fn has_useful_visible_area(window: PhysicalBounds, monitors: &[PhysicalBounds]) -> bool {
    let required_width = window.width.min(64) as i64;
    let required_height = window.height.min(64) as i64;

    monitors.iter().any(|monitor| {
        let intersection_width =
            window.right().min(monitor.right()) - (window.x as i64).max(monitor.x as i64);
        let intersection_height =
            window.bottom().min(monitor.bottom()) - (window.y as i64).max(monitor.y as i64);
        intersection_width >= required_width && intersection_height >= required_height
    })
}

fn pack_windows_into_work_area(
    windows: &[(String, PhysicalBounds)],
    work_area: PhysicalBounds,
    anchor_right: bool,
    margin: i32,
    gap: i32,
) -> Vec<(String, i32, i32)> {
    let mut sorted = windows.to_vec();
    sorted.sort_by_key(|(_, bounds)| (bounds.y, bounds.x));
    let top = work_area.y + margin;
    let bottom = work_area.bottom() as i32 - margin;
    let left = work_area.x + margin;
    let right = work_area.right() as i32 - margin;

    let mut columns: Vec<Vec<(String, PhysicalBounds)>> = Vec::new();
    let mut column: Vec<(String, PhysicalBounds)> = Vec::new();
    let mut next_y = top;
    for item in sorted {
        let item_height = item.1.height as i32;
        if !column.is_empty() && next_y + item_height > bottom {
            columns.push(std::mem::take(&mut column));
            next_y = top;
        }
        next_y += item_height + gap;
        column.push(item);
    }
    if !column.is_empty() {
        columns.push(column);
    }

    let mut result = Vec::with_capacity(windows.len());
    let mut edge = if anchor_right { right } else { left };
    for column in columns {
        let column_width = column
            .iter()
            .map(|(_, bounds)| bounds.width as i32)
            .max()
            .unwrap_or_default();
        let column_x = if anchor_right {
            (edge - column_width).max(left)
        } else {
            edge.min((right - column_width).max(left))
        };
        let mut y = top;
        for (label, bounds) in column {
            let x = if anchor_right {
                column_x + column_width - bounds.width as i32
            } else {
                column_x
            };
            result.push((label, x, y));
            y += bounds.height as i32 + gap;
        }
        if anchor_right {
            edge = column_x - gap;
        } else {
            edge = column_x + column_width + gap;
        }
    }
    result
}

pub fn reflow_widget_windows_to_primary(
    app: &tauri::AppHandle,
    ordered_labels: &[String],
    anchor_right: bool,
) -> Result<Vec<String>, String> {
    use tauri::Manager;

    if ordered_labels.is_empty() {
        return Ok(Vec::new());
    }
    let monitors = app
        .available_monitors()
        .map_err(|error| format!("List monitors failed: {error}"))?;
    let primary = app
        .primary_monitor()
        .map_err(|error| format!("Read primary monitor failed: {error}"))?
        .or_else(|| monitors.first().cloned())
        .ok_or_else(|| "No available monitor for widget recovery".to_string())?;
    let work_area = primary.work_area();
    let target_bounds = PhysicalBounds {
        x: work_area.position.x,
        y: work_area.position.y,
        width: work_area.size.width,
        height: work_area.size.height,
    };
    let margin = (24.0 * primary.scale_factor()).round().max(16.0) as i32;
    let gap = (12.0 * primary.scale_factor()).round().max(8.0) as i32;
    let mut windows = Vec::new();
    for (index, label) in ordered_labels.iter().enumerate() {
        let Some(window) = app.get_webview_window(label) else {
            continue;
        };
        let size = window
            .outer_size()
            .map_err(|error| format!("Read widget size failed: {error}"))?;
        windows.push((
            label.clone(),
            PhysicalBounds {
                x: 0,
                y: index as i32,
                width: size.width,
                height: size.height,
            },
        ));
    }
    let placements =
        pack_windows_into_work_area(&windows, target_bounds, anchor_right, margin, gap);
    apply_widget_placements(app, placements)
}

#[cfg(windows)]
fn is_desktop_child(window: &tauri::WebviewWindow) -> Result<bool, String> {
    use windows::Win32::UI::WindowsAndMessaging::{GetWindowLongPtrW, GWL_STYLE, WS_CHILD};

    let hwnd = window
        .hwnd()
        .map_err(|error| format!("Get widget HWND failed: {error}"))?;
    let style = unsafe { GetWindowLongPtrW(hwnd, GWL_STYLE) } as u32;
    Ok(style & WS_CHILD.0 != 0)
}

#[cfg(not(windows))]
fn is_desktop_child(_window: &tauri::WebviewWindow) -> Result<bool, String> {
    Ok(false)
}

fn apply_widget_placements(
    app: &tauri::AppHandle,
    placements: Vec<(String, i32, i32)>,
) -> Result<Vec<String>, String> {
    use tauri::Manager;

    let mut moved = Vec::with_capacity(placements.len());
    for (label, target_x, target_y) in placements {
        let Some(window) = app.get_webview_window(&label) else {
            continue;
        };
        let old_position = window.outer_position().ok();
        let was_desktop_child = is_desktop_child(&window)?;
        if was_desktop_child {
            set_window_desktop_layer(&window, false)?;
        }
        window
            .set_position(tauri::PhysicalPosition::new(target_x, target_y))
            .map_err(|error| format!("Recover widget position failed: {error}"))?;
        if was_desktop_child {
            set_window_desktop_layer(&window, true)?;
        }
        window
            .show()
            .map_err(|error| format!("Show recovered widget failed: {error}"))?;
        tracing::info!(
            window_label = %label,
            old_x = old_position.map(|position| position.x),
            old_y = old_position.map(|position| position.y),
            new_x = target_x,
            new_y = target_y,
            "Widget layout moved back to an available monitor"
        );
        moved.push(label);
    }
    Ok(moved)
}

/// Reflows the saved widget group when the active display has the same Windows
/// display name but different resolution or DPI. `DISPLAY1` is a topology slot,
/// not a stable hardware identity, so name-only matching is insufficient when a
/// laptop panel and an external monitor alternate as the primary display.
pub fn reflow_widgets_for_saved_display_impl(
    app: &tauri::AppHandle,
) -> Result<Vec<String>, String> {
    use crate::database::window_repo;
    use crate::database::Database;
    use tauri::Manager;

    let monitors = app
        .available_monitors()
        .map_err(|error| format!("List monitors failed: {error}"))?;
    let states = app
        .state::<Database>()
        .with_conn(window_repo::list_restorable_widgets)
        .map_err(|error| format!("Read saved widget layout failed: {error}"))?;

    let mut saved = Vec::new();
    for state in states {
        if app.get_webview_window(&state.window_id).is_none() {
            continue;
        }
        let placement = serde_json::from_str::<serde_json::Value>(&state.config)
            .ok()
            .and_then(|config| config.get("displayPlacement").cloned())
            .and_then(|value| serde_json::from_value::<SavedDisplayPlacement>(value).ok());
        let Some(placement) = placement else {
            continue;
        };
        let display_still_available = monitors.iter().any(|monitor| {
            let name_matches = placement
                .monitor_name
                .as_deref()
                .is_none_or(|saved_name| monitor.name().map(String::as_str) == Some(saved_name));
            let area = monitor.work_area();
            name_matches
                && placement_matches_geometry(
                    &placement,
                    area.size.width,
                    area.size.height,
                    monitor.scale_factor(),
                )
        });
        if display_still_available {
            continue;
        }
        saved.push((
            state.window_id,
            placement.normalized_x.clamp(0.0, 1.0),
            placement.normalized_y.clamp(0.0, 1.0),
        ));
    }

    if saved.is_empty() {
        return Ok(Vec::new());
    }

    saved.sort_by(|left, right| {
        left.2
            .partial_cmp(&right.2)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| {
                left.1
                    .partial_cmp(&right.1)
                    .unwrap_or(std::cmp::Ordering::Equal)
            })
            .then_with(|| left.0.cmp(&right.0))
    });
    let anchor_right = saved.iter().map(|(_, x, _)| *x).sum::<f64>() / saved.len() as f64 >= 0.5;
    let labels: Vec<String> = saved.into_iter().map(|(label, _, _)| label).collect();
    reflow_widget_windows_to_primary(app, &labels, anchor_right)
}

fn monitor_topology_signature(app: &tauri::AppHandle) -> Result<String, String> {
    let primary = app
        .primary_monitor()
        .map_err(|error| format!("Read primary monitor failed: {error}"))?;
    let mut monitors = app
        .available_monitors()
        .map_err(|error| format!("List monitors failed: {error}"))?
        .into_iter()
        .map(|monitor| {
            let area = monitor.work_area();
            format!(
                "{}:{}:{}:{}:{}:{:.3}",
                monitor.name().map(String::as_str).unwrap_or("unknown"),
                area.position.x,
                area.position.y,
                area.size.width,
                area.size.height,
                monitor.scale_factor()
            )
        })
        .collect::<Vec<_>>();
    monitors.sort();
    let primary_signature = primary
        .map(|monitor| {
            let area = monitor.work_area();
            format!(
                "{}:{}:{}:{:.3}",
                area.size.width,
                area.size.height,
                monitor.name().map(String::as_str).unwrap_or("unknown"),
                monitor.scale_factor()
            )
        })
        .unwrap_or_else(|| "none".to_string());
    Ok(format!(
        "primary={primary_signature}|{}",
        monitors.join("|")
    ))
}

/// Recovers every off-screen widget as one layout. Treating the windows as a
/// group preserves their reading order and prevents the old per-window fallback
/// from stacking multiple cards in the same corner.
pub fn ensure_widget_windows_visible_impl(app: &tauri::AppHandle) -> Result<Vec<String>, String> {
    use tauri::Manager;

    let monitors = app
        .available_monitors()
        .map_err(|error| format!("List monitors failed: {error}"))?;
    if monitors.is_empty() {
        return Ok(Vec::new());
    }

    let monitor_bounds: Vec<PhysicalBounds> = monitors
        .iter()
        .map(|monitor| {
            let work_area = monitor.work_area();
            PhysicalBounds {
                x: work_area.position.x,
                y: work_area.position.y,
                width: work_area.size.width,
                height: work_area.size.height,
            }
        })
        .collect();
    let primary = app
        .primary_monitor()
        .map_err(|error| format!("Read primary monitor failed: {error}"))?
        .or_else(|| monitors.first().cloned())
        .ok_or_else(|| "No available monitor for widget recovery".to_string())?;
    let work_area = primary.work_area();
    let margin = (24.0 * primary.scale_factor()).round().max(16.0) as i32;
    let target_bounds = PhysicalBounds {
        x: work_area.position.x,
        y: work_area.position.y,
        width: work_area.size.width,
        height: work_area.size.height,
    };

    let mut invalid = Vec::new();
    for (label, window) in app.webview_windows() {
        if !label.starts_with("widget-") {
            continue;
        }
        let position = match window.outer_position() {
            Ok(position) => position,
            Err(_) => continue,
        };
        let size = match window.outer_size() {
            Ok(size) => size,
            Err(_) => continue,
        };
        let bounds = PhysicalBounds {
            x: position.x,
            y: position.y,
            width: size.width,
            height: size.height,
        };
        if !has_useful_visible_area(bounds, &monitor_bounds) {
            invalid.push((label, bounds));
        }
    }

    if invalid.is_empty() {
        return Ok(Vec::new());
    }

    let average_x = invalid
        .iter()
        .map(|(_, bounds)| bounds.x as i64 + bounds.width as i64 / 2)
        .sum::<i64>()
        / invalid.len() as i64;
    let target_center_x = target_bounds.x as i64 + target_bounds.width as i64 / 2;
    let anchor_right = average_x >= target_center_x;
    let gap = (12.0 * primary.scale_factor()).round().max(8.0) as i32;
    let placements =
        pack_windows_into_work_area(&invalid, target_bounds, anchor_right, margin, gap);

    apply_widget_placements(app, placements)
}

/// Ensures an existing standalone widget remains reachable after monitor
/// disconnects, resolution changes, DPI changes, or desktop-host recreation.
///
/// Returns `true` when the requested window was part of a recovered layout.
pub fn ensure_widget_window_visible_impl(
    app: &tauri::AppHandle,
    window_label: &str,
) -> Result<bool, String> {
    if !window_label.starts_with("widget-") {
        return Err("Visibility recovery is restricted to standalone widget windows".into());
    }
    Ok(ensure_widget_windows_visible_impl(app)?
        .iter()
        .any(|label| label == window_label))
}

#[tauri::command]
pub fn ensure_widget_window_visible(
    app: tauri::AppHandle,
    window_label: String,
) -> Result<bool, String> {
    ensure_widget_window_visible_impl(&app, &window_label)
}

/// Watches for monitor topology changes while the application is running.
/// Desktop-layer child windows are not always relocated by Windows when their
/// parent display disappears, so startup-only validation is insufficient.
pub fn start_widget_visibility_watchdog(app: tauri::AppHandle) {
    tauri::async_runtime::spawn(async move {
        let mut topology = monitor_topology_signature(&app).ok();
        let mut visibility_ticks = 0_u8;
        loop {
            tokio::time::sleep(tokio::time::Duration::from_millis(500)).await;
            let next_topology = monitor_topology_signature(&app).ok();
            if next_topology != topology {
                if let Err(error) = reflow_widgets_for_saved_display_impl(&app) {
                    tracing::warn!(%error, "Failed to reflow widgets after display topology change");
                }
                topology = next_topology;
            }
            visibility_ticks = visibility_ticks.wrapping_add(1);
            if visibility_ticks >= 4 {
                visibility_ticks = 0;
                if let Err(error) = ensure_widget_windows_visible_impl(&app) {
                    tracing::debug!(%error, "Widget visibility check skipped");
                }
            }
        }
    });
}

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

#[cfg(test)]
mod visibility_tests {
    use super::{
        has_useful_visible_area, pack_windows_into_work_area, placement_matches_geometry,
        PhysicalBounds, SavedDisplayPlacement, SavedWorkArea,
    };

    const PRIMARY: PhysicalBounds = PhysicalBounds {
        x: 0,
        y: 0,
        width: 1920,
        height: 1040,
    };

    #[test]
    fn saved_display_geometry_includes_resolution_and_dpi() {
        let placement = SavedDisplayPlacement {
            monitor_name: Some(r"\\.\DISPLAY1".to_string()),
            monitor_scale_factor: 2.0,
            work_area: SavedWorkArea {
                width: 2880,
                height: 1704,
            },
            normalized_x: 0.98,
            normalized_y: 0.25,
        };

        assert!(placement_matches_geometry(&placement, 2880, 1704, 2.0));
        assert!(!placement_matches_geometry(&placement, 1920, 1032, 1.25));
        assert!(!placement_matches_geometry(&placement, 2880, 1704, 1.5));
    }

    #[test]
    fn keeps_windows_with_a_useful_area_on_any_monitor() {
        let secondary = PhysicalBounds {
            x: 1920,
            y: -200,
            width: 2560,
            height: 1440,
        };
        let widget = PhysicalBounds {
            x: 2100,
            y: 100,
            width: 500,
            height: 320,
        };

        assert!(has_useful_visible_area(widget, &[PRIMARY, secondary]));
    }

    #[test]
    fn rejects_a_window_left_on_a_disconnected_monitor() {
        let widget = PhysicalBounds {
            x: 2300,
            y: 120,
            width: 500,
            height: 320,
        };

        assert!(!has_useful_visible_area(widget, &[PRIMARY]));
    }

    #[test]
    fn rejects_a_tiny_unusable_sliver() {
        let widget = PhysicalBounds {
            x: 1880,
            y: 200,
            width: 500,
            height: 320,
        };

        assert!(!has_useful_visible_area(widget, &[PRIMARY]));
    }

    #[test]
    fn packs_a_tall_widget_group_into_non_overlapping_right_columns() {
        let windows: Vec<(String, PhysicalBounds)> = (0..5)
            .map(|index| {
                (
                    format!("widget-{index}"),
                    PhysicalBounds {
                        x: 2500,
                        y: index * 260,
                        width: 360,
                        height: 240,
                    },
                )
            })
            .collect();

        let placements = pack_windows_into_work_area(&windows, PRIMARY, true, 24, 16);

        assert_eq!(placements.len(), 5);
        assert!(placements.iter().all(|(_, x, y)| *x >= 24 && *y >= 24));
        assert!(placements
            .iter()
            .all(|(_, x, _)| *x + 360 <= PRIMARY.right() as i32 - 24));
        for (index, (_, x, y)) in placements.iter().enumerate() {
            for (_, other_x, other_y) in placements.iter().skip(index + 1) {
                let overlaps = *x < *other_x + 360
                    && *x + 360 > *other_x
                    && *y < *other_y + 240
                    && *y + 240 > *other_y;
                assert!(!overlaps);
            }
        }
    }
}
