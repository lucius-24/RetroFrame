/**
 * Home page — scene-driven layout with theme switcher.
 */

import { useState, useEffect } from "react";
import {
  DigitalClock, FlipClock, AnalogClock, DateDisplay, NixieClock, CrtClock,
  WorldClock, LunarCalendar, Countdown, Anniversary, Pomodoro, Stopwatch,
  ImageAlbum, GifPlayer, VideoPlayer, MusicSpectrum, PixelArtWidget,
  SystemMonitor, WeatherWidget, GithubWidget, NetworkSpeed, DiskSpace,
  SystemUptime, SubscriptionTracker, HttpMonitor, StockWidget
} from "../widgets";
import { createWidgetWindow, closeWindow } from "../shared/windowManager";
import { WidgetCenter } from "./WidgetCenter";
import { SceneTemplate } from "./SceneTemplate";
import { SettingsPage } from "./SettingsPage";
import { AutomationPage } from "./AutomationPage";
import { DiagnosticsPage } from "./DiagnosticsPage";
import { NotificationToast } from "../shared/notifications";
import { getCurrentScene, initScene, onSceneChange, type SceneConfig } from "../features/scene/sceneStore";
import { BUILTIN_THEMES, applyTheme } from "../features/themes/themeEngine";
import { getAppVersion, getMemoryInfo, type MemoryInfo } from "../shared/api/tauri";
import "../widgets/widgets.css";
import "../App.css";
import "../styles/pages.css";

function resolveWidget(widgetId: string) {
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
    "com.retroframe.album.image": <ImageAlbum />,
    "com.retroframe.album.gif": <GifPlayer />,
    "com.retroframe.media.video": <VideoPlayer />,
    "com.retroframe.media.spectrum": <MusicSpectrum />,
    "com.retroframe.pixel": <PixelArtWidget />,
    "com.retroframe.weather": <WeatherWidget />,
    "com.retroframe.stock": <StockWidget />,
    "com.retroframe.system.cpu": <SystemMonitor type="cpu" showChart color="var(--neon-green)" />,
    "com.retroframe.system.memory": <SystemMonitor type="memory" showChart color="var(--neon-cyan)" />,
    "com.retroframe.system.disk": <DiskSpace />,
    "com.retroframe.system.network": <NetworkSpeed />,
    "com.retroframe.system.uptime": <SystemUptime />,
    "com.retroframe.github": <GithubWidget />,
    "com.retroframe.http_monitor": <HttpMonitor />,
    "com.retroframe.subscription": <SubscriptionTracker />,
  };
  return map[widgetId] || <div className="widget-unknown">{widgetId}</div>;
}

export function HomePage() {
  const [version, setVersion] = useState("");
  const [memory, setMemory] = useState<MemoryInfo | null>(null);
  const [scene, setScene] = useState<SceneConfig>(getCurrentScene());
  const [themeIdx, setThemeIdx] = useState(1);
  const [launchedWidgets, setLaunchedWidgets] = useState<Set<string>>(new Set());
  const [overlay, setOverlay] = useState<"none" | "settings" | "diagnostics" | "faces" | "automation" | "widgets">("none");
  const [showWindowPanel, setShowWindowPanel] = useState(false);
  const [alwaysOnTop, setAlwaysOnTop] = useState(false);
  const [frameless, setFrameless] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [ignoreCursor, setIgnoreCursor] = useState(false);

  useEffect(() => {
    getAppVersion().then(setVersion);
    getMemoryInfo().then(setMemory);
    initScene().then(() => setScene(getCurrentScene())).catch(e => console.error("Scene init failed:", e));
    applyTheme(BUILTIN_THEMES[themeIdx]);
    const timer = setInterval(() => getMemoryInfo().then(setMemory), 1000);
    const unsub = onSceneChange((s) => setScene(s));
    return () => { clearInterval(timer); unsub(); };
  }, []);

  const handleThemeChange = (idx: number) => {
    setThemeIdx(idx);
    applyTheme(BUILTIN_THEMES[idx]);
  };

  const toggleWidget = async (id: string, type: string) => {
    const winId = `widget-${id}`;
    if (launchedWidgets.has(winId)) {
      await closeWindow(winId);
      setLaunchedWidgets(prev => { const n = new Set(prev); n.delete(winId); return n; });
    } else {
      try {
        const win = await createWidgetWindow(id, type);
        if (win) setLaunchedWidgets(prev => new Set(prev).add(winId));
      } catch (e) { console.error("Launch failed:", e); }
    }
  };

  const applyWindowState = async (key: string, value: boolean) => {
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      const win = getCurrentWindow();
      switch (key) {
        case "alwaysOnTop": await win.setAlwaysOnTop(value); setAlwaysOnTop(value); break;
        case "fullscreen": await win.setFullscreen(value); setFullscreen(value); break;
        case "decorations": await win.setDecorations(!value); setFrameless(value); break;
        case "ignoreCursor": await win.setIgnoreCursorEvents(value); setIgnoreCursor(value); break;
      }
    } catch (err) { console.error("Window control failed:", err); }
  };

  const maxCol = Math.max(...scene.widgets.map((w: any) => w.x + w.w), 4);
  const maxRow = Math.max(...scene.widgets.map((w: any) => w.y + w.h), 3);

  return (
    <div className="app">
      <header className="app-header">
        <h1>RetroFrame</h1>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {/* Theme selector */}
          <select className="header-select" value={BUILTIN_THEMES[themeIdx].id}
            onChange={(e) => {
              const idx = BUILTIN_THEMES.findIndex((t: any) => t.id === e.target.value);
              if (idx >= 0) handleThemeChange(idx);
            }}>
            {BUILTIN_THEMES.map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <button className="header-btn" onClick={() => setShowWindowPanel(!showWindowPanel)}>🖥 窗口</button>
          <button className="header-btn" onClick={() => setOverlay("faces")}>🎭 场景模板</button>
          <button className="header-btn" onClick={() => setOverlay("widgets")}>🧩 组件</button>
          <button className="header-btn" onClick={() => setOverlay("settings")}>⚙ 设置</button>
          <button className="header-btn" onClick={() => setOverlay("automation")}>⚡ 规则</button>
          <span className="app-version">v{version}</span>
        </div>
      </header>

      <main className="app-main">
        {showWindowPanel && (
          <div className="window-panel">
            <div className="window-panel-title">窗口模式</div>
            <div className="window-panel-row">
              <WindowToggle label="总在最前" icon="📌" value={alwaysOnTop} onChange={v => applyWindowState("alwaysOnTop", v)} />
              <WindowToggle label="无边框" icon="⬜" value={frameless} onChange={v => applyWindowState("decorations", v)} />
              <WindowToggle label="全屏" icon="📺" value={fullscreen} onChange={v => applyWindowState("fullscreen", v)} />
              <WindowToggle label="忽略鼠标" icon="🖱" value={ignoreCursor} onChange={v => applyWindowState("ignoreCursor", v)} />
            </div>
          </div>
        )}

        <div className="scene-grid" style={{
          gridTemplateColumns: `repeat(${maxCol}, 1fr)`,
          gridTemplateRows: `repeat(${maxRow}, 1fr)`,
        }}>
          {scene.widgets.map((slot: any) => (
            <div key={slot.id} className="scene-widget" style={{
              gridColumn: `${slot.x + 1} / span ${slot.w}`,
              gridRow: `${slot.y + 1} / span ${slot.h}`,
            }}>
              {resolveWidget(slot.widgetId)}
            </div>
          ))}
        </div>

        <div className="status-bar">
          <span className="status-dot" /> {scene.name}
          <span className="status-sep">│</span> THEME {BUILTIN_THEMES[themeIdx].name.toUpperCase()}
          <span className="status-sep">│</span> MEMORY {memory?.used_display || "—"} / {memory?.total_display || "—"}
          <span className="status-sep">│</span> WIDGETS {scene.widgets.length}
          <span className="status-sep">│</span>
          <span className="status-brand">RETROFRAME v{version}</span>
        </div>
      </main>

      {overlay === "faces" && (
        <div className="overlay-page">
          <SceneTemplate onBack={() => setOverlay("none")} />
        </div>
      )}
      {overlay === "widgets" && (
        <div className="overlay-page">
          <WidgetCenter onSelect={(w) => { toggleWidget(w.id, w.type); setOverlay("none"); }} onClose={() => setOverlay("none")} />
        </div>
      )}
      {overlay === "settings" && (
        <div className="overlay-page">
          <SettingsPage onBack={() => setOverlay("none")} themeIdx={themeIdx} onThemeChange={handleThemeChange} />
        </div>
      )}
      {overlay === "automation" && (
        <div className="overlay-page">
          <AutomationPage onBack={() => setOverlay("none")} />
        </div>
      )}
      {overlay === "diagnostics" && (
        <div className="overlay-page">
          <DiagnosticsPage onBack={() => setOverlay("none")} />
        </div>
      )}

      <NotificationToast />
    </div>
  );
}

function WindowToggle({ label, icon, value, onChange }: {
  label: string; icon: string; value: boolean; onChange: (v: boolean) => void;
}) {
  return (
    <button className={`window-toggle ${value ? "active" : ""}`} onClick={() => onChange(!value)}>
      <span className="wt-icon">{icon}</span>
      <span className="wt-label">{label}</span>
    </button>
  );
}
