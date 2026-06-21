/**
 * Home page (PRD Section 9.1).
 * Main content persists when navigating to settings/diagnostics (overlay pages).
 */

import { useState, useEffect } from "react";
import {
  DigitalClock, FlipClock, DateDisplay,
  SystemMonitor, WeatherWidget, GithubWidget,
  Countdown, ImageAlbum, NetworkSpeed, DiskSpace,
  SubscriptionTracker, HttpMonitor,
  NixieClock, CrtClock, LunarCalendar, MusicSpectrum, PixelArtWidget, Anniversary, Pomodoro, StockWidget
} from "../widgets";
import { applyTheme, BUILTIN_THEMES } from "../features/themes/themeEngine";
import { createWidgetWindow, closeWindow } from "../shared/windowManager";
import { WidgetCenter } from "./WidgetCenter";
import { getAppVersion, getMemoryInfo, listScenes, type MemoryInfo, type Scene } from "../shared/api/tauri";
import { FaceSelector } from "./FaceSelector";
import { SettingsPage } from "./SettingsPage";
import { AutomationPage } from "./AutomationPage";
import { DiagnosticsPage } from "./DiagnosticsPage";
import { invoke } from "@tauri-apps/api/core";
import { NotificationToast } from "../shared/notifications.tsx";
import { save, open } from "@tauri-apps/plugin-dialog";
import "../widgets/widgets.css";
import "../App.css";
import "../styles/pages.css";

export function HomePage() {
  const [version, setVersion] = useState("");
  const [memory, setMemory] = useState<MemoryInfo | null>(null);
  const [scenes, setScenes] = useState<Scene[]>([]);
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
    listScenes().then(setScenes);
    applyTheme(BUILTIN_THEMES[themeIdx]);
    const timer = setInterval(() => getMemoryInfo().then(setMemory), 1000);
    return () => clearInterval(timer);
  }, []);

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

  const handleExportScene = async (sceneId: string) => {
    try {
      const data = await invoke("export_scene", { sceneId });
      const json = JSON.stringify(data, null, 2);
      const filePath = await save({ title: "导出场景", defaultPath: "scene.json", filters: [{ name: "JSON", extensions: ["json"] }] });
      if (filePath) await invoke("write_file_content", { path: filePath, content: json });
    } catch (err) { console.error("Export failed:", err); }
  };

  const handleImportScene = async () => {
    try {
      const filePath = await open({ title: "导入场景", filters: [{ name: "JSON", extensions: ["json"] }], multiple: false });
      if (!filePath) return;
      const content = await invoke<string>("read_file_content", { path: filePath as string });
      const data = JSON.parse(content);
      await invoke("import_scene", { data });
      listScenes().then(setScenes);
    } catch (err) { console.error("Import failed:", err); }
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

  const widgetLauncher = [
    { id: "digital-clock", type: "com.retroframe.clock.digital", icon: "⏰", label: "数字时钟" },
    { id: "flip-clock", type: "com.retroframe.clock.flip", icon: "🔄", label: "翻页时钟" },
    { id: "weather", type: "com.retroframe.weather", icon: "🌤", label: "天气" },
    { id: "memory", type: "com.retroframe.system.memory", icon: "💾", label: "内存" },
    { id: "cpu", type: "com.retroframe.system.cpu", icon: "⚡", label: "CPU" },
    { id: "github", type: "com.retroframe.github", icon: "🐙", label: "GitHub" },
    { id: "countdown", type: "com.retroframe.time.countdown", icon: "⏱", label: "倒计时" },
    { id: "album", type: "com.retroframe.album.image", icon: "📷", label: "相册" },
    { id: "network", type: "com.retroframe.system.network", icon: "📡", label: "网络" },
  ];

  return (
    <div className="app">
      <header className="app-header">
        <h1>RetroFrame</h1>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <select
            className="header-select"
            value={BUILTIN_THEMES[themeIdx].id}
            onChange={(e) => {
              const idx = BUILTIN_THEMES.findIndex(t => t.id === e.target.value);
              if (idx >= 0) { setThemeIdx(idx); applyTheme(BUILTIN_THEMES[idx]); }
            }}
          >
            {BUILTIN_THEMES.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <button className="header-btn" onClick={() => setShowWindowPanel(!showWindowPanel)}>🖥 窗口</button>
          <button className="header-btn" onClick={() => setOverlay("faces")}>🎭 场景模板</button>
          <button className="header-btn" onClick={() => setOverlay("settings")}>⚙ 设置</button>
          <button className="header-btn" onClick={() => setOverlay("widgets")}>🧩 组件</button>
          <button className="header-btn" onClick={() => setOverlay("automation")}>⚡ 规则</button>
          <button className="header-btn" onClick={() => setOverlay("diagnostics")}>🔍 诊断</button>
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

        <div className="launcher-bar">
          {widgetLauncher.map(w => (
            <button key={w.id} className={`launcher-btn ${launchedWidgets.has(`widget-${w.id}`) ? "active" : ""}`}
              onClick={() => toggleWidget(w.id, w.type)}>
              <span className="launcher-icon">{w.icon}</span>
              <span className="launcher-label">{w.label}</span>
            </button>
          ))}
        </div>

        <div className="scene-bar">
          <span className="scene-label">场景</span>
          {scenes.map(s => <button key={s.id} className="scene-btn" onClick={() => invoke("load_scene", { sceneId: s.id })}>{s.name}</button>)}
          <button className="scene-btn scene-import" onClick={handleImportScene}>📥 导入</button>
          {scenes.length > 0 && <button className="scene-btn scene-export" onClick={() => handleExportScene(scenes[0].id)}>📤 导出</button>}
        </div>

        <div className="widget-grid">
          <div className="widget-card"><DigitalClock /></div>
          <div className="widget-card"><FlipClock /></div>
          <div className="widget-card"><DateDisplay /></div>
          <div className="widget-card"><WeatherWidget /></div>
          <div className="widget-card"><SystemMonitor type="memory" showChart color="var(--neon-cyan)" /></div>
          <div className="widget-card"><SystemMonitor type="cpu" showChart color="var(--neon-green)" /></div>
          <div className="widget-card"><GithubWidget owner="lucius-24" repo="RetroFrame" /></div>
          <div className="widget-card"><Countdown label="" /></div>
          <div className="widget-card"><NetworkSpeed /></div>
          <div className="widget-card"><DiskSpace /></div>
          <div className="widget-card"><SubscriptionTracker /></div>
          <div className="widget-card"><HttpMonitor /></div>
          <div className="widget-card"><ImageAlbum /></div>
          <div className="widget-card"><StockWidget /></div>
          <div className="widget-card"><PixelArtWidget /></div>
          <div className="widget-card"><Anniversary /></div>
          <div className="widget-card"><CrtClock /></div>
          <div className="widget-card"><NixieClock /></div>
          <div className="widget-card"><LunarCalendar /></div>
          <div className="widget-card"><MusicSpectrum /></div>
          <div className="widget-card"><Pomodoro /></div>
        </div>

        <div className="status-bar">
          <span className="status-dot" /> MEMORY {memory?.used_display || "—"} / {memory?.total_display || "—"}
          <span className="status-sep">│</span> THEME {BUILTIN_THEMES[themeIdx].name.toUpperCase()}
          <span className="status-sep">│</span> WIDGETS {launchedWidgets.size}
          <span className="status-sep">│</span> SCENES {scenes.length}
          <span className="status-sep">│</span>
          <span className="status-brand">RETROFRAME v{version}</span>
        </div>
      </main>

      {overlay === "faces" && (
        <div className="overlay-page">
          <FaceSelector onBack={() => setOverlay("none")} onThemeChange={setThemeIdx} />
        </div>
      )}
      {overlay === "settings" && (
        <div className="overlay-page">
          <SettingsPage onBack={() => setOverlay("none")} themeIdx={themeIdx} onThemeChange={setThemeIdx} />
        </div>
      )}
      {overlay === "widgets" && (
        <div className="overlay-page">
          <WidgetCenter onSelect={(w) => {
            toggleWidget(w.id, w.type);
            setOverlay("none");
          }} onClose={() => setOverlay("none")} />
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
