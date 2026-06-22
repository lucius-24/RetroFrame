//! RetroFrame — Desktop Information & Ambiance Display System
//!
//! Main library entry point for the Tauri application.
//! Modules follow the PRD Section 21.7 layered architecture.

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
pub mod plugin;
pub mod scene;
pub mod scheduler;
pub mod security;
pub mod system;
pub mod widget;
pub mod windows;

use database::Database;
use tauri::Manager;

/// Application entry point.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    logging::init_logging();

    tracing::info!("Starting RetroFrame v{}", env!("CARGO_PKG_VERSION"));

    let db = Database::open().expect("Failed to open database");

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(db)
        .setup(|app| {
            setup_tray(app)?;
            Ok(())
        })
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            // App info
            commands::greet,
            commands::get_app_version,
            commands::get_diagnostics,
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
            // Widget definitions
            commands::list_widget_definitions,
            commands::get_widget_definition,
            // Widget instances
            commands::list_widget_instances,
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
            // Data sources
            commands::fetch_weather,
            commands::fetch_rss,
            commands::fetch_github_repo,
            // Scene import/export
            commands::export_scene,
            commands::import_scene,
            commands::copy_scene,
            commands::set_default_scene,
            // Settings
            commands::list_settings,
            // Media
            commands::list_images_in_dir,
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
            commands::write_file_content,
            commands::read_file_content,
            commands::get_local_network_info,
            commands::get_public_ip,
            commands::fetch_stock_quote,
            commands::fetch_github_stats,
            commands::export_config,
            commands::import_config,
        ])
        .run(tauri::generate_context!())
        .expect("Failed to start RetroFrame");
}

/// Set up the system tray icon and menu (PRD Section 7, 10).
fn setup_tray(app: &tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    use tauri::menu::{MenuBuilder, MenuItemBuilder};
    use tauri::tray::TrayIconBuilder;

    let show_item = MenuItemBuilder::with_id("show", "显示主窗口").build(app)?;
    let hide_item = MenuItemBuilder::with_id("hide", "隐藏所有窗口").build(app)?;
    let quit_item = MenuItemBuilder::with_id("quit", "退出").build(app)?;

    let menu = MenuBuilder::new(app)
        .item(&show_item)
        .item(&hide_item)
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
