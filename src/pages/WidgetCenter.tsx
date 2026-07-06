/**
 * Widget Center (PRD Section 9.2).
 *
 * Two display modes:
 * - Grid: small icon cards (compact browse)
 * - Preview: full widget content cards (see actual rendering)
 *
 * Some components need props/data and can't preview standalone — show placeholder.
 */

import { useState } from "react";
import {
  DigitalClock, FlipClock, AnalogClock, DateDisplay, NixieClock, CrtClock,
  WorldClock, LunarCalendar, Countdown, Anniversary, Pomodoro, Stopwatch,
  MusicSpectrum, PixelArtWidget,
  SystemMonitor, WeatherWidget, GithubWidget, NetworkSpeed, DiskSpace,
  SystemUptime, SubscriptionTracker, HttpMonitor, StockWidget,
  // 新增组件
  PhotoWall, ColorPalette, JsonFormatter, RegexTester, TimestampConverter,
  Snake, GameOfLife, ParticleField, MonthCalendar, TodoList, HabitTracker,
  WaterReminder, QuickNote, Calculator, QrCode, UnitConverter,
  ExchangeRate, CryptoPrice, FundPrice, GoldPrice,
  YoutubeStats, BilibiliStats
} from "../widgets";

interface WidgetInfo {
  id: string;
  type: string;
  name: string;
  icon: string;
  category: string;
  canPreview: boolean;
}

const WIDGET_CATALOG: WidgetInfo[] = [
  // 时间日期 — all can preview
  { id: "digital-clock", type: "com.retroframe.clock.digital", name: "数字时钟", icon: "⏰", category: "时间日期", canPreview: true },
  { id: "flip-clock", type: "com.retroframe.clock.flip", name: "翻页时钟", icon: "🔄", category: "时间日期", canPreview: true },
  { id: "analog-clock", type: "com.retroframe.clock.analog", name: "模拟时钟", icon: "🕰", category: "时间日期", canPreview: true },
  { id: "nixie-clock", type: "com.retroframe.clock.nixie", name: "数码管时钟", icon: "🔢", category: "时间日期", canPreview: true },
  { id: "crt-clock", type: "com.retroframe.clock.crt", name: "CRT 时钟", icon: "📺", category: "时间日期", canPreview: true },
  { id: "world-clock", type: "com.retroframe.clock.world", name: "世界时钟", icon: "🌍", category: "时间日期", canPreview: true },
  { id: "lunar", type: "com.retroframe.clock.lunar", name: "农历", icon: "🌙", category: "时间日期", canPreview: true },
  { id: "date", type: "com.retroframe.date", name: "日期", icon: "📅", category: "时间日期", canPreview: true },
  { id: "countdown", type: "com.retroframe.time.countdown", name: "倒计时", icon: "⏱", category: "时间日期", canPreview: true },
  { id: "anniversary", type: "com.retroframe.time.anniversary", name: "纪念日", icon: "💕", category: "时间日期", canPreview: true },
  { id: "pomodoro", type: "com.retroframe.time.pomodoro", name: "番茄钟", icon: "🍅", category: "时间日期", canPreview: true },
  { id: "stopwatch", type: "com.retroframe.time.stopwatch", name: "秒表", icon: "⏱", category: "时间日期", canPreview: true },
  // 相册媒体 — need data, show placeholder
  { id: "album", type: "com.retroframe.album.image", name: "图片相册", icon: "📷", category: "相册媒体", canPreview: false },
  { id: "gif", type: "com.retroframe.album.gif", name: "GIF 播放", icon: "🎞", category: "相册媒体", canPreview: false },
  { id: "video", type: "com.retroframe.media.video", name: "视频播放", icon: "🎬", category: "相册媒体", canPreview: false },
  { id: "photo-wall", type: "com.retroframe.album.photowall", name: "照片墙", icon: "🖼", category: "相册媒体", canPreview: true },
  { id: "color-palette", type: "com.retroframe.media.palette", name: "调色板", icon: "🎨", category: "相册媒体", canPreview: true },
  // 天气生活 — can preview (loads own data)
  { id: "weather", type: "com.retroframe.weather", name: "天气", icon: "🌤", category: "天气生活", canPreview: true },
  { id: "month-calendar", type: "com.retroframe.date.calendar.month", name: "月历", icon: "📅", category: "天气生活", canPreview: true },
  { id: "todo-list", type: "com.retroframe.productivity.todo", name: "待办清单", icon: "✅", category: "天气生活", canPreview: true },
  { id: "habit-tracker", type: "com.retroframe.productivity.habit", name: "习惯打卡", icon: "🔥", category: "天气生活", canPreview: true },
  { id: "water-reminder", type: "com.retroframe.productivity.water", name: "喝水提醒", icon: "💧", category: "天气生活", canPreview: true },
  // 效率工具
  { id: "subscription", type: "com.retroframe.subscription", name: "订阅管理", icon: "💳", category: "效率工具", canPreview: true },
  { id: "quick-note", type: "com.retroframe.productivity.note", name: "快速笔记", icon: "📝", category: "效率工具", canPreview: true },
  { id: "calculator", type: "com.retroframe.productivity.calculator", name: "计算器", icon: "🧮", category: "效率工具", canPreview: true },
  { id: "qr-code", type: "com.retroframe.dev.qrcode", name: "二维码", icon: "📱", category: "效率工具", canPreview: true },
  { id: "unit-converter", type: "com.retroframe.dev.unit", name: "单位转换", icon: "📏", category: "效率工具", canPreview: true },
  // 金融行情
  { id: "stock", type: "com.retroframe.stock", name: "股票行情", icon: "📈", category: "金融行情", canPreview: true },
  { id: "exchange-rate", type: "com.retroframe.finance.exchange", name: "汇率", icon: "💱", category: "金融行情", canPreview: true },
  { id: "crypto-price", type: "com.retroframe.finance.crypto", name: "加密货币", icon: "₿", category: "金融行情", canPreview: true },
  { id: "fund-price", type: "com.retroframe.finance.fund", name: "基金净值", icon: "🏦", category: "金融行情", canPreview: true },
  { id: "gold-price", type: "com.retroframe.finance.gold", name: "贵金属", icon: "🪙", category: "金融行情", canPreview: true },
  // 系统监控 — all can preview
  { id: "cpu", type: "com.retroframe.system.cpu", name: "CPU", icon: "⚡", category: "系统监控", canPreview: true },
  { id: "memory", type: "com.retroframe.system.memory", name: "内存", icon: "💾", category: "系统监控", canPreview: true },
  { id: "disk", type: "com.retroframe.system.disk", name: "磁盘空间", icon: "💿", category: "系统监控", canPreview: true },
  { id: "network", type: "com.retroframe.system.network", name: "网络信息", icon: "🌐", category: "系统监控", canPreview: true },
  { id: "uptime", type: "com.retroframe.system.uptime", name: "运行时间", icon: "⏱", category: "系统监控", canPreview: true },
  // 开发者工具
  { id: "github", type: "com.retroframe.github", name: "GitHub", icon: "🐙", category: "开发者工具", canPreview: true },
  { id: "http-monitor", type: "com.retroframe.http_monitor", name: "服务监测", icon: "🔍", category: "开发者工具", canPreview: true },
  { id: "rss", type: "com.retroframe.rss", name: "RSS", icon: "📰", category: "开发者工具", canPreview: false },
  { id: "json-formatter", type: "com.retroframe.dev.json", name: "JSON 格式化", icon: "{}", category: "开发者工具", canPreview: true },
  { id: "regex-tester", type: "com.retroframe.dev.regex", name: "正则测试", icon: "🔍", category: "开发者工具", canPreview: true },
  { id: "timestamp-converter", type: "com.retroframe.dev.timestamp", name: "时间戳转换", icon: "🕐", category: "开发者工具", canPreview: true },
  // 社交媒体
  { id: "youtube-stats", type: "com.retroframe.social.youtube", name: "YouTube 订阅", icon: "▶", category: "社交媒体", canPreview: true },
  { id: "bilibili-stats", type: "com.retroframe.social.bilibili", name: "B站粉丝", icon: "📺", category: "社交媒体", canPreview: true },
  // 娱乐与像素
  { id: "pixel-art", type: "com.retroframe.pixel", name: "像素动画", icon: "🎨", category: "娱乐与像素", canPreview: true },
  { id: "music-spectrum", type: "com.retroframe.music.spectrum", name: "音乐频谱", icon: "🎵", category: "娱乐与像素", canPreview: true },
  { id: "snake", type: "com.retroframe.game.snake", name: "贪吃蛇", icon: "🐍", category: "娱乐与像素", canPreview: true },
  { id: "game-of-life", type: "com.retroframe.game.life", name: "生命游戏", icon: "🧬", category: "娱乐与像素", canPreview: true },
  { id: "particle-field", type: "com.retroframe.game.particle", name: "粒子动画", icon: "✨", category: "娱乐与像素", canPreview: true },
];

const CATEGORIES = [...new Set(WIDGET_CATALOG.map(w => w.category))];

// Render actual widget content (only for canPreview=true)
function renderWidget(type: string) {
  const map: Record<string, any> = {
    "com.retroframe.clock.digital": <DigitalClock />,
    "com.retroframe.clock.flip": <FlipClock />,
    "com.retroframe.clock.analog": <AnalogClock />,
    "com.retroframe.clock.nixie": <NixieClock />,
    "com.retroframe.clock.crt": <CrtClock />,
    "com.retroframe.clock.world": <WorldClock />,
    "com.retroframe.clock.lunar": <LunarCalendar />,
    "com.retroframe.date": <DateDisplay />,
    "com.retroframe.time.countdown": <Countdown />,
    "com.retroframe.time.anniversary": <Anniversary />,
    "com.retroframe.time.pomodoro": <Pomodoro />,
    "com.retroframe.time.stopwatch": <Stopwatch />,
    "com.retroframe.weather": <WeatherWidget />,
    "com.retroframe.subscription": <SubscriptionTracker />,
    "com.retroframe.stock": <StockWidget />,
    "com.retroframe.system.cpu": <SystemMonitor type="cpu" showChart color="var(--neon-green)" />,
    "com.retroframe.system.memory": <SystemMonitor type="memory" showChart color="var(--neon-cyan)" />,
    "com.retroframe.system.disk": <DiskSpace />,
    "com.retroframe.system.network": <NetworkSpeed />,
    "com.retroframe.system.uptime": <SystemUptime />,
    "com.retroframe.github": <GithubWidget />,
    "com.retroframe.http_monitor": <HttpMonitor />,
    "com.retroframe.pixel": <PixelArtWidget />,
    "com.retroframe.music.spectrum": <MusicSpectrum />,
    // 新增组件
    "com.retroframe.album.photowall": <PhotoWall />,
    "com.retroframe.media.palette": <ColorPalette />,
    "com.retroframe.dev.json": <JsonFormatter />,
    "com.retroframe.dev.regex": <RegexTester />,
    "com.retroframe.dev.timestamp": <TimestampConverter />,
    "com.retroframe.game.snake": <Snake />,
    "com.retroframe.game.life": <GameOfLife />,
    "com.retroframe.game.particle": <ParticleField />,
    "com.retroframe.date.calendar.month": <MonthCalendar />,
    "com.retroframe.productivity.todo": <TodoList />,
    "com.retroframe.productivity.habit": <HabitTracker />,
    "com.retroframe.productivity.water": <WaterReminder />,
    "com.retroframe.productivity.note": <QuickNote />,
    "com.retroframe.productivity.calculator": <Calculator />,
    "com.retroframe.dev.qrcode": <QrCode />,
    "com.retroframe.dev.unit": <UnitConverter />,
    "com.retroframe.finance.exchange": <ExchangeRate />,
    "com.retroframe.finance.crypto": <CryptoPrice />,
    "com.retroframe.finance.fund": <FundPrice />,
    "com.retroframe.finance.gold": <GoldPrice />,
    "com.retroframe.social.youtube": <YoutubeStats />,
    "com.retroframe.social.bilibili": <BilibiliStats />,
  };
  return map[type] || null;
}

interface WidgetCenterProps {
  onSelect: (widget: WidgetInfo) => void;
  onClose: () => void;
}

export function WidgetCenter({ onSelect, onClose }: WidgetCenterProps) {
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"grid" | "preview">("grid");

  const filtered = WIDGET_CATALOG.filter(w => {
    const matchSearch = !search || w.name.includes(search);
    const matchCategory = !selectedCategory || w.category === selectedCategory;
    return matchSearch && matchCategory;
  });

  return (
    <div className="widget-center">
      <div className="wc-header">
        <h2>组件中心</h2>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button className={`wc-mode-btn ${viewMode === "grid" ? "active" : ""}`}
            onClick={() => setViewMode("grid")} title="网格模式">▦</button>
          <button className={`wc-mode-btn ${viewMode === "preview" ? "active" : ""}`}
            onClick={() => setViewMode("preview")} title="预览模式">▣</button>
          <button className="wc-close" onClick={onClose}>✕</button>
        </div>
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

      {viewMode === "grid" ? (
        <div className="wc-grid">
          {filtered.map(w => (
            <div key={w.id} className="wc-item">
              <div className="wc-item-body">
                <span className="wc-item-icon">{w.icon}</span>
                <span className="wc-item-name">{w.name}</span>
                <span className="wc-item-cat">{w.category}</span>
              </div>
              <button
                className="wc-add-btn"
                onClick={(e) => { e.stopPropagation(); onSelect(w); }}
                title="添加到桌面"
              >
                ＋ 添加到桌面
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="wc-preview-grid">
          {filtered.map(w => (
            <div key={w.id} className="wc-preview-card">
              <div className="wc-preview-header">
                <span className="wc-preview-icon">{w.icon}</span>
                <span className="wc-preview-name">{w.name}</span>
                <span className="wc-preview-cat">{w.category}</span>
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
              <div className="wc-preview-footer">
                <button
                  className="wc-add-btn"
                  onClick={(e) => { e.stopPropagation(); onSelect(w); }}
                  title="添加到桌面"
                >
                  ＋ 添加到桌面
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {filtered.length === 0 && (
        <div className="wc-empty">未找到匹配的组件</div>
      )}
    </div>
  );
}

export { WIDGET_CATALOG };
export type { WidgetInfo };
