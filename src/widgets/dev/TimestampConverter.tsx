/**
 * Timestamp Converter Widget — Unix 时间戳转换器
 * 双向同步：时间戳 <-> 日期时间字符串
 */
import { useState } from "react";

// 将时间戳（秒）格式化为本地日期时间字符串
function formatStamp(stamp: number): string {
  if (!Number.isFinite(stamp)) return "";
  const d = new Date(stamp * 1000);
  const pad = (n: number) => n.toString().padStart(2, "0");
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  );
}

// 将 datetime-local 输入值转为时间戳（秒）
function parseDate(value: string): number | null {
  if (!value) return null;
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? Math.floor(t / 1000) : null;
}

export function TimestampConverter({ className = "" }: { className?: string }) {
  const now = Math.floor(Date.now() / 1000);
  const [stamp, setStamp] = useState<string>(String(now));
  const [date, setDate] = useState<string>(formatStamp(now).replace(" ", "T"));

  // 时间戳 -> 日期
  const onStamp = (v: string) => {
    setStamp(v);
    const n = parseInt(v, 10);
    if (!Number.isNaN(n)) {
      const fmt = formatStamp(n);
      if (fmt) setDate(fmt.replace(" ", "T"));
    }
  };

  // 日期 -> 时间戳
  const onDate = (v: string) => {
    setDate(v);
    const n = parseDate(v);
    if (n !== null) setStamp(String(n));
  };

  return (
    <div className={`timestamp-converter ${className}`}>
      <div className="ts-field">
        <label className="ts-label">时间戳（秒）</label>
        <input
          className="ts-input"
          type="number"
          value={stamp}
          onChange={(e) => onStamp(e.target.value)}
        />
        <div className="ts-result">{formatStamp(parseInt(stamp, 10)) || "—"}</div>
      </div>
      <div className="ts-field">
        <label className="ts-label">日期时间</label>
        <input
          className="ts-input"
          type="datetime-local"
          value={date}
          onChange={(e) => onDate(e.target.value)}
        />
        <div className="ts-result">{parseDate(date) ?? "—"}</div>
      </div>
    </div>
  );
}
