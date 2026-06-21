//! Unified error model (PRD Section 21.6, 21.8).
//!
//! All errors convert to `AppError` with stable error codes for frontend.

use serde::Serialize;

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("Window not found: {0}")]
    WindowNotFound(String),

    #[error("Database error: {0}")]
    DatabaseError(String),

    #[error("Invalid configuration: {0}")]
    InvalidConfig(String),

    #[error("Network timeout: {0}")]
    NetworkTimeout(String),

    #[error("Authentication failed: {0}")]
    AuthFailed(String),

    #[error("File not accessible: {0}")]
    FileNotAccessible(String),

    #[error("Plugin permission denied: {0}")]
    PluginPermissionDenied(String),

    #[error("Scene error: {0}")]
    SceneError(String),

    #[error("Widget error: {0}")]
    WidgetError(String),

    #[error("Data source error: {0}")]
    DataSourceError(String),

    #[error("IO error: {0}")]
    IoError(#[from] std::io::Error),

    #[error("Serialization error: {0}")]
    SerdeError(#[from] serde_json::Error),
}

#[derive(Debug, Serialize, Clone)]
pub struct AppErrorResponse {
    pub code: String,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub details: Option<serde_json::Value>,
}

impl AppError {
    pub fn code(&self) -> &'static str {
        match self {
            AppError::WindowNotFound(_) => "WINDOW_NOT_FOUND",
            AppError::DatabaseError(_) => "DATABASE_ERROR",
            AppError::InvalidConfig(_) => "INVALID_CONFIG",
            AppError::NetworkTimeout(_) => "NETWORK_TIMEOUT",
            AppError::AuthFailed(_) => "AUTH_FAILED",
            AppError::FileNotAccessible(_) => "FILE_NOT_ACCESSIBLE",
            AppError::PluginPermissionDenied(_) => "PLUGIN_PERMISSION_DENIED",
            AppError::SceneError(_) => "SCENE_ERROR",
            AppError::WidgetError(_) => "WIDGET_ERROR",
            AppError::DataSourceError(_) => "DATASOURCE_ERROR",
            AppError::IoError(_) => "IO_ERROR",
            AppError::SerdeError(_) => "SERDE_ERROR",
        }
    }

    pub fn to_response(&self) -> AppErrorResponse {
        AppErrorResponse {
            code: self.code().to_string(),
            message: self.to_string(),
            details: None,
        }
    }
}

impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        self.to_response().serialize(serializer)
    }
}

pub type AppResult<T> = Result<T, AppError>;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_error_codes() {
        assert_eq!(
            AppError::WindowNotFound("main".into()).code(),
            "WINDOW_NOT_FOUND"
        );
        assert_eq!(
            AppError::DatabaseError("conn".into()).code(),
            "DATABASE_ERROR"
        );
        assert_eq!(
            AppError::InvalidConfig("field".into()).code(),
            "INVALID_CONFIG"
        );
    }

    #[test]
    fn test_error_serialization() {
        let err = AppError::WindowNotFound("widget-1".into());
        let json = serde_json::to_string(&err).unwrap();
        assert!(json.contains("WINDOW_NOT_FOUND"));
    }
}
