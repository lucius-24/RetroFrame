/**
 * Widget Center (PRD Section 9.2).
 *
 * Categorized widget browser with search.
 */

import { useState } from "react";

interface WidgetInfo {
  id: string;
  type: string;
  name: string;
  icon: string;
  category: string;
}

const WIDGET_CATALOG: WidgetInfo[] = [
  // 时间日期
  { id: "digital-clock", type: "com.retroframe.clock.digital", name: "数字时钟", icon: "⏰", category: "时间日期" },
  { id: "flip-clock", type: "com.retroframe.clock.flip", name: "翻页时钟", icon: "🔄", category: "时间日期" },
  { id: "analog-clock", type: "com.retroframe.clock.analog", name: "模拟时钟", icon: "🕰", category: "时间日期" },
  { id: "nixie-clock", type: "com.retroframe.clock.nixie", name: "数码管时钟", icon: "🔢", category: "时间日期" },
  { id: "crt-clock", type: "com.retroframe.clock.crt", name: "CRT 时钟", icon: "📺", category: "时间日期" },
  { id: "world-clock", type: "com.retroframe.clock.world", name: "世界时钟", icon: "🌍", category: "时间日期" },
  { id: "lunar", type: "com.retroframe.clock.lunar", name: "农历", icon: "🌙", category: "时间日期" },
  { id: "date", type: "com.retroframe.date", name: "日期", icon: "📅", category: "时间日期" },
  { id: "countdown", type: "com.retroframe.time.countdown", name: "倒计时", icon: "⏱", category: "时间日期" },
  { id: "anniversary", type: "com.retroframe.time.anniversary", name: "纪念日", icon: "💕", category: "时间日期" },
  { id: "pomodoro", type: "com.retroframe.time.pomodoro", name: "番茄钟", icon: "🍅", category: "时间日期" },
  { id: "stopwatch", type: "com.retroframe.time.stopwatch", name: "秒表", icon: "⏱", category: "时间日期" },
  // 相册媒体
  { id: "album", type: "com.retroframe.album.image", name: "图片相册", icon: "📷", category: "相册媒体" },
  { id: "gif", type: "com.retroframe.album.gif", name: "GIF 播放", icon: "🎞", category: "相册媒体" },
  { id: "video", type: "com.retroframe.media.video", name: "视频播放", icon: "🎬", category: "相册媒体" },
  // 天气生活
  { id: "weather", type: "com.retroframe.weather", name: "天气", icon: "🌤", category: "天气生活" },
  // 效率工具
  { id: "subscription", type: "com.retroframe.subscription", name: "订阅管理", icon: "💳", category: "效率工具" },
  // 金融行情
  { id: "stock", type: "com.retroframe.stock", name: "股票行情", icon: "📈", category: "金融行情" },
  // 系统监控
  { id: "cpu", type: "com.retroframe.system.cpu", name: "CPU", icon: "⚡", category: "系统监控" },
  { id: "memory", type: "com.retroframe.system.memory", name: "内存", icon: "💾", category: "系统监控" },
  { id: "disk", type: "com.retroframe.system.disk", name: "磁盘空间", icon: "💿", category: "系统监控" },
  { id: "network", type: "com.retroframe.system.network", name: "网络信息", icon: "🌐", category: "系统监控" },
  { id: "uptime", type: "com.retroframe.system.uptime", name: "运行时间", icon: "⏱", category: "系统监控" },
  // 开发者工具
  { id: "github", type: "com.retroframe.github", name: "GitHub", icon: "🐙", category: "开发者工具" },
  { id: "http-monitor", type: "com.retroframe.http_monitor", name: "服务监测", icon: "🔍", category: "开发者工具" },
  { id: "rss", type: "com.retroframe.rss", name: "RSS", icon: "📰", category: "开发者工具" },
  // 娱乐与像素
  { id: "pixel-art", type: "com.retroframe.pixel", name: "像素动画", icon: "🎨", category: "娱乐与像素" },
  // 音乐
  { id: "music-spectrum", type: "com.retroframe.music.spectrum", name: "音乐频谱", icon: "🎵", category: "娱乐与像素" },
];

const CATEGORIES = [...new Set(WIDGET_CATALOG.map(w => w.category))];

interface WidgetCenterProps {
  onSelect: (widget: WidgetInfo) => void;
  onClose: () => void;
}

export function WidgetCenter({ onSelect, onClose }: WidgetCenterProps) {
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  const filtered = WIDGET_CATALOG.filter(w => {
    const matchSearch = !search || w.name.includes(search) || w.type.includes(search);
    const matchCategory = !selectedCategory || w.category === selectedCategory;
    return matchSearch && matchCategory;
  });

  return (
    <div className="widget-center">
      <div className="wc-header">
        <h2>组件中心</h2>
        <button className="wc-close" onClick={onClose}>✕</button>
      </div>

      <div className="wc-search">
        <input className="wc-search-input" placeholder="搜索组件..." value={search}
          onChange={(e) => setSearch(e.target.value)} autoFocus />
      </div>

      <div className="wc-categories">
        <button className={`wc-cat-btn ${!selectedCategory ? "active" : ""}`}
          onClick={() => setSelectedCategory(null)}>全部</button>
        {CATEGORIES.map(cat => (
          <button key={cat} className={`wc-cat-btn ${selectedCategory === cat ? "active" : ""}`}
            onClick={() => setSelectedCategory(cat === selectedCategory ? null : cat)}>{cat}</button>
        ))}
      </div>

      <div className="wc-grid">
        {filtered.map(w => (
          <div key={w.id} className="wc-item" onClick={() => onSelect(w)}>
            <span className="wc-item-icon">{w.icon}</span>
            <span className="wc-item-name">{w.name}</span>
            <span className="wc-item-cat">{w.category}</span>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="wc-empty">未找到匹配的组件</div>
        )}
      </div>
    </div>
  );
}

export { WIDGET_CATALOG };
export type { WidgetInfo };
