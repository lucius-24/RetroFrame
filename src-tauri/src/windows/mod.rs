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
    #[serde(default)]
    x: i32,
    #[serde(default)]
    y: i32,
    width: u32,
    height: u32,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SavedDisplayPlacement {
    #[serde(default = "legacy_placement_version")]
    version: u32,
    monitor_scale_factor: f64,
    work_area: SavedWorkArea,
}

const fn legacy_placement_version() -> u32 {
    1
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SavedLogicalBounds {
    x: f64,
    y: f64,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SavedDisplayProfile {
    monitor_name: Option<String>,
    monitor_scale_factor: f64,
    work_area: SavedWorkArea,
    logical_bounds: SavedLogicalBounds,
}

#[cfg(test)]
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

fn profile_matches_geometry(
    profile: &SavedDisplayProfile,
    width: u32,
    height: u32,
    scale_factor: f64,
) -> bool {
    profile.work_area.width.abs_diff(width) <= 2
        && profile.work_area.height.abs_diff(height) <= 2
        && (profile.monitor_scale_factor - scale_factor).abs() <= 0.01
}

/// Detects the failure mode caused by older builds during a monitor switch:
/// every widget receives the same logical coordinates for two different
/// monitor geometries.  Those profiles are technically in-bounds, so ordinary
/// collision checks cannot identify the copied layout.  Repacking the group is
/// safer than leaving all cards in the other display's cluster.
fn profiles_have_collapsed_positions(
    states: &[crate::database::window_repo::WindowState],
    target_bounds: PhysicalBounds,
    target_scale: f64,
    target_monitor_name: Option<&str>,
) -> bool {
    let mut compared = 0usize;
    let mut matching = 0usize;

    for state in states {
        let Ok(config) = serde_json::from_str::<serde_json::Value>(&state.config) else {
            continue;
        };
        let Some(profiles) = config
            .get("displayProfiles")
            .and_then(|value| value.as_array())
        else {
            continue;
        };
        let parsed = profiles
            .iter()
            .filter_map(|profile| {
                serde_json::from_value::<SavedDisplayProfile>(profile.clone()).ok()
            })
            .collect::<Vec<_>>();
        let Some(target) = parsed.iter().find(|profile| {
            profile_matches_geometry(
                profile,
                target_bounds.width,
                target_bounds.height,
                target_scale,
            ) && (target_monitor_name.is_none()
                || profile.monitor_name.as_deref() == target_monitor_name)
        }) else {
            continue;
        };
        let Some(other) = parsed.iter().find(|profile| {
            profile.monitor_name == target.monitor_name
                && (profile.work_area.width != target.work_area.width
                    || profile.work_area.height != target.work_area.height
                    || (profile.monitor_scale_factor - target.monitor_scale_factor).abs() > 0.01)
        }) else {
            continue;
        };
        compared += 1;
        if (target.logical_bounds.x - other.logical_bounds.x).abs() <= 2.0
            && (target.logical_bounds.y - other.logical_bounds.y).abs() <= 2.0
        {
            matching += 1;
        }
    }

    compared >= 2 && matching == compared
}

impl PhysicalBounds {
    fn right(self) -> i64 {
        self.x as i64 + self.width as i64
    }

    fn bottom(self) -> i64 {
        self.y as i64 + self.height as i64
    }
}

/// A widget is considered recoverable in place only when its complete physical
/// rectangle fits a current work area. Leaving a 64px grab strip visible kept
/// cards technically reachable but allowed their content to remain clipped on
/// a smaller laptop panel.
fn has_useful_visible_area(window: PhysicalBounds, monitors: &[PhysicalBounds]) -> bool {
    monitors.iter().any(|monitor| {
        window.x >= monitor.x
            && window.y >= monitor.y
            && window.right() <= monitor.right()
            && window.bottom() <= monitor.bottom()
    })
}

fn bounds_overlap(left: PhysicalBounds, right: PhysicalBounds) -> bool {
    left.x < right.right() as i32
        && left.right() as i32 > right.x
        && left.y < right.bottom() as i32
        && left.bottom() as i32 > right.y
}

/// Saved coordinates can be stale (for example after the same DISPLAY slot is
/// reused by a different panel). Treat the saved group as invalid when any
/// card is outside the target work area or overlaps another card. In that case
/// the caller repacks the complete group, instead of leaving a partially
/// visible or stacked layout behind.
fn needs_group_reflow(windows: &[(String, PhysicalBounds)], work_area: PhysicalBounds) -> bool {
    if windows
        .iter()
        .any(|(_, bounds)| !has_useful_visible_area(*bounds, &[work_area]))
    {
        return true;
    }

    windows.iter().enumerate().any(|(index, (_, bounds))| {
        windows
            .iter()
            .skip(index + 1)
            .any(|(_, other)| bounds_overlap(*bounds, *other))
    })
}

fn saved_physical_size(logical_size: f64, scale_factor: f64, fallback: u32) -> u32 {
    if logical_size.is_finite() && logical_size > 0.0 && scale_factor.is_finite() {
        (logical_size * scale_factor.max(0.1)).round().max(1.0) as u32
    } else {
        fallback.max(1)
    }
}

fn pack_windows_into_work_area(
    windows: &[(String, PhysicalBounds)],
    work_area: PhysicalBounds,
    anchor_right: bool,
    margin: i32,
    gap: i32,
) -> Vec<(String, i32, i32)> {
    let mut sorted = windows.to_vec();
    // Keep similarly sized cards together. The previous y-first greedy order
    // mixed wide media cards with narrow information cards, wasting most of a
    // column and scattering a compact right-side stack across the laptop.
    sorted.sort_by_key(|(_, bounds)| (bounds.width, bounds.y, bounds.x));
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

/// Persist the coordinates produced by an automatic recovery pass.  Without
/// this healing step the same copied profile would trigger a repack on every
/// launch and the next display switch would have no stable destination to
/// restore.  Only the target monitor profile is changed; all other monitor
/// profiles remain untouched.
fn persist_reflowed_display_profiles(
    app: &tauri::AppHandle,
    states: &[crate::database::window_repo::WindowState],
    placements: &[(String, i32, i32)],
    target_bounds: PhysicalBounds,
    target_scale: f64,
    target_monitor_name: Option<&str>,
) -> Result<(), String> {
    use crate::database::window_repo;
    use crate::database::Database;
    use tauri::Manager;

    let positions = placements
        .iter()
        .map(|(label, x, y)| (label.as_str(), (*x, *y)))
        .collect::<std::collections::HashMap<_, _>>();
    let db = app.state::<Database>();
    db.with_conn(|conn| {
        for state in states {
            let Some((x, y)) = positions.get(state.window_id.as_str()) else {
                continue;
            };
            let Ok(mut config) = serde_json::from_str::<serde_json::Value>(&state.config) else {
                continue;
            };
            let Some(config_object) = config.as_object_mut() else {
                continue;
            };
            let profiles = config_object
                .entry("displayProfiles")
                .or_insert_with(|| serde_json::Value::Array(Vec::new()));
            let Some(profile_array) = profiles.as_array_mut() else {
                continue;
            };
            let mut matched = false;
            for profile_value in profile_array.iter_mut() {
                let Ok(profile) =
                    serde_json::from_value::<SavedDisplayProfile>(profile_value.clone())
                else {
                    continue;
                };
                if profile_matches_geometry(
                    &profile,
                    target_bounds.width,
                    target_bounds.height,
                    target_scale,
                ) && (target_monitor_name.is_none()
                    || profile.monitor_name.as_deref() == target_monitor_name)
                {
                    if let Some(profile_object) = profile_value.as_object_mut() {
                        profile_object.insert(
                            "logicalBounds".to_string(),
                            serde_json::json!({
                                "x": (*x - target_bounds.x) as f64 / target_scale.max(0.1),
                                "y": (*y - target_bounds.y) as f64 / target_scale.max(0.1),
                            }),
                        );
                        matched = true;
                    }
                    break;
                }
            }
            if !matched {
                profile_array.push(serde_json::json!({
                    "monitorName": target_monitor_name,
                    "monitorScaleFactor": target_scale,
                    "workArea": {
                        "x": target_bounds.x,
                        "y": target_bounds.y,
                        "width": target_bounds.width,
                        "height": target_bounds.height,
                    },
                    "logicalBounds": {
                        "x": (*x - target_bounds.x) as f64 / target_scale.max(0.1),
                        "y": (*y - target_bounds.y) as f64 / target_scale.max(0.1),
                    },
                }));
            }
            let serialized = serde_json::to_string(&config).map_err(|error| {
                crate::error::AppError::DatabaseError(format!("Serialize display profile: {error}"))
            })?;
            window_repo::update_config(conn, &state.window_id, &serialized)?;
        }
        Ok(())
    })
    .map_err(|error| format!("Persist recovered display profiles failed: {error}"))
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
    let primary = app
        .primary_monitor()
        .map_err(|error| format!("Read primary monitor failed: {error}"))?
        .or_else(|| monitors.first().cloned())
        .ok_or_else(|| "No available monitor for widget recovery".to_string())?;
    let primary_area = primary.work_area();
    let target_bounds = PhysicalBounds {
        x: primary_area.position.x,
        y: primary_area.position.y,
        width: primary_area.size.width,
        height: primary_area.size.height,
    };
    let target_scale = primary.scale_factor();
    let target_monitor_name = primary.name().cloned();
    let margin = (24.0 * target_scale).round().max(16.0) as i32;
    let gap = (12.0 * target_scale).round().max(8.0) as i32;
    let states = app
        .state::<Database>()
        .with_conn(window_repo::list_restorable_widgets)
        .map_err(|error| format!("Read saved widget layout failed: {error}"))?;

    let collapsed_profiles = profiles_have_collapsed_positions(
        &states,
        target_bounds,
        target_scale,
        target_monitor_name.as_deref(),
    );
    if collapsed_profiles {
        tracing::info!(
            "Detected copied coordinates across monitor profiles; repacking the widget group"
        );
    }

    let mut restored_windows: Vec<(String, PhysicalBounds)> = Vec::new();
    for state in &states {
        let Some(window) = app.get_webview_window(&state.window_id) else {
            continue;
        };
        let actual_size = match window.outer_size() {
            Ok(size) => size,
            Err(_) => continue,
        };
        let config = serde_json::from_str::<serde_json::Value>(&state.config).ok();
        let placement = config
            .as_ref()
            .and_then(|config| config.get("displayPlacement").cloned())
            .and_then(|value| serde_json::from_value::<SavedDisplayPlacement>(value).ok());
        let Some(placement) = placement else {
            continue;
        };
        // `outer_size()` is DPI-virtualized for some desktop-hosted WebViews.
        // The persisted database dimensions are logical pixels, so derive the
        // physical layout size from the target monitor scale and only use the
        // native value as a fallback. This keeps collision detection honest.
        let physical_width = saved_physical_size(state.width, target_scale, actual_size.width);
        let physical_height = saved_physical_size(state.height, target_scale, actual_size.height);
        if placement.version < 2 {
            restored_windows.push((
                state.window_id.clone(),
                PhysicalBounds {
                    x: (state.x * placement.monitor_scale_factor).round() as i32,
                    y: (state.y * placement.monitor_scale_factor).round() as i32,
                    width: physical_width,
                    height: physical_height,
                },
            ));
            continue;
        }
        let profiles = config
            .as_ref()
            .and_then(|config| config.get("displayProfiles"))
            .and_then(|profiles| profiles.as_array())
            .into_iter()
            .flatten()
            .filter_map(|profile| {
                serde_json::from_value::<SavedDisplayProfile>(profile.clone()).ok()
            });
        let target_profile = profiles
            .filter(|profile| {
                profile_matches_geometry(
                    profile,
                    target_bounds.width,
                    target_bounds.height,
                    target_scale,
                )
            })
            .max_by_key(|profile| {
                (profile.monitor_name.as_deref() == primary.name().map(String::as_str)) as u8
            });
        let (target_x, target_y) = if let Some(profile) = target_profile {
            let desired_x = target_bounds.x as f64 + profile.logical_bounds.x * target_scale;
            let desired_y = target_bounds.y as f64 + profile.logical_bounds.y * target_scale;
            clamp_physical_position(
                desired_x,
                desired_y,
                physical_width,
                physical_height,
                target_bounds,
                margin,
            )
        } else {
            let saved_scale = placement.monitor_scale_factor.max(0.1);
            let relative_logical_x = state.x - placement.work_area.x as f64 / saved_scale;
            let relative_logical_y = state.y - placement.work_area.y as f64 / saved_scale;
            clamp_physical_position(
                target_bounds.x as f64 + relative_logical_x * target_scale,
                target_bounds.y as f64 + relative_logical_y * target_scale,
                physical_width,
                physical_height,
                target_bounds,
                margin,
            )
        };
        restored_windows.push((
            state.window_id.clone(),
            PhysicalBounds {
                x: target_x,
                y: target_y,
                width: physical_width,
                height: physical_height,
            },
        ));
    }

    let mut moved = Vec::new();
    if !restored_windows.is_empty() {
        let average_x = restored_windows
            .iter()
            .map(|(_, bounds)| bounds.x as i64 + bounds.width as i64 / 2)
            .sum::<i64>()
            / restored_windows.len() as i64;
        let anchor_right = average_x >= target_bounds.x as i64 + target_bounds.width as i64 / 2;
        let group_needs_reflow =
            collapsed_profiles || needs_group_reflow(&restored_windows, target_bounds);
        let placements = if group_needs_reflow {
            tracing::info!(
                widget_count = restored_windows.len(),
                "Saved widget coordinates overlap or fall outside the active display; repacking group"
            );
            pack_windows_into_work_area(&restored_windows, target_bounds, anchor_right, margin, gap)
        } else {
            restored_windows
                .iter()
                .map(|(label, bounds)| (label.clone(), bounds.x, bounds.y))
                .collect()
        };
        let applied = apply_widget_placements(app, placements.clone())?;
        if group_needs_reflow {
            persist_reflowed_display_profiles(
                app,
                &states,
                &placements,
                target_bounds,
                target_scale,
                target_monitor_name.as_deref(),
            )?;
        }
        moved.extend(applied);
    }
    Ok(moved)
}

fn clamp_physical_position(
    desired_x: f64,
    desired_y: f64,
    width: u32,
    height: u32,
    work_area: PhysicalBounds,
    margin: i32,
) -> (i32, i32) {
    let min_x = work_area.x + margin;
    let min_y = work_area.y + margin;
    let max_x = (work_area.right() as i32 - margin - width as i32).max(min_x);
    let max_y = (work_area.bottom() as i32 - margin - height as i32).max(min_y);
    (
        (desired_x.round() as i32).clamp(min_x, max_x),
        (desired_y.round() as i32).clamp(min_y, max_y),
    )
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
        bounds_overlap, clamp_physical_position, has_useful_visible_area, needs_group_reflow,
        pack_windows_into_work_area, placement_matches_geometry, saved_physical_size,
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
            version: 2,
            monitor_scale_factor: 2.0,
            work_area: SavedWorkArea {
                x: 0,
                y: 0,
                width: 2880,
                height: 1704,
            },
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
    fn rejects_a_partially_clipped_card() {
        let widget = PhysicalBounds {
            x: 1700,
            y: 200,
            width: 500,
            height: 320,
        };

        assert!(!has_useful_visible_area(widget, &[PRIMARY]));
    }

    #[test]
    fn detects_overlapping_saved_cards_before_restore() {
        let wide = PhysicalBounds {
            x: 1_000,
            y: 100,
            width: 760,
            height: 480,
        };
        let narrow = PhysicalBounds {
            x: 1_400,
            y: 200,
            width: 480,
            height: 320,
        };

        assert!(bounds_overlap(wide, narrow));
        assert!(needs_group_reflow(
            &[("wide".into(), wide), ("narrow".into(), narrow)],
            PhysicalBounds {
                x: 0,
                y: 0,
                width: 2880,
                height: 1704,
            }
        ));
    }

    #[test]
    fn accepts_non_overlapping_saved_cards_inside_work_area() {
        let wide = PhysicalBounds {
            x: 1_000,
            y: 100,
            width: 760,
            height: 480,
        };
        let narrow = PhysicalBounds {
            x: 1_800,
            y: 100,
            width: 480,
            height: 320,
        };

        assert!(!needs_group_reflow(
            &[("wide".into(), wide), ("narrow".into(), narrow)],
            PhysicalBounds {
                x: 0,
                y: 0,
                width: 2880,
                height: 1704,
            }
        ));
    }

    #[test]
    fn derives_physical_card_size_from_logical_size_and_dpi() {
        assert_eq!(saved_physical_size(380.0, 2.0, 380), 760);
        assert_eq!(saved_physical_size(240.0, 1.25, 240), 300);
        assert_eq!(saved_physical_size(0.0, 2.0, 380), 380);
    }

    #[test]
    fn preserves_logical_right_column_coordinates_at_two_hundred_percent_dpi() {
        let laptop = PhysicalBounds {
            x: 0,
            y: 0,
            width: 2880,
            height: 1704,
        };

        assert_eq!(
            clamp_physical_position(1176.0 * 2.0, 24.0 * 2.0, 480, 320, laptop, 48),
            (2352, 48)
        );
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

    #[test]
    fn keeps_narrow_information_cards_in_one_right_column_on_a_laptop() {
        let laptop = PhysicalBounds {
            x: 0,
            y: 0,
            width: 2880,
            height: 1704,
        };
        let mut windows: Vec<(String, PhysicalBounds)> = (0..4)
            .map(|index| {
                (
                    format!("info-{index}"),
                    PhysicalBounds {
                        x: 2352,
                        y: 48 + index * 344,
                        width: 480,
                        height: 320,
                    },
                )
            })
            .collect();
        windows.extend((0..2).map(|index| {
            (
                format!("media-{index}"),
                PhysicalBounds {
                    x: 1288,
                    y: 48 + index * 504,
                    width: 760,
                    height: 480,
                },
            )
        }));

        let placements = pack_windows_into_work_area(&windows, laptop, true, 48, 24);

        assert!(placements
            .iter()
            .filter(|(label, _, _)| label.starts_with("info-"))
            .all(|(_, x, _)| *x == 2352));
        assert!(placements
            .iter()
            .filter(|(label, _, _)| label.starts_with("media-"))
            .all(|(_, x, _)| *x == 1568));
    }
}
