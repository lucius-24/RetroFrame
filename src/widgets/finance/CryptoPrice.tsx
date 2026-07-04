/**
 * CryptoPrice Widget — 加密货币价格
 * 显示 BTC/ETH/BNB/SOL 价格与 24h 涨跌幅，模拟数据 + 随机波动，每 30 秒更新
 */
import { useState, useEffect } from "react";

interface Crypto {
  code: string;
  name: string;
  price: number;
  change24h: number;
}

const INITIAL: Crypto[] = [
  { code: "BTC", name: "比特币", price: 67000, change24h: 2.3 },
  { code: "ETH", name: "以太坊", price: 3500, change24h: -1.2 },
  { code: "BNB", name: "币安币", price: 580, change24h: 0.8 },
  { code: "SOL", name: "Solana", price: 145, change24h: 3.5 },
];

export function CryptoPrice({ className = "" }: { className?: string }) {
  const [cryptos, setCryptos] = useState<Crypto[]>(INITIAL);

  // 每 30 秒模拟价格波动（±2%）与涨跌幅波动
  useEffect(() => {
    const timer = setInterval(() => {
      setCryptos((prev) =>
        prev.map((c) => {
          const delta = c.price * (Math.random() - 0.5) * 0.02;
          return {
            ...c,
            price: parseFloat((c.price + delta).toFixed(2)),
            change24h: parseFloat((c.change24h + (Math.random() - 0.5) * 0.5).toFixed(2)),
          };
        })
      );
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className={`crypto-price ${className}`}>
      <div className="cp-header">₿ 加密货币</div>
      <div className="cp-list">
        {cryptos.map((c) => {
          const up = c.change24h >= 0;
          return (
            <div key={c.code} className="cp-item">
              <div className="cp-left">
                <span className="cp-code">{c.code}</span>
                <span className="cp-name">{c.name}</span>
              </div>
              <div className="cp-right">
                <span className="cp-price">${c.price.toLocaleString()}</span>
                <span className="cp-change" style={{ color: up ? "var(--neon-green)" : "var(--neon-red)" }}>
                  {up ? "▲" : "▼"} {Math.abs(c.change24h).toFixed(2)}%
                </span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="cp-footer">模拟数据 · 仅供参考</div>
    </div>
  );
}
