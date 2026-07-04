/**
 * ExchangeRate Widget — 美元汇率
 * 展示美元对人民币/欧元/日元/英镑汇率，模拟数据 + 随机微小波动，每 30 秒更新
 */
import { useState, useEffect } from "react";

interface Rate {
  code: string;
  name: string;
  rate: number;
  prev: number;
}

const INITIAL: Rate[] = [
  { code: "CNY", name: "人民币", rate: 7.25, prev: 7.25 },
  { code: "EUR", name: "欧元", rate: 0.92, prev: 0.92 },
  { code: "JPY", name: "日元", rate: 156.3, prev: 156.3 },
  { code: "GBP", name: "英镑", rate: 0.79, prev: 0.79 },
];

export function ExchangeRate({ className = "" }: { className?: string }) {
  const [rates, setRates] = useState<Rate[]>(INITIAL);

  // 每 30 秒模拟汇率波动（±0.5%）
  useEffect(() => {
    const timer = setInterval(() => {
      setRates((prev) =>
        prev.map((r) => {
          const delta = r.rate * (Math.random() - 0.5) * 0.01;
          return { ...r, prev: r.rate, rate: parseFloat((r.rate + delta).toFixed(4)) };
        })
      );
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className={`exchange-rate ${className}`}>
      <div className="er-header">💱 美元汇率 (USD)</div>
      <div className="er-list">
        {rates.map((r) => {
          const up = r.rate >= r.prev;
          const change = (((r.rate - r.prev) / r.prev) * 100).toFixed(3);
          return (
            <div key={r.code} className="er-item">
              <span className="er-name">{r.name}</span>
              <span className="er-rate">{r.rate.toFixed(4)}</span>
              <span className="er-change" style={{ color: up ? "var(--neon-green)" : "var(--neon-red)" }}>
                {up ? "▲" : "▼"} {Math.abs(parseFloat(change))}%
              </span>
            </div>
          );
        })}
      </div>
      <div className="er-footer">模拟数据 · 仅供参考</div>
    </div>
  );
}
