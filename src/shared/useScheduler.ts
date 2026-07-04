/**
 * 统一定时调度器 hook (PRD 21.13: "禁止每个组件独立创建永久 setInterval"、
 * "窗口不可见时应暂停无意义刷新")。
 *
 * 用法：
 *   useScheduler(() => { fetchMetrics(); }, 5000);
 *
 * 特性：
 * 1. callback 通过 useRef 持有最新引用，interval 不会因 callback 重建而重置
 * 2. document.hidden 时自动暂停，可见时恢复（节省后台 CPU/IPC）
 * 3. immediate=true 时立即执行一次（默认 false）
 *
 * 替代 widget 中散落的 setInterval，便于后续统一观测与调优。
 */

import { useEffect, useRef } from "react";

export function useScheduler(
  callback: () => void | Promise<void>,
  intervalMs: number,
  options?: { immediate?: boolean },
): void {
  const { immediate = false } = options || {};

  // 持有最新 callback，避免依赖变化导致 interval 重建
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  useEffect(() => {
    // 立即执行一次
    if (immediate) {
      callbackRef.current();
    }

    let timer: ReturnType<typeof setInterval> | null = null;

    const start = () => {
      if (timer !== null) return;
      timer = setInterval(() => callbackRef.current(), intervalMs);
    };

    const stop = () => {
      if (timer === null) return;
      clearInterval(timer);
      timer = null;
    };

    // 根据初始可见性决定是否启动
    if (!document.hidden) {
      start();
    }

    // 可见性变化时暂停/恢复
    const onVisibility = () => {
      if (document.hidden) {
        stop();
      } else {
        start();
        // 恢复可见时立即刷新一次（避免显示过期数据）
        callbackRef.current();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
    // 只依赖 intervalMs，callback 通过 ref 读取
  }, [intervalMs, immediate]);
}
