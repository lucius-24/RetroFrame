/**
 * Flip Clock Widget (PRD Section 9.4).
 * Split-flap animation with proper sizing.
 */

import { useState, useEffect, useRef } from "react";

interface FlipClockProps {
  format?: "24h" | "12h";
  showSeconds?: boolean;
  className?: string;
}

export function FlipClock({ format = "24h", showSeconds = true, className = "" }: FlipClockProps) {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  let hours = time.getHours();
  if (format === "12h") hours = hours % 12 || 12;

  const digits = {
    h1: Math.floor(hours / 10),
    h2: hours % 10,
    m1: Math.floor(time.getMinutes() / 10),
    m2: time.getMinutes() % 10,
    s1: Math.floor(time.getSeconds() / 10),
    s2: time.getSeconds() % 10,
  };

  return (
    <div className={`flip-clock ${className}`}>
      <FlipUnit value={digits.h1} label="H" />
      <FlipUnit value={digits.h2} label="H" />
      <span className="flip-colon">:</span>
      <FlipUnit value={digits.m1} label="M" />
      <FlipUnit value={digits.m2} label="M" />
      {showSeconds && (
        <>
          <span className="flip-colon">:</span>
          <FlipUnit value={digits.s1} label="S" />
          <FlipUnit value={digits.s2} label="S" />
        </>
      )}
    </div>
  );
}

function FlipUnit({ value, label }: { value: number; label: string }) {
  // 当前显示值（动画结束后最终值）
  const [displayValue, setDisplayValue] = useState(value);
  // 上一个值（动画期间需要露出的旧值）
  const [previousValue, setPreviousValue] = useState(value);
  // 是否处于翻页动画中
  const [flipping, setFlipping] = useState(false);
  const flipTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // 用 ref 记录当前 displayValue，避免 effect 依赖 displayValue 导致循环
  const displayRef = useRef(value);
  displayRef.current = displayValue;

  useEffect(() => {
    if (value === displayRef.current) return;
    // 触发翻页：记录旧值，切到新值，启动动画
    setPreviousValue(displayRef.current);
    setDisplayValue(value);
    setFlipping(true);
    // flipDown 0.3s + flipUp 延迟 0.3s + 0.3s = 总计 0.6s
    // CSS 与 JS 时长必须一致，否则动画末尾会被截断或露旧值
    if (flipTimer.current) clearTimeout(flipTimer.current);
    flipTimer.current = setTimeout(() => {
      // 动画结束后同步下半为当前值，避免一直显示旧值
      setPreviousValue(value);
      setFlipping(false);
    }, 600);
    return () => {
      if (flipTimer.current) clearTimeout(flipTimer.current);
    };
  }, [value]);

  return (
    <div className="flip-unit">
      <div className="flip-card">
        {/* 静态上半：显示新值顶部（被 leaving-top 盖住直到其翻下） */}
        <div className="flip-top">
          <span className="flip-number">{displayValue}</span>
        </div>
        {/* 静态下半：显示旧值底部（被 entering-bottom 盖住直到其翻上） */}
        <div className="flip-bottom">
          <span className="flip-number">{previousValue}</span>
        </div>

        {/* 翻页中：上半叠层 - 旧值顶部翻转下落 */}
        {flipping && (
          <div className="flip-top flip-anim-top">
            <span className="flip-number">{previousValue}</span>
          </div>
        )}
        {/* 翻页中：下半叠层 - 新值底部翻转上扬 */}
        {flipping && (
          <div className="flip-bottom flip-anim-bottom">
            <span className="flip-number">{displayValue}</span>
          </div>
        )}

        <div className="flip-line" />
      </div>
      <span className="flip-label">{label}</span>
    </div>
  );
}
