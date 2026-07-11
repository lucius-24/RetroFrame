/**
 * WaterReminder Widget — 喝水提醒
 * 大数字显示杯数，+1 / 重置按钮，进度条显示目标完成度，按日期自动重置
 */
import { useState, useEffect } from "react";
import { useScheduler } from "../../shared/useScheduler";

const STORAGE_KEY = "water_count";
const GOAL = 8;

// 当日 key
const todayKey = () => {
  const d = new Date();
  const p = (n: number) => n.toString().padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export function WaterReminder({ className = "" }: { className?: string }) {
  const [count, setCount] = useState(0);
  const [date, setDate] = useState(todayKey());

  // 加载并按日期重置
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      if (saved.date === todayKey()) setCount(saved.count || 0);
    } catch {}
  }, []);

  // 每分钟检查是否跨日，跨日则重置
  useScheduler(() => {
    const today = todayKey();
    if (today !== date) {
      setDate(today);
      setCount(0);
    }
  }, 60000);

  const persist = (next: number) => {
    setCount(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ date: todayKey(), count: next }));
    } catch {}
  };

  const progress = Math.min(100, (count / GOAL) * 100);

  return (
    <div className={`water-reminder ${className}`}>
      <div className="wr-header">💧 喝水提醒</div>
      <div className="wr-count">
        {count}
        <span className="wr-unit">/ {GOAL} 杯</span>
      </div>
      <div className="wr-bar">
        <div className="wr-fill" style={{ width: `${progress}%` }} />
      </div>
      <div className="wr-actions">
        <button className="wr-btn wr-add" onClick={() => persist(count + 1)}>
          +1 杯
        </button>
        <button className="wr-btn wr-reset" onClick={() => persist(0)}>
          重置
        </button>
      </div>
      {count >= GOAL && <div className="wr-done">🎉 今日目标已达成！</div>}
    </div>
  );
}
