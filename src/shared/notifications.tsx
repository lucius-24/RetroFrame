/**
 * Notification System (PRD Section 11).
 *
 * Toast notifications for errors, status changes, alerts.
 */

import { useState, useEffect } from "react";

export interface Notification {
  id: string;
  type: "info" | "warning" | "error" | "success";
  title: string;
  message: string;
  timestamp: Date;
  autoClose?: boolean;
}

// Global notification store
let listeners: Array<(n: Notification[]) => void> = [];
let notifications: Notification[] = [];

export function notify(type: Notification["type"], title: string, message: string, autoClose = true) {
  const n: Notification = {
    id: Date.now().toString(),
    type,
    title,
    message,
    timestamp: new Date(),
    autoClose,
  };
  notifications = [n, ...notifications].slice(0, 20);
  listeners.forEach(l => l([...notifications]));

  if (autoClose) {
    setTimeout(() => dismissNotification(n.id), 5000);
  }
}

export function dismissNotification(id: string) {
  notifications = notifications.filter(n => n.id !== id);
  listeners.forEach(l => l([...notifications]));
}

export function useNotifications() {
  const [items, setItems] = useState<Notification[]>(notifications);

  useEffect(() => {
    listeners.push(setItems);
    return () => { listeners = listeners.filter(l => l !== setItems); };
  }, []);

  return items;
}

export function NotificationToast() {
  const items = useNotifications();

  if (items.length === 0) return null;

  return (
    <div className="notification-container">
      {items.slice(0, 5).map(n => (
        <div key={n.id} className={`notification-toast notification-${n.type}`}>
          <div className="notification-header">
            <span className="notification-icon">
              {n.type === "error" ? "❌" : n.type === "warning" ? "⚠" : n.type === "success" ? "✅" : "ℹ"}
            </span>
            <span className="notification-title">{n.title}</span>
            <button className="notification-close" onClick={() => dismissNotification(n.id)}>✕</button>
          </div>
          <div className="notification-message">{n.message}</div>
        </div>
      ))}
    </div>
  );
}
