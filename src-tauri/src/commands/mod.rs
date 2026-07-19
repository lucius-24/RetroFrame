//! Tauri IPC command definitions.

use crate::audio_spectrum::{AudioSpectrumFrame, AudioSpectrumState};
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
use std::io::Write;
use std::path::Path;
use tauri::{Manager, State};

const MAX_CONFIG_BYTES: usize = 8 * 1024 * 1024;

/// Start or switch the shared native audio analyzer. Repeated calls for the
/// same source reuse the existing stream, allowing scene and desktop widgets
/// to consume one capture pipeline.
#[tauri::command]
pub fn start_audio_spectrum(
    source: String,
    state: State<'_, AudioSpectrumState>,
) -> Result<AudioSpectrumFrame, String> {
    state.start(&source)
}

/// Return the most recent FFT frame without blocking on audio I/O.
#[tauri::command]
pub fn get_audio_spectrum(state: State<'_, AudioSpectrumState>) -> AudioSpectrumFrame {
    state.snapshot()
}

/// Release one spectrum consumer and stop capture after the final consumer
/// leaves demo/preview mode or unmounts.
#[tauri::command]
pub fn stop_audio_spectrum(state: State<'_, AudioSpectrumState>) -> AudioSpectrumFrame {
    state.release()
}

fn atomic_write(path: &Path, content: &[u8]) -> AppResult<()> {
    let parent = path
        .parent()
        .ok_or_else(|| crate::error::AppError::FileNotAccessible("目标路径缺少父目录".into()))?;
    let file_name = path
        .file_name()
        .ok_or_else(|| crate::error::AppError::FileNotAccessible("目标路径缺少文件名".into()))?;
    let temporary = parent.join(format!(
        ".{}.{}.tmp",
        file_name.to_string_lossy(),
        uuid::Uuid::new_v4()
    ));

    let result = (|| -> std::io::Result<()> {
        let mut file = std::fs::OpenOptions::new()
            .create_new(true)
            .write(true)
            .open(&temporary)?;
        file.write_all(content)?;
        file.sync_all()?;

        #[cfg(windows)]
        {
            use std::os::windows::ffi::OsStrExt;
            use windows::core::PCWSTR;
            use windows::Win32::Storage::FileSystem::{
                MoveFileExW, MOVEFILE_REPLACE_EXISTING, MOVEFILE_WRITE_THROUGH,
            };
            let from: Vec<u16> = temporary.as_os_str().encode_wide().chain(Some(0)).collect();
            let to: Vec<u16> = path.as_os_str().encode_wide().chain(Some(0)).collect();
            unsafe {
                MoveFileExW(
                    PCWSTR(from.as_ptr()),
                    PCWSTR(to.as_ptr()),
                    MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH,
                )
                .map_err(std::io::Error::other)?;
            }
        }
        #[cfg(not(windows))]
        {
            std::fs::rename(&temporary, path)?;
        }
        Ok(())
    })();

    if result.is_err() {
        let _ = std::fs::remove_file(&temporary);
    }
    result.map_err(crate::error::AppError::IoError)
}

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
    let diag =
        crate::diagnostics::collect_diagnostics(schema_version, db.path().display().to_string());

    // 显示器信息
    let monitors = crate::system::list_monitors();

    let recent_errors = crate::diagnostics::get_recent_errors(20);

    Ok(serde_json::json!({
        "app_version": diag.app_version,
        "platform": diag.platform,
        "arch": diag.arch,
        "schema_version": diag.schema_version,
        "db_path": crate::diagnostics::redact_sensitive(&diag.db_path),
        "log_directory": crate::diagnostics::redact_sensitive(&diag.log_directory),
        "uptime_seconds": diag.uptime_seconds,
        "memory_total_mb": diag.memory_total_mb,
        "memory_used_mb": diag.memory_used_mb,
        "cpu_cores": diag.cpu_cores,
        "rust_version": diag.rust_version,
        "collected_at": diag.collected_at,
        "webview2_version": crate::diagnostics::get_webview2_version(),
        "monitors": monitors,
        "recent_errors": recent_errors,
        "plugin_status": crate::diagnostics::get_plugin_status(),
        "data_source_status": crate::diagnostics::get_data_source_status(),
    }))
}

/// 导出诊断包：把诊断 JSON + 日志文件打包到用户选择的路径，强制过 redact_sensitive 脱敏。
#[tauri::command]
pub fn export_diagnostic_package(
    app: tauri::AppHandle,
    db: State<'_, Database>,
) -> AppResult<String> {
    use tauri_plugin_dialog::DialogExt;

    let schema_version: i32 = db.with_conn(crate::database::settings_repo::schema_version)?;
    let diag =
        crate::diagnostics::collect_diagnostics(schema_version, db.path().display().to_string());

    // 收集诊断 JSON（脱敏）
    let diag_json = serde_json::to_string_pretty(&diag).unwrap_or_default();
    let diag_redacted = crate::diagnostics::redact_sensitive(&diag_json);

    let logs_redacted = crate::diagnostics::collect_log_excerpt(4);

    let bundle = format!(
        "# RetroFrame Diagnostic Bundle\n# Collected: {}\n# App Version: {}\n\n\
         ===== DIAGNOSTICS =====\n{}\n\n===== LOGS =====\n{}\n",
        diag.collected_at, diag.app_version, diag_redacted, logs_redacted
    );

    // 通过 dialog 让用户选择保存路径
    let file_path = app
        .dialog()
        .file()
        .add_filter("Text", &["txt"])
        .set_file_name(format!(
            "retroframe-diagnostic-{}.txt",
            chrono::Local::now().format("%Y%m%d-%H%M%S")
        ))
        .blocking_save_file();

    match file_path {
        Some(path) => {
            let path_str = path.to_string();
            atomic_write(Path::new(&path_str), bundle.as_bytes())?;
            Ok(path_str)
        }
        None => Err(crate::error::AppError::InvalidConfig("用户取消保存".into())),
    }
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
pub fn save_scene_widgets(
    db: State<'_, Database>,
    scene_id: String,
    widgets: Vec<crate::database::widget_repo::SaveSceneWidgetInput>,
) -> AppResult<Vec<WidgetInstance>> {
    db.with_conn(|connection| {
        crate::database::widget_repo::save_scene_widgets(connection, &scene_id, &widgets)
    })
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
///
/// 异步 + 批量插入：目录扫描放 spawn_blocking，DB 写入用事务批量 insert
/// （PRD 21.9: "Batch operations, no per-row commits"）。
#[tauri::command]
pub async fn scan_album_directory(
    db: State<'_, Database>,
    album_id: String,
    directory: String,
) -> AppResult<Vec<MediaItem>> {
    // 扫描目录放 spawn_blocking（同步 I/O）
    let scanned = tokio::task::spawn_blocking(move || {
        let dir = std::path::PathBuf::from(&directory);
        media::scan_directory(&dir)
    })
    .await
    .map_err(|e| crate::error::AppError::DataSourceError(format!("spawn_blocking join: {}", e)))?;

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

    // 批量插入（单事务，DB Mutex 持有时间最短）
    db.with_conn(|c| {
        crate::database::media_repo::insert_batch(c, &items)?;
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

/// Restore the native widget surface after creation, resize, or session resume.
/// Windows backdrop effects are composed behind WebView CSS, so the HWND must
/// own the outer contour and non-client chrome must remain disabled.
#[tauri::command]
pub fn repair_widget_window_surface(window: tauri::WebviewWindow, radius: f64) -> AppResult<()> {
    if !radius.is_finite() || !(1.0..=128.0).contains(&radius) {
        return Err(crate::error::AppError::InvalidConfig(
            "组件窗口圆角必须在 1 到 128 之间".into(),
        ));
    }

    window.set_decorations(false).map_err(|error| {
        crate::error::AppError::WidgetError(format!("恢复组件无边框窗口失败: {error}"))
    })?;
    window.set_shadow(false).map_err(|error| {
        crate::error::AppError::WidgetError(format!("关闭组件窗口阴影失败: {error}"))
    })?;

    #[cfg(target_os = "windows")]
    {
        use windows::Win32::Foundation::{BOOL, HWND};
        use windows::Win32::Graphics::Dwm::{
            DwmSetWindowAttribute, DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_ROUND,
        };
        use windows::Win32::Graphics::Gdi::{CreateRoundRectRgn, DeleteObject, SetWindowRgn};

        let size = window.outer_size().map_err(|error| {
            crate::error::AppError::WidgetError(format!("读取组件窗口尺寸失败: {error}"))
        })?;
        let scale = window.scale_factor().map_err(|error| {
            crate::error::AppError::WidgetError(format!("读取组件窗口缩放比例失败: {error}"))
        })?;
        let diameter = ((radius * scale * 2.0).round() as i32).max(2);
        let width = i32::try_from(size.width).unwrap_or(i32::MAX - 1);
        let height = i32::try_from(size.height).unwrap_or(i32::MAX - 1);
        let tauri_hwnd = window.hwnd().map_err(|error| {
            crate::error::AppError::WidgetError(format!("读取组件窗口句柄失败: {error}"))
        })?;
        // Tauri and the direct Windows bindings can resolve to different
        // windows-core versions; the native pointer is the stable ABI boundary.
        let hwnd = HWND(tauri_hwnd.0);

        // GDI regions exclude their right and bottom bounds, hence the extra
        // physical pixel keeps the last edge from being clipped.
        unsafe {
            let region = CreateRoundRectRgn(0, 0, width + 1, height + 1, diameter, diameter);
            if region.is_invalid() {
                return Err(crate::error::AppError::WidgetError(
                    "创建组件窗口圆角区域失败".into(),
                ));
            }

            if SetWindowRgn(hwnd, region, BOOL(1)) == 0 {
                // SetWindowRgn owns the region only after a successful call.
                let _ = DeleteObject(region);
                return Err(crate::error::AppError::WidgetError(
                    "应用组件窗口圆角区域失败".into(),
                ));
            }

            // On Windows 11 the system backdrop is rendered by DWM outside
            // WebView CSS. Opting into DWM rounding makes Acrylic obey the
            // same native outer contour. Older Windows versions simply ignore
            // this attribute and continue using the GDI region above.
            let corner_preference = DWMWCP_ROUND;
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_WINDOW_CORNER_PREFERENCE,
                &corner_preference as *const _ as *const std::ffi::c_void,
                std::mem::size_of_val(&corner_preference) as u32,
            );
        }
    }

    #[cfg(not(target_os = "windows"))]
    let _ = (window, radius);

    Ok(())
}

// ── System Commands ───────────────────────────────────────────────

#[tauri::command]
pub async fn get_system_metrics() -> SystemMetrics {
    system::collect_metrics().await
}

#[tauri::command]
pub fn get_memory_info() -> MemoryInfo {
    system::get_memory_info()
}

#[tauri::command]
pub fn get_cpu_cores() -> usize {
    system::get_cpu_cores() as usize
}

/// Fetch the current user's Codex rate-limit windows through the local Codex
/// app-server. Authentication remains entirely owned by Codex.
#[tauri::command]
pub async fn get_codex_usage() -> AppResult<crate::datasource::codex_usage::CodexUsageSnapshot> {
    tokio::task::spawn_blocking(crate::datasource::codex_usage::fetch_codex_usage)
        .await
        .map_err(|error| {
            crate::error::AppError::DataSourceError(format!("spawn_blocking join: {error}"))
        })?
        .map_err(crate::error::AppError::DataSourceError)
}

// ── Data Source Commands ─────────────────────────────────────────

/// Fetch weather data via the weather adapter.
///
/// 异步 + spawn_blocking：weather adapter 内部用 reqwest::blocking，
/// 直接在 IPC worker 上调用会阻塞 worker 整个超时周期（最长 10s）。
/// 通过 spawn_blocking 把阻塞调用丢到 tokio 阻塞线程池，IPC worker
/// 立即释放，可继续处理其他命令（PRD 21.13: 不阻塞主线程）。
#[tauri::command]
pub async fn fetch_weather(
    config: crate::datasource::DataSourceConfig,
) -> AppResult<serde_json::Value> {
    let adapter = crate::datasource::weather::WeatherAdapter;
    let result = tokio::task::spawn_blocking(move || adapter.fetch(&config))
        .await
        .map_err(|e| {
            crate::error::AppError::DataSourceError(format!("spawn_blocking join: {}", e))
        })?
        .map_err(|e| crate::error::AppError::DataSourceError(e.message))?;
    Ok(result.data)
}

// ── Data Source Center (P1-4, PRD 6.4) ────────────────────────────

#[tauri::command]
pub fn list_data_sources(
    db: State<'_, Database>,
) -> AppResult<Vec<crate::database::data_source_repo::DataSource>> {
    db.with_conn(crate::database::data_source_repo::list)
}

#[tauri::command]
pub fn create_data_source(
    db: State<'_, Database>,
    input: crate::database::data_source_repo::CreateDataSourceInput,
) -> AppResult<crate::database::data_source_repo::DataSource> {
    db.with_conn(|c| crate::database::data_source_repo::create(c, input))
}

#[tauri::command]
pub fn update_data_source(
    db: State<'_, Database>,
    id: String,
    input: crate::database::data_source_repo::UpdateDataSourceInput,
) -> AppResult<crate::database::data_source_repo::DataSource> {
    db.with_conn(|c| crate::database::data_source_repo::update(c, &id, input))
}

#[tauri::command]
pub fn delete_data_source(db: State<'_, Database>, id: String) -> AppResult<()> {
    db.with_conn(|c| crate::database::data_source_repo::delete(c, &id))
}

/// 测试数据源连接（PRD 20.4: "支持连接测试"、"请求有超时"、"请求失败有错误信息"）。
///
/// 根据 type 字段选择适配器，执行一次 fetch，返回成功/失败与延迟。
#[tauri::command]
pub async fn test_data_source(db: State<'_, Database>, id: String) -> AppResult<serde_json::Value> {
    let ds = db.with_conn(|c| crate::database::data_source_repo::get_by_id(c, &id))?;

    // 解析 config JSON 到 DataSourceConfig
    let config: crate::datasource::DataSourceConfig =
        serde_json::from_str(&ds.config).map_err(|e| {
            crate::error::AppError::InvalidConfig(format!("Parse data source config: {}", e))
        })?;

    let start = std::time::Instant::now();
    let source_type = ds.source_type.clone();
    let result = match source_type.as_str() {
        "http" | "weather" => {
            // http/weather adapter 内部用 reqwest::blocking，必须用 spawn_blocking
            // 避免阻塞 IPC worker。
            let st = source_type.clone();
            tokio::task::spawn_blocking(move || {
                if st == "http" {
                    let adapter = crate::datasource::http_adapter::HttpAdapter;
                    adapter.test(&config)
                } else {
                    let adapter = crate::datasource::weather::WeatherAdapter;
                    adapter.test(&config)
                }
            })
            .await
            .map_err(|e| {
                crate::error::AppError::DataSourceError(format!("spawn_blocking join: {}", e))
            })?
        }
        _ => {
            // 未知类型：直接尝试异步 HTTP GET（如果 config 有 url）
            let url = config.url.as_deref().ok_or_else(|| {
                crate::error::AppError::InvalidConfig(format!(
                    "Unknown data source type '{}' and no url in config",
                    ds.source_type
                ))
            })?;
            let client = reqwest::Client::builder()
                .timeout(std::time::Duration::from_millis(
                    config.timeout_ms.unwrap_or(5000) as u64,
                ))
                .build()
                .map_err(|e| {
                    crate::error::AppError::DataSourceError(format!("Client build: {}", e))
                })?;
            let resp =
                client.get(url).send().await.map_err(|e| {
                    crate::error::AppError::DataSourceError(format!("Request: {}", e))
                })?;
            let status = resp.status().as_u16();
            return Ok(serde_json::json!({
                "success": (200..400).contains(&status),
                "message": format!("HTTP {} - {}ms", status, start.elapsed().as_millis()),
                "latency_ms": start.elapsed().as_millis(),
                "status_code": status,
            }));
        }
    };

    match result {
        Ok(test_result) => {
            // 测试成功，记录 last_success_at
            let _ = db.with_conn(|c| crate::database::data_source_repo::record_success(c, &id));
            Ok(serde_json::json!({
                "success": test_result.success,
                "message": test_result.message,
                "latency_ms": test_result.latency_ms,
            }))
        }
        Err(e) => {
            // 测试失败，记录 last_error
            let _ = db
                .with_conn(|c| crate::database::data_source_repo::record_error(c, &id, &e.message));
            Err(crate::error::AppError::DataSourceError(format!(
                "{}: {}",
                e.code, e.message
            )))
        }
    }
}

/// Fetch and parse an RSS feed.
#[tauri::command]
pub async fn fetch_rss(url: String, max_items: Option<usize>) -> AppResult<serde_json::Value> {
    let url =
        crate::security::validate_http_url(&url).map_err(crate::error::AppError::InvalidConfig)?;
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(5))
        .build()
        .map_err(|e| crate::error::AppError::NetworkTimeout(e.to_string()))?;

    let body = client
        .get(&url)
        .send()
        .await
        .map_err(|e| crate::error::AppError::NetworkTimeout(e.to_string()))?
        .text()
        .await
        .map_err(|e| crate::error::AppError::DataSourceError(e.to_string()))?;

    let max = max_items.unwrap_or(10);
    let mut items = Vec::new();

    // Simple XML parsing for RSS items
    for item_xml in body.split("<item>").skip(1).take(max) {
        let title = extract_xml_tag(item_xml, "title").unwrap_or_default();
        let link = extract_xml_tag(item_xml, "link")
            .and_then(|value| crate::security::validate_http_url(&value).ok())
            .map(|value| value.to_string())
            .unwrap_or_default();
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
pub async fn fetch_github_repo(owner: String, repo: String) -> AppResult<serde_json::Value> {
    let url = format!("https://api.github.com/repos/{}/{}", owner, repo);

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(5))
        .build()
        .map_err(|e| crate::error::AppError::NetworkTimeout(e.to_string()))?;

    let body = client
        .get(&url)
        .header("User-Agent", "RetroFrame/1.0.0")
        .send()
        .await
        .map_err(|e| crate::error::AppError::NetworkTimeout(e.to_string()))?
        .text()
        .await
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
///
/// 异步 + spawn_blocking：walkdir 是同步阻塞 I/O，对大目录（数千文件）
/// 可能阻塞 IPC worker 数秒。丢到 spawn_blocking 线程池执行，IPC worker
/// 立即释放（PRD 21.13: 不阻塞主线程）。
#[tauri::command]
pub async fn list_images_in_dir(
    app: tauri::AppHandle,
    directory: String,
) -> AppResult<Vec<String>> {
    let images = tokio::task::spawn_blocking(move || -> AppResult<Vec<String>> {
        let dir = std::path::PathBuf::from(&directory);
        if !dir.is_dir() {
            return Err(crate::error::AppError::FileNotAccessible(format!(
                "Not a directory: {}",
                directory
            )));
        }

        // 支持图片 + 视频混播（PRD 9.5, 20.2: "可扫描图片和视频"）
        let image_exts = ["jpg", "jpeg", "png", "gif", "webp", "apng", "bmp"];
        let video_exts = ["mp4", "webm", "mov", "mkv", "avi", "m4v"];
        let mut images: Vec<String> = Vec::new();

        for entry in walkdir::WalkDir::new(&dir)
            .into_iter()
            .filter_map(|e| e.ok())
        {
            let path = entry.path();
            if path.is_file() {
                if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
                    let ext_lower = ext.to_lowercase();
                    if image_exts.contains(&ext_lower.as_str())
                        || video_exts.contains(&ext_lower.as_str())
                    {
                        images.push(path.to_string_lossy().to_string());
                    }
                }
            }
        }

        images.sort();
        Ok(images)
    })
    .await
    .map_err(|e| {
        crate::error::AppError::DataSourceError(format!("spawn_blocking join: {}", e))
    })??;

    let scope = app.asset_protocol_scope();
    for image in &images {
        scope.allow_file(image).map_err(|e| {
            crate::error::AppError::FileNotAccessible(format!("Failed to authorize media: {}", e))
        })?;
    }
    Ok(images)
}

#[tauri::command]
pub fn authorize_media_file(app: tauri::AppHandle, path: String) -> AppResult<String> {
    let canonical = std::path::PathBuf::from(&path)
        .canonicalize()
        .map_err(|e| {
            crate::error::AppError::FileNotAccessible(format!("Invalid media path: {}", e))
        })?;
    if !canonical.is_file() {
        return Err(crate::error::AppError::FileNotAccessible(
            "Media path is not a file".into(),
        ));
    }
    const MEDIA_EXTENSIONS: &[&str] = &[
        "jpg", "jpeg", "png", "gif", "webp", "apng", "bmp", "mp4", "webm", "mov", "mkv", "avi",
        "m4v", "ogg",
    ];
    let extension = canonical
        .extension()
        .and_then(|value| value.to_str())
        .map(str::to_ascii_lowercase)
        .unwrap_or_default();
    if !MEDIA_EXTENSIONS.contains(&extension.as_str()) {
        return Err(crate::error::AppError::FileNotAccessible(
            "Unsupported media type".into(),
        ));
    }
    app.asset_protocol_scope()
        .allow_file(&canonical)
        .map_err(|e| {
            crate::error::AppError::FileNotAccessible(format!("Failed to authorize media: {}", e))
        })?;
    Ok(canonical.to_string_lossy().into_owned())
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
pub async fn check_http_status(url: String) -> AppResult<serde_json::Value> {
    let url =
        crate::security::validate_http_url(&url).map_err(crate::error::AppError::InvalidConfig)?;
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(5))
        .build()
        .map_err(|e| crate::error::AppError::NetworkTimeout(e.to_string()))?;

    let start = std::time::Instant::now();
    let response = client
        .head(&url)
        .send()
        .await
        .map_err(|e| crate::error::AppError::NetworkTimeout(e.to_string()))?;
    let elapsed = start.elapsed().as_millis() as u64;

    Ok(serde_json::json!({
        "status": response.status().as_u16(),
        "response_time_ms": elapsed,
        "url": url.as_str(),
    }))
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
        c.execute("UPDATE scenes SET is_default = 1 WHERE id = ?1", [scene_id])
            .map_err(|e| crate::error::AppError::DatabaseError(e.to_string()))?;

        Ok(())
    })
}

// ── Public IP via cip.cc ─────────────────────────────────────

/// Get public IP from cip.cc (plain text API).
#[tauri::command]
pub async fn get_public_ip() -> AppResult<String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(5))
        .build()
        .map_err(|e| crate::error::AppError::NetworkTimeout(e.to_string()))?;

    let resp = client
        .get("https://cip.cc")
        .header("User-Agent", "curl/7.0")
        .send()
        .await
        .map_err(|e| crate::error::AppError::NetworkTimeout(e.to_string()))?;

    let text = resp
        .text()
        .await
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

    Err(crate::error::AppError::DataSourceError(
        "Failed to parse IP from cip.cc".into(),
    ))
}

// ── Stock Quote (Yahoo Finance) ─────────────────────────────

/// Fetch stock quote from Yahoo Finance (no API key needed).
#[tauri::command]
pub async fn fetch_stock_quote(symbol: String) -> AppResult<serde_json::Value> {
    let url = format!(
        "https://query1.finance.yahoo.com/v8/finance/chart/{}?interval=1d&range=1d",
        symbol
    );

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(5))
        .build()
        .map_err(|e| crate::error::AppError::NetworkTimeout(e.to_string()))?;

    let resp = client
        .get(&url)
        .header("User-Agent", "Mozilla/5.0")
        .send()
        .await
        .map_err(|e| crate::error::AppError::NetworkTimeout(e.to_string()))?;

    let body: serde_json::Value = resp
        .json()
        .await
        .map_err(|e| crate::error::AppError::DataSourceError(e.to_string()))?;

    let result = body
        .get("chart")
        .and_then(|c| c.get("result"))
        .and_then(|r| r.as_array())
        .and_then(|a| a.first());

    if let Some(data) = result {
        let meta = data.get("meta").unwrap_or(&serde_json::Value::Null);
        let price = meta
            .get("regularMarketPrice")
            .and_then(|v| v.as_f64())
            .unwrap_or(0.0);
        let prev_close = meta
            .get("previousClose")
            .and_then(|v| v.as_f64())
            .unwrap_or(price);
        let change = price - prev_close;
        let change_pct = if prev_close > 0.0 {
            (change / prev_close) * 100.0
        } else {
            0.0
        };

        Ok(serde_json::json!({
            "symbol": symbol,
            "price": price,
            "change": change,
            "change_percent": change_pct,
            "currency": meta.get("currency").and_then(|v| v.as_str()).unwrap_or("USD"),
        }))
    } else {
        Err(crate::error::AppError::DataSourceError(format!(
            "No data for {}",
            symbol
        )))
    }
}

// ── GitHub PR/Commit Stats ──────────────────────────────────

/// Fetch GitHub repo PR and commit stats.
#[tauri::command]
pub async fn fetch_github_stats(owner: String, repo: String) -> AppResult<serde_json::Value> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(5))
        .build()
        .map_err(|e| crate::error::AppError::NetworkTimeout(e.to_string()))?;

    // Fetch PRs
    let prs_url = format!(
        "https://api.github.com/repos/{}/{}/pulls?state=open&per_page=1",
        owner, repo
    );
    let prs_resp = client
        .get(&prs_url)
        .header("User-Agent", "RetroFrame")
        .send()
        .await;
    let open_prs = prs_resp
        .ok()
        .and_then(|r| {
            r.headers()
                .get("link")
                .and_then(|l| l.to_str().ok())
                .map(parse_link_last)
        })
        .unwrap_or(0);

    // Fetch recent commits
    let commits_url = format!(
        "https://api.github.com/repos/{}/{}/commits?per_page=5",
        owner, repo
    );
    let commits_resp = client
        .get(&commits_url)
        .header("User-Agent", "RetroFrame")
        .send()
        .await;
    let commits: Vec<serde_json::Value> = match commits_resp {
        Ok(r) => r.json::<Vec<serde_json::Value>>().await.unwrap_or_default(),
        Err(_) => Vec::new(),
    };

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

// ── YouTube & Bilibili Stats ───────────────────────────────

/// Fetch YouTube channel stats (subscribers, views, video count).
/// Uses the public channel page and extracts data from embedded JSON.
/// No API key required.
#[tauri::command]
pub async fn fetch_youtube_stats(channel_id: String) -> AppResult<serde_json::Value> {
    let url = format!("https://www.youtube.com/{}", channel_id);

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(8))
        .build()
        .map_err(|e| crate::error::AppError::NetworkTimeout(e.to_string()))?;

    let body = client
        .get(&url)
        .header(
            "User-Agent",
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        )
        .header("Accept-Language", "en-US,en;q=0.9")
        .send()
        .await
        .map_err(|e| crate::error::AppError::NetworkTimeout(e.to_string()))?
        .text()
        .await
        .map_err(|e| crate::error::AppError::DataSourceError(e.to_string()))?;

    // Extract subscriberCount, viewCount, videoCount from embedded JSON
    let extract_json_value = |key: &str| -> Option<String> {
        let search = format!("\"{}\":\"", key);
        if let Some(start) = body.find(&search) {
            let rest = &body[start + search.len()..];
            if let Some(end) = rest.find('"') {
                return Some(rest[..end].to_string());
            }
        }
        None
    };

    let extract_title = || -> Option<String> {
        if let Some(start) = body.find("<title>") {
            let rest = &body[start + 7..];
            if let Some(end) = rest.find("</title>") {
                return Some(rest[..end].trim().to_string());
            }
        }
        None
    };

    // Try to extract subscriber count from meta tag or embedded data
    let subscribers = extract_json_value("subscriberCountText")
        .or_else(|| {
            // Fallback: search for "xxx subscribers" pattern in HTML
            if let Some(pos) = body.find("subscriberCount") {
                let rest = &body[pos..pos.min(body.len())];
                let num_search = rest.find("\"simpleText\":\"");
                if let Some(ns) = num_search {
                    let s = &rest[ns + 14..];
                    if let Some(e) = s.find('"') {
                        return Some(s[..e].to_string());
                    }
                }
            }
            None
        })
        .unwrap_or_default();

    let view_count = extract_json_value("viewCount").unwrap_or_default();
    let video_count = extract_json_value("videoCount").unwrap_or_default();
    let title = extract_title().unwrap_or_else(|| channel_id.clone());

    // Parse subscriber text to number (e.g. "1.23M subscribers" -> 1230000)
    let parse_count = |text: &str| -> u64 {
        let cleaned: String = text
            .chars()
            .filter(|c| {
                c.is_ascii_digit()
                    || *c == '.'
                    || *c == 'K'
                    || *c == 'k'
                    || *c == 'M'
                    || *c == 'm'
                    || *c == 'B'
                    || *c == 'b'
            })
            .collect();
        let trimmed = cleaned.trim();
        if trimmed.is_empty() {
            return 0;
        }
        let multiplier = if trimmed.ends_with('K') || trimmed.ends_with('k') {
            1_000.0
        } else if trimmed.ends_with('M') || trimmed.ends_with('m') {
            1_000_000.0
        } else if trimmed.ends_with('B') || trimmed.ends_with('b') {
            1_000_000_000.0
        } else {
            1.0
        };
        let num_str =
            &trimmed[..trimmed
                .len()
                .saturating_sub(if multiplier > 1.0 { 1 } else { 0 })];
        num_str.parse::<f64>().unwrap_or(0.0) as u64 * multiplier as u64
    };

    Ok(serde_json::json!({
        "title": title,
        "subscribers": subscribers,
        "subscriber_count": parse_count(&subscribers),
        "views": view_count,
        "view_count": view_count.parse::<u64>().unwrap_or(0),
        "videos": video_count,
        "video_count": video_count.parse::<u64>().unwrap_or(0),
        "channel_id": channel_id,
    }))
}

/// Fetch stable public Bilibili stats (followers, following, archive count).
/// Likes and aggregate views were removed because the legacy public endpoint
/// now returns an empty payload and must not be represented as a real zero.
#[tauri::command]
pub async fn fetch_bilibili_stats(uid: String) -> AppResult<serde_json::Value> {
    let uid = uid.trim();
    if uid.is_empty() || uid.len() > 20 || !uid.bytes().all(|byte| byte.is_ascii_digit()) {
        return Err(crate::error::AppError::InvalidConfig(
            "B站 UID 必须是纯数字".into(),
        ));
    }

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(8))
        .build()
        .map_err(|e| crate::error::AppError::NetworkTimeout(e.to_string()))?;

    // Fetch follower stats
    let stat_url = format!("https://api.bilibili.com/x/relation/stat?vmid={}", uid);
    let stat_resp = client
        .get(&stat_url)
        .header(
            "User-Agent",
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        )
        .send()
        .await
        .map_err(|e| crate::error::AppError::NetworkTimeout(e.to_string()))?
        .error_for_status()
        .map_err(|e| crate::error::AppError::DataSourceError(e.to_string()))?;

    let stat_data: serde_json::Value = stat_resp
        .json()
        .await
        .map_err(|e| crate::error::AppError::DataSourceError(e.to_string()))?;

    if stat_data.get("code").and_then(|value| value.as_i64()) != Some(0) {
        let message = stat_data
            .get("message")
            .and_then(|value| value.as_str())
            .unwrap_or("未知错误");
        return Err(crate::error::AppError::DataSourceError(format!(
            "B站粉丝接口返回异常: {}",
            message
        )));
    }
    let relation = stat_data.get("data").unwrap_or(&serde_json::Value::Null);

    // The public card endpoint currently supplies profile data and archive
    // count without relying on the risk-controlled space/upstat endpoints.
    let card_url = format!("https://api.bilibili.com/x/web-interface/card?mid={}", uid);
    let card_resp = client
        .get(&card_url)
        .header(
            "User-Agent",
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        )
        .header("Referer", format!("https://space.bilibili.com/{}", uid))
        .send()
        .await;

    let card_data = match card_resp {
        Ok(resp) if resp.status().is_success() => resp
            .json::<serde_json::Value>()
            .await
            .ok()
            .filter(|payload| payload.get("code").and_then(|value| value.as_i64()) == Some(0)),
        _ => None,
    };
    let card_root = card_data
        .as_ref()
        .and_then(|payload| payload.get("data"))
        .unwrap_or(&serde_json::Value::Null);
    let card = card_root.get("card").unwrap_or(&serde_json::Value::Null);

    Ok(serde_json::json!({
        "name": card.get("name").and_then(|v| v.as_str()).unwrap_or(""),
        "face": card.get("face").and_then(|v| v.as_str()).unwrap_or(""),
        "level": card.get("level_info").and_then(|v| v.get("current_level")).and_then(|v| v.as_i64()).unwrap_or(0),
        "followers": relation.get("follower").and_then(|v| v.as_i64()).unwrap_or(0),
        "following": relation.get("following").and_then(|v| v.as_i64()).unwrap_or(0),
        "archives": card_root.get("archive_count").and_then(|v| v.as_i64()),
        "uid": uid,
    }))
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
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| crate::error::AppError::DatabaseError(e.to_string()))?;

        let (safe_settings, omitted_settings): (Vec<_>, Vec<_>) = settings
            .into_iter()
            .partition(|(key, _)| !is_sensitive_setting_key(key));

        let scenes = crate::database::scene_repo::list(c)?;

        Ok(serde_json::json!({
            "version": "1.0",
            "exported_at": chrono::Utc::now().to_rfc3339(),
            "settings": safe_settings.into_iter().collect::<std::collections::HashMap<String, String>>(),
            "omitted_sensitive_settings": omitted_settings.into_iter().map(|(key, _)| key).collect::<Vec<_>>(),
            "scenes": scenes.len(),
        }))
    })
}

fn is_sensitive_setting_key(key: &str) -> bool {
    let normalized = key.to_ascii_lowercase();
    [
        "password",
        "secret",
        "token",
        "api_key",
        "apikey",
        "credential",
    ]
    .iter()
    .any(|marker| normalized.contains(marker))
}

fn validate_imported_settings(data: &serde_json::Value) -> AppResult<Vec<(String, String)>> {
    if data.get("version").and_then(|value| value.as_str()) != Some("1.0") {
        return Err(crate::error::AppError::InvalidConfig(
            "不支持的配置版本".into(),
        ));
    }
    let settings = data
        .get("settings")
        .and_then(|value| value.as_object())
        .ok_or_else(|| crate::error::AppError::InvalidConfig("缺少 settings 对象".into()))?;
    if settings.len() > 500 {
        return Err(crate::error::AppError::InvalidConfig(
            "配置项数量超过限制".into(),
        ));
    }
    let mut total_size = 0usize;
    settings
        .iter()
        .map(|(key, value)| {
            if key.is_empty()
                || key.len() > 128
                || !key
                    .chars()
                    .all(|character| character.is_ascii_alphanumeric() || "._-".contains(character))
            {
                return Err(crate::error::AppError::InvalidConfig(format!(
                    "无效的配置键: {}",
                    key
                )));
            }
            if is_sensitive_setting_key(key) {
                return Err(crate::error::AppError::InvalidConfig(format!(
                    "不允许导入敏感配置键: {}",
                    key
                )));
            }
            let value = value.as_str().ok_or_else(|| {
                crate::error::AppError::InvalidConfig(format!("配置值必须是字符串: {}", key))
            })?;
            if value.len() > 1024 * 1024 {
                return Err(crate::error::AppError::InvalidConfig(format!(
                    "配置值过大: {}",
                    key
                )));
            }
            total_size = total_size
                .saturating_add(key.len())
                .saturating_add(value.len());
            if total_size > MAX_CONFIG_BYTES {
                return Err(crate::error::AppError::InvalidConfig(
                    "配置内容超过 8 MB 限制".into(),
                ));
            }
            Ok((key.clone(), value.to_string()))
        })
        .collect()
}

/// Import settings from JSON.
#[tauri::command]
pub fn import_config(db: State<'_, Database>, data: serde_json::Value) -> AppResult<()> {
    let validated = validate_imported_settings(&data)?;
    db.with_conn(|connection| {
        let transaction = connection
            .unchecked_transaction()
            .map_err(|error| crate::error::AppError::DatabaseError(error.to_string()))?;
        for (key, value) in validated {
            crate::database::settings_repo::set(&transaction, &key, &value)?;
        }
        transaction
            .commit()
            .map_err(|error| crate::error::AppError::DatabaseError(error.to_string()))?;
        Ok(())
    })
}

#[cfg(test)]
mod config_import_tests {
    use super::{atomic_write, is_sensitive_setting_key, validate_imported_settings};

    #[test]
    fn accepts_exported_config_shape() {
        let data = serde_json::json!({
            "version": "1.0",
            "settings": { "theme": "\"crt-terminal\"", "low_power": "\"false\"" }
        });
        let settings = validate_imported_settings(&data).expect("valid config");
        assert_eq!(settings.len(), 2);
    }

    #[test]
    fn rejects_invalid_version_keys_and_value_types() {
        assert!(validate_imported_settings(&serde_json::json!({
            "version": "2.0", "settings": {}
        }))
        .is_err());
        assert!(validate_imported_settings(&serde_json::json!({
            "version": "1.0", "settings": { "../secret": "value" }
        }))
        .is_err());
        assert!(validate_imported_settings(&serde_json::json!({
            "version": "1.0", "settings": { "theme": { "nested": true } }
        }))
        .is_err());
        assert!(validate_imported_settings(&serde_json::json!({
            "version": "1.0", "settings": { "github_token": "\"secret\"" }
        }))
        .is_err());
        assert!(is_sensitive_setting_key("service.api_key"));
        assert!(!is_sensitive_setting_key("theme"));
    }

    #[test]
    fn atomic_write_replaces_complete_files_without_leaving_temporary_data() {
        let directory =
            std::env::temp_dir().join(format!("retroframe-atomic-write-{}", std::process::id()));
        std::fs::create_dir_all(&directory).unwrap();
        let path = directory.join("config.json");

        atomic_write(&path, b"first").unwrap();
        atomic_write(&path, b"second").unwrap();

        assert_eq!(std::fs::read(&path).unwrap(), b"second");
        assert_eq!(std::fs::read_dir(&directory).unwrap().count(), 1);
        std::fs::remove_dir_all(directory).unwrap();
    }
}

/// Export settings through a native save dialog, without exposing arbitrary write access.
#[tauri::command]
pub fn export_config_file(app: tauri::AppHandle, db: State<'_, Database>) -> AppResult<String> {
    use tauri_plugin_dialog::DialogExt;

    let content = serde_json::to_string_pretty(&export_config(db)?)
        .map_err(|e| crate::error::AppError::InvalidConfig(e.to_string()))?;
    let selected = app
        .dialog()
        .file()
        .add_filter("JSON", &["json"])
        .set_file_name("retroframe-config.json")
        .blocking_save_file()
        .ok_or_else(|| crate::error::AppError::InvalidConfig("用户取消导出".into()))?;
    let path = selected
        .into_path()
        .map_err(|e| crate::error::AppError::FileNotAccessible(format!("无效的导出路径: {}", e)))?;
    atomic_write(&path, content.as_bytes())?;
    Ok(path.to_string_lossy().into_owned())
}

/// Import settings through a native file dialog with size and JSON validation.
#[tauri::command]
pub fn import_config_file(app: tauri::AppHandle, db: State<'_, Database>) -> AppResult<String> {
    use tauri_plugin_dialog::DialogExt;

    let selected = app
        .dialog()
        .file()
        .add_filter("JSON", &["json"])
        .blocking_pick_file()
        .ok_or_else(|| crate::error::AppError::InvalidConfig("用户取消导入".into()))?;
    let path = selected
        .into_path()
        .map_err(|e| crate::error::AppError::FileNotAccessible(format!("无效的导入路径: {}", e)))?;
    let metadata = std::fs::metadata(&path)
        .map_err(|e| crate::error::AppError::FileNotAccessible(e.to_string()))?;
    if metadata.len() > MAX_CONFIG_BYTES as u64 {
        return Err(crate::error::AppError::InvalidConfig(
            "配置文件不能超过 8 MB".into(),
        ));
    }
    let content = std::fs::read_to_string(&path)
        .map_err(|e| crate::error::AppError::FileNotAccessible(e.to_string()))?;
    let data = serde_json::from_str(&content)
        .map_err(|e| crate::error::AppError::InvalidConfig(format!("配置 JSON 无效: {}", e)))?;
    import_config(db, data)?;
    Ok(path.to_string_lossy().into_owned())
}

// ── Updater (P0-3, PRD Section 16) ──────────────────────────────────

fn updater_is_configured(app: &tauri::AppHandle) -> bool {
    let updater = app.config().plugins.0.get("updater");
    let has_public_key = updater
        .and_then(|config| config.get("pubkey"))
        .and_then(|value| value.as_str())
        .is_some_and(|value| !value.trim().is_empty());
    let has_endpoint = updater
        .and_then(|config| config.get("endpoints"))
        .and_then(|value| value.as_array())
        .is_some_and(|endpoints| !endpoints.is_empty());
    has_public_key && has_endpoint
}

#[tauri::command]
pub fn get_update_configuration(app: tauri::AppHandle) -> serde_json::Value {
    let configured = updater_is_configured(&app);
    serde_json::json!({
        "configured": configured,
        "message": if configured {
            "可检查在线更新"
        } else {
            "当前版本使用手动安装包更新"
        }
    })
}

/// 检查应用更新。
///
/// 当 `tauri.conf.json` 中 `updater.pubkey` 或 `endpoints` 为空时，
/// 返回 `configured: false`，前端据此显示"未配置更新源"。
#[tauri::command]
pub async fn check_for_updates(app: tauri::AppHandle) -> AppResult<serde_json::Value> {
    if !updater_is_configured(&app) {
        return Ok(serde_json::json!({
            "available": false,
            "configured": false,
            "current_version": env!("CARGO_PKG_VERSION"),
            "message": "未配置更新源（pubkey/endpoints 为空）"
        }));
    }

    let updater = tauri_plugin_updater::UpdaterExt::updater(&app).map_err(|e| {
        crate::error::AppError::DataSourceError(format!("Updater init failed: {}", e))
    })?;

    match updater.check().await {
        Ok(Some(update)) => Ok(serde_json::json!({
            "available": true,
            "configured": true,
            "version": update.version,
            "current_version": env!("CARGO_PKG_VERSION"),
            "date": update.date.map(|d| d.to_string()).unwrap_or_default(),
            "body": update.body,
        })),
        Ok(None) => Ok(serde_json::json!({
            "available": false,
            "configured": true,
            "current_version": env!("CARGO_PKG_VERSION"),
            "message": "已是最新版本"
        })),
        Err(e) => Err(crate::error::AppError::DataSourceError(format!(
            "Update check failed: {}",
            e
        ))),
    }
}

/// 下载并安装已检查到的更新。安装完成后应用会自动重启。
#[tauri::command]
pub async fn install_update(app: tauri::AppHandle) -> AppResult<()> {
    if !updater_is_configured(&app) {
        return Err(crate::error::AppError::InvalidConfig(
            "当前版本未配置在线更新，请使用安装包更新".into(),
        ));
    }
    let updater = tauri_plugin_updater::UpdaterExt::updater(&app).map_err(|e| {
        crate::error::AppError::DataSourceError(format!("Updater init failed: {}", e))
    })?;

    let update = updater
        .check()
        .await
        .map_err(|e| {
            crate::error::AppError::DataSourceError(format!("Update check failed: {}", e))
        })?
        .ok_or_else(|| crate::error::AppError::InvalidConfig("没有可安装的更新".into()))?;

    // download_and_install 需要两个回调：on_chunk (下载进度) 与 on_download_finish
    update
        .download_and_install(|_chunk_len, _total| {}, || {})
        .await
        .map_err(|e| crate::error::AppError::DataSourceError(format!("Install failed: {}", e)))?;

    Ok(())
}
