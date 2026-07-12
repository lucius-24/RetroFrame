/**
 * Shared visibility-aware scheduler.
 * Components using the same interval share one browser timer, which avoids
 * dozens of duplicate wake-ups when the widget center renders every preview.
 */

import { useEffect, useRef } from "react";

type ScheduledCallback = () => void | Promise<void>;

interface ScheduleBucket {
  callbacks: Set<ScheduledCallback>;
  timer: ReturnType<typeof setInterval> | null;
  lastRunAt: number;
}

const buckets = new Map<number, ScheduleBucket>();
let visibilityListenerAttached = false;

function run(callback: ScheduledCallback) {
  try {
    const result = callback();
    if (result instanceof Promise) void result.catch(() => {});
  } catch {
    // Individual polling failures are handled by the component. One callback
    // must never prevent the remaining subscribers from running.
  }
}

function tick(bucket: ScheduleBucket, intervalMs: number, force = false) {
  const now = Date.now();
  const lowPower = document.documentElement.dataset.lowPower === "enabled";
  if (!force && lowPower && now - bucket.lastRunAt < intervalMs * 3) return;
  bucket.lastRunAt = now;
  bucket.callbacks.forEach(run);
}

function startBucket(intervalMs: number, bucket: ScheduleBucket) {
  if (bucket.timer !== null || document.hidden || bucket.callbacks.size === 0) return;
  bucket.timer = setInterval(() => tick(bucket, intervalMs), intervalMs);
}

function stopBucket(bucket: ScheduleBucket) {
  if (bucket.timer === null) return;
  clearInterval(bucket.timer);
  bucket.timer = null;
}

function handleVisibilityChange() {
  buckets.forEach((bucket, intervalMs) => {
    if (document.hidden) {
      stopBucket(bucket);
    } else {
      tick(bucket, intervalMs, true);
      startBucket(intervalMs, bucket);
    }
  });
}

function ensureVisibilityListener() {
  if (visibilityListenerAttached) return;
  document.addEventListener("visibilitychange", handleVisibilityChange);
  visibilityListenerAttached = true;
}

function removeVisibilityListenerIfIdle() {
  if (buckets.size !== 0 || !visibilityListenerAttached) return;
  document.removeEventListener("visibilitychange", handleVisibilityChange);
  visibilityListenerAttached = false;
}

function subscribe(intervalMs: number, callback: ScheduledCallback) {
  ensureVisibilityListener();
  let bucket = buckets.get(intervalMs);
  if (!bucket) {
    bucket = { callbacks: new Set(), timer: null, lastRunAt: Date.now() };
    buckets.set(intervalMs, bucket);
  }
  bucket.callbacks.add(callback);
  startBucket(intervalMs, bucket);

  return () => {
    const current = buckets.get(intervalMs);
    if (!current) return;
    current.callbacks.delete(callback);
    if (current.callbacks.size === 0) {
      stopBucket(current);
      buckets.delete(intervalMs);
      removeVisibilityListenerIfIdle();
    }
  };
}

export function useScheduler(
  callback: ScheduledCallback,
  intervalMs: number,
  options?: { immediate?: boolean },
): void {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;
  const immediate = options?.immediate ?? false;

  useEffect(() => {
    let inFlight = false;
    const subscriber = () => {
      if (inFlight) return;
      const result = callbackRef.current();
      if (result instanceof Promise) {
        inFlight = true;
        return result.finally(() => {
          inFlight = false;
        });
      }
      return result;
    };
    if (immediate && !document.hidden) run(subscriber);
    return subscribe(intervalMs, subscriber);
  }, [intervalMs, immediate]);
}

export function getActiveSchedulerStats() {
  return {
    bucketCount: buckets.size,
    subscriberCount: [...buckets.values()].reduce(
      (total, bucket) => total + bucket.callbacks.size,
      0,
    ),
  };
}
