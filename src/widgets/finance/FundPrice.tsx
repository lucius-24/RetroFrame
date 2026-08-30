/**
 * FundPrice Widget — 基金净值模拟
 * 展示 3 只预设基金的名称、净值、涨跌幅，基于日期种子生成确定性数据
 */
import { useState, useEffect, useRef } from "react";
import { getMarketArrow, getMarketMovement } from "../../shared/marketColors";
import { MarketListEditor, type MarketEditorRow } from "./MarketListEditor";
import { isMarketBase, loadMarketList, saveMarketList } from "./marketPersistence";

interface Fund {
  code: string;
  name: string;
  nav: number;
  change: number;
}

const FUNDS = [
  { code: "110011", name: "易方达中小盘" },
  { code: "161725", name: "招商中证白酒" },
  { code: "005827", name: "易方达蓝筹精选" },
];

const STORAGE_KEY = "fund_price_watchlist";

// 基于日期生成种子
const seedOfDay = () => {
  const d = new Date();
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
};

// 确定性伪随机数（mulberry32）
const mulberry32 = (seed: number) => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export function FundPrice({ className = "" }: { className?: string }) {
  const [funds, setFunds] = useState<Fund[]>([]);
  const [configuredFunds, setConfiguredFunds] = useState(FUNDS);
  const [editing, setEditing] = useState(false);
  const userEdited = useRef(false);

  useEffect(() => {
    loadMarketList(STORAGE_KEY, FUNDS, isMarketBase).then((rows) => {
      if (!userEdited.current) setConfiguredFunds(rows);
    });
  }, []);

  // 每天基于种子生成确定性数据
  useEffect(() => {
    const rng = mulberry32(seedOfDay());
    const data = configuredFunds.map((f) => {
      const baseNav = 1 + rng() * 3; // 1~4 元
      const change = parseFloat(((rng() - 0.5) * 4).toFixed(2)); // ±2%
      return { code: f.code, name: f.name, nav: parseFloat(baseNav.toFixed(4)), change };
    });
    setFunds(data);
  }, [configuredFunds]);

  const applyRows = (rows: MarketEditorRow[]) => {
    userEdited.current = true;
    const next = rows.map(({ code, name }) => ({ code, name }));
    setConfiguredFunds(next);
    setEditing(false);
    saveMarketList(STORAGE_KEY, next).catch(console.error);
  };

  const reset = () => {
    userEdited.current = true;
    setConfiguredFunds(FUNDS);
    setEditing(false);
    saveMarketList(STORAGE_KEY, FUNDS).catch(console.error);
  };

  return (
    <div className={`fund-price ${className}`}>
      <div className="fp-header">
        <span className="widget-card-title">📊 基金净值</span>
        <button type="button" className="market-edit-btn" onClick={() => setEditing(true)}>
          编辑
        </button>
      </div>
      <div className="fp-list">
        {funds.map((f) => {
          const movement = getMarketMovement(f.change);
          return (
            <div key={f.code} className="fp-item">
              <div className="fp-left">
                <span className="fp-code">{f.code}</span>
                <span className="fp-name">{f.name}</span>
              </div>
              <div className="fp-right">
                <span className="fp-nav">{f.nav.toFixed(4)}</span>
                <span className="fp-change market-movement" data-market-movement={movement}>
                  {getMarketArrow(movement)} {Math.abs(f.change).toFixed(2)}%
                </span>
              </div>
            </div>
          );
        })}
        {funds.length === 0 && <div className="fp-empty">加载中...</div>}
      </div>
      <div className="fp-footer">模拟数据 · 每日更新</div>
      {editing && (
        <MarketListEditor
          title="基金项目"
          rows={configuredFunds}
          onSave={applyRows}
          onReset={reset}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  );
}
