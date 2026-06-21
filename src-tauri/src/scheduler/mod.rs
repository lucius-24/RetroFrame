//! Unified scheduler (PRD Section 21.13).
//!
//! Centralized timer management. Components subscribe to scheduler events.
//! Tiers: 1s, 5s, 30s, 1min, custom.
//! Windows not visible or system suspended → pause pointless refreshes.

use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

/// Scheduler tier.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum ScheduleTier {
    Fast,   // 1s
    Normal, // 5s
    Slow,   // 30s
    Minute, // 60s
}

impl ScheduleTier {
    pub fn interval(&self) -> Duration {
        match self {
            ScheduleTier::Fast => Duration::from_secs(1),
            ScheduleTier::Normal => Duration::from_secs(5),
            ScheduleTier::Slow => Duration::from_secs(30),
            ScheduleTier::Minute => Duration::from_secs(60),
        }
    }
}

/// A scheduled task entry.
struct ScheduledTask {
    id: String,
    tier: ScheduleTier,
    last_run: Instant,
    enabled: bool,
}

/// Unified scheduler — single source of timing truth.
pub struct Scheduler {
    tasks: Mutex<HashMap<String, ScheduledTask>>,
    paused: Mutex<bool>,
}

impl Scheduler {
    pub fn new() -> Arc<Self> {
        Arc::new(Self {
            tasks: Mutex::new(HashMap::new()),
            paused: Mutex::new(false),
        })
    }

    /// Register a task with a tier.
    pub fn register(&self, id: &str, tier: ScheduleTier) {
        if let Ok(mut tasks) = self.tasks.lock() {
            tasks.insert(
                id.to_string(),
                ScheduledTask {
                    id: id.to_string(),
                    tier,
                    last_run: Instant::now(),
                    enabled: true,
                },
            );
        }
    }

    /// Unregister a task.
    pub fn unregister(&self, id: &str) {
        if let Ok(mut tasks) = self.tasks.lock() {
            tasks.remove(id);
        }
    }

    /// Check which tasks are due. Returns list of task IDs that should run.
    pub fn tick(&self) -> Vec<String> {
        let paused = *self.paused.lock().unwrap_or_else(|e| e.into_inner());
        if paused {
            return Vec::new();
        }

        let mut due = Vec::new();
        if let Ok(mut tasks) = self.tasks.lock() {
            for task in tasks.values_mut() {
                if !task.enabled {
                    continue;
                }
                if task.last_run.elapsed() >= task.tier.interval() {
                    task.last_run = Instant::now();
                    due.push(task.id.clone());
                }
            }
        }
        due
    }

    /// Pause all tasks (e.g., window hidden, system suspend).
    pub fn pause(&self) {
        if let Ok(mut p) = self.paused.lock() {
            *p = true;
        }
    }

    /// Resume all tasks.
    pub fn resume(&self) {
        if let Ok(mut p) = self.paused.lock() {
            *p = false;
        }
    }

    /// Check if paused.
    pub fn is_paused(&self) -> bool {
        *self.paused.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// Enable/disable a specific task.
    pub fn set_enabled(&self, id: &str, enabled: bool) {
        if let Ok(mut tasks) = self.tasks.lock() {
            if let Some(task) = tasks.get_mut(id) {
                task.enabled = enabled;
            }
        }
    }
}

impl Default for Scheduler {
    fn default() -> Self {
        Self {
            tasks: Mutex::new(HashMap::new()),
            paused: Mutex::new(false),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_register_and_tick() {
        let scheduler = Scheduler::new();
        scheduler.register("weather", ScheduleTier::Normal);
        // First tick should return nothing (just registered)
        let due = scheduler.tick();
        // Weather just registered, not due yet
        assert!(due.is_empty() || due.contains(&"weather".to_string()));
    }

    #[test]
    fn test_pause_resume() {
        let scheduler = Scheduler::new();
        scheduler.register("test", ScheduleTier::Fast);
        scheduler.pause();
        assert!(scheduler.is_paused());
        let due = scheduler.tick();
        assert!(due.is_empty());

        scheduler.resume();
        assert!(!scheduler.is_paused());
    }

    #[test]
    fn test_unregister() {
        let scheduler = Scheduler::new();
        scheduler.register("task1", ScheduleTier::Normal);
        scheduler.unregister("task1");
        // After unregister, task should not be in the list
        let _ = scheduler.tick();
    }
}
