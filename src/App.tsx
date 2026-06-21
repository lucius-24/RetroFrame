import { useState, useEffect } from "react";
import {
  DigitalClock, FlipClock, DateDisplay,
  SystemMonitor, WeatherWidget, RssWidget, GithubWidget
} from "./widgets";
import { applyTheme, BUILTIN_THEMES } from "./features/themes/themeEngine";
import { createWidgetWindow, closeWindow } from "./shared/windowManager";
import { getAppVersion, getMemoryInfo, getCpuCores, type MemoryInfo } from "./shared/api/tauri";
import "./widgets/widgets.css";
import "./App.css";

function App() {
  const [version, setVersion] = useState("");
  const [memory, setMemory] = useState<MemoryInfo | null>(null);
  const [cores, setCores] = useState(0);
  const [themeIdx, setThemeIdx] = useState(1);
  const [launchedWidgets, setLaunchedWidgets] = useState<Set<string>>(new Set());

  useEffect(() => {
    getAppVersion().then(setVersion);
    getCpuCores().then(setCores);
    applyTheme(BUILTIN_THEMES[themeIdx]);
    const update = () => getMemoryInfo().then(setMemory);
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, []);

  const cycleTheme = () => {
    const next = (themeIdx + 1) % BUILTIN_THEMES.length;
    setThemeIdx(next);
    applyTheme(BUILTIN_THEMES[next]);
  };

  const launchWidget = async (widgetId: string, widgetType: string) => {
    const winId = `widget-${widgetId}`;
    if (launchedWidgets.has(winId)) {
      await closeWindow(winId);
      setLaunchedWidgets((prev) => {
        const next = new Set(prev);
        next.delete(winId);
        return next;
      });
    } else {
      try {
        const win = await createWidgetWindow(widgetId, widgetType);
        if (win) {
          setLaunchedWidgets((prev) => new Set(prev).add(winId));
        } else {
          console.error("createWidgetWindow returned null");
        }
      } catch (err) {
        console.error("Failed to launch widget:", err);
      }
    }
  };

  const widgetCards = [
    { id: "digital-clock", type: "com.retroframe.clock.digital", label: "⏰ 数字时钟" },
    { id: "flip-clock", type: "com.retroframe.clock.flip", label: "🔄 翻页时钟" },
    { id: "weather", type: "com.retroframe.weather", label: "🌤 天气" },
    { id: "memory", type: "com.retroframe.system.memory", label: "💾 内存" },
    { id: "cpu", type: "com.retroframe.system.cpu", label: "⚡ CPU" },
    { id: "github", type: "com.retroframe.github", label: "🐙 GitHub" },
  ];

  return (
    <div className="app">
      <header className="app-header">
        <h1>RetroFrame</h1>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <button
            onClick={cycleTheme}
            style={{
              background: "transparent",
              border: "1px solid var(--border)",
              color: "var(--text-secondary)",
              padding: "4px 10px",
              borderRadius: 4,
              cursor: "pointer",
              fontSize: "0.65rem",
              fontFamily: "'Orbitron', sans-serif",
              letterSpacing: 1,
            }}
          >
            {BUILTIN_THEMES[themeIdx].name}
          </button>
          <span className="app-version">v{version}</span>
        </div>
      </header>

      <main className="app-main">
        {/* Widget Launcher Bar */}
        <div style={{
          display: "flex",
          gap: 8,
          marginBottom: 16,
          flexWrap: "wrap",
        }}>
          {widgetCards.map((w) => (
            <button
              key={w.id}
              onClick={() => launchWidget(w.id, w.type)}
              style={{
                background: launchedWidgets.has(`widget-${w.id}`)
                  ? "rgba(0,255,170,0.15)"
                  : "var(--bg-card)",
                border: `1px solid ${launchedWidgets.has(`widget-${w.id}`) ? "var(--neon-green)" : "var(--border)"}`,
                color: launchedWidgets.has(`widget-${w.id}`) ? "var(--neon-green)" : "var(--text-secondary)",
                padding: "6px 14px",
                borderRadius: 6,
                cursor: "pointer",
                fontSize: "0.7rem",
                fontFamily: "'JetBrains Mono', monospace",
                transition: "all 0.2s",
              }}
            >
              {w.label}
            </button>
          ))}
        </div>

        <div className="widget-grid">
          <div className="widget-card">
            <DigitalClock />
          </div>
          <div className="widget-card">
            <FlipClock />
          </div>
          <div className="widget-card">
            <DateDisplay />
          </div>

          <div className="widget-card">
            <WeatherWidget />
          </div>
          <div className="widget-card">
            <SystemMonitor type="memory" showChart={true} color="var(--neon-cyan)" />
          </div>
          <div className="widget-card">
            <SystemMonitor type="cpu" showChart={true} color="var(--neon-green)" />
          </div>

          <div className="widget-card">
            <div style={{ textAlign: "center" }}>
              <div style={{
                fontFamily: "'Orbitron', sans-serif",
                fontSize: "0.6rem",
                color: "var(--text-dim)",
                letterSpacing: "2px",
                marginBottom: "10px",
                textTransform: "uppercase"
              }}>
                System Info
              </div>
              <div style={{
                fontFamily: "'JetBrains Mono', monospace",
                fontSize: "0.8rem",
                color: "var(--neon-purple)",
                textShadow: "0 0 6px rgba(170,102,255,0.4)",
                lineHeight: 2
              }}>
                <div>{cores} Cores</div>
                <div>{memory?.total_display || "—"}</div>
                <div style={{ color: "var(--text-dim)", fontSize: "0.6rem" }}>Windows x64</div>
              </div>
            </div>
          </div>
          <div className="widget-card">
            <GithubWidget owner="nicedoc" repo="nicedoc" />
          </div>
          <div className="widget-card">
            <RssWidget url="https://feeds.bbci.co.uk/news/technology/rss.xml" maxItems={6} />
          </div>
        </div>

        <div className="status-bar">
          <span style={{ color: "var(--neon-green)", opacity: 0.6 }}>◆</span>
          {" "}MEMORY {memory?.used_display || "—"} / {memory?.total_display || "—"}
          {" "}<span style={{ color: "var(--neon-cyan)", opacity: 0.4 }}>│</span>{" "}
          CPU {cores} CORES
          {" "}<span style={{ color: "var(--neon-cyan)", opacity: 0.4 }}>│</span>{" "}
          THEME {BUILTIN_THEMES[themeIdx].name.toUpperCase()}
          {" "}<span style={{ color: "var(--neon-cyan)", opacity: 0.4 }}>│</span>{" "}
          WIDGETS {launchedWidgets.size} OPEN
          {" "}<span style={{ color: "var(--neon-cyan)", opacity: 0.4 }}>│</span>{" "}
          <span style={{ color: "var(--neon-green)", opacity: 0.6 }}>RETROFRAME v{version}</span>
        </div>
      </main>
    </div>
  );
}

export default App;
