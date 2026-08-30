/**
 * GoldPrice Widget — 贵金属价格
 * 显示黄金/白银/铂金的每克价格，模拟数据 + 随机微小波动，每 60 秒更新
 */
import { useEffect, useRef, useState } from "react";
import { useScheduler } from "../../shared/useScheduler";
import { getMarketArrow, getMarketMovement, getPercentageChange } from "../../shared/marketColors";
import { MarketListEditor, type MarketEditorRow } from "./MarketListEditor";
import { isMarketBase, loadMarketList, saveMarketList } from "./marketPersistence";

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

const STORAGE_KEY = "gold_price_watchlist";

const isMetal = (value: unknown): value is Metal => {
  if (!isMarketBase(value)) return false;
  const row = value as Partial<Metal>;
  return typeof row.price === "number" && Number.isFinite(row.price);
};

export function GoldPrice({ className = "" }: { className?: string }) {
  const [metals, setMetals] = useState<Metal[]>(INITIAL);
  const [editing, setEditing] = useState(false);
  const userEdited = useRef(false);

  useEffect(() => {
    loadMarketList(STORAGE_KEY, INITIAL, isMetal).then((rows) => {
      if (!userEdited.current) setMetals(rows.map((row) => ({ ...row, prev: row.price })));
    });
  }, []);

  // 每 60 秒模拟价格波动（±0.8%）
  useScheduler(() => {
    setMetals((prev) =>
      prev.map((m) => {
        const delta = m.price * (Math.random() - 0.5) * 0.008;
        return { ...m, prev: m.price, price: parseFloat((m.price + delta).toFixed(2)) };
      }),
    );
  }, 60000);

  const applyRows = (rows: MarketEditorRow[]) => {
    userEdited.current = true;
    const next = rows.map((row) => ({
      code: row.code,
      name: row.name,
      price: Math.max(0, row.value ?? 0),
      prev: Math.max(0, row.value ?? 0),
    }));
    setMetals(next);
    setEditing(false);
    saveMarketList(STORAGE_KEY, next).catch(console.error);
  };

  const reset = () => {
    userEdited.current = true;
    setMetals(INITIAL);
    setEditing(false);
    saveMarketList(STORAGE_KEY, INITIAL).catch(console.error);
  };

  return (
    <div className={`gold-price ${className}`}>
      <div className="gp-header">
        <span className="widget-card-title">🥇 贵金属（元/克）</span>
        <button type="button" className="market-edit-btn" onClick={() => setEditing(true)}>
          编辑
        </button>
      </div>
      <div className="gp-list">
        {metals.map((m) => {
          const change = getPercentageChange(m.price, m.prev);
          const movement = getMarketMovement(change);
          return (
            <div key={m.code} className="gp-item">
              <span className="gp-name">{m.name}</span>
              <span className="gp-price">¥{m.price.toFixed(2)}</span>
              <span className="gp-change market-movement" data-market-movement={movement}>
                {getMarketArrow(movement)} {Math.abs(change).toFixed(3)}%
              </span>
            </div>
          );
        })}
      </div>
      <div className="gp-footer">模拟数据 · 仅供参考</div>
      {editing && (
        <MarketListEditor
          title="贵金属项目"
          rows={metals.map((row) => ({ code: row.code, name: row.name, value: row.price }))}
          valueLabel="初始价格"
          onSave={applyRows}
          onReset={reset}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  );
}
