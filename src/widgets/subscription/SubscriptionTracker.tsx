/**
 * Subscription Tracker Widget (PRD Section 9.9).
 *
 * Full CRUD for personal subscriptions, persisted to DB.
 */

import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";

interface Subscription {
  id: string;
  name: string;
  amount: number;
  currency: string;
  renewDate: string;
  category: string;
}

interface SubscriptionTrackerProps {
  className?: string;
}

const STORAGE_KEY = "subscriptions";

export function SubscriptionTracker({ className = "" }: SubscriptionTrackerProps) {
  const [items, setItems] = useState<Subscription[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: "", amount: "", renewDate: "", category: "其他" });

  // Load from DB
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

  // Save to DB
  const saveItems = async (newItems: Subscription[]) => {
    setItems(newItems);
    try {
      await invoke("set_setting", { key: STORAGE_KEY, value: JSON.stringify(newItems) });
    } catch (e) {
      console.error("Failed to save subscriptions:", e);
    }
  };

  const addItem = () => {
    if (!form.name || !form.renewDate) return;
    const newItem: Subscription = {
      id: Date.now().toString(),
      name: form.name,
      amount: parseFloat(form.amount) || 0,
      currency: "CNY",
      renewDate: form.renewDate,
      category: form.category,
    };
    saveItems([...items, newItem]);
    setForm({ name: "", amount: "", renewDate: "", category: "其他" });
    setShowAdd(false);
  };

  const deleteItem = (id: string) => {
    saveItems(items.filter((i) => i.id !== id));
  };

  const updateItem = (id: string, updates: Partial<Subscription>) => {
    saveItems(items.map((i) => (i.id === id ? { ...i, ...updates } : i)));
    setEditing(null);
  };

  const now = new Date();
  const sorted = [...items].sort(
    (a, b) => new Date(a.renewDate).getTime() - new Date(b.renewDate).getTime(),
  );
  const monthlyTotal = items.reduce((sum, s) => sum + s.amount, 0);
  const expiringCount = items.filter((s) => {
    const days = Math.ceil((new Date(s.renewDate).getTime() - now.getTime()) / 86400000);
    return days <= 7 && days > 0;
  }).length;

  return (
    <div className={`sub-tracker ${className}`}>
      <div className="sub-header">
        <span className="sub-title">💳 订阅管理</span>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {expiringCount > 0 && <span className="sub-alert">⚠ {expiringCount} 即将到期</span>}
          <span className="sub-total">¥{monthlyTotal}/月</span>
        </div>
      </div>

      {/* Add Form */}
      {showAdd && (
        <div className="sub-add-form">
          <input
            className="sub-input"
            placeholder="名称"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <input
            className="sub-input"
            type="number"
            placeholder="金额"
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })}
          />
          <input
            className="sub-input"
            type="date"
            value={form.renewDate}
            onChange={(e) => setForm({ ...form, renewDate: e.target.value })}
          />
          <select
            className="sub-input"
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
          >
            <option>娱乐</option>
            <option>存储</option>
            <option>开发</option>
            <option>办公</option>
            <option>工具</option>
            <option>其他</option>
          </select>
          <div className="sub-form-actions">
            <button className="sub-btn sub-btn-add" onClick={addItem}>
              添加
            </button>
            <button className="sub-btn" onClick={() => setShowAdd(false)}>
              取消
            </button>
          </div>
        </div>
      )}

      {/* List */}
      <div className="sub-list">
        {sorted.length === 0 && !showAdd && (
          <div className="sub-empty">
            <span>暂无订阅</span>
            <button className="sub-btn sub-btn-add" onClick={() => setShowAdd(true)}>
              + 添加
            </button>
          </div>
        )}
        {sorted.map((item) => {
          const daysLeft = Math.ceil(
            (new Date(item.renewDate).getTime() - now.getTime()) / 86400000,
          );
          const urgency = daysLeft <= 3 ? "urgent" : daysLeft <= 7 ? "warning" : "normal";

          if (editing === item.id) {
            return (
              <div key={item.id} className="sub-item sub-editing">
                <input
                  className="sub-input"
                  defaultValue={item.name}
                  onBlur={(e) => updateItem(item.id, { name: e.target.value })}
                />
                <input
                  className="sub-input"
                  type="number"
                  defaultValue={item.amount}
                  onBlur={(e) => updateItem(item.id, { amount: parseFloat(e.target.value) || 0 })}
                />
                <input
                  className="sub-input"
                  type="date"
                  defaultValue={item.renewDate}
                  onBlur={(e) => updateItem(item.id, { renewDate: e.target.value })}
                />
                <button className="sub-btn" onClick={() => setEditing(null)}>
                  ✓
                </button>
              </div>
            );
          }

          return (
            <div key={item.id} className={`sub-item sub-${urgency}`}>
              <div className="sub-item-left">
                <span className="sub-name">{item.name}</span>
                <span className="sub-category">{item.category}</span>
              </div>
              <div className="sub-item-right">
                <span className="sub-amount">{item.amount > 0 ? `¥${item.amount}` : "免费"}</span>
                <span className="sub-days">
                  {daysLeft <= 0 ? "已过期" : daysLeft === 1 ? "明天到期" : `${daysLeft}天后`}
                </span>
              </div>
              <div className="sub-actions">
                <button className="sub-action-btn" onClick={() => setEditing(item.id)}>
                  ✎
                </button>
                <button
                  className="sub-action-btn sub-action-delete"
                  onClick={() => deleteItem(item.id)}
                >
                  ✕
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add button at bottom */}
      {items.length > 0 && !showAdd && (
        <button className="sub-btn sub-btn-add sub-add-bottom" onClick={() => setShowAdd(true)}>
          + 添加订阅
        </button>
      )}
    </div>
  );
}
