/**
 * Countdown Timer Widget (PRD Section 9.4).
 * Persists target date and label to DB.
 */

import { useState, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useScheduler } from "../../shared/useScheduler";

interface CountdownProps {
  targetDate?: string;
  label?: string;
  className?: string;
}

const STORAGE_KEY = "countdown_config";

export function Countdown({ targetDate = "", label = "", className = "" }: CountdownProps) {
  const [now, setNow] = useState(Date.now());
  const [editing, setEditing] = useState(!targetDate);
  const [target, setTarget] = useState(targetDate);
  const [customLabel, setCustomLabel] = useState(label);
  const [dateStr, setDateStr] = useState("");
  const [timeStr, setTimeStr] = useState("12:00");
  const initialized = useRef(false);

  // Load saved config from DB on mount
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    if (targetDate) return; // Props override

    invoke<string>("get_setting", { key: STORAGE_KEY })
      .then((v) => {
        if (v) {
          try {
            const config = JSON.parse(v);
            if (config.target) {
              setTarget(config.target);
              setCustomLabel(config.label || "");
              setEditing(false);
            }
          } catch {}
        }
      })
      .catch(() => {});
  }, [targetDate]);

  // Save config to DB
  const saveConfig = async (t: string, l: string) => {
    try {
      await invoke("set_setting", {
        key: STORAGE_KEY,
        value: JSON.stringify({ target: t, label: l }),
      });
    } catch (e) {
      console.error("Failed to save countdown config:", e);
    }
  };

  useScheduler(() => {
    if (target) setNow(Date.now());
  }, 1000);

  const confirmTarget = () => {
    if (!dateStr) return;
    const full = `${dateStr}T${timeStr || "12:00"}`;
    setTarget(full);
    setEditing(false);
    saveConfig(full, customLabel);
  };

  const resetCountdown = () => {
    setEditing(true);
    setTarget("");
    saveConfig("", "");
  };

  if (editing || !target) {
    return (
      <div className={`countdown-widget ${className}`}>
        <div className="countdown-edit">
          <div className="countdown-edit-title widget-card-title">⏱ 倒计时</div>
          <input
            className="countdown-input"
            placeholder="名称（可选）"
            value={customLabel}
            onChange={(e) => setCustomLabel(e.target.value)}
          />
          <div className="countdown-datetime">
            <div className="countdown-field">
              <label className="countdown-field-label">日期</label>
              <input
                type="date"
                className="countdown-input countdown-date"
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
              />
            </div>
            <div className="countdown-field">
              <label className="countdown-field-label">时间</label>
              <input
                type="time"
                className="countdown-input countdown-time"
                value={timeStr}
                onChange={(e) => setTimeStr(e.target.value)}
              />
            </div>
          </div>
          <button className="countdown-confirm" onClick={confirmTarget} disabled={!dateStr}>
            开始倒计时
          </button>
        </div>
      </div>
    );
  }

  const targetMs = new Date(target).getTime();
  const diff = targetMs - now;

  if (diff <= 0) {
    return (
      <div className={`countdown-widget countdown-done ${className}`}>
        <div className="countdown-label">
          <span className="countdown-label-text widget-card-title">{customLabel || "倒计时"}</span>
        </div>
        <div className="countdown-value" style={{ color: "var(--neon-green)" }}>
          🎉 已到达！
        </div>
        <button className="countdown-reset" onClick={resetCountdown}>
          重新设置
        </button>
      </div>
    );
  }

  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const minutes = Math.floor((diff % 3600000) / 60000);
  const seconds = Math.floor((diff % 60000) / 1000);

  return (
    <div className={`countdown-widget ${className}`}>
      <div className="countdown-label">
        <span className="countdown-label-text widget-card-title">{customLabel || "倒计时"}</span>
        <button
          type="button"
          className="countdown-edit-btn"
          aria-label="编辑倒计时"
          onClick={() => setEditing(true)}
        >
          ✎
        </button>
      </div>
      <div className="countdown-units">
        {days > 0 && <CountdownUnit value={days} label="天" />}
        <CountdownUnit value={hours} label="时" />
        <CountdownUnit value={minutes} label="分" />
        <CountdownUnit value={seconds} label="秒" />
      </div>
    </div>
  );
}

function CountdownUnit({ value, label }: { value: number; label: string }) {
  return (
    <div className="countdown-unit">
      <span className="countdown-num">{String(value).padStart(2, "0")}</span>
      <span className="countdown-unit-label">{label}</span>
    </div>
  );
}
