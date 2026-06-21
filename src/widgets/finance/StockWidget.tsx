/**
 * Stock/Finance Widget (PRD Section 9.8).
 * Real Yahoo Finance API with improved editing UI.
 */

import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";

interface StockItem {
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  currency: string;
}

interface StockWidgetProps {
  className?: string;
}

const STORAGE_KEY = "stock_watchlist";

const DEFAULT_WATCHLIST = [
  { symbol: "AAPL", name: "苹果" },
  { symbol: "MSFT", name: "微软" },
  { symbol: "GOOGL", name: "谷歌" },
  { symbol: "TSLA", name: "特斯拉" },
  { symbol: "NVDA", name: "英伟达" },
];

export function StockWidget({ className = "" }: StockWidgetProps) {
  const [watchlist, setWatchlist] = useState<{ symbol: string; name: string }[]>([]);
  const [quotes, setQuotes] = useState<Record<string, StockItem>>({});
  const [showAdd, setShowAdd] = useState(false);
  const [newSymbol, setNewSymbol] = useState("");
  const [lastUpdate, setLastUpdate] = useState("");
  const [loading, setLoading] = useState(true);

  // Load watchlist from DB
  useEffect(() => {
    invoke<string>("get_setting", { key: STORAGE_KEY })
      .then((v) => {
        try {
          const saved = JSON.parse(v || "[]");
          if (saved.length > 0) {
            setWatchlist(saved);
          } else {
            setWatchlist(DEFAULT_WATCHLIST);
          }
        } catch {
          setWatchlist(DEFAULT_WATCHLIST);
        }
      })
      .catch(() => setWatchlist(DEFAULT_WATCHLIST));
  }, []);

  // Fetch quotes
  useEffect(() => {
    if (watchlist.length === 0) return;

    const fetchAll = async () => {
      setLoading(true);
      const newQuotes: Record<string, StockItem> = {};

      for (const item of watchlist.slice(0, 5)) {
        try {
          const data = await invoke<any>("fetch_stock_quote", { symbol: item.symbol });
          newQuotes[item.symbol] = {
            symbol: item.symbol,
            name: item.name,
            price: data.price || 0,
            change: data.change || 0,
            changePercent: data.change_percent || 0,
            currency: data.currency || "USD",
          };
        } catch (e) {
          console.error(`Failed to fetch ${item.symbol}:`, e);
        }
      }

      setQuotes(newQuotes);
      setLastUpdate(new Date().toLocaleTimeString("zh-CN", { hour12: false }));
      setLoading(false);
    };

    fetchAll();
    const timer = setInterval(fetchAll, 60000); // 1 min
    return () => clearInterval(timer);
  }, [watchlist]);

  const saveWatchlist = async (items: { symbol: string; name: string }[]) => {
    setWatchlist(items);
    try { await invoke("set_setting", { key: STORAGE_KEY, value: JSON.stringify(items) }); }
    catch (e) { console.error("Save failed:", e); }
  };

  const addSymbol = () => {
    if (!newSymbol.trim()) return;
    const symbol = newSymbol.trim().toUpperCase();
    if (watchlist.some(s => s.symbol === symbol)) return;
    saveWatchlist([...watchlist, { symbol, name: symbol }]);
    setNewSymbol("");
    setShowAdd(false);
  };

  const removeSymbol = (symbol: string) => {
    saveWatchlist(watchlist.filter(s => s.symbol !== symbol));
    setQuotes(prev => { const n = { ...prev }; delete n[symbol]; return n; });
  };

  const items = watchlist.slice(0, 5).map(w => quotes[w.symbol]).filter(Boolean);

  return (
    <div className={`stock-widget ${className}`}>
      <div className="stock-header">
        <span className="stock-title">📈 行情</span>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {lastUpdate && <span className="stock-time">{lastUpdate}</span>}
          <button className="stock-add-btn" onClick={() => setShowAdd(!showAdd)}
            title="添加股票">+</button>
        </div>
      </div>

      {showAdd && (
        <div className="stock-add-form">
          <input className="stock-input" placeholder="输入股票代码 (如 AAPL, TSLA)" value={newSymbol}
            onChange={(e) => setNewSymbol(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addSymbol()} autoFocus />
          <button className="stock-btn stock-btn-add" onClick={addSymbol}>添加</button>
          <button className="stock-btn" onClick={() => setShowAdd(false)}>取消</button>
        </div>
      )}

      <div className="stock-list">
        {loading && items.length === 0 && (
          <div style={{ textAlign: "center", padding: 12, color: "var(--text-dim)", fontSize: "0.7rem" }}>加载中...</div>
        )}
        {items.map(item => {
          const isUp = item.change >= 0;
          const color = isUp ? "var(--neon-green)" : "var(--neon-red)";
          const arrow = isUp ? "▲" : "▼";

          return (
            <div key={item.symbol} className="stock-item">
              <div className="stock-item-left">
                <span className="stock-symbol">{item.symbol}</span>
                <span className="stock-name">{item.name}</span>
              </div>
              <div className="stock-item-right">
                <span className="stock-price" style={{ color }}>
                  {item.price >= 1000 ? `${(item.price / 1000).toFixed(1)}K` : item.price.toFixed(2)}
                </span>
                <div className="stock-change" style={{ color }}>
                  <span className="stock-arrow">{arrow}</span>
                  <span>{Math.abs(item.changePercent).toFixed(2)}%</span>
                </div>
                <button className="stock-remove" onClick={() => removeSymbol(item.symbol)}
                  title={`删除 ${item.symbol}`}>✕</button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="stock-footer">
        <span className="stock-disclaimer">数据来源: Yahoo Finance | 仅供参考</span>
      </div>
    </div>
  );
}
