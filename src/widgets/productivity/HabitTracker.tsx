/**
 * HabitTracker Widget — 习惯打卡
 * 显示本周 7 天打卡网格，点击切换打卡状态，显示连续打卡天数
 */
import { useState, useEffect } from "react";

interface Habit {
  id: number;
  name: string;
  dates: string[]; // 已打卡日期 YYYY-MM-DD
}

const STORAGE_KEY = "habit_tracker";

// 日期格式化为 YYYY-MM-DD
const fmt = (d: Date) => {
  const p = (n: number) => n.toString().padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

// 获取本周 7 天（周日为周首）
const getWeek = () => {
  const today = new Date();
  const start = new Date(today);
  start.setDate(today.getDate() - today.getDay());
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
};

// 计算连续打卡天数（从今天往前）
const streak = (dates: string[]) => {
  let count = 0;
  const cur = new Date();
  while (dates.includes(fmt(cur))) {
    count++;
    cur.setDate(cur.getDate() - 1);
  }
  return count;
};

export function HabitTracker({ className = "" }: { className?: string }) {
  const [habits, setHabits] = useState<Habit[]>([{ id: 1, name: "阅读 30 分钟", dates: [] }]);
  const [text, setText] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setHabits(JSON.parse(saved));
    } catch {}
  }, []);

  const save = (next: Habit[]) => {
    setHabits(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {}
  };

  const week = getWeek();
  const todayKey = fmt(new Date());

  const toggle = (id: number, dateStr: string) => {
    save(
      habits.map((h) => {
        if (h.id !== id) return h;
        const has = h.dates.includes(dateStr);
        return {
          ...h,
          dates: has ? h.dates.filter((d) => d !== dateStr) : [...h.dates, dateStr],
        };
      }),
    );
  };

  const add = () => {
    const t = text.trim();
    if (!t) return;
    save([...habits, { id: Date.now(), name: t, dates: [] }]);
    setText("");
  };

  return (
    <div className={`habit-tracker ${className}`}>
      <div className="ht-header">习惯打卡</div>
      <div className="ht-week-labels">
        {["日", "一", "二", "三", "四", "五", "六"].map((w) => (
          <span key={w} className="ht-wlabel">
            {w}
          </span>
        ))}
      </div>
      {habits.map((h) => (
        <div key={h.id} className="ht-row">
          <span className="ht-name">{h.name}</span>
          <div className="ht-cells">
            {week.map((d) => {
              const key = fmt(d);
              const checked = h.dates.includes(key);
              return (
                <button
                  key={key}
                  className={`ht-cell ${checked ? "ht-checked" : ""} ${key === todayKey ? "ht-today" : ""}`}
                  onClick={() => toggle(h.id, key)}
                  title={key}
                />
              );
            })}
          </div>
          <span className="ht-streak">🔥{streak(h.dates)}</span>
        </div>
      ))}
      <div className="ht-add">
        <input
          className="ht-input"
          placeholder="新增习惯..."
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
        />
        <button className="ht-add-btn" onClick={add}>
          +
        </button>
      </div>
    </div>
  );
}
