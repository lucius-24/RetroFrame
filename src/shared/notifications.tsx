/**
 * Notification System (PRD Section 11).
 *
 * Toast notifications for errors, status changes, alerts.
 * 相同错误自动合并去重（PRD 11: "相同错误应合并通知"、"错误不得无限弹窗"）。
 */

import { useEffect, useState, useSyncExternalStore } from "react";

export interface Notification {
  id: string;
  type: "info" | "warning" | "error" | "success";
  title: string;
  message: string;
  timestamp: Date;
  autoClose?: boolean;
  /** 合并计数：相同 type+title+message 的通知被合并时累加 */
  count?: number;
  /** 合并窗口内最近一次发生时间 */
  lastSeen?: Date;
}

// Global notification store
const listeners = new Set<() => void>();
let notifications: Notification[] = [];

// 用于自动关闭的定时器映射，合并时重置计时
const autoCloseTimers = new Map<string, ReturnType<typeof setTimeout>>();

// DND（免打扰）模式：开启后 info/success/warning 通知静默，error 仍弹出（PRD 11）
let dndEnabled = false;
const dndListeners = new Set<(enabled: boolean) => void>();

function publishNotifications(next: Notification[]) {
  const retainedIds = new Set(next.map((notification) => notification.id));
  notifications.forEach((notification) => {
    if (!retainedIds.has(notification.id)) clearTimer(notification.id);
  });
  notifications = next;
  listeners.forEach((listener) => listener());
}

/** 开启/关闭免打扰模式。开启后非 error 通知不再弹窗。 */
export function setDnd(enabled: boolean) {
  dndEnabled = enabled;
  dndListeners.forEach((l) => l(enabled));
  // 开启 DND 时立即清除所有非 error 通知
  if (enabled) {
    publishNotifications(notifications.filter((n) => n.type === "error"));
  }
}

export function isDndEnabled() {
  return dndEnabled;
}

/** 订阅 DND 状态变化 */
export function onDndChange(listener: (enabled: boolean) => void): () => void {
  dndListeners.add(listener);
  return () => {
    dndListeners.delete(listener);
  };
}

/** 生成通知去重 key：相同 type+title+message 视为同一通知 */
function dedupeKey(n: { type: string; title: string; message: string }): string {
  return `${n.type}|${n.title}|${n.message}`;
}

function clearTimer(id: string) {
  const t = autoCloseTimers.get(id);
  if (t) {
    clearTimeout(t);
    autoCloseTimers.delete(id);
  }
}

function scheduleAutoClose(id: string, autoClose: boolean) {
  if (!autoClose) return;
  clearTimer(id);
  const timer = setTimeout(() => dismissNotification(id), 5000);
  autoCloseTimers.set(id, timer);
}

export function notify(
  type: Notification["type"],
  title: string,
  message: string,
  autoClose = true,
) {
  // DND 模式：仅 error 类型穿透，其余静默（PRD 11: 免打扰）
  if (dndEnabled && type !== "error") return;

  const key = dedupeKey({ type, title, message });
  const now = new Date();

  // 查找是否已存在相同 key 的通知（合并去重）
  const existingIdx = notifications.findIndex((n) => dedupeKey(n) === key);

  if (existingIdx >= 0) {
    // 合并：计数 +1，更新时间，移到最前
    const existing = notifications[existingIdx];
    const merged: Notification = {
      ...existing,
      count: (existing.count || 1) + 1,
      lastSeen: now,
      timestamp: now, // 刷新展示时间
    };
    publishNotifications(
      [merged, ...notifications.filter((_, i) => i !== existingIdx)].slice(0, 20),
    );
    // 合并后重置自动关闭计时（error 类型合并后不再自动关闭，避免错误被静默吞掉）
    if (type !== "error") {
      scheduleAutoClose(merged.id, autoClose);
    }
  } else {
    // 新通知
    const n: Notification = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      type,
      title,
      message,
      timestamp: now,
      autoClose,
      count: 1,
      lastSeen: now,
    };
    publishNotifications([n, ...notifications].slice(0, 20));
    // error 类型不自动关闭，需用户手动处理或复制诊断
    if (type !== "error") {
      scheduleAutoClose(n.id, autoClose);
    }
  }
}

export function dismissNotification(id: string) {
  clearTimer(id);
  publishNotifications(notifications.filter((n) => n.id !== id));
}

/** 清除所有通知。 */
export function dismissAllNotifications() {
  autoCloseTimers.forEach((t) => clearTimeout(t));
  autoCloseTimers.clear();
  publishNotifications([]);
}

export function useNotifications() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => notifications,
    () => notifications,
  );
}

export function NotificationToast() {
  const items = useNotifications();
  const [dnd, setDndState] = useState(isDndEnabled());

  useEffect(() => {
    return onDndChange(setDndState);
  }, []);

  const toggleDnd = () => setDnd(!dnd);

  const copyDiagnostic = async (n: Notification) => {
    const diag = `[RetroFrame 错误诊断]\n时间: ${n.timestamp.toISOString()}\n类型: ${n.type}\n标题: ${n.title}\n信息: ${n.message}\n发生次数: ${n.count || 1}\n应用: ${navigator.userAgent}`;
    try {
      await navigator.clipboard.writeText(diag);
      // 临时提示
      notify("success", "已复制诊断信息", "可粘贴到反馈或问题报告", true);
    } catch {
      // 剪贴板不可用，降级用通知系统告知用户（避免阻塞式 alert）
      notify("error", "复制失败", "剪贴板不可用，请手动选择诊断文本", true);
    }
  };

  return (
    <div className="notification-container" aria-live="polite" aria-relevant="additions text">
      {/* 免打扰开启后始终保留恢复入口，避免清空通知时一并隐藏控制项。 */}
      {(items.length > 0 || dnd) && (
        <div className="notification-toolbar">
          <button
            className={`notification-dnd-btn ${dnd ? "active" : ""}`}
            onClick={toggleDnd}
            aria-pressed={dnd}
            title={dnd ? "免打扰已开启（错误仍弹出），点击关闭" : "开启免打扰模式（仅错误弹窗）"}
          >
            {dnd ? "🔕 免打扰" : "🔔 通知"}
          </button>
          {items.length > 0 && (
            <button
              className="notification-clear-all"
              onClick={() => dismissAllNotifications()}
              title="清除所有通知"
            >
              清除全部
            </button>
          )}
        </div>
      )}
      {items.slice(0, 5).map((n) => (
        <div
          key={n.id}
          className={`notification-toast notification-${n.type}`}
          role={n.type === "error" || n.type === "warning" ? "alert" : "status"}
          aria-atomic="true"
        >
          <div className="notification-header">
            <span className="notification-icon">
              {n.type === "error"
                ? "❌"
                : n.type === "warning"
                  ? "⚠"
                  : n.type === "success"
                    ? "✅"
                    : "ℹ"}
            </span>
            <span className="notification-title">{n.title}</span>
            {(n.count || 1) > 1 && (
              <span className="notification-count" title="合并次数">
                ×{n.count}
              </span>
            )}
            <button
              className="notification-close"
              aria-label={`关闭${n.title}通知`}
              onClick={() => dismissNotification(n.id)}
            >
              ✕
            </button>
          </div>
          <div className="notification-message">{n.message}</div>
          {n.type === "error" && (
            <div className="notification-actions">
              <button className="notification-action-btn" onClick={() => copyDiagnostic(n)}>
                📋 复制诊断
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
