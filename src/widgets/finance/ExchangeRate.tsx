/**
 * ExchangeRate Widget — 美元汇率
 * 展示美元对人民币/欧元/日元/英镑汇率，模拟数据 + 随机微小波动，每 30 秒更新
 */
import { useEffect, useRef, useState } from "react";
import { useScheduler } from "../../shared/useScheduler";
import { getMarketArrow, getMarketMovement, getPercentageChange } from "../../shared/marketColors";
import { MarketListEditor, type MarketEditorRow } from "./MarketListEditor";
import { isMarketBase, loadMarketList, saveMarketList } from "./marketPersistence";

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

const STORAGE_KEY = "exchange_rate_watchlist";

const isRate = (value: unknown): value is Rate => {
  if (!isMarketBase(value)) return false;
  const row = value as Partial<Rate>;
  return typeof row.rate === "number" && Number.isFinite(row.rate);
};

export function ExchangeRate({ className = "" }: { className?: string }) {
  const [rates, setRates] = useState<Rate[]>(INITIAL);
  const [editing, setEditing] = useState(false);
  const userEdited = useRef(false);

  useEffect(() => {
    loadMarketList(STORAGE_KEY, INITIAL, isRate).then((rows) => {
      if (!userEdited.current) setRates(rows.map((row) => ({ ...row, prev: row.rate })));
    });
  }, []);

  // 每 30 秒模拟汇率波动（±0.5%）
  useScheduler(() => {
    setRates((prev) =>
      prev.map((r) => {
        const delta = r.rate * (Math.random() - 0.5) * 0.01;
        return { ...r, prev: r.rate, rate: parseFloat((r.rate + delta).toFixed(4)) };
      }),
    );
  }, 30000);

  const applyRows = (rows: MarketEditorRow[]) => {
    userEdited.current = true;
    const next = rows.map((row) => ({
      code: row.code,
      name: row.name,
      rate: Math.max(0, row.value ?? 0),
      prev: Math.max(0, row.value ?? 0),
    }));
    setRates(next);
    setEditing(false);
    saveMarketList(STORAGE_KEY, next).catch(console.error);
  };

  const reset = () => {
    userEdited.current = true;
    setRates(INITIAL);
    setEditing(false);
    saveMarketList(STORAGE_KEY, INITIAL).catch(console.error);
  };

  return (
    <div className={`exchange-rate ${className}`}>
      <div className="er-header">
        <span className="widget-card-title">💱 美元汇率 (USD)</span>
        <button type="button" className="market-edit-btn" onClick={() => setEditing(true)}>
          编辑
        </button>
      </div>
      <div className="er-list">
        {rates.map((r) => {
          const change = getPercentageChange(r.rate, r.prev);
          const movement = getMarketMovement(change);
          return (
            <div key={r.code} className="er-item">
              <span className="er-name">
                <span>{r.name}</span>
                <small>USD/{r.code}</small>
              </span>
              <span className="er-rate">{r.rate.toFixed(4)}</span>
              <span className="er-change market-movement" data-market-movement={movement}>
                {getMarketArrow(movement)} {Math.abs(change).toFixed(3)}%
              </span>
            </div>
          );
        })}
      </div>
      <div className="er-footer">模拟数据 · 仅供参考</div>
      {editing && (
        <MarketListEditor
          title="汇率项目"
          rows={rates.map((row) => ({ code: row.code, name: row.name, value: row.rate }))}
          valueLabel="汇率"
          onSave={applyRows}
          onReset={reset}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  );
}
