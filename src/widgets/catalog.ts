export interface WidgetInfo {
  id: string;
  type: string;
  name: string;
  icon: string;
  category: string;
  canPreview: boolean;
}

export const RETIRED_WIDGET_TYPES = new Set([
  "com.retroframe.media.palette",
  "com.retroframe.productivity.water",
  "com.retroframe.productivity.calculator",
  "com.retroframe.dev.unit",
  "com.retroframe.dev.json",
  "com.retroframe.dev.regex",
  "com.retroframe.game.snake",
  "com.retroframe.game.life",
  "com.retroframe.game.particle",
  "com.retroframe.dev.qrcode",
  "com.retroframe.dev.timestamp",
  "com.retroframe.productivity.habit",
  "com.retroframe.productivity.note",
  "com.retroframe.rss",
]);

export function isRetiredWidgetType(widgetType: string): boolean {
  return RETIRED_WIDGET_TYPES.has(widgetType);
}

export const WIDGET_CATALOG: WidgetInfo[] = [
  // 时间日期 — all can preview
  {
    id: "digital-clock",
    type: "com.retroframe.clock.digital",
    name: "数字时钟",
    icon: "⏰",
    category: "时间日期",
    canPreview: true,
  },
  {
    id: "flip-clock",
    type: "com.retroframe.clock.flip",
    name: "翻页时钟",
    icon: "🔄",
    category: "时间日期",
    canPreview: true,
  },
  {
    id: "analog-clock",
    type: "com.retroframe.clock.analog",
    name: "模拟时钟",
    icon: "🕰",
    category: "时间日期",
    canPreview: true,
  },
  {
    id: "nixie-clock",
    type: "com.retroframe.clock.nixie",
    name: "数码管时钟",
    icon: "🔢",
    category: "时间日期",
    canPreview: true,
  },
  {
    id: "crt-clock",
    type: "com.retroframe.clock.crt",
    name: "CRT 时钟",
    icon: "📺",
    category: "时间日期",
    canPreview: true,
  },
  {
    id: "world-clock",
    type: "com.retroframe.clock.world",
    name: "世界时钟",
    icon: "🌍",
    category: "时间日期",
    canPreview: true,
  },
  {
    id: "lunar",
    type: "com.retroframe.clock.lunar",
    name: "农历",
    icon: "🌙",
    category: "时间日期",
    canPreview: true,
  },
  {
    id: "date",
    type: "com.retroframe.date",
    name: "日期",
    icon: "📅",
    category: "时间日期",
    canPreview: true,
  },
  {
    id: "countdown",
    type: "com.retroframe.time.countdown",
    name: "倒计时",
    icon: "⏱",
    category: "时间日期",
    canPreview: true,
  },
  {
    id: "anniversary",
    type: "com.retroframe.time.anniversary",
    name: "纪念日",
    icon: "💕",
    category: "时间日期",
    canPreview: true,
  },
  {
    id: "pomodoro",
    type: "com.retroframe.time.pomodoro",
    name: "番茄钟",
    icon: "🍅",
    category: "时间日期",
    canPreview: true,
  },
  {
    id: "stopwatch",
    type: "com.retroframe.time.stopwatch",
    name: "秒表",
    icon: "⏱",
    category: "时间日期",
    canPreview: true,
  },
  // 相册媒体 — 无数据时渲染组件自身的空状态，保持预览与实际窗口一致
  {
    id: "album",
    type: "com.retroframe.album.image",
    name: "图片相册",
    icon: "📷",
    category: "相册媒体",
    canPreview: true,
  },
  {
    id: "gif",
    type: "com.retroframe.album.gif",
    name: "GIF 播放",
    icon: "🎞",
    category: "相册媒体",
    canPreview: true,
  },
  {
    id: "video",
    type: "com.retroframe.media.video",
    name: "视频播放",
    icon: "🎬",
    category: "相册媒体",
    canPreview: true,
  },
  {
    id: "photo-wall",
    type: "com.retroframe.album.photowall",
    name: "照片墙",
    icon: "🖼",
    category: "相册媒体",
    canPreview: true,
  },
  // 天气生活 — can preview (loads own data)
  {
    id: "weather",
    type: "com.retroframe.weather",
    name: "天气",
    icon: "🌤",
    category: "天气生活",
    canPreview: true,
  },
  {
    id: "hourly-weather",
    type: "com.retroframe.weather.hourly",
    name: "分时天气",
    icon: "🌦",
    category: "天气生活",
    canPreview: true,
  },
  {
    id: "month-calendar",
    type: "com.retroframe.date.calendar.month",
    name: "月历",
    icon: "📅",
    category: "天气生活",
    canPreview: true,
  },
  {
    id: "todo-list",
    type: "com.retroframe.productivity.todo",
    name: "待办清单",
    icon: "✅",
    category: "天气生活",
    canPreview: true,
  },
  // 效率工具
  {
    id: "subscription",
    type: "com.retroframe.subscription",
    name: "订阅管理",
    icon: "💳",
    category: "效率工具",
    canPreview: true,
  },
  // 金融行情
  {
    id: "stock",
    type: "com.retroframe.stock",
    name: "股票行情",
    icon: "📈",
    category: "金融行情",
    canPreview: true,
  },
  {
    id: "exchange-rate",
    type: "com.retroframe.finance.exchange",
    name: "汇率",
    icon: "💱",
    category: "金融行情",
    canPreview: true,
  },
  {
    id: "crypto-price",
    type: "com.retroframe.finance.crypto",
    name: "加密货币",
    icon: "₿",
    category: "金融行情",
    canPreview: true,
  },
  {
    id: "fund-price",
    type: "com.retroframe.finance.fund",
    name: "基金净值",
    icon: "🏦",
    category: "金融行情",
    canPreview: true,
  },
  {
    id: "gold-price",
    type: "com.retroframe.finance.gold",
    name: "贵金属",
    icon: "🪙",
    category: "金融行情",
    canPreview: true,
  },
  // 系统监控 — all can preview
  {
    id: "cpu",
    type: "com.retroframe.system.cpu",
    name: "CPU",
    icon: "⚡",
    category: "系统监控",
    canPreview: true,
  },
  {
    id: "memory",
    type: "com.retroframe.system.memory",
    name: "内存",
    icon: "💾",
    category: "系统监控",
    canPreview: true,
  },
  {
    id: "disk",
    type: "com.retroframe.system.disk",
    name: "磁盘空间",
    icon: "💿",
    category: "系统监控",
    canPreview: true,
  },
  {
    id: "network",
    type: "com.retroframe.system.network",
    name: "网络信息",
    icon: "🌐",
    category: "系统监控",
    canPreview: true,
  },
  {
    id: "uptime",
    type: "com.retroframe.system.uptime",
    name: "运行时间",
    icon: "⏱",
    category: "系统监控",
    canPreview: true,
  },
  // 开发者工具
  {
    id: "github",
    type: "com.retroframe.github",
    name: "GitHub",
    icon: "🐙",
    category: "开发者工具",
    canPreview: true,
  },
  {
    id: "codex-usage",
    type: "com.retroframe.codex.usage",
    name: "Codex 用量",
    icon: "›_",
    category: "开发者工具",
    canPreview: true,
  },
  {
    id: "http-monitor",
    type: "com.retroframe.http_monitor",
    name: "服务监测",
    icon: "🔍",
    category: "开发者工具",
    canPreview: true,
  },
  // 社交媒体
  {
    id: "youtube-stats",
    type: "com.retroframe.social.youtube",
    name: "YouTube 订阅",
    icon: "▶",
    category: "社交媒体",
    canPreview: true,
  },
  {
    id: "bilibili-stats",
    type: "com.retroframe.social.bilibili",
    name: "B站粉丝",
    icon: "📺",
    category: "社交媒体",
    canPreview: true,
  },
  // 娱乐与像素
  {
    id: "pixel-art",
    type: "com.retroframe.pixel",
    name: "像素动画",
    icon: "🎨",
    category: "娱乐与像素",
    canPreview: true,
  },
  {
    id: "music-spectrum",
    type: "com.retroframe.music.spectrum",
    name: "音乐频谱",
    icon: "🎵",
    category: "娱乐与像素",
    canPreview: true,
  },
];

export const WIDGET_BY_ID = new Map(WIDGET_CATALOG.map((widget) => [widget.id, widget]));
export const WIDGET_BY_TYPE = new Map(WIDGET_CATALOG.map((widget) => [widget.type, widget]));
export const WIDGET_CATEGORIES = [...new Set(WIDGET_CATALOG.map((widget) => widget.category))];
