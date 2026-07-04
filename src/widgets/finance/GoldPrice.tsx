/**
 * GoldPrice Widget — 贵金属价格
 * 显示黄金/白银/铂金的每克价格，模拟数据 + 随机微小波动，每 60 秒更新
 */
import { useState, useEffect } from "react";

interface Metal {
  code: string;
  name: string;
  price: number;
  prev: number;
}

const INITIAL: Metal[] = [
  { code: "XAU", name: "黄金", price: 568.5, prev: 568.5 },
  { code: "XAG", name: "白银", price: 7.32, prev: 7.32 },
  { code: "XPT", name: "铂金", price: 218.6, prev: 218.6 },
];

export function GoldPrice({ className = "" }: { className?: string }) {
  const [metals, setMetals] = useState<Metal[]>(INITIAL);

  // 每 60 秒模拟价格波动（±0.8%）
  useEffect(() => {
    const timer = setInterval(() => {
      setMetals((prev) =>
        prev.map((m) => {
          const delta = m.price * (Math.random() - 0.5) * 0.008;
          return { ...m, prev: m.price, price: parseFloat((m.price + delta).toFixed(2)) };
        })
      );
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className={`gold-price ${className}`}>
      <div className="gp-header">🥇 贵金属（元/克）</div>
      <div className="gp-list">
        {metals.map((m) => {
          const up = m.price >= m.prev;
          const change = (((m.price - m.prev) / m.prev) * 100).toFixed(3);
          return (
            <div key={m.code} className="gp-item">
              <span className="gp-name">{m.name}</span>
              <span className="gp-price">¥{m.price.toFixed(2)}</span>
              <span className="gp-change" style={{ color: up ? "var(--neon-green)" : "var(--neon-red)" }}>
                {up ? "▲" : "▼"} {Math.abs(parseFloat(change))}%
              </span>
            </div>
          );
        })}
      </div>
      <div className="gp-footer">模拟数据 · 仅供参考</div>
    </div>
  );
}
