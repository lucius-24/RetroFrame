/**
 * Home page — scene-driven layout with theme switcher.
 * No async init, no database loading — uses built-in defaults immediately.
 */

import { lazy, memo, Suspense, useCallback, useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { WidgetRenderer } from "../widgets";
import { createWidgetWindow } from "../shared/windowManager";
import { WidgetCenter } from "./WidgetCenter";
import { SceneTemplate } from "./SceneTemplate";
import { SettingsPage } from "./SettingsPage";
import { AutomationPage } from "./AutomationPage";
import { DiagnosticsPage } from "./DiagnosticsPage";
import { DataSourcePage } from "./DataSourcePage";
import { NotificationToast } from "../shared/notifications";
import { WidgetErrorBoundary } from "../features/scene/WidgetErrorBoundary";
import { notify } from "../shared/notifications";
import { getErrorMessage } from "../shared/errors";
import {
  getCurrentScene,
  setCurrentScene,
  onSceneChange,
  initScene,
  type SceneConfig,
} from "../features/scene/sceneStore";
import { BUILTIN_THEMES, applyTheme } from "../features/themes/themeEngine";
import { getAppVersion, getMemoryInfo, type MemoryInfo } from "../shared/api/tauri";
import { useScheduler } from "../shared/useScheduler";
import retroFrameLogo from "../assets/retroframe-logo.png";

const SceneEditor = lazy(() =>
  import("../features/editor/SceneEditor").then((module) => ({ default: module.SceneEditor })),
);

/**
 * 单个 widget 渲染槽位，用 React.memo 包裹。
 * 当 HomePage 因 memory/theme/overlay 等状态变化而重渲染时，
 * 只要 widgetId 不变，WidgetSlot 就不会重新渲染内部 widget。
 * 这避免了 3s 一次的 memory 轮询触发所有 widget 重渲染。
 */
const WidgetSlot = memo(function WidgetSlot({ widgetId }: { widgetId: string }) {
  return <WidgetRenderer widgetId={widgetId} />;
});

/**
 * 状态栏子组件：独立持有 memory 轮询 state。
 * 每 3s setMemory 只触发 StatusBar 重渲染，不会波及 HomePage 主体和 widget grid。
 * 这是解决 HomePage 频繁无响应的关键 — 之前 memory 更新会让所有 widget 重渲染。
 */
function StatusBar({
  sceneName,
  themeName,
  widgetCount,
  version,
}: {
  sceneName: string;
  themeName: string;
  widgetCount: number;
  version: string;
}) {
  const [memory, setMemory] = useState<MemoryInfo | null>(null);
  useScheduler(
    () =>
      getMemoryInfo()
        .then(setMemory)
        .catch(() => {}),
    3000,
    { immediate: true },
  );
  return (
    <div className="status-bar">
      <span className="status-dot" /> {sceneName}
      <span className="status-sep">│</span> THEME {themeName}
      <span className="status-sep">│</span> MEMORY {memory?.used_display || "—"} /{" "}
      {memory?.total_display || "—"}
      <span className="status-sep">│</span> WIDGETS {widgetCount}
      <span className="status-sep">│</span>
      <span className="status-brand">RETROFRAME v{version}</span>
    </div>
  );
}

export function HomePage() {
  const [version, setVersion] = useState("0.1.0");
  const [scene, setScene] = useState<SceneConfig>(getCurrentScene());
  const [themeIdx, setThemeIdx] = useState(0);
  const [overlay, setOverlay] = useState<
    "none" | "settings" | "automation" | "widgets" | "editor" | "diagnostics" | "datasources"
  >("none");
  const [editingScene, setEditingScene] = useState<SceneConfig | null>(null);
  const [showScene, setShowScene] = useState(false);
  const [showWin, setShowWin] = useState(false);
  const [winState, setWinState] = useState({ top: false, frame: false, fs: false, cursor: false });

  // Init scene store (loads saved/custom scenes), then sync theme from current scene
  // memory 轮询已下沉到 StatusBar 子组件，避免每 3s 触发整个 HomePage + 所有 widget 重渲染
  useEffect(() => {
    initScene()
      .then(() => {
        const s = getCurrentScene();
        setScene(s);
        const idx = BUILTIN_THEMES.findIndex((t) => t.id === s.theme);
        if (idx >= 0) {
          setThemeIdx(idx);
          applyTheme(BUILTIN_THEMES[idx]);
        }
      })
      .catch(() => {});
    getAppVersion()
      .then(setVersion)
      .catch(() => {});
  }, []);

  // Subscribe to scene changes from SceneTemplate page
  useEffect(() => {
    const unsub = onSceneChange((next: SceneConfig) => {
      setScene(next);
      const idx = BUILTIN_THEMES.findIndex((t) => t.id === next.theme);
      if (idx >= 0) {
        setThemeIdx(idx);
        applyTheme(BUILTIN_THEMES[idx]);
      }
    });
    return unsub;
  }, []);

  // 监听自动化规则触发的事件
  useEffect(() => {
    const unsubs: Array<() => void> = [];
    let disposed = false;
    const register = (pending: Promise<() => void>) => {
      pending
        .then((unlisten) => {
          if (disposed) unlisten();
          else unsubs.push(unlisten);
        })
        .catch(() => {});
    };
    register(
      listen<string>("automation-switch-scene", (e) => {
        const sceneId = e.payload;
        setCurrentScene(sceneId);
        setScene(getCurrentScene());
      }),
    );
    register(
      listen<string>("automation-notify", (e) => {
        notify("info", "自动化规则已触发", e.payload, true);
      }),
    );
    // 崩溃恢复：检测到上次非正常退出时提示用户（PRD 9.16）
    register(
      listen("crash-detected", () => {
        notify(
          "warning",
          "检测到异常退出",
          "上次未正常关闭，小组件窗口位置已尝试恢复。如发现异常请检查诊断页面。",
          false,
        );
      }),
    );
    // 鼠标控制恢复：托盘菜单/全局快捷键触发后，同步前端状态
    register(
      listen("cursor-control-restored", () => {
        setWinState((s) => ({ ...s, cursor: false }));
        notify("success", "鼠标控制已恢复", "可通过托盘菜单或 Ctrl+Shift+M 再次切换", true);
      }),
    );
    return () => {
      disposed = true;
      unsubs.forEach((unlisten) => unlisten());
    };
  }, []);

  const handleTheme = useCallback((idx: number) => {
    setThemeIdx(idx);
    applyTheme(BUILTIN_THEMES[idx]);
  }, []);

  const closeOverlay = useCallback(() => setOverlay("none"), []);

  const launchWidget = async (id: string, type: string) => {
    try {
      await createWidgetWindow(id, type);
    } catch (e) {
      console.error(e);
      notify("error", "组件窗口打开失败", getErrorMessage(e), false);
    }
  };

  const toggleWin = async (key: string) => {
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      const w = getCurrentWindow();
      if (key === "top") {
        const v = !winState.top;
        await w.setAlwaysOnTop(v);
        setWinState((s) => ({ ...s, top: v }));
      }
      if (key === "frame") {
        const v = !winState.frame;
        await w.setDecorations(!v);
        setWinState((s) => ({ ...s, frame: v }));
      }
      if (key === "fs") {
        const v = !winState.fs;
        await w.setFullscreen(v);
        setWinState((s) => ({ ...s, fs: v }));
      }
      if (key === "cursor") {
        const v = !winState.cursor;
        await w.setIgnoreCursorEvents(v);
        setWinState((s) => ({ ...s, cursor: v }));
      }
    } catch (e) {
      console.error(e);
      notify("error", "窗口设置失败", getErrorMessage(e), false);
    }
  };

  const maxCol = Math.max(...scene.widgets.map((w) => w.x + w.w), 4);
  const maxRow = Math.max(...scene.widgets.map((w) => w.y + w.h), 3);

  return (
    <div className="app">
      <header className="app-header">
        <h1 className="app-brand">
          <img className="app-brand-logo" src={retroFrameLogo} alt="" aria-hidden="true" />
          <span>RetroFrame</span>
        </h1>
        <nav className="header-actions" aria-label="应用工具栏">
          <select
            className="header-select"
            aria-label="界面主题"
            value={BUILTIN_THEMES[themeIdx].id}
            onChange={(e) => {
              const i = BUILTIN_THEMES.findIndex((t) => t.id === e.target.value);
              if (i >= 0) handleTheme(i);
            }}
          >
            {BUILTIN_THEMES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <button
            className="header-btn"
            aria-pressed={showWin}
            onClick={() => setShowWin(!showWin)}
          >
            🖥 窗口
          </button>
          <button
            className="header-btn"
            aria-pressed={showScene}
            onClick={() => setShowScene(!showScene)}
          >
            🎭 场景模板
          </button>
          <button className="header-btn" onClick={() => setOverlay("widgets")}>
            🧩 组件
          </button>
          <button className="header-btn" onClick={() => setOverlay("settings")}>
            ⚙ 设置
          </button>
          <button className="header-btn" onClick={() => setOverlay("automation")}>
            ⚡ 规则
          </button>
          <button className="header-btn" onClick={() => setOverlay("diagnostics")}>
            🩺 诊断
          </button>
          <span className="app-version">v{version}</span>
        </nav>
      </header>

      <main className="app-main">
        {showScene && (
          <div className="overlay-page">
            <SceneTemplate
              onBack={() => setShowScene(false)}
              onEditScene={(target) => {
                setEditingScene(target);
                setShowScene(false);
                setOverlay("editor");
              }}
            />
          </div>
        )}
        {showWin && (
          <div className="window-panel">
            <div className="window-panel-title">窗口模式</div>
            <div className="window-panel-row">
              <button
                className={`window-toggle ${winState.top ? "active" : ""}`}
                onClick={() => toggleWin("top")}
              >
                📌 总在最前
              </button>
              <button
                className={`window-toggle ${winState.frame ? "active" : ""}`}
                onClick={() => toggleWin("frame")}
              >
                ⬜ 无边框
              </button>
              <button
                className={`window-toggle ${winState.fs ? "active" : ""}`}
                onClick={() => toggleWin("fs")}
              >
                📺 全屏
              </button>
              <button
                className={`window-toggle ${winState.cursor ? "active" : ""}`}
                onClick={() => toggleWin("cursor")}
                title="开启后窗口忽略鼠标点击（鼠标穿透）。恢复方法：托盘菜单 → 恢复鼠标控制，或按 Ctrl+Shift+M"
              >
                🖱 忽略鼠标
              </button>
              {winState.cursor && (
                <div
                  style={{
                    fontSize: "0.6rem",
                    color: "var(--neon-yellow)",
                    marginTop: 6,
                    padding: "0 8px",
                  }}
                >
                  已开启鼠标穿透 · 按 Ctrl+Shift+M 恢复
                </div>
              )}
            </div>
          </div>
        )}

        <div
          className="scene-grid"
          style={{
            gridTemplateColumns: `repeat(${maxCol}, 1fr)`,
            gridTemplateRows: `repeat(${maxRow}, 1fr)`,
          }}
        >
          {scene.widgets.map((slot) => (
            <div
              key={slot.id}
              className="scene-widget"
              style={{
                gridColumn: `${slot.x + 1} / span ${slot.w}`,
                gridRow: `${slot.y + 1} / span ${slot.h}`,
              }}
            >
              <WidgetSlot widgetId={slot.widgetId} />
            </div>
          ))}
        </div>

        <StatusBar
          sceneName={scene.name}
          themeName={BUILTIN_THEMES[themeIdx].name}
          widgetCount={scene.widgets.length}
          version={version}
        />
      </main>

      {overlay === "widgets" && (
        <div className="overlay-page">
          <WidgetCenter
            onSelect={(w) => {
              launchWidget(w.id, w.type);
            }}
            onClose={closeOverlay}
          />
        </div>
      )}
      {overlay === "settings" && (
        <div className="overlay-page">
          <SettingsPage
            onBack={closeOverlay}
            onOpenDataSources={() => setOverlay("datasources")}
            themeIdx={themeIdx}
            onThemeChange={handleTheme}
          />
        </div>
      )}
      {overlay === "automation" && (
        <div className="overlay-page">
          <AutomationPage onBack={closeOverlay} />
        </div>
      )}
      {overlay === "editor" && (
        <div className="overlay-page">
          <WidgetErrorBoundary widgetId="场景编辑器" onRetry={() => window.location.reload()}>
            <Suspense
              fallback={
                <div className="page-loading" role="status">
                  正在加载场景编辑器…
                </div>
              }
            >
              <SceneEditor
                sceneId={(editingScene || scene).id}
                initialScene={editingScene || scene}
                onClose={() => {
                  setEditingScene(null);
                  setOverlay("none");
                }}
              />
            </Suspense>
          </WidgetErrorBoundary>
        </div>
      )}
      {overlay === "diagnostics" && (
        <div className="overlay-page">
          <DiagnosticsPage onBack={closeOverlay} />
        </div>
      )}
      {overlay === "datasources" && (
        <div className="overlay-page">
          <DataSourcePage onBack={() => setOverlay("settings")} />
        </div>
      )}
      <NotificationToast />
    </div>
  );
}
