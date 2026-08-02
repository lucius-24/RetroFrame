//! RetroFrame — Desktop Information & Ambiance Display System
//!
//! Main library entry point for the Tauri application.
//! Modules follow the PRD Section 21.7 layered architecture.

pub mod audio_spectrum;
pub mod automation;
pub mod autostart;
pub mod commands;
pub mod crash_recovery;
pub mod database;
pub mod datasource;
pub mod diagnostics;
pub mod error;
pub mod logging;
pub mod media;
pub mod network;
pub mod platform_process;
pub mod plugin;
pub mod scene;
pub mod scheduler;
pub mod security;
pub mod system;
pub mod widget;
pub mod windows;

use database::Database;
use tauri::{Emitter, Manager};

/// Application entry point.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    logging::init_logging();

    tracing::info!("Starting RetroFrame v{}", env!("CARGO_PKG_VERSION"));

    let db = Database::open().expect("Failed to open database");

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .manage(db)
        .manage(audio_spectrum::AudioSpectrumState::default())
        .manage(automation::AutomationRuntimeState::default())
        .on_window_event(|window, event| {
            if window.label() != "main" {
                return;
            }
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                let close_to_tray = window
                    .state::<Database>()
                    .with_conn(|conn| {
                        database::settings_repo::get_bool(conn, "close_to_tray", true)
                    })
                    .unwrap_or(true);
                if close_to_tray {
                    api.prevent_close();
                    if let Err(error) = window.hide() {
                        tracing::warn!(%error, "Failed to hide the main window");
                    }
                }
            }
        })
        .setup(|app| {
            setup_tray(app)?;
            let start_minimized = app.state::<Database>().with_conn(|conn| {
                database::settings_repo::get_bool(conn, "start_minimized", false)
            })?;
            if start_minimized {
                if let Some(window) = app.get_webview_window("main") {
                    window.hide()?;
                }
            }
            // 崩溃恢复：检测上次是否正常退出（PRD 9.16, 20.3）
            let was_clean = crash_recovery::was_clean_shutdown();
            if !was_clean {
                tracing::warn!("检测到上次非正常退出，前端将提示恢复未保存内容");
                // 通过 Tauri 事件通知前端（前端监听后弹出恢复提示）
                let _ = app.emit("crash-detected", ());
            }
            // 标记当前为运行中（下次启动若此标志仍为 false 说明上次崩溃）
            crash_recovery::mark_running();
            // 启动自动化规则运行器（后台每 30s 检查一次规则）
            automation::start_runner(app.handle().clone());
            // 启动后台 metrics 采样器（避免每次 IPC 都 sleep 200ms 测 CPU）
            system::start_metrics_sampler();
            // 恢复已保存的小组件窗口位置
            restore_widget_windows(app.handle())?;
            // 显示器可能在应用运行期间拔插。桌面层组件是 Explorer 的
            // 子窗口，Windows 不保证在父显示器消失后自动迁回可见区域。
            windows::start_widget_visibility_watchdog(app.handle().clone());

            // 启动后延迟巡检：关闭所有无效窗口（非 main 且无有效 widget 参数的窗口）
            // 这是最后一道防线，防止空窗口残留
            let patrol_handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(tokio::time::Duration::from_millis(500)).await;
                use crate::database::window_repo;
                for (label, window) in patrol_handle.webview_windows() {
                    if label == "main" {
                        continue;
                    }
                    let url = window.url().map(|u| u.to_string()).unwrap_or_default();
                    let has_widget = url.contains("?widget=") || url.contains("&widget=");
                    if !has_widget {
                        tracing::warn!(window_label = %label, url = %url, "检测到无效空窗口，正在关闭");
                        let _ = window.close();
                        // 同时删除数据库中的无效记录
                        let db = patrol_handle.state::<Database>();
                        let _ = db.with_conn(|c| window_repo::delete(c, &label));
                    }
                }
                tracing::debug!("窗口巡检完成");
            });

            // 注册全局快捷键 Ctrl+Shift+M：恢复鼠标控制
            // 解决"忽略鼠标后无法点击恢复按钮"的死锁问题
            // 必须用全局快捷键（系统级），因为窗口忽略鼠标后无法接收任何点击
            use tauri_plugin_global_shortcut::GlobalShortcutExt;
            let shortcut_handle = app.handle().clone();
            app.global_shortcut().on_shortcut("Ctrl+Shift+M", move |_app, _shortcut, event| {
                if event.state() == tauri_plugin_global_shortcut::ShortcutState::Pressed {
                    // 恢复所有窗口的鼠标控制
                    for (_, window) in shortcut_handle.webview_windows() {
                        let _ = window.set_ignore_cursor_events(false);
                    }
                    let _ = shortcut_handle.emit("cursor-control-restored", ());
                    tracing::info!("鼠标控制已通过全局快捷键 Ctrl+Shift+M 恢复");
                }
            })?;

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            // App info
            commands::greet,
            commands::get_app_version,
            commands::get_diagnostics,
            commands::export_diagnostic_package,
            // Scenes
            commands::list_scenes,
            commands::get_scene,
            commands::create_scene,
            commands::update_scene,
            commands::delete_scene,
            // Settings
            commands::get_setting,
            commands::set_setting,
            // Windows
            commands::list_window_states,
            commands::get_window_state,
            commands::save_window_state,
            commands::delete_window_state,
            windows::set_widget_desktop_layer,
            windows::refresh_widget_native_surface,
            windows::ensure_widget_window_visible,
            // Widget definitions
            commands::list_widget_definitions,
            commands::get_widget_definition,
            // Widget instances
            commands::list_widget_instances,
            commands::save_scene_widgets,
            // Scene runtime
            commands::load_scene,
            // Albums & media
            commands::list_albums,
            commands::create_album,
            commands::update_album,
            commands::delete_album,
            commands::list_media_items,
            commands::toggle_media_favorite,
            commands::scan_album_directory,
            // System metrics
            commands::get_system_metrics,
            commands::get_memory_info,
            commands::get_cpu_cores,
            commands::get_codex_usage,
            commands::start_audio_spectrum,
            commands::get_audio_spectrum,
            commands::stop_audio_spectrum,
            // Data sources
            commands::fetch_weather,
            commands::fetch_rss,
            commands::fetch_github_repo,
            // Data source center (P1-4, PRD 6.4)
            commands::list_data_sources,
            commands::create_data_source,
            commands::update_data_source,
            commands::delete_data_source,
            commands::test_data_source,
            // Scene import/export
            commands::export_scene,
            commands::import_scene,
            commands::copy_scene,
            commands::set_default_scene,
            // Settings
            commands::list_settings,
            // Media
            commands::list_images_in_dir,
            commands::authorize_media_file,
            commands::path_to_asset_url,
            // Disk
            commands::get_disk_space,
            // Auto-start
            autostart::set_auto_start,
            autostart::is_auto_start_enabled,
            // Network
            commands::get_network_speed,
            // HTTP
            commands::check_http_status,
            // File ops
            commands::get_local_network_info,
            commands::get_public_ip,
            commands::fetch_stock_quote,
            commands::fetch_github_stats,
            commands::fetch_youtube_stats,
            commands::fetch_bilibili_stats,
            commands::export_config,
            commands::import_config,
            commands::export_config_file,
            commands::import_config_file,
            // Updater (P0-3)
            commands::get_update_configuration,
            commands::check_for_updates,
            commands::install_update,
            // Automation
            automation::list_automation_rules,
            automation::save_automation_rule,
            automation::delete_automation_rule,
            automation::set_automation_rule_enabled,
            automation::run_automation_rule,
            automation::get_automation_runtime_status,
        ])
        .build(tauri::generate_context!())
        .expect("Failed to build RetroFrame")
        .run(|app_handle, event| {
            // 退出时标记为正常关闭（PRD 9.16 崩溃恢复）
            if let tauri::RunEvent::ExitRequested { .. } = event {
                tracing::info!("应用退出，标记为正常关闭");
                crash_recovery::mark_clean_shutdown();
                let _ = app_handle;
            }
        });
}

/// 启动时恢复已保存的小组件窗口位置（PRD Section 13.3: 多窗口管理）。
///
/// 仅恢复用户明确添加、关闭应用时仍显示的独立组件窗口；
/// 主窗口由 Tauri 默认配置创建，无需恢复。
///
/// 显示器拔插保护（PRD 20.1: "显示器拔插后不丢失窗口"）：
/// 若保存的 (x,y) 不在任何一个可用显示器的工作区内，
/// 则夹回到主显示器的可见区域，避免窗口创建在不可见位置。
fn restore_widget_windows(app: &tauri::AppHandle) -> Result<(), Box<dyn std::error::Error>> {
    use crate::database::window_repo;
    use tauri::Manager;

    let db = app.state::<Database>();
    // 启动时清理所有无效窗口记录，防止空窗口残留
    let cleaned = db.with_conn(window_repo::cleanup_invalid_windows)?;
    if cleaned > 0 {
        tracing::info!("清理了 {} 条无效窗口记录", cleaned);
    }
    let states = db.with_conn(window_repo::list_restorable_widgets)?;
    let monitors = app.available_monitors().unwrap_or_default();
    let monitor_names: Vec<&str> = monitors
        .iter()
        .filter_map(|monitor| monitor.name().map(String::as_str))
        .collect();
    let logical_work_areas: Vec<(f64, f64, f64, f64)> = monitors
        .iter()
        .map(|monitor| {
            let area = monitor.work_area();
            let scale = monitor.scale_factor();
            (
                area.position.x as f64 / scale,
                area.position.y as f64 / scale,
                area.size.width as f64 / scale,
                area.size.height as f64 / scale,
            )
        })
        .collect();
    // Snapshot the persisted display metadata before creating any WebViews.
    // A restored widget can mount immediately and refresh its state, so reading
    // the database after window creation races with the frontend and can pair
    // an old position with the new monitor geometry.
    let mut saved_display_layout: Vec<(String, f64, f64)> = Vec::new();
    for state in states
        .iter()
        .filter(|state| state.window_id != "main" && state.visible)
    {
        let placement = serde_json::from_str::<serde_json::Value>(&state.config)
            .ok()
            .and_then(|config| config.get("displayPlacement").cloned());
        let Some(placement) = placement else {
            continue;
        };
        let saved_name = placement
            .get("monitorName")
            .and_then(|value| value.as_str());
        let width = placement
            .pointer("/workArea/width")
            .and_then(|value| value.as_u64());
        let height = placement
            .pointer("/workArea/height")
            .and_then(|value| value.as_u64());
        let scale = placement
            .get("monitorScaleFactor")
            .and_then(|value| value.as_f64());
        let display_still_available = monitors.iter().any(|monitor| {
            let name_matches = saved_name
                .is_none_or(|saved_name| monitor.name().map(String::as_str) == Some(saved_name));
            let area = monitor.work_area();
            name_matches
                && width
                    .zip(height)
                    .zip(scale)
                    .is_some_and(|((width, height), scale)| {
                        width.abs_diff(area.size.width as u64) <= 2
                            && height.abs_diff(area.size.height as u64) <= 2
                            && (scale - monitor.scale_factor()).abs() <= 0.01
                    })
        });
        if display_still_available {
            continue;
        }
        let normalized_x = placement
            .get("normalizedX")
            .and_then(|value| value.as_f64())
            .unwrap_or(0.0)
            .clamp(0.0, 1.0);
        let normalized_y = placement
            .get("normalizedY")
            .and_then(|value| value.as_f64())
            .unwrap_or(0.0)
            .clamp(0.0, 1.0);
        saved_display_layout.push((state.window_id.clone(), normalized_x, normalized_y));
    }
    saved_display_layout.sort_by(|left, right| {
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
    let saved_display_anchor_right = !saved_display_layout.is_empty()
        && saved_display_layout.iter().map(|(_, x, _)| *x).sum::<f64>()
            / saved_display_layout.len() as f64
            >= 0.5;
    let mut forced_reflow: Vec<(String, f64, f64)> = states
        .iter()
        .filter(|state| state.window_id != "main" && state.visible)
        .filter(|state| {
            let saved_monitor_missing = state
                .monitor_id
                .as_deref()
                .is_some_and(|name| !monitor_names.contains(&name));
            let required_width = state.width.min(64.0);
            let required_height = state.height.min(64.0);
            let saved_position_visible = logical_work_areas.iter().any(|(x, y, width, height)| {
                let overlap_width = (state.x + state.width).min(x + width) - state.x.max(*x);
                let overlap_height = (state.y + state.height).min(y + height) - state.y.max(*y);
                overlap_width >= required_width && overlap_height >= required_height
            });
            saved_monitor_missing || !saved_position_visible
        })
        .map(|state| (state.window_id.clone(), state.x, state.y))
        .collect();
    forced_reflow.sort_by(|left, right| {
        left.2
            .partial_cmp(&right.2)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| {
                left.1
                    .partial_cmp(&right.1)
                    .unwrap_or(std::cmp::Ordering::Equal)
            })
    });
    let primary_center_x = app
        .primary_monitor()
        .ok()
        .flatten()
        .map(|monitor| {
            let area = monitor.work_area();
            (area.position.x as f64 + area.size.width as f64 / 2.0) / monitor.scale_factor()
        })
        .unwrap_or_default();
    let anchor_reflow_right = !forced_reflow.is_empty()
        && forced_reflow.iter().map(|(_, x, _)| *x).sum::<f64>() / forced_reflow.len() as f64
            >= primary_center_x;

    for ws in states {
        if ws.window_id == "main" || !ws.visible {
            continue;
        }
        // 从 config JSON 解析组件身份，决定要加载的 URL
        let config = serde_json::from_str::<serde_json::Value>(&ws.config).ok();
        let desktop_layer = config
            .as_ref()
            .and_then(|value| value.get("desktopLayer"))
            .and_then(|value| value.as_bool())
            .unwrap_or(ws.always_on_bottom);
        let widget_type: Option<String> = config
            .as_ref()
            .and_then(|v| v.get("widget_type"))
            .and_then(|t| t.as_str())
            .map(|s| s.to_string())
            .and_then(|s| if s.trim().is_empty() { None } else { Some(s) });

        let widget_id = config
            .as_ref()
            .and_then(|v| v.get("widget_id"))
            .and_then(|id| id.as_str())
            .filter(|id| !id.trim().is_empty());

        let url_path = match widget_type.as_deref() {
            Some(t) => match widget_id {
                Some(id) => format!("index.html?widget={}&id={}", t, id),
                None => format!("index.html?widget={}", t),
            },
            None => {
                tracing::warn!(window_id = %ws.window_id, "跳过无效 widget 窗口（缺少 widget_type）");
                continue;
            }
        };

        // ws.window_id 已是完整标签（前端保存时为 `widget-<id>`），直接使用
        let window_label = ws.window_id.clone();
        // 已存在的窗口跳过
        if app.get_webview_window(&window_label).is_some() {
            continue;
        }

        let restored_window = tauri::WebviewWindowBuilder::new(
            app,
            &window_label,
            tauri::WebviewUrl::App(url_path.into()),
        )
        .title("RetroFrame Widget")
        .decorations(false)
        .transparent(true)
        .always_on_top(ws.always_on_top)
        .skip_taskbar(ws.skip_taskbar)
        .resizable(true)
        .inner_size(ws.width, ws.height)
        .position(ws.x, ws.y)
        .shadow(false)
        .build();
        if let Ok(window) = restored_window {
            if let Err(error) = windows::configure_widget_native_surface(&window) {
                tracing::warn!(window_label = %window_label, %error, "Failed to restore widget native surface");
            }
            if desktop_layer {
                if let Err(error) = windows::set_window_desktop_layer(&window, true) {
                    tracing::warn!(window_label = %window_label, %error, "Failed to restore widget desktop layer");
                }
            }
        }
    }

    // All windows must exist before recovery so off-screen widgets can be
    // migrated as one layout instead of being stacked by Windows' own cascade
    // fallback or by per-window recovery.
    let recovery_result = if !saved_display_layout.is_empty() {
        let labels: Vec<String> = saved_display_layout
            .into_iter()
            .map(|(label, _, _)| label)
            .collect();
        windows::reflow_widget_windows_to_primary(app, &labels, saved_display_anchor_right)
            .map(|_| ())
    } else if forced_reflow.is_empty() {
        windows::ensure_widget_windows_visible_impl(app).map(|_| ())
    } else {
        let labels: Vec<String> = forced_reflow
            .into_iter()
            .map(|(label, _, _)| label)
            .collect();
        windows::reflow_widget_windows_to_primary(app, &labels, anchor_reflow_right).map(|_| ())
    };
    if let Err(error) = recovery_result {
        tracing::warn!(%error, "Failed to recover widget layout to an available monitor");
    }

    Ok(())
}

/// Set up the system tray icon and menu (PRD Section 7, 10).
fn setup_tray(app: &tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    use tauri::menu::{MenuBuilder, MenuItemBuilder};
    use tauri::tray::TrayIconBuilder;

    let show_item = MenuItemBuilder::with_id("show", "显示主窗口").build(app)?;
    let hide_item = MenuItemBuilder::with_id("hide", "隐藏所有窗口").build(app)?;
    let restore_cursor_item =
        MenuItemBuilder::with_id("restore_cursor", "恢复鼠标控制 (Ctrl+Shift+M)").build(app)?;
    let quit_item = MenuItemBuilder::with_id("quit", "退出").build(app)?;

    let menu = MenuBuilder::new(app)
        .item(&show_item)
        .item(&hide_item)
        .separator()
        .item(&restore_cursor_item)
        .separator()
        .item(&quit_item)
        .build()?;

    let icon = app.default_window_icon().cloned().unwrap();
    let _tray = TrayIconBuilder::new()
        .icon(icon)
        .menu(&menu)
        .tooltip("RetroFrame")
        .on_menu_event(move |app, event| {
            let id = event.id().as_ref();
            match id {
                "show" => {
                    if let Some(window) = app.get_webview_window("main") {
                        let _ = window.show();
                        let _ = window.set_focus();
                    }
                }
                "hide" => {
                    for (_, window) in app.webview_windows() {
                        let _ = window.hide();
                    }
                }
                "restore_cursor" => {
                    // 恢复所有窗口的鼠标控制（解决忽略鼠标后无法点击的死锁）
                    for (_, window) in app.webview_windows() {
                        let _ = window.set_ignore_cursor_events(false);
                    }
                    let _ = app.emit("cursor-control-restored", ());
                    tracing::info!("鼠标控制已通过托盘菜单恢复");
                }
                "quit" => {
                    app.exit(0);
                }
                _ => {}
            }
        })
        .build(app)?;

    tracing::info!("System tray initialized");
    Ok(())
}
