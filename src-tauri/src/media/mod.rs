//! Media scanner — scan directories for supported media files (PRD Section 9.5).
//!
//! Supported formats: JPG, JPEG, PNG, WebP, GIF, APNG, MP4, WebM.
//! PRD: 文件损坏不会导致应用崩溃, 目录失效时有明确提示.

use std::path::{Path, PathBuf};

/// Supported image extensions.
const IMAGE_EXTS: &[&str] = &["jpg", "jpeg", "png", "webp", "gif", "apng"];
/// Supported video extensions.
const VIDEO_EXTS: &[&str] = &["mp4", "webm"];

/// Determine media type from file extension.
pub fn media_type_from_ext(ext: &str) -> Option<&'static str> {
    let ext = ext.to_lowercase();
    if IMAGE_EXTS.contains(&ext.as_str()) {
        Some("image")
    } else if VIDEO_EXTS.contains(&ext.as_str()) {
        Some("video")
    } else {
        None
    }
}

/// A discovered media file.
#[derive(Debug, Clone)]
pub struct ScannedMedia {
    pub path: PathBuf,
    pub media_type: String,
    pub file_name: String,
}

/// Scan a directory recursively for supported media files.
///
/// Returns a list of discovered media files.
/// Skips files that can't be read (PRD: 文件损坏不会导致应用崩溃).
pub fn scan_directory(dir: &Path) -> Vec<ScannedMedia> {
    let mut results = Vec::new();

    if !dir.is_dir() {
        tracing::warn!(path = %dir.display(), "Scan target is not a directory");
        return results;
    }

    match std::fs::read_dir(dir) {
        Ok(entries) => {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_dir() {
                    results.extend(scan_directory(&path));
                } else if path.is_file() {
                    if let Some(media) = scan_file(&path) {
                        results.push(media);
                    }
                }
            }
        }
        Err(e) => {
            tracing::error!(path = %dir.display(), error = %e, "Failed to read directory");
        }
    }

    results
}

/// Check a single file and return media info if it's a supported format.
fn scan_file(path: &Path) -> Option<ScannedMedia> {
    let ext = path.extension()?.to_str()?;
    let media_type = media_type_from_ext(ext)?;

    // Verify file is readable
    let metadata = std::fs::metadata(path).ok()?;
    if metadata.len() == 0 {
        return None;
    }

    Some(ScannedMedia {
        path: path.to_path_buf(),
        media_type: media_type.to_string(),
        file_name: path
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_default(),
    })
}

/// Scan multiple directories.
pub fn scan_directories(dirs: &[PathBuf]) -> Vec<ScannedMedia> {
    let mut results = Vec::new();
    for dir in dirs {
        results.extend(scan_directory(dir));
    }
    results
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_media_type() {
        assert_eq!(media_type_from_ext("jpg"), Some("image"));
        assert_eq!(media_type_from_ext("PNG"), Some("image"));
        assert_eq!(media_type_from_ext("mp4"), Some("video"));
        assert_eq!(media_type_from_ext("txt"), None);
        assert_eq!(media_type_from_ext("exe"), None);
    }

    #[test]
    fn test_scan_nonexistent() {
        let result = scan_directory(Path::new("/nonexistent/path"));
        assert!(result.is_empty());
    }
}
