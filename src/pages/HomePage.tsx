/**
 * Home page — scene-driven layout with theme switcher.
 * No async init, no database loading — uses built-in defaults immediately.
 */

import { useState, useEffect } from "react";
import {
  DigitalClock, FlipClock, AnalogClock, DateDisplay, NixieClock, CrtClock,
  WorldClock, LunarCalendar, Countdown, Anniversary, Pomodoro, Stopwatch,
  ImageAlbum, GifPlayer, VideoPlayer, MusicSpectrum, PixelArtWidget,
  SystemMonitor, WeatherWidget, GithubWidget, NetworkSpeed, DiskSpace,
  SystemUptime, SubscriptionTracker, HttpMonitor, StockWidget
} from "../widgets";
import { createWidgetWindow, } from "../shared/windowManager";
import { WidgetCenter } from "./WidgetCenter";
import { SceneTemplate } from "./SceneTemplate";
import { SettingsPage } from "./SettingsPage";
import { AutomationPage } from "./AutomationPage";
import { NotificationToast } from "../shared/notifications";
import { BUILTIN_SCENES } from "../features/scene/sceneStore";
import { BUILTIN_THEMES, applyTheme } from "../features/themes/themeEngine";
import { getAppVersion, getMemoryInfo, type MemoryInfo } from "../shared/api/tauri";
import "../widgets/widgets.css";
import "../App.css";
import "../styles/pages.css";

const WIDGET_MAP: Record<string, () => any> = {
  "com.retroframe.clock.digital": () => <DigitalClock />,
  "com.retroframe.clock.flip": () => <FlipClock />,
  "com.retroframe.clock.analog": () => <AnalogClock />,
  "com.retroframe.clock.nixie": () => <NixieClock />,
  "com.retroframe.clock.crt": () => <CrtClock />,
  "com.retroframe.clock.world": () => <WorldClock />,
  "com.retroframe.clock.lunar": () => <LunarCalendar />,
  "com.retroframe.date": () => <DateDisplay />,
  "com.retroframe.time.countdown": () => <Countdown />,
  "com.retroframe.time.anniversary": () => <Anniversary />,
  "com.retroframe.time.pomodoro": () => <Pomodoro />,
  "com.retroframe.time.stopwatch": () => <Stopwatch />,
  "com.retroframe.album.image": () => <ImageAlbum />,
  "com.retroframe.album.gif": () => <GifPlayer />,
  "com.retroframe.media.video": () => <VideoPlayer />,
  "com.retroframe.music.spectrum": () => <MusicSpectrum />,
  "com.retroframe.pixel": () => <PixelArtWidget />,
  "com.retroframe.weather": () => <WeatherWidget />,
  "com.retroframe.stock": () => <StockWidget />,
  "com.retroframe.system.cpu": () => <SystemMonitor type="cpu" showChart color="var(--neon-green)" />,
  "com.retroframe.system.memory": () => <SystemMonitor type="memory" showChart color="var(--neon-cyan)" />,
  "com.retroframe.system.disk": () => <DiskSpace />,
  "com.retroframe.system.network": () => <NetworkSpeed />,
  "com.retroframe.system.uptime": () => <SystemUptime />,
  "com.retroframe.github": () => <GithubWidget />,
  "com.retroframe.http_monitor": () => <HttpMonitor />,
  "com.retroframe.subscription": () => <SubscriptionTracker />,
};

export function HomePage() {
  const [version, setVersion] = useState("0.1.0");
  const [memory, setMemory] = useState<MemoryInfo | null>(null);
  const scene = BUILTIN_SCENES[0];
  const [themeIdx, setThemeIdx] = useState(1);
  const [overlay, setOverlay] = useState<"none" | "settings" | "automation" | "widgets">("none");
  const [showScene, setShowScene] = useState(false);
  const [showWin, setShowWin] = useState(false);
  const [winState, setWinState] = useState({ top: false, frame: false, fs: false, cursor: false });

  useEffect(() => {
    applyTheme(BUILTIN_THEMES[1]);
    getAppVersion().then(setVersion).catch(() => {});
    const poll = setInterval(() => { getMemoryInfo().then(setMemory).catch(() => {}); }, 3000);
    getMemoryInfo().then(setMemory).catch(() => {});
    return () => clearInterval(poll);
  }, []);

  const handleTheme = (idx: number) => { setThemeIdx(idx); applyTheme(BUILTIN_THEMES[idx]); };


  const launchWidget = async (id: string, type: string) => {
    try { await createWidgetWindow(id, type); } catch (e) { console.error(e); }
  };

  const toggleWin = async (key: string) => {
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      const w = getCurrentWindow();
      if (key === "top") { const v = !winState.top; await w.setAlwaysOnTop(v); setWinState(s => ({ ...s, top: v })); }
      if (key === "frame") { const v = !winState.frame; await w.setDecorations(!v); setWinState(s => ({ ...s, frame: v })); }
      if (key === "fs") { const v = !winState.fs; await w.setFullscreen(v); setWinState(s => ({ ...s, fs: v })); }
      if (key === "cursor") { const v = !winState.cursor; await w.setIgnoreCursorEvents(v); setWinState(s => ({ ...s, cursor: v })); }
    } catch (e) { console.error(e); }
  };

  const maxCol = Math.max(...scene.widgets.map((w: any) => w.x + w.w), 4);
  const maxRow = Math.max(...scene.widgets.map((w: any) => w.y + w.h), 3);

  return (
    <div className="app">
      <header className="app-header">
        <h1>RetroFrame</h1>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <select className="header-select" value={BUILTIN_THEMES[themeIdx].id}
            onChange={(e) => { const i = BUILTIN_THEMES.findIndex((t: any) => t.id === e.target.value); if (i >= 0) handleTheme(i); }}>
            {BUILTIN_THEMES.map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <button className="header-btn" onClick={() => setShowWin(!showWin)}>🖥 窗口</button>
          <button className="header-btn" onClick={() => setShowScene(!showScene)}>🎭 场景模板</button>
          <button className="header-btn" onClick={() => setOverlay("widgets")}>🧩 组件</button>
          <button className="header-btn" onClick={() => setOverlay("settings")}>⚙ 设置</button>
          <button className="header-btn" onClick={() => setOverlay("automation")}>⚡ 规则</button>
          <span className="app-version">v{version}</span>
        </div>
      </header>

      <main className="app-main">
        {showScene && (
          <div className="overlay-page">
            <SceneTemplate onBack={() => setShowScene(false)} />
          </div>
        )}
        {showWin && (
          <div className="window-panel">
            <div className="window-panel-title">窗口模式</div>
            <div className="window-panel-row">
              <button className={`window-toggle ${winState.top ? "active" : ""}`} onClick={() => toggleWin("top")}>📌 总在最前</button>
              <button className={`window-toggle ${winState.frame ? "active" : ""}`} onClick={() => toggleWin("frame")}>⬜ 无边框</button>
              <button className={`window-toggle ${winState.fs ? "active" : ""}`} onClick={() => toggleWin("fs")}>📺 全屏</button>
              <button className={`window-toggle ${winState.cursor ? "active" : ""}`} onClick={() => toggleWin("cursor")}>🖱 忽略鼠标</button>
            </div>
          </div>
        )}

        <div className="scene-grid" style={{ gridTemplateColumns: `repeat(${maxCol}, 1fr)`, gridTemplateRows: `repeat(${maxRow}, 1fr)` }}>
          {scene.widgets.map((slot: any) => (
            <div key={slot.id} className="scene-widget" style={{ gridColumn: `${slot.x + 1} / span ${slot.w}`, gridRow: `${slot.y + 1} / span ${slot.h}` }}>
              {WIDGET_MAP[slot.widgetId] ? WIDGET_MAP[slot.widgetId]() : <div className="widget-unknown">{slot.widgetId}</div>}
            </div>
          ))}
        </div>

        <div className="status-bar">
          <span className="status-dot" /> {scene.name}
          <span className="status-sep">│</span> THEME {BUILTIN_THEMES[themeIdx].name}
          <span className="status-sep">│</span> MEMORY {memory?.used_display || "—"} / {memory?.total_display || "—"}
          <span className="status-sep">│</span> WIDGETS {scene.widgets.length}
          <span className="status-sep">│</span><span className="status-brand">RETROFRAME v{version}</span>
        </div>
      </main>

      {overlay === "widgets" && <div className="overlay-page"><WidgetCenter onSelect={(w) => { launchWidget(w.id, w.type); setOverlay("none"); }} onClose={() => setOverlay("none")} /></div>}
      {overlay === "settings" && <div className="overlay-page"><SettingsPage onBack={() => setOverlay("none")} themeIdx={themeIdx} onThemeChange={handleTheme} /></div>}
      {overlay === "automation" && <div className="overlay-page"><AutomationPage onBack={() => setOverlay("none")} /></div>}
      <NotificationToast />
    </div>
  );
}
