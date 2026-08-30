/**
 * CryptoPrice Widget — 加密货币价格
 * 显示 BTC/ETH/BNB/SOL 价格与 24h 涨跌幅，模拟数据 + 随机波动，每 30 秒更新
 */
import { useEffect, useRef, useState } from "react";
import { useScheduler } from "../../shared/useScheduler";
import { getMarketArrow, getMarketMovement } from "../../shared/marketColors";
import { MarketListEditor, type MarketEditorRow } from "./MarketListEditor";
import { isMarketBase, loadMarketList, saveMarketList } from "./marketPersistence";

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

const STORAGE_KEY = "crypto_price_watchlist";

const isCrypto = (value: unknown): value is Crypto => {
  if (!isMarketBase(value)) return false;
  const row = value as Partial<Crypto>;
  return (
    typeof row.price === "number" &&
    Number.isFinite(row.price) &&
    typeof row.change24h === "number" &&
    Number.isFinite(row.change24h)
  );
};

export function CryptoPrice({ className = "" }: { className?: string }) {
  const [cryptos, setCryptos] = useState<Crypto[]>(INITIAL);
  const [editing, setEditing] = useState(false);
  const userEdited = useRef(false);

  useEffect(() => {
    loadMarketList(STORAGE_KEY, INITIAL, isCrypto).then((rows) => {
      if (!userEdited.current) setCryptos(rows);
    });
  }, []);

  // 每 30 秒模拟价格波动（±2%）与涨跌幅波动
  useScheduler(() => {
    setCryptos((prev) =>
      prev.map((c) => {
        const delta = c.price * (Math.random() - 0.5) * 0.02;
        return {
          ...c,
          price: parseFloat((c.price + delta).toFixed(2)),
          change24h: parseFloat((c.change24h + (Math.random() - 0.5) * 0.5).toFixed(2)),
        };
      }),
    );
  }, 30000);

  const applyRows = (rows: MarketEditorRow[]) => {
    userEdited.current = true;
    const next = rows.map((row) => ({
      code: row.code,
      name: row.name,
      price: Math.max(0, row.value ?? 0),
      change24h: row.change ?? 0,
    }));
    setCryptos(next);
    setEditing(false);
    saveMarketList(STORAGE_KEY, next).catch(console.error);
  };

  const reset = () => {
    userEdited.current = true;
    setCryptos(INITIAL);
    setEditing(false);
    saveMarketList(STORAGE_KEY, INITIAL).catch(console.error);
  };

  return (
    <div className={`crypto-price ${className}`}>
      <div className="cp-header">
        <span className="widget-card-title">₿ 加密货币</span>
        <button type="button" className="market-edit-btn" onClick={() => setEditing(true)}>
          编辑
        </button>
      </div>
      <div className="cp-list">
        {cryptos.map((c) => {
          const movement = getMarketMovement(c.change24h);
          return (
            <div key={c.code} className="cp-item">
              <div className="cp-left">
                <span className="cp-code">{c.code}</span>
                <span className="cp-name">{c.name}</span>
              </div>
              <div className="cp-right">
                <span className="cp-price">${c.price.toLocaleString()}</span>
                <span className="cp-change market-movement" data-market-movement={movement}>
                  {getMarketArrow(movement)} {Math.abs(c.change24h).toFixed(2)}%
                </span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="cp-footer">模拟数据 · 仅供参考</div>
      {editing && (
        <MarketListEditor
          title="加密货币项目"
          rows={cryptos.map((row) => ({
            code: row.code,
            name: row.name,
            value: row.price,
            change: row.change24h,
          }))}
          valueLabel="初始价格"
          changeLabel="涨跌幅"
          onSave={applyRows}
          onReset={reset}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  );
}
