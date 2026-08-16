/**
 * Home page — scene-driven layout with theme switcher.
 * No async init, no database loading — uses built-in defaults immediately.
 */

import { memo, useCallback, useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { WidgetRenderer } from "../widgets";
import { openWidgetWindow } from "../shared/windowManager";
import { WidgetCenter } from "./WidgetCenter";
import { SceneTemplate } from "./SceneTemplate";
import { SettingsPage } from "./SettingsPage";
import { AutomationPage } from "./AutomationPage";
import { DiagnosticsPage } from "./DiagnosticsPage";
import { DataSourcePage } from "./DataSourcePage";
import { NotificationToast } from "../shared/notifications";
import { notify } from "../shared/notifications";
import { getErrorMessage } from "../shared/errors";
import {
  getCurrentScene,
  setCurrentScene,
  updateSceneTheme,
  onSceneChange,
  initScene,
  type SceneConfig,
} from "../features/scene/sceneStore";
import { BUILTIN_THEMES, applyTheme } from "../features/themes/themeEngine";
import { ThemeSelect } from "../features/themes/ThemeSelect";
import { getAppVersion, getMemoryInfo, type MemoryInfo } from "../shared/api/tauri";
import { useScheduler } from "../shared/useScheduler";
import retroFrameLogo from "../assets/retroframe-logo.png";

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
 * 自定义标题栏窗口控件（替代原生最大/最小/关闭按钮）。
 * 窗口本体已在 tauri.conf.json 中 decorations:false，
 * .app-header 作为拖拽区域（data-tauri-drag-region）。
 */
function TitleBarControls() {
  const [maxed, setMaxed] = useState(false);

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    import("@tauri-apps/api/window")
      .then(({ getCurrentWindow }) => {
        const w = getCurrentWindow();
        const sync = () =>
          w
            .isMaximized()
            .then((v) => {
              if (!disposed) setMaxed(v);
            })
            .catch(() => {});
        sync();
        w.onResized(sync)
          .then((u) => {
            if (disposed) u();
            else unlisten = u;
          })
          .catch(() => {});
      })
      .catch(() => {});
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  const control = (action: "minimize" | "toggleMaximize" | "close") => {
    import("@tauri-apps/api/window")
      .then(({ getCurrentWindow }) => getCurrentWindow()[action]())
      .catch(() => {});
  };

  return (
    <div className="titlebar-controls" aria-label="窗口控制">
      <button
        type="button"
        className="titlebar-btn"
        aria-label="最小化"
        title="最小化"
        onClick={() => control("minimize")}
      >
        <svg viewBox="0 0 10 10" aria-hidden="true">
          <path d="M0 5h10" />
        </svg>
      </button>
      <button
        type="button"
        className="titlebar-btn"
        aria-label={maxed ? "还原" : "最大化"}
        title={maxed ? "还原" : "最大化"}
        onClick={() => control("toggleMaximize")}
      >
        {maxed ? (
          <svg viewBox="0 0 10 10" aria-hidden="true">
            <path d="M2.5 0.5v2h-2M7.5 9.5v-2h2M0.5 7.5h2v2M9.5 2.5h-2v-2" />
            <path d="M3 3h6v6H3z" />
          </svg>
        ) : (
          <svg viewBox="0 0 10 10" aria-hidden="true">
            <path d="M0.5 0.5h9v9h-9z" />
          </svg>
        )}
      </button>
      <button
        type="button"
        className="titlebar-btn titlebar-close"
        aria-label="关闭"
        title="关闭"
        onClick={() => control("close")}
      >
        <svg viewBox="0 0 10 10" aria-hidden="true">
          <path d="M0 0l10 10M10 0L0 10" />
        </svg>
      </button>
    </div>
  );
}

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
  onOpenAbout,
}: {
  sceneName: string;
  themeName: string;
  widgetCount: number;
  version: string;
  onOpenAbout: () => void;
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
    <div className="status-bar home-status-bar">
      <div className="status-group">
        <span className="status-dot" />
        <span className="status-scene">{sceneName}</span>
      </div>
      <div className="status-group status-metrics">
        <span className="status-item">
          <span className="status-label">THEME</span>
          <span className="status-value">{themeName}</span>
        </span>
        <span className="status-divider" aria-hidden="true" />
        <span className="status-item">
          <span className="status-label">MEMORY</span>
          <span className="status-value">
            {memory?.used_display || "—"} / {memory?.total_display || "—"}
          </span>
        </span>
        <span className="status-divider" aria-hidden="true" />
        <span className="status-item">
          <span className="status-label">WIDGETS</span>
          <span className="status-value">{widgetCount}</span>
        </span>
      </div>
      <button
        type="button"
        className="status-brand status-brand-button"
        onClick={onOpenAbout}
        title="关于 RetroFrame"
      >
        RETROFRAME v{version}
      </button>
    </div>
  );
}

export function HomePage() {
  const [version, setVersion] = useState("1.0.0");
  const versionLabel = version.endsWith(".0") ? version.slice(0, -2) : version;
  const [scene, setScene] = useState<SceneConfig>(getCurrentScene());
  const [themeIdx, setThemeIdx] = useState(0);
  const [overlay, setOverlay] = useState<
    "none" | "settings" | "automation" | "widgets" | "diagnostics" | "datasources"
  >("none");
  const [settingsSection, setSettingsSection] = useState<"top" | "about">("top");
  const [showScene, setShowScene] = useState(false);
  const [showWin, setShowWin] = useState(false);
  const [winState, setWinState] = useState({ top: false, frame: false, fs: false, cursor: false });

  const syncScene = useCallback((next: SceneConfig) => {
    setScene(next);
    const idx = BUILTIN_THEMES.findIndex((theme) => theme.id === next.theme);
    if (idx >= 0) {
      setThemeIdx(idx);
      applyTheme(BUILTIN_THEMES[idx]);
    } else {
      // 旧数据引用了已移除的复古主题 id，回退到默认液态玻璃深色
      setThemeIdx(0);
      applyTheme(BUILTIN_THEMES[0]);
    }
  }, []);

  const openSettings = useCallback((section: "top" | "about" = "top") => {
    setSettingsSection(section);
    setOverlay("settings");
  }, []);

  // Init scene store (loads saved/custom scenes), then sync theme from current scene
  // memory 轮询已下沉到 StatusBar 子组件，避免每 3s 触发整个 HomePage + 所有 widget 重渲染
  useEffect(() => {
    let disposed = false;
    initScene()
      .then(() => {
        if (!disposed) syncScene(getCurrentScene());
      })
      .catch(() => {});
    getAppVersion()
      .then(setVersion)
      .catch(() => {});
    return () => {
      disposed = true;
    };
  }, [syncScene]);

  // Subscribe to scene changes from SceneTemplate page
  useEffect(() => {
    const unsub = onSceneChange(syncScene);
    return unsub;
  }, [syncScene]);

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
        void setCurrentScene(sceneId)
          .then(setScene)
          .catch(() => undefined);
      }),
    );
    register(
      listen<{ title: string; message: string }>("automation-notify", (e) => {
        notify("info", e.payload.title || "自动化规则已触发", e.payload.message, true);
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

  const handleTheme = useCallback(
    async (idx: number) => {
      const nextTheme = BUILTIN_THEMES[idx];
      if (!nextTheme || nextTheme.id === scene.theme) return;

      const previousIdx = BUILTIN_THEMES.findIndex((theme) => theme.id === scene.theme);
      setThemeIdx(idx);
      applyTheme(nextTheme);
      try {
        await updateSceneTheme(scene.id, nextTheme.id);
      } catch (error) {
        if (previousIdx >= 0) {
          setThemeIdx(previousIdx);
          applyTheme(BUILTIN_THEMES[previousIdx]);
        }
        notify("error", "主题保存失败", getErrorMessage(error), false);
      }
    },
    [scene.id, scene.theme],
  );

  const closeOverlay = useCallback(() => setOverlay("none"), []);

  const launchWidget = async (id: string, type: string, name: string) => {
    try {
      const result = await openWidgetWindow(id, type);
      if (!result.window) throw new Error("组件窗口创建失败");
      if (result.alreadyOpen) {
        notify("info", "已添加到桌面", `${name} 已经在桌面上`, true);
      }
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
      <header className="app-header" data-tauri-drag-region>
        <h1 className="app-brand" data-tauri-drag-region>
          <img className="app-brand-logo" src={retroFrameLogo} alt="" aria-hidden="true" />
          <span className="app-brand-copy" data-tauri-drag-region>
            <span className="app-brand-name">RetroFrame</span>
            <span className="app-brand-tagline">桌面信息场景系统</span>
          </span>
        </h1>
        <div className="header-right" data-tauri-drag-region>
          <TitleBarControls />
          <nav className="header-actions" aria-label="应用工具栏">
            <ThemeSelect
              value={BUILTIN_THEMES[themeIdx].id}
              onChange={(i) => handleTheme(i)}
            />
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
              title="管理、切换和编辑场景布局"
            >
              🎭 场景
            </button>
            <button className="header-btn" onClick={() => setOverlay("widgets")}>
              🧩 组件
            </button>
            <button className="header-btn" onClick={() => setOverlay("automation")}>
              ⚡ 规则
            </button>
            <button className="header-btn" onClick={() => openSettings()}>
              ⚙ 设置
            </button>
          </nav>
        </div>
      </header>

      <main className="app-main">
        {showScene && (
          <div className="overlay-page">
            <SceneTemplate
              onBack={() => {
                syncScene(getCurrentScene());
                setShowScene(false);
              }}
              onSceneSelected={syncScene}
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
              data-widget-type={slot.widgetId}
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
          version={versionLabel}
          onOpenAbout={() => openSettings("about")}
        />
      </main>

      {overlay === "widgets" && (
        <div className="overlay-page">
          <WidgetCenter
            onSelect={(w) => {
              launchWidget(w.id, w.type, w.name);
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
            onOpenDiagnostics={() => setOverlay("diagnostics")}
            themeIdx={themeIdx}
            onThemeChange={handleTheme}
            initialSection={settingsSection}
          />
        </div>
      )}
      {overlay === "automation" && (
        <div className="overlay-page">
          <AutomationPage onBack={closeOverlay} />
        </div>
      )}
      {overlay === "diagnostics" && (
        <div className="overlay-page">
          <DiagnosticsPage onBack={() => setOverlay("settings")} />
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
