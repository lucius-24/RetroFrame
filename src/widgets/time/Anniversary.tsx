/**
 * Anniversary Widget (PRD Section 9.4).
 *
 * Shows days since a special date, persisted to DB.
 */

import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";

interface AnniversaryWidgetProps {
  className?: string;
}

interface Anniversary {
  id: string;
  name: string;
  date: string;
}

const STORAGE_KEY = "anniversaries";

export function Anniversary({ className = "" }: AnniversaryWidgetProps) {
  const [items, setItems] = useState<Anniversary[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: "", date: "" });

  useEffect(() => {
    invoke<string>("get_setting", { key: STORAGE_KEY })
      .then((v) => {
        try {
          setItems(JSON.parse(v || "[]"));
        } catch {
          setItems([]);
        }
      })
      .catch(() => setItems([]));
  }, []);

  const saveItems = async (newItems: Anniversary[]) => {
    setItems(newItems);
    try {
      await invoke("set_setting", { key: STORAGE_KEY, value: JSON.stringify(newItems) });
    } catch (e) {
      console.error("Save failed:", e);
    }
  };

  const addItem = () => {
    if (!form.name || !form.date) return;
    saveItems([...items, { id: Date.now().toString(), name: form.name, date: form.date }]);
    setForm({ name: "", date: "" });
    setShowAdd(false);
  };

  const deleteItem = (id: string) => {
    saveItems(items.filter((i) => i.id !== id));
  };

  const now = new Date();

  return (
    <div className={`anniversary-widget ${className}`}>
      <div className="ann-header">
        <span className="ann-title widget-card-title">💕 纪念日</span>
        <button className="ann-add-btn" onClick={() => setShowAdd(!showAdd)}>
          +
        </button>
      </div>

      {showAdd && (
        <div className="ann-form">
          <input
            className="ann-input"
            placeholder="名称"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <input
            className="ann-input"
            type="date"
            value={form.date}
            onChange={(e) => setForm({ ...form, date: e.target.value })}
          />
          <div className="ann-form-actions">
            <button className="ann-btn ann-btn-add" onClick={addItem}>
              添加
            </button>
            <button className="ann-btn" onClick={() => setShowAdd(false)}>
              取消
            </button>
          </div>
        </div>
      )}

      {items.length === 0 && !showAdd && (
        <div className="ann-empty">
          <span>添加重要日期</span>
        </div>
      )}

      <div className="ann-list">
        {items.map((item) => {
          const target = new Date(item.date);
          const diffMs = now.getTime() - target.getTime();
          const days = Math.floor(diffMs / 86400000);
          const isFuture = days < 0;
          const absDays = Math.abs(days);

          // Check if today is anniversary
          const monthDay = `${target.getMonth()}-${target.getDate()}`;
          const todayMonthDay = `${now.getMonth()}-${now.getDate()}`;
          const isToday = monthDay === todayMonthDay;

          return (
            <div key={item.id} className={`ann-item ${isToday ? "ann-today" : ""}`}>
              <div className="ann-item-left">
                <span className="ann-name">{item.name}</span>
                <span className="ann-date">{item.date}</span>
              </div>
              <div className="ann-item-right">
                {isToday ? (
                  <span className="ann-days ann-today-text">🎉 今天！</span>
                ) : isFuture ? (
                  <span className="ann-days ann-future">还有 {absDays} 天</span>
                ) : (
                  <span className="ann-days ann-past">第 {absDays} 天</span>
                )}
                <button className="ann-delete" onClick={() => deleteItem(item.id)}>
                  ✕
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
