//! Data source cache layer.
//!
//! In-memory cache with TTL for data source results.
//! Prevents excessive API calls (PRD Section 9.7, 21.14).

use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use super::DataSourceResult;

struct CacheEntry {
    result: DataSourceResult,
    inserted_at: Instant,
    ttl: Duration,
}

/// Thread-safe in-memory cache for data source results.
pub struct DataSourceCache {
    entries: Mutex<HashMap<String, CacheEntry>>,
}

impl DataSourceCache {
    pub fn new() -> Self {
        Self {
            entries: Mutex::new(HashMap::new()),
        }
    }

    /// Get a cached result if it exists and hasn't expired.
    pub fn get(&self, key: &str) -> Option<DataSourceResult> {
        let entries = self.entries.lock().ok()?;
        let entry = entries.get(key)?;

        if entry.inserted_at.elapsed() > entry.ttl {
            return None;
        }

        let mut result = entry.result.clone();
        result.cached = true;
        Some(result)
    }

    /// Get a cached result even if it has expired (stale fallback).
    ///
    /// 用于网络失败时回退到上次成功的数据（PRD 9.7: "网络失败时展示缓存"，
    /// PRD 20.4: "支持缓存最后成功数据"）。
    /// 返回的结果标记 `cached = true` 且 `stale = true`（通过 data 字段附加标记）。
    pub fn get_stale(&self, key: &str) -> Option<DataSourceResult> {
        let entries = self.entries.lock().ok()?;
        let entry = entries.get(key)?;
        let mut result = entry.result.clone();
        result.cached = true;
        // 在 data 中标记这是过期回退数据，前端可据此显示"使用缓存"提示
        if let Some(obj) = result.data.as_object_mut() {
            obj.insert("__stale__".into(), serde_json::json!(true));
        } else if !result.data.is_null() {
            // 非 object 数据，包装一层
            let original = result.data.clone();
            result.data = serde_json::json!({ "data": original, "__stale__": true });
        }
        Some(result)
    }

    /// 尝试获取新鲜缓存，失败则回退到过期缓存。
    ///
    /// 典型用法：`cache.get_or_stale(key)` 先返回新鲜数据，
    /// 若已过期则返回过期数据（仍优于无数据），若从未缓存则返回 None。
    pub fn get_or_stale(&self, key: &str) -> Option<DataSourceResult> {
        if let Some(fresh) = self.get(key) {
            return Some(fresh);
        }
        self.get_stale(key)
    }

    /// Store a result in the cache.
    pub fn set(&self, key: &str, result: DataSourceResult, ttl_ms: u64) {
        if let Ok(mut entries) = self.entries.lock() {
            entries.insert(
                key.to_string(),
                CacheEntry {
                    result,
                    inserted_at: Instant::now(),
                    ttl: Duration::from_millis(ttl_ms),
                },
            );
        }
    }

    /// Remove a specific entry.
    pub fn remove(&self, key: &str) {
        if let Ok(mut entries) = self.entries.lock() {
            entries.remove(key);
        }
    }

    /// Clear all entries.
    pub fn clear(&self) {
        if let Ok(mut entries) = self.entries.lock() {
            entries.clear();
        }
    }

    /// Remove expired entries.
    pub fn cleanup(&self) {
        if let Ok(mut entries) = self.entries.lock() {
            entries.retain(|_, entry| entry.inserted_at.elapsed() <= entry.ttl);
        }
    }
}

impl Default for DataSourceCache {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn make_result(data: &str) -> DataSourceResult {
        DataSourceResult {
            success: true,
            data: serde_json::json!({ "value": data }),
            status_code: Some(200),
            cached: false,
            fetched_at: "2024-01-01T00:00:00Z".into(),
            latency_ms: 100,
        }
    }

    #[test]
    fn test_cache_hit() {
        let cache = DataSourceCache::new();
        cache.set("k1", make_result("hello"), 60000);
        let result = cache.get("k1").unwrap();
        assert!(result.cached);
        assert_eq!(result.data["value"], "hello");
    }

    #[test]
    fn test_cache_miss() {
        let cache = DataSourceCache::new();
        assert!(cache.get("nonexistent").is_none());
    }

    #[test]
    fn test_cache_expired() {
        let cache = DataSourceCache::new();
        cache.set("k1", make_result("old"), 1); // 1ms TTL
        std::thread::sleep(std::time::Duration::from_millis(10));
        assert!(cache.get("k1").is_none());
    }

    #[test]
    fn test_cache_remove() {
        let cache = DataSourceCache::new();
        cache.set("k1", make_result("val"), 60000);
        cache.remove("k1");
        assert!(cache.get("k1").is_none());
    }

    #[test]
    fn test_stale_fallback_after_expiry() {
        // PRD 20.4: 网络失败时展示缓存（最后成功数据）
        let cache = DataSourceCache::new();
        cache.set("k1", make_result("old_data"), 1); // 1ms TTL
        std::thread::sleep(std::time::Duration::from_millis(10));

        // get 返回 None（已过期）
        assert!(cache.get("k1").is_none());
        // get_stale 返回过期数据
        let stale = cache.get_stale("k1").expect("应返回过期缓存");
        assert!(stale.cached);
        assert_eq!(stale.data["value"], "old_data");
        assert_eq!(stale.data["__stale__"], true);

        // get_or_stale 优先返回过期数据而非 None
        let fallback = cache.get_or_stale("k1").expect("应回退到过期缓存");
        assert!(fallback.cached);
    }

    #[test]
    fn test_get_or_stale_returns_fresh_first() {
        let cache = DataSourceCache::new();
        cache.set("k1", make_result("fresh"), 60000);
        let result = cache.get_or_stale("k1").unwrap();
        assert_eq!(result.data["value"], "fresh");
        // 新鲜数据不应有 __stale__ 标记
        assert!(result.data.get("__stale__").is_none());
    }
}
