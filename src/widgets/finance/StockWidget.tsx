/**
 * Stock/Finance Widget (PRD Section 9.8).
 * Real Yahoo Finance API with improved editing UI.
 */

import { useCallback, useState, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useScheduler } from "../../shared/useScheduler";
import { getMarketArrow, getMarketMovement } from "../../shared/marketColors";

interface StockItem {
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  currency: string;
}

interface StockQuote {
  price: number;
  change: number;
  change_percent: number;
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
  const [error, setError] = useState<string | null>(null);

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
  // 用 useRef 持有最新 watchlist，避免 watchlist 引用变化导致 interval 反复重建，
  // 同时确保 fetchAll 总是用最新列表（PRD 21.13: 不重建定时器）。
  const watchlistRef = useRef(watchlist);
  watchlistRef.current = watchlist;

  const fetchAll = useCallback(async () => {
    const current = watchlistRef.current.slice(0, 5);
    if (current.length === 0) return;
    setLoading(true);
    // Promise.allSettled 并发请求所有股票，避免串行 5s × N 卡顿。
    // 5 个股票串行最长 25s 无响应，并发后降到单次最长 5s。
    const results = await Promise.allSettled(
      current.map((item) =>
        invoke<StockQuote>("fetch_stock_quote", { symbol: item.symbol }).then((data) => ({
          symbol: item.symbol,
          name: item.name,
          data,
        })),
      ),
    );
    const newQuotes: Record<string, StockItem> = {};
    for (const r of results) {
      if (r.status === "fulfilled") {
        const { symbol, name, data } = r.value;
        newQuotes[symbol] = {
          symbol,
          name,
          price: data.price || 0,
          change: data.change || 0,
          changePercent: data.change_percent || 0,
          currency: data.currency || "USD",
        };
      } else {
        // 失败的股票跳过，保留旧值（不在 newQuotes 中就不会覆盖）
      }
    }
    // 只合并成功的，保留之前已有的旧 quotes
    if (Object.keys(newQuotes).length > 0) {
      setQuotes((prev) => ({ ...prev, ...newQuotes }));
    }
    setLastUpdate(new Date().toLocaleTimeString("zh-CN", { hour12: false }));
    setLoading(false);
  }, []);
  useEffect(() => {
    if (watchlist.length === 0) return;
    fetchAll();
  }, [fetchAll, watchlist.length]);
  useScheduler(fetchAll, 60000);

  const saveWatchlist = async (items: { symbol: string; name: string }[]) => {
    setWatchlist(items);
    try {
      await invoke("set_setting", { key: STORAGE_KEY, value: JSON.stringify(items) });
      setError(null);
    } catch (e) {
      console.error("Save failed:", e);
      setError("保存失败");
    }
  };

  const addSymbol = async () => {
    if (!newSymbol.trim()) {
      setError("请输入股票代码");
      return;
    }
    const symbol = newSymbol.trim().toUpperCase();
    if (watchlist.some((s) => s.symbol === symbol)) {
      setError("该股票已存在");
      return;
    }

    // First try to fetch the quote to validate
    try {
      setLoading(true);
      const data = await invoke<StockQuote>("fetch_stock_quote", { symbol });
      const newItem = { symbol, name: symbol };

      // Update watchlist
      const newList = [...watchlist, newItem];
      setWatchlist(newList);

      // Update quotes
      setQuotes((prev) => ({
        ...prev,
        [symbol]: {
          symbol,
          name: symbol,
          price: data.price || 0,
          change: data.change || 0,
          changePercent: data.change_percent || 0,
          currency: data.currency || "USD",
        },
      }));

      // Save to DB
      try {
        await invoke("set_setting", { key: STORAGE_KEY, value: JSON.stringify(newList) });
      } catch (e) {
        console.error("Save failed:", e);
      }

      setNewSymbol("");
      setShowAdd(false);
      setError(null);
      setLoading(false);
    } catch (e) {
      console.error("Failed to fetch quote:", e);
      setError(`无法获取 ${symbol} 的数据`);
      setLoading(false);
    }
  };

  const removeSymbol = (symbol: string) => {
    const newList = watchlist.filter((s) => s.symbol !== symbol);
    saveWatchlist(newList);
    setQuotes((prev) => {
      const n = { ...prev };
      delete n[symbol];
      return n;
    });
  };

  const items = watchlist.slice(0, 5).map((w) => ({
    ...w,
    ...(quotes[w.symbol] || { price: 0, change: 0, changePercent: 0, currency: "USD" }),
  }));

  return (
    <div className={`stock-widget ${className}`}>
      <div className="stock-header">
        <span className="stock-title widget-card-title">📈 行情</span>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {lastUpdate && <span className="stock-time">{lastUpdate}</span>}
          <button
            className="stock-add-btn"
            onClick={() => {
              setShowAdd(!showAdd);
              setError(null);
            }}
            title="添加股票"
          >
            +
          </button>
        </div>
      </div>

      {error && <div className="stock-error">{error}</div>}

      {showAdd && (
        <div className="stock-add-form">
          <input
            className="stock-input"
            placeholder="输入股票代码 (如 AAPL, TSLA)"
            value={newSymbol}
            onChange={(e) => {
              setNewSymbol(e.target.value);
              setError(null);
            }}
            onKeyDown={(e) => e.key === "Enter" && addSymbol()}
            autoFocus
          />
          <button className="stock-btn stock-btn-add" onClick={addSymbol}>
            添加
          </button>
          <button
            className="stock-btn"
            onClick={() => {
              setShowAdd(false);
              setError(null);
            }}
          >
            取消
          </button>
        </div>
      )}

      <div className="stock-list">
        {loading && items.length === 0 && (
          <div
            style={{
              textAlign: "center",
              padding: 12,
              color: "var(--text-dim)",
              fontSize: "0.7rem",
            }}
          >
            加载中...
          </div>
        )}
        {!loading && items.length === 0 && (
          <div
            style={{
              textAlign: "center",
              padding: 12,
              color: "var(--text-dim)",
              fontSize: "0.7rem",
            }}
          >
            暂无关注股票，点击右上角 + 添加
          </div>
        )}
        {items.map((item) => {
          const movement = getMarketMovement(item.change);

          return (
            <div key={item.symbol} className="stock-item">
              <div className="stock-item-left">
                <span className="stock-symbol">{item.symbol}</span>
                <span className="stock-name">{item.name}</span>
              </div>
              <div className="stock-item-right">
                <span className="stock-price market-movement" data-market-movement={movement}>
                  {item.price >= 1000
                    ? `${(item.price / 1000).toFixed(1)}K`
                    : item.price.toFixed(2)}
                </span>
                <div className="stock-change market-movement" data-market-movement={movement}>
                  <span className="stock-arrow">{getMarketArrow(movement)}</span>
                  <span>{Math.abs(item.changePercent).toFixed(2)}%</span>
                </div>
                <button
                  className="stock-remove"
                  onClick={() => removeSymbol(item.symbol)}
                  title={`删除 ${item.symbol}`}
                >
                  ✕
                </button>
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
