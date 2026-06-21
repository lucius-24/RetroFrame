//! Tauri IPC command definitions.

use crate::database::album_repo::{Album, CreateAlbumInput, UpdateAlbumInput};
use crate::database::media_repo::MediaItem;
use crate::database::models::{CreateSceneInput, Scene, UpdateSceneInput};
use crate::database::widget_def_repo::WidgetDefinition;
use crate::database::widget_repo::WidgetInstance;
use crate::database::window_repo::{SaveWindowState, WindowState};
use crate::database::Database;
use crate::datasource::DataSourceAdapter;
use crate::error::AppResult;
use crate::media;
use crate::scene::SceneWithWidgets;
use crate::system::{self, MemoryInfo, SystemMetrics};
use tauri::State;

// ── App Info ──────────────────────────────────────────────────────

#[tauri::command]
pub fn greet(name: &str) -> String {
    format!("Hello, {}! Welcome to RetroFrame.", name)
}

#[tauri::command]
pub fn get_app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[tauri::command]
pub fn get_diagnostics(db: State<'_, Database>) -> AppResult<serde_json::Value> {
    let schema_version: i32 = db.with_conn(crate::database::settings_repo::schema_version)?;
    Ok(serde_json::json!({
        "app_version": env!("CARGO_PKG_VERSION"),
        "platform": std::env::consts::OS,
        "arch": std::env::consts::ARCH,
        "schema_version": schema_version,
        "db_path": db.path().display().to_string(),
    }))
}

// ── Scene Commands ────────────────────────────────────────────────

#[tauri::command]
pub fn list_scenes(db: State<'_, Database>) -> AppResult<Vec<Scene>> {
    db.with_conn(crate::database::scene_repo::list)
}

#[tauri::command]
pub fn get_scene(db: State<'_, Database>, id: String) -> AppResult<Scene> {
    db.with_conn(|c| crate::database::scene_repo::get_by_id(c, &id))
}

#[tauri::command]
pub fn create_scene(db: State<'_, Database>, input: CreateSceneInput) -> AppResult<Scene> {
    db.with_conn(|c| crate::database::scene_repo::create(c, input))
}

#[tauri::command]
pub fn update_scene(
    db: State<'_, Database>,
    id: String,
    input: UpdateSceneInput,
) -> AppResult<Scene> {
    db.with_conn(|c| crate::database::scene_repo::update(c, &id, input))
}

#[tauri::command]
pub fn delete_scene(db: State<'_, Database>, id: String) -> AppResult<()> {
    db.with_conn(|c| crate::database::scene_repo::delete(c, &id))
}

#[tauri::command]
pub fn load_scene(db: State<'_, Database>, scene_id: String) -> AppResult<SceneWithWidgets> {
    db.with_conn(|c| {
        let scene = crate::database::scene_repo::get_by_id(c, &scene_id)?;
        let widgets = crate::database::widget_repo::list_by_scene(c, &scene_id)?;
        Ok(SceneWithWidgets {
            scene_id: scene.id,
            scene_name: scene.name,
            description: scene.description,
            layout_mode: scene.layout_mode,
            monitor_id: scene.monitor_id,
            background_config: scene.background_config,
            widgets,
        })
    })
}

// ── Widget Commands ───────────────────────────────────────────────

#[tauri::command]
pub fn list_widget_instances(
    db: State<'_, Database>,
    scene_id: String,
) -> AppResult<Vec<WidgetInstance>> {
    db.with_conn(|c| crate::database::widget_repo::list_by_scene(c, &scene_id))
}

#[tauri::command]
pub fn list_widget_definitions(
    db: State<'_, Database>,
    category: Option<String>,
) -> AppResult<Vec<WidgetDefinition>> {
    db.with_conn(|c| match &category {
        Some(cat) => crate::database::widget_def_repo::list_by_category(c, cat),
        None => crate::database::widget_def_repo::list(c),
    })
}

#[tauri::command]
pub fn get_widget_definition(db: State<'_, Database>, id: String) -> AppResult<WidgetDefinition> {
    db.with_conn(|c| crate::database::widget_def_repo::get_by_id(c, &id))
}

// ── Album Commands ────────────────────────────────────────────────

#[tauri::command]
pub fn list_albums(db: State<'_, Database>) -> AppResult<Vec<Album>> {
    db.with_conn(crate::database::album_repo::list)
}

#[tauri::command]
pub fn create_album(db: State<'_, Database>, input: CreateAlbumInput) -> AppResult<Album> {
    db.with_conn(|c| crate::database::album_repo::create(c, input))
}

#[tauri::command]
pub fn update_album(
    db: State<'_, Database>,
    id: String,
    input: UpdateAlbumInput,
) -> AppResult<Album> {
    db.with_conn(|c| crate::database::album_repo::update(c, &id, input))
}

#[tauri::command]
pub fn delete_album(db: State<'_, Database>, id: String) -> AppResult<()> {
    db.with_conn(|c| crate::database::album_repo::delete(c, &id))
}

#[tauri::command]
pub fn list_media_items(db: State<'_, Database>, album_id: String) -> AppResult<Vec<MediaItem>> {
    db.with_conn(|c| crate::database::media_repo::list_by_album(c, &album_id))
}

#[tauri::command]
pub fn toggle_media_favorite(db: State<'_, Database>, id: String) -> AppResult<bool> {
    db.with_conn(|c| crate::database::media_repo::toggle_favorite(c, &id))
}

/// Scan a directory for media files and add them to an album.
#[tauri::command]
pub fn scan_album_directory(
    db: State<'_, Database>,
    album_id: String,
    directory: String,
) -> AppResult<Vec<MediaItem>> {
    let dir = std::path::PathBuf::from(&directory);
    let scanned = media::scan_directory(&dir);

    let items: Vec<MediaItem> = scanned
        .iter()
        .map(|s| MediaItem {
            id: crate::database::models::new_id(),
            album_id: album_id.clone(),
            file_path: s.path.to_string_lossy().to_string(),
            media_type: s.media_type.clone(),
            file_hash: None,
            width: None,
            height: None,
            duration: None,
            captured_at: None,
            metadata: "{}".into(),
            favorite: false,
            hidden: false,
            created_at: String::new(),
        })
        .collect();

    db.with_conn(|c| {
        for item in &items {
            crate::database::media_repo::insert(c, item)?;
        }
        crate::database::media_repo::list_by_album(c, &album_id)
    })
}

// ── Settings Commands ─────────────────────────────────────────────

#[tauri::command]
pub fn get_setting(db: State<'_, Database>, key: String) -> AppResult<Option<String>> {
    db.with_conn(|c| crate::database::settings_repo::get(c, &key))
}

#[tauri::command]
pub fn set_setting(db: State<'_, Database>, key: String, value: String) -> AppResult<()> {
    db.with_conn(|c| crate::database::settings_repo::set(c, &key, &value))
}

// ── Window Commands ───────────────────────────────────────────────

#[tauri::command]
pub fn list_window_states(db: State<'_, Database>) -> AppResult<Vec<WindowState>> {
    db.with_conn(crate::database::window_repo::list)
}

#[tauri::command]
pub fn get_window_state(db: State<'_, Database>, window_id: String) -> AppResult<WindowState> {
    db.with_conn(|c| crate::database::window_repo::get(c, &window_id))
}

#[tauri::command]
pub fn save_window_state(db: State<'_, Database>, input: SaveWindowState) -> AppResult<()> {
    db.with_conn(|c| crate::database::window_repo::save(c, &input))
}

#[tauri::command]
pub fn delete_window_state(db: State<'_, Database>, window_id: String) -> AppResult<()> {
    db.with_conn(|c| crate::database::window_repo::delete(c, &window_id))
}

// ── System Commands ───────────────────────────────────────────────

#[tauri::command]
pub fn get_system_metrics() -> SystemMetrics {
    system::collect_metrics()
}

#[tauri::command]
pub fn get_memory_info() -> MemoryInfo {
    system::get_memory_info()
}

#[tauri::command]
pub fn get_cpu_cores() -> usize {
    system::get_cpu_cores() as usize
}

// ── Data Source Commands ─────────────────────────────────────────

/// Fetch weather data via the weather adapter.
#[tauri::command]
pub fn fetch_weather(config: crate::datasource::DataSourceConfig) -> AppResult<serde_json::Value> {
    let adapter = crate::datasource::weather::WeatherAdapter;
    let result = adapter
        .fetch(&config)
        .map_err(|e| crate::error::AppError::DataSourceError(e.message))?;
    Ok(result.data)
}

/// Fetch and parse an RSS feed.
#[tauri::command]
pub fn fetch_rss(url: String, max_items: Option<usize>) -> AppResult<serde_json::Value> {
    let client = reqwest::blocking::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .build()
        .map_err(|e| crate::error::AppError::NetworkTimeout(e.to_string()))?;

    let body = client
        .get(&url)
        .send()
        .map_err(|e| crate::error::AppError::NetworkTimeout(e.to_string()))?
        .text()
        .map_err(|e| crate::error::AppError::DataSourceError(e.to_string()))?;

    let max = max_items.unwrap_or(10);
    let mut items = Vec::new();

    // Simple XML parsing for RSS items
    for item_xml in body.split("<item>").skip(1).take(max) {
        let title = extract_xml_tag(item_xml, "title").unwrap_or_default();
        let link = extract_xml_tag(item_xml, "link").unwrap_or_default();
        let description = extract_xml_tag(item_xml, "description").unwrap_or_default();
        let pub_date = extract_xml_tag(item_xml, "pubDate").unwrap_or_default();

        items.push(serde_json::json!({
            "title": sanitize_html(&title),
            "link": link,
            "description": sanitize_html(&description),
            "pub_date": pub_date,
        }));
    }

    Ok(serde_json::Value::Array(items))
}

/// Extract content between XML tags.
fn extract_xml_tag(xml: &str, tag: &str) -> Option<String> {
    let start_tag = format!("<{}>", tag);
    let end_tag = format!("</{}>", tag);
    let start = xml.find(&start_tag)? + start_tag.len();
    let end = xml.find(&end_tag)?;
    Some(xml[start..end].trim().to_string())
}

/// Strip HTML tags for safe display.
fn sanitize_html(input: &str) -> String {
    let mut result = String::new();
    let mut in_tag = false;
    for ch in input.chars() {
        match ch {
            '<' => in_tag = true,
            '>' => in_tag = false,
            _ if !in_tag => result.push(ch),
            _ => {}
        }
    }
    result.trim().to_string()
}

/// Fetch GitHub repo stats via public API (no token required for public repos).
#[tauri::command]
pub fn fetch_github_repo(owner: String, repo: String) -> AppResult<serde_json::Value> {
    let url = format!("https://api.github.com/repos/{}/{}", owner, repo);

    let client = reqwest::blocking::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .build()
        .map_err(|e| crate::error::AppError::NetworkTimeout(e.to_string()))?;

    let body = client
        .get(&url)
        .header("User-Agent", "RetroFrame/0.1.0")
        .send()
        .map_err(|e| crate::error::AppError::NetworkTimeout(e.to_string()))?
        .text()
        .map_err(|e| crate::error::AppError::DataSourceError(e.to_string()))?;

    let data: serde_json::Value = serde_json::from_str(&body)
        .map_err(|e| crate::error::AppError::DataSourceError(e.to_string()))?;

    Ok(serde_json::json!({
        "stars": data.get("stargazers_count").and_then(|v| v.as_u64()).unwrap_or(0),
        "forks": data.get("forks_count").and_then(|v| v.as_u64()).unwrap_or(0),
        "open_issues": data.get("open_issues_count").and_then(|v| v.as_u64()).unwrap_or(0),
        "watchers": data.get("watchers_count").and_then(|v| v.as_u64()).unwrap_or(0),
        "language": data.get("language").and_then(|v| v.as_str()).map(|s| s.to_string()),
        "updated_at": data.get("updated_at").and_then(|v| v.as_str()).unwrap_or("").to_string(),
    }))
}

// ── Scene Import/Export (PRD Section 9.15) ──────────────────────

/// Export a scene with all its widgets as JSON.
#[tauri::command]
pub fn export_scene(db: State<'_, Database>, scene_id: String) -> AppResult<serde_json::Value> {
    db.with_conn(|c| {
        let scene = crate::database::scene_repo::get_by_id(c, &scene_id)?;
        let widgets = crate::database::widget_repo::list_by_scene(c, &scene_id)?;
        Ok(serde_json::json!({
            "format": "retroframe.scene",
            "version": 1,
            "scene": scene,
            "widgets": widgets,
        }))
    })
}

/// Import a scene from JSON.
#[tauri::command]
pub fn import_scene(db: State<'_, Database>, data: serde_json::Value) -> AppResult<Scene> {
    let scene_data = data
        .get("scene")
        .ok_or_else(|| crate::error::AppError::InvalidConfig("Missing scene data".into()))?;
    let name = scene_data
        .get("name")
        .and_then(|v| v.as_str())
        .unwrap_or("Imported Scene");

    db.with_conn(|c| {
        let scene = crate::database::scene_repo::create(
            c,
            crate::database::models::CreateSceneInput {
                name: name.to_string(),
                description: scene_data
                    .get("description")
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string()),
                layout_mode: scene_data
                    .get("layout_mode")
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string()),
                monitor_id: None,
                background_config: scene_data
                    .get("background_config")
                    .and_then(|v| v.as_str())
                    .map(|s| s.to_string()),
                automation_config: None,
                is_default: None,
            },
        )?;

        if let Some(widgets) = data.get("widgets").and_then(|v| v.as_array()) {
            for w in widgets {
                if let (Some(wtype), Some(wname)) = (
                    w.get("widget_type").and_then(|v| v.as_str()),
                    w.get("name").and_then(|v| v.as_str()),
                ) {
                    let _ = crate::database::widget_repo::create(
                        c,
                        crate::database::widget_repo::CreateWidgetInput {
                            scene_id: scene.id.clone(),
                            widget_type: wtype.to_string(),
                            plugin_id: w
                                .get("plugin_id")
                                .and_then(|v| v.as_str())
                                .map(|s| s.to_string()),
                            name: Some(wname.to_string()),
                            x: w.get("x").and_then(|v| v.as_f64()),
                            y: w.get("y").and_then(|v| v.as_f64()),
                            width: w.get("width").and_then(|v| v.as_f64()),
                            height: w.get("height").and_then(|v| v.as_f64()),
                            z_index: w.get("z_index").and_then(|v| v.as_i64()).map(|v| v as i32),
                            style_config: w
                                .get("style_config")
                                .and_then(|v| v.as_str())
                                .map(|s| s.to_string()),
                            data_config: w
                                .get("data_config")
                                .and_then(|v| v.as_str())
                                .map(|s| s.to_string()),
                            behavior_config: w
                                .get("behavior_config")
                                .and_then(|v| v.as_str())
                                .map(|s| s.to_string()),
                            window_config: w
                                .get("window_config")
                                .and_then(|v| v.as_str())
                                .map(|s| s.to_string()),
                        },
                    );
                }
            }
        }

        crate::database::scene_repo::get_by_id(c, &scene.id)
    })
}

/// List all app settings.
#[tauri::command]
pub fn list_settings(db: State<'_, Database>) -> AppResult<Vec<(String, String)>> {
    db.with_conn(crate::database::settings_repo::list_all)
}

// ── Media / Album Commands ──────────────────────────────────────

/// List image files in a directory (for album playback).
/// Returns file paths as asset:// URLs for Tauri to load.
#[tauri::command]
pub fn list_images_in_dir(directory: String) -> AppResult<Vec<String>> {
    let dir = std::path::PathBuf::from(&directory);
    if !dir.is_dir() {
        return Err(crate::error::AppError::FileNotAccessible(format!(
            "Not a directory: {}",
            directory
        )));
    }

    let image_exts = ["jpg", "jpeg", "png", "gif", "webp", "apng", "bmp"];
    let mut images: Vec<String> = Vec::new();

    for entry in walkdir::WalkDir::new(&dir)
        .into_iter()
        .filter_map(|e| e.ok())
    {
        let path = entry.path();
        if path.is_file() {
            if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
                if image_exts.contains(&ext.to_lowercase().as_str()) {
                    images.push(path.to_string_lossy().to_string());
                }
            }
        }
    }

    images.sort();
    Ok(images)
}

/// Convert a local file path to a Tauri asset URL.
#[tauri::command]
pub fn path_to_asset_url(path: String) -> String {
    // Tauri 2 asset protocol: asset://localhost/<encoded-path>
    // On Windows, convert backslashes and drive letter
    let normalized = path.replace('\\', "/");
    format!("asset://localhost/{}", normalized)
}

// ── Disk Space (PRD Section 9.10) ──────────────────────────────

/// Get disk space info for all drives.
#[tauri::command]
pub fn get_disk_space() -> AppResult<Vec<serde_json::Value>> {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;

    let mut drives = Vec::new();

    // Get logical drives bitmask
    unsafe {
        let mask = windows::Win32::Storage::FileSystem::GetLogicalDrives();
        for i in 0..26 {
            if mask & (1 << i) != 0 {
                let letter = (b'A' + i) as char;
                let path = format!("{}:\\", letter);
                let path_w: Vec<u16> = OsStr::new(&path).encode_wide().chain(Some(0)).collect();

                let mut free_bytes: u64 = 0;
                let mut total_bytes: u64 = 0;
                let mut total_free: u64 = 0;

                let ok = windows::Win32::Storage::FileSystem::GetDiskFreeSpaceExW(
                    windows::core::PCWSTR(path_w.as_ptr()),
                    Some(&mut free_bytes),
                    Some(&mut total_bytes),
                    Some(&mut total_free),
                );

                if ok.is_ok() && total_bytes > 0 {
                    drives.push(serde_json::json!({
                        "drive": format!("{}:", letter),
                        "total": total_bytes,
                        "free": total_free,
                        "used": total_bytes - total_free,
                        "usage_percent": ((total_bytes - total_free) as f64 / total_bytes as f64 * 100.0).round(),
                        "total_display": format_bytes(total_bytes),
                        "used_display": format_bytes(total_bytes - total_free),
                        "free_display": format_bytes(total_free),
                    }));
                }
            }
        }
    }

    Ok(drives)
}

fn format_bytes(bytes: u64) -> String {
    if bytes >= 1_073_741_824 {
        format!("{:.1} GB", bytes as f64 / 1_073_741_824.0)
    } else if bytes >= 1_048_576 {
        format!("{:.1} MB", bytes as f64 / 1_048_576.0)
    } else {
        format!("{} B", bytes)
    }
}

// ── Network Speed IPC ──────────────────────────────────────────

/// Get current network speed (bytes/sec up/down).
#[tauri::command]
pub fn get_network_speed() -> crate::network::NetworkSpeed {
    crate::network::get_network_speed()
}

// ── HTTP Status Check ─────────────────────────────────────────

/// Check HTTP endpoint status. Returns status code and response time.
#[tauri::command]
pub fn check_http_status(url: String) -> AppResult<serde_json::Value> {
    let client = reqwest::blocking::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .build()
        .map_err(|e| crate::error::AppError::NetworkTimeout(e.to_string()))?;

    let start = std::time::Instant::now();
    let response = client
        .head(&url)
        .send()
        .map_err(|e| crate::error::AppError::NetworkTimeout(e.to_string()))?;
    let elapsed = start.elapsed().as_millis() as u64;

    Ok(serde_json::json!({
        "status": response.status().as_u16(),
        "response_time_ms": elapsed,
        "url": url,
    }))
}

// ── File System Operations ─────────────────────────────────────

/// Write content to a file (for scene export).
#[tauri::command]
pub fn write_file_content(path: String, content: String) -> AppResult<()> {
    std::fs::write(&path, &content)
        .map_err(|e| crate::error::AppError::FileNotAccessible(format!("{}: {}", path, e)))
}

/// Read content from a file (for scene import).
#[tauri::command]
pub fn read_file_content(path: String) -> AppResult<String> {
    std::fs::read_to_string(&path)
        .map_err(|e| crate::error::AppError::FileNotAccessible(format!("{}: {}", path, e)))
}

// ── Local IP ────────────────────────────────────────────────

/// Get local IP address and network info.
#[tauri::command]
pub fn get_local_network_info() -> AppResult<serde_json::Value> {
    let local_ip = local_ip_address::local_ip()
        .map(|ip| ip.to_string())
        .unwrap_or_else(|_| "未知".to_string());

    let local_ipv6 = local_ip_address::local_ipv6()
        .map(|ip| ip.to_string())
        .unwrap_or_else(|_| "未知".to_string());

    Ok(serde_json::json!({
        "local_ip": local_ip,
        "local_ipv6": local_ipv6,
    }))
}

// ── Scene Management Enhancements (PRD 9.15) ──────────────────

/// Copy a scene with all its widgets.
#[tauri::command]
pub fn copy_scene(db: State<'_, Database>, scene_id: String, new_name: String) -> AppResult<Scene> {
    db.with_conn(|c| {
        let original = crate::database::scene_repo::get_by_id(c, &scene_id)?;
        let widgets = crate::database::widget_repo::list_by_scene(c, &scene_id)?;

        let new_scene = crate::database::scene_repo::create(
            c,
            crate::database::models::CreateSceneInput {
                name: new_name,
                description: Some(original.description),
                layout_mode: Some(original.layout_mode),
                monitor_id: original.monitor_id,
                background_config: Some(original.background_config),
                automation_config: Some(original.automation_config),
                is_default: None,
            },
        )?;

        // Copy all widgets to new scene
        for w in &widgets {
            let _ = crate::database::widget_repo::create(
                c,
                crate::database::widget_repo::CreateWidgetInput {
                    scene_id: new_scene.id.clone(),
                    widget_type: w.widget_type.clone(),
                    plugin_id: w.plugin_id.clone(),
                    name: Some(w.name.clone()),
                    x: Some(w.x),
                    y: Some(w.y),
                    width: Some(w.width),
                    height: Some(w.height),
                    z_index: Some(w.z_index),
                    style_config: Some(w.style_config.clone()),
                    data_config: Some(w.data_config.clone()),
                    behavior_config: Some(w.behavior_config.clone()),
                    window_config: Some(w.window_config.clone()),
                },
            );
        }

        crate::database::scene_repo::get_by_id(c, &new_scene.id)
    })
}

/// Set a scene as default.
#[tauri::command]
pub fn set_default_scene(db: State<'_, Database>, scene_id: String) -> AppResult<()> {
    db.with_conn(|c| {
        // Clear all defaults
        c.execute("UPDATE scenes SET is_default = 0", [])
            .map_err(|e| crate::error::AppError::DatabaseError(e.to_string()))?;

        // Set new default
        c.execute(
            "UPDATE scenes SET is_default = 1 WHERE id = ?1",
            [scene_id],
        )
        .map_err(|e| crate::error::AppError::DatabaseError(e.to_string()))?;

        Ok(())
    })
}

// ── Public IP via cip.cc ─────────────────────────────────────

/// Get public IP from cip.cc (plain text API).
#[tauri::command]
pub fn get_public_ip() -> AppResult<String> {
    let client = reqwest::blocking::Client::builder()
        .timeout(std::time::Duration::from_secs(8))
        .build()
        .map_err(|e| crate::error::AppError::NetworkTimeout(e.to_string()))?;

    let resp = client
        .get("https://cip.cc")
        .header("User-Agent", "curl/7.0")
        .send()
        .map_err(|e| crate::error::AppError::NetworkTimeout(e.to_string()))?;

    let text = resp
        .text()
        .map_err(|e| crate::error::AppError::DataSourceError(e.to_string()))?;

    // Parse: "IP\t: xxx.xxx.xxx.xxx"
    for line in text.lines() {
        if line.contains("IP") && line.contains(':') {
            let parts: Vec<&str> = line.split(':').collect();
            if parts.len() >= 2 {
                let ip = parts[1].trim();
                if !ip.is_empty() {
                    return Ok(ip.to_string());
                }
            }
        }
    }

    Err(crate::error::AppError::DataSourceError("Failed to parse IP from cip.cc".into()))
}

// ── Stock Quote (Yahoo Finance) ─────────────────────────────

/// Fetch stock quote from Yahoo Finance (no API key needed).
#[tauri::command]
pub fn fetch_stock_quote(symbol: String) -> AppResult<serde_json::Value> {
    let url = format!(
        "https://query1.finance.yahoo.com/v8/finance/chart/{}?interval=1d&range=1d",
        symbol
    );

    let client = reqwest::blocking::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .build()
        .map_err(|e| crate::error::AppError::NetworkTimeout(e.to_string()))?;

    let resp = client
        .get(&url)
        .header("User-Agent", "Mozilla/5.0")
        .send()
        .map_err(|e| crate::error::AppError::NetworkTimeout(e.to_string()))?;

    let body: serde_json::Value = resp
        .json()
        .map_err(|e| crate::error::AppError::DataSourceError(e.to_string()))?;

    let result = body
        .get("chart")
        .and_then(|c| c.get("result"))
        .and_then(|r| r.as_array())
        .and_then(|a| a.first());

    if let Some(data) = result {
        let meta = data.get("meta").unwrap_or(&serde_json::Value::Null);
        let price = meta.get("regularMarketPrice").and_then(|v| v.as_f64()).unwrap_or(0.0);
        let prev_close = meta.get("previousClose").and_then(|v| v.as_f64()).unwrap_or(price);
        let change = price - prev_close;
        let change_pct = if prev_close > 0.0 { (change / prev_close) * 100.0 } else { 0.0 };

        Ok(serde_json::json!({
            "symbol": symbol,
            "price": price,
            "change": change,
            "change_percent": change_pct,
            "currency": meta.get("currency").and_then(|v| v.as_str()).unwrap_or("USD"),
        }))
    } else {
        Err(crate::error::AppError::DataSourceError(format!("No data for {}", symbol)))
    }
}

// ── GitHub PR/Commit Stats ──────────────────────────────────

/// Fetch GitHub repo PR and commit stats.
#[tauri::command]
pub fn fetch_github_stats(owner: String, repo: String) -> AppResult<serde_json::Value> {
    let client = reqwest::blocking::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .build()
        .map_err(|e| crate::error::AppError::NetworkTimeout(e.to_string()))?;

    // Fetch PRs
    let prs_url = format!("https://api.github.com/repos/{}/{}/pulls?state=open&per_page=1", owner, repo);
    let prs_resp = client.get(&prs_url).header("User-Agent", "RetroFrame").send();
    let open_prs = prs_resp
        .ok()
        .and_then(|r| r.headers().get("link").and_then(|l| l.to_str().ok()).map(|l| parse_link_last(l)))
        .unwrap_or(0);

    // Fetch recent commits
    let commits_url = format!("https://api.github.com/repos/{}/{}/commits?per_page=5", owner, repo);
    let commits_resp = client.get(&commits_url).header("User-Agent", "RetroFrame").send();
    let commits: Vec<serde_json::Value> = commits_resp
        .ok()
        .and_then(|r| r.json().ok())
        .unwrap_or_default();

    let recent_commits: Vec<serde_json::Value> = commits.iter().take(5).map(|c| {
        serde_json::json!({
            "sha": c.get("sha").and_then(|v| v.as_str()).map(|s| &s[..7]).unwrap_or(""),
            "message": c.get("commit").and_then(|c| c.get("message")).and_then(|v| v.as_str()).unwrap_or("").lines().next().unwrap_or(""),
            "date": c.get("commit").and_then(|c| c.get("author")).and_then(|a| a.get("date")).and_then(|v| v.as_str()).unwrap_or(""),
        })
    }).collect();

    Ok(serde_json::json!({
        "open_prs": open_prs,
        "recent_commits": recent_commits,
    }))
}

fn parse_link_last(link: &str) -> u32 {
    // Parse GitHub Link header to get last page number
    for part in link.split(',') {
        if part.contains("rel=\"last\"") {
            if let Some(page) = part.split("page=").nth(1) {
                if let Some(num) = page.split('&').next() {
                    return num.parse().unwrap_or(0);
                }
            }
        }
    }
    0
}

// ── Config Import/Export ────────────────────────────────────

/// Export all settings as JSON.
#[tauri::command]
pub fn export_config(db: State<'_, Database>) -> AppResult<serde_json::Value> {
    db.with_conn(|c| {
        let mut stmt = c
            .prepare("SELECT key, value FROM app_settings")
            .map_err(|e| crate::error::AppError::DatabaseError(e.to_string()))?;

        let settings: Vec<(String, String)> = stmt
            .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))
            .map_err(|e| crate::error::AppError::DatabaseError(e.to_string()))?
            .filter_map(|r| r.ok())
            .collect();

        let scenes = crate::database::scene_repo::list(c)?;

        Ok(serde_json::json!({
            "version": "1.0",
            "exported_at": chrono::Utc::now().to_rfc3339(),
            "settings": settings.into_iter().collect::<std::collections::HashMap<String, String>>(),
            "scenes": scenes.len(),
        }))
    })
}

/// Import settings from JSON.
#[tauri::command]
pub fn import_config(db: State<'_, Database>, data: serde_json::Value) -> AppResult<()> {
    if let Some(settings) = data.get("settings").and_then(|s| s.as_object()) {
        db.with_conn(|c| {
            for (key, value) in settings {
                if let Some(v) = value.as_str() {
                    let _ = crate::database::settings_repo::set(c, key, v);
                }
            }
            Ok(())
        })?;
    }
    Ok(())
}
