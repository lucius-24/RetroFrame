// ── Auto-start (PRD Section 10) ────────────────────────────────

use crate::error::AppResult;

/// Set or remove Windows auto-start registry entry.
#[tauri::command]
pub fn set_auto_start(enable: bool) -> AppResult<bool> {
    #[cfg(windows)]
    {
        let app_name = "RetroFrame";
        let key_path = format!("HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run");

        if enable {
            let exe = std::env::current_exe()
                .map_err(|e| crate::error::AppError::DataSourceError(e.to_string()))?;
            let exe_str = exe.to_string_lossy().to_string();

            let status = std::process::Command::new("reg")
                .args(["add", &key_path, "/v", app_name, "/t", "REG_SZ", "/d", &exe_str, "/f"])
                .status()
                .map_err(|e| crate::error::AppError::DataSourceError(e.to_string()))?;

            return Ok(status.success());
        } else {
            let status = std::process::Command::new("reg")
                .args(["delete", &key_path, "/v", app_name, "/f"])
                .status()
                .map_err(|e| crate::error::AppError::DataSourceError(e.to_string()))?;

            return Ok(!status.success());
        }
    }
    #[cfg(not(windows))]
    {
        Ok(false)
    }
}

/// Check if auto-start is enabled.
#[tauri::command]
pub fn is_auto_start_enabled() -> AppResult<bool> {
    #[cfg(windows)]
    {
        let app_name = "RetroFrame";
        let key_path = format!("HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run");

        let output = std::process::Command::new("reg")
            .args(["query", &key_path, "/v", app_name])
            .output()
            .map_err(|e| crate::error::AppError::DataSourceError(e.to_string()))?;

        return Ok(output.status.success());
    }
    #[cfg(not(windows))]
    {
        Ok(false)
    }
}
