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
}
