/**
 * Widget Center (PRD Section 9.2).
 *
 * Two display modes:
 * - Grid: small icon cards (compact browse)
 * - Preview: full widget content cards (see actual rendering)
 *
 * Some components need props/data and can't preview standalone — show placeholder.
 */

import { useEffect, useState } from "react";
import { WidgetRenderer } from "../widgets";
import { WIDGET_CATALOG, WIDGET_CATEGORIES, type WidgetInfo } from "../widgets/catalog";
import { FitScaler } from "../shared/FitScaler";

const CATEGORIES = WIDGET_CATEGORIES;

// Render actual widget content (only for canPreview=true)
function renderWidget(type: string) {
  return (
    <FitScaler className="wc-preview-surface">
      <WidgetRenderer widgetId={type} mode="preview" />
    </FitScaler>
  );
}

interface WidgetCenterProps {
  onSelect: (widget: WidgetInfo) => void;
  onClose: () => void;
}

export function WidgetCenter({ onSelect, onClose }: WidgetCenterProps) {
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"grid" | "preview">("grid");

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const filtered = WIDGET_CATALOG.filter((w) => {
    const matchSearch = !search || w.name.includes(search);
    const matchCategory = !selectedCategory || w.category === selectedCategory;
    return matchSearch && matchCategory;
  });

  return (
    <div
      className="widget-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="widget-center-title"
    >
      <div className="wc-header">
        <div className="wc-header-leading">
          <button className="header-btn wc-back" onClick={onClose}>
            ← 返回
          </button>
          <h2 id="widget-center-title">组件中心</h2>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button
            className={`wc-mode-btn ${viewMode === "grid" ? "active" : ""}`}
            aria-label="网格模式"
            aria-pressed={viewMode === "grid"}
            onClick={() => setViewMode("grid")}
            title="网格模式"
          >
            ▦
          </button>
          <button
            className={`wc-mode-btn ${viewMode === "preview" ? "active" : ""}`}
            aria-label="预览模式"
            aria-pressed={viewMode === "preview"}
            onClick={() => setViewMode("preview")}
            title="预览模式"
          >
            ▣
          </button>
          <button className="wc-close" aria-label="关闭组件中心" onClick={onClose}>
            ✕
          </button>
        </div>
      </div>

      <div className="wc-search">
        <input
          className="wc-search-input"
          aria-label="搜索组件"
          placeholder="搜索组件..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          autoFocus
        />
      </div>

      <div className="wc-categories">
        <button
          className={`wc-cat-btn ${!selectedCategory ? "active" : ""}`}
          aria-pressed={!selectedCategory}
          onClick={() => setSelectedCategory(null)}
        >
          全部
        </button>
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            className={`wc-cat-btn ${selectedCategory === cat ? "active" : ""}`}
            aria-pressed={selectedCategory === cat}
            onClick={() => setSelectedCategory(cat === selectedCategory ? null : cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      {viewMode === "grid" ? (
        <div className="wc-grid">
          {filtered.map((w) => (
            <div key={w.id} className="wc-item">
              <div className="wc-item-body">
                <span className="wc-item-icon">{w.icon}</span>
                <span className="wc-item-name">{w.name}</span>
                <span className="wc-item-cat">{w.category}</span>
              </div>
              <button
                className="wc-add-btn"
                aria-label={`添加${w.name}到桌面`}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(w);
                }}
                title="添加到桌面"
              >
                ＋ 添加到桌面
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="wc-preview-grid">
          {filtered.map((w) => (
            <article key={w.id} className="wc-preview-card" data-widget-type={w.type}>
              <div className="wc-preview-header">
                <span className="wc-preview-icon" aria-hidden="true">
                  {w.icon}
                </span>
                <span className="wc-preview-meta">
                  <span className="wc-preview-name">{w.name}</span>
                  <span className="wc-preview-cat">{w.category}</span>
                </span>
                <button
                  className="wc-preview-add"
                  aria-label={`添加${w.name}到桌面`}
                  onClick={(event) => {
                    event.stopPropagation();
                    onSelect(w);
                  }}
                  title="添加到桌面"
                >
                  <span aria-hidden="true">＋</span>
                  添加
                </button>
              </div>
              <div className="wc-preview-content">
                {w.canPreview ? (
                  renderWidget(w.type)
                ) : (
                  <div className="wc-preview-placeholder">
                    <span style={{ fontSize: "2rem" }}>{w.icon}</span>
                    <span>请在主界面或独立窗口中使用</span>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {filtered.length === 0 && <div className="wc-empty">未找到匹配的组件</div>}
    </div>
  );
}

export type { WidgetInfo };
