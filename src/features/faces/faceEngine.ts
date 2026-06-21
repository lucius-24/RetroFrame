/**
 * Face System (PRD Section 6.2).
 *
 * A Face is a themed combination of widgets with a specific layout.
 * Preset faces: Retro Stock Ticker, Space Capsule Clock, CRT System Monitor, Pixel Weather Station.
 */

export interface FaceWidget {
  widgetId: string;
  config?: Record<string, unknown>;
  position: { x: number; y: number; w: number; h: number };
}

export interface Face {
  id: string;
  name: string;
  description: string;
  icon: string;
  theme: string;
  widgets: FaceWidget[];
}

export const BUILTIN_FACES: Face[] = [
  {
    id: "retro-stock",
    name: "复古股票机",
    description: "70 年代股票行情终端风格",
    icon: "📈",
    theme: "retro-70",
    widgets: [
      { widgetId: "com.retroframe.clock.digital", position: { x: 0, y: 0, w: 2, h: 1 } },
      { widgetId: "com.retroframe.weather", position: { x: 2, y: 0, w: 1, h: 1 } },
      { widgetId: "com.retroframe.github", position: { x: 0, y: 1, w: 1, h: 1 } },
      { widgetId: "com.retroframe.subscription", position: { x: 1, y: 1, w: 1, h: 1 } },
      { widgetId: "com.retroframe.system.memory", position: { x: 2, y: 1, w: 1, h: 1 } },
    ],
  },
  {
    id: "space-capsule",
    name: "太空舱时钟",
    description: "NASA 控制台风格，深蓝太空主题",
    icon: "🚀",
    theme: "space-console",
    widgets: [
      { widgetId: "com.retroframe.clock.analog", position: { x: 0, y: 0, w: 1, h: 1 } },
      { widgetId: "com.retroframe.clock.world", position: { x: 1, y: 0, w: 1, h: 1 } },
      { widgetId: "com.retroframe.date", position: { x: 2, y: 0, w: 1, h: 1 } },
      { widgetId: "com.retroframe.system.cpu", position: { x: 0, y: 1, w: 1, h: 1 } },
      { widgetId: "com.retroframe.system.memory", position: { x: 1, y: 1, w: 1, h: 1 } },
      { widgetId: "com.retroframe.system.uptime", position: { x: 2, y: 1, w: 1, h: 1 } },
    ],
  },
  {
    id: "crt-monitor",
    name: "CRT 系统监视器",
    description: "绿色终端风格系统监控",
    icon: "🖥",
    theme: "crt-terminal",
    widgets: [
      { widgetId: "com.retroframe.clock.flip", position: { x: 0, y: 0, w: 2, h: 1 } },
      { widgetId: "com.retroframe.system.cpu", position: { x: 2, y: 0, w: 1, h: 1 } },
      { widgetId: "com.retroframe.system.memory", position: { x: 0, y: 1, w: 1, h: 1 } },
      { widgetId: "com.retroframe.system.disk", position: { x: 1, y: 1, w: 1, h: 1 } },
      { widgetId: "com.retroframe.system.network", position: { x: 2, y: 1, w: 1, h: 1 } },
      { widgetId: "com.retroframe.http_monitor", position: { x: 0, y: 2, w: 2, h: 1 } },
    ],
  },
  {
    id: "pixel-weather",
    name: "像素天气站",
    description: "像素风格天气与时间展示",
    icon: "🌦",
    theme: "pixel-arcade",
    widgets: [
      { widgetId: "com.retroframe.clock.digital", position: { x: 0, y: 0, w: 1, h: 1 } },
      { widgetId: "com.retroframe.date", position: { x: 1, y: 0, w: 1, h: 1 } },
      { widgetId: "com.retroframe.weather", position: { x: 2, y: 0, w: 1, h: 1 } },
      { widgetId: "com.retroframe.time.countdown", position: { x: 0, y: 1, w: 1, h: 1 } },
      { widgetId: "com.retroframe.time.pomodoro", position: { x: 1, y: 1, w: 1, h: 1 } },
      { widgetId: "com.retroframe.clock.stopwatch", position: { x: 2, y: 1, w: 1, h: 1 } },
    ],
  },
];
