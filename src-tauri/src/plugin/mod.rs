//! Plugin protocol (PRD Section 9.19).
//!
//! MVP: internal plugin protocol only, no third-party execution.
//! Defines manifest format, permission model, and plugin types.

use serde::{Deserialize, Serialize};

/// Plugin type.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum PluginType {
    Widget,
    DataSource,
    Theme,
    Automation,
    Importer,
}

/// Plugin permission.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Permission {
    Network(String),   // domain whitelist
    LocalFile(String), // path pattern
    SystemStatus,
    Clipboard,
    Notification,
    Audio,
    DataStorage,
    ExternalProcess,
}

/// Plugin manifest (PRD Section 9.19).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PluginManifest {
    pub id: String,
    pub name: String,
    pub version: String,
    #[serde(rename = "type")]
    pub plugin_type: PluginType,
    pub entry: String,
    pub permissions: Vec<String>,
    pub min_app_version: String,
    pub description: Option<String>,
    pub author: Option<String>,
}

/// Validate a plugin manifest.
pub fn validate_manifest(manifest: &PluginManifest) -> Result<(), String> {
    // ID must be reverse-domain style
    if !manifest.id.contains('.') {
        return Err("Plugin ID must use reverse-domain format (e.g., com.example.plugin)".into());
    }

    // Version must be semver-like
    if manifest.version.split('.').count() < 2 {
        return Err("Plugin version must be semver (e.g., 1.0.0)".into());
    }

    // Entry must not be empty
    if manifest.entry.is_empty() {
        return Err("Plugin entry point is required".into());
    }

    // Warn on dangerous permissions
    for perm in &manifest.permissions {
        if perm.contains("external_process") {
            tracing::warn!(
                plugin = manifest.id,
                "Plugin requests external_process permission — high risk"
            );
        }
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_valid_manifest() {
        let manifest = PluginManifest {
            id: "com.retroframe.example".into(),
            name: "Example".into(),
            version: "1.0.0".into(),
            plugin_type: PluginType::Widget,
            entry: "dist/index.js".into(),
            permissions: vec!["network:https://api.example.com".into()],
            min_app_version: "0.1.0".into(),
            description: None,
            author: None,
        };
        assert!(validate_manifest(&manifest).is_ok());
    }

    #[test]
    fn test_invalid_id() {
        let manifest = PluginManifest {
            id: "bad-id".into(),
            name: "Bad".into(),
            version: "1.0.0".into(),
            plugin_type: PluginType::Widget,
            entry: "index.js".into(),
            permissions: vec![],
            min_app_version: "0.1.0".into(),
            description: None,
            author: None,
        };
        assert!(validate_manifest(&manifest).is_err());
    }

    #[test]
    fn test_empty_entry() {
        let manifest = PluginManifest {
            id: "com.test.plugin".into(),
            name: "Test".into(),
            version: "1.0.0".into(),
            plugin_type: PluginType::DataSource,
            entry: "".into(),
            permissions: vec![],
            min_app_version: "0.1.0".into(),
            description: None,
            author: None,
        };
        assert!(validate_manifest(&manifest).is_err());
    }
}
