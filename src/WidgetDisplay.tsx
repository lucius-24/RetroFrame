/**
 * Widget Display Window — standalone widget popup.
 *
 * Features:
 * - Hover to show controls, mouse away to hide
 * - Multiple size presets
 * - Frameless, draggable
 */

import { useEffect, useState, useRef } from "react";
import { WidgetRenderer } from "./widgets";
import { getWidgetDefinition, type WidgetDefinition } from "./shared/api/tauri";
import { getCurrentWindow, availableMonitors, currentMonitor } from "@tauri-apps/api/window";
import { invoke } from "@tauri-apps/api/core";
import { WIDGET_SIZES, type WidgetSizeKey } from "./features/scene/sceneStore";
import { FitScaler } from "./shared/FitScaler";
import { isWidgetInteractionTarget } from "./shared/widgetInteraction";
import {
  nextWidgetWindowLayer,
  restoreWidgetWindowLayer,
  WIDGET_WINDOW_LAYER_LABELS,
  type WidgetWindowLayer,
} from "./shared/widgetWindowLayer";
import {
  WIDGET_APPEARANCE_LABELS,
  defaultWidgetAppearance,
  nextWidgetAppearance,
  normalizeWidgetAppearance,
  supportsLiquidGlass,
  type WidgetAppearance,
} from "./shared/widgetAppearance";
import "./widgets/widgetDisplay.css";

interface MonitorInfo {
  name: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface WindowState {
  config: string;
}

interface DisplayProfile {
  monitorName: string | null;
  monitorScaleFactor: number;
  workArea: { x: number; y: number; width: number; height: number };
  logicalBounds: { x: number; y: number };
}

function isDisplayProfile(value: unknown): value is DisplayProfile {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const profile = value as Partial<DisplayProfile>;
  return (
    typeof profile.monitorScaleFactor === "number" &&
    typeof profile.workArea?.width === "number" &&
    typeof profile.workArea?.height === "number" &&
    typeof profile.logicalBounds?.x === "number" &&
    typeof profile.logicalBounds?.y === "number"
  );
}

function sameDisplayProfile(left: DisplayProfile, right: DisplayProfile) {
  return (
    Math.abs(left.workArea.width - right.workArea.width) <= 2 &&
    Math.abs(left.workArea.height - right.workArea.height) <= 2 &&
    Math.abs(left.monitorScaleFactor - right.monitorScaleFactor) <= 0.01 &&
    (left.monitorName === right.monitorName || left.monitorName == null || right.monitorName == null)
  );
}

function parseWidgetConfig(config?: string): Record<string, unknown> {
  if (!config) return {};
  try {
    const value: unknown = JSON.parse(config);
    return typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function closeInvalidWindow(reason: string) {
  console.warn(`WidgetDisplay: ${reason}，自动关闭窗口`);
  // 多次尝试关闭，防止窗口未完全初始化时 close 失败
  const tryClose = (attempts: number) => {
    getCurrentWindow()
      .close()
      .catch(() => {
        if (attempts > 0) {
          setTimeout(() => tryClose(attempts - 1), 100);
        }
      });
  };
  tryClose(5);
}

// 立即检查 URL 参数，在组件渲染前就判断是否有效
const initialParams = new URLSearchParams(window.location.search);
const initialWidgetType = initialParams.get("widget");
const initialWidgetId = initialParams.get("id");
const hasValidInitialWidget = initialWidgetType != null && initialWidgetType.trim() !== "";

if (!hasValidInitialWidget) {
  closeInvalidWindow("缺少有效 widget 参数");
}

export function WidgetDisplay() {
  const [widgetType, setWidgetType] = useState<string | null>(
    hasValidInitialWidget ? initialWidgetType : null,
  );
  const [definition, setDefinition] = useState<WidgetDefinition | null>(null);
  const [hovered, setHovered] = useState(false);
  const [showSizePicker, setShowSizePicker] = useState(false);
  const [showMonitorPicker, setShowMonitorPicker] = useState(false);
  const [windowLayer, setWindowLayer] = useState<WidgetWindowLayer>("top");
  const [locked, setLocked] = useState(false);
  const [ignoreCursor, setIgnoreCursor] = useState(false);
  const [appearance, setAppearance] = useState<WidgetAppearance>(() =>
    defaultWidgetAppearance(hasValidInitialWidget ? initialWidgetType : null),
  );
  const [monitors, setMonitors] = useState<MonitorInfo[]>([]);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const positionSaveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // A native move/resize event can be emitted when Windows changes the active
  // display or recreates the desktop host.  Only explicit user actions are
  // allowed to rewrite a monitor profile; otherwise switching displays would
  // copy the current screen's coordinates into the other screen's profile.
  const positionChangeVersionRef = useRef(0);
  const persistedPositionChangeVersionRef = useRef(0);
  const userClosedRef = useRef(false);
  const displayPlacementRef = useRef<Record<string, unknown> | null>(null);
  const displayProfilesRef = useRef<DisplayProfile[]>([]);
  // 用 ref 跟踪最新状态，供卸载时读取（避免闭包捕获旧值）
  const stateRef = useRef({
    locked,
    ignoreCursor,
    windowLayer,
    appearance,
    widgetType: null as string | null,
    widgetId: initialWidgetId,
  });
  stateRef.current = {
    locked,
    ignoreCursor,
    windowLayer,
    appearance,
    widgetType,
    widgetId: initialWidgetId,
  };

  useEffect(() => {
    if (!hasValidInitialWidget) {
      return;
    }
    let disposed = false;
    const type = initialWidgetType!;

    setWidgetType(type);
    stateRef.current.widgetType = type;

    getWidgetDefinition(type)
      .then(setDefinition)
      .catch(() => {});

    // 恢复已保存的窗口状态（locked / ignoreCursor / windowLayer）
    const win = getCurrentWindow();
    const windowId = win.label;
    invoke<WindowState | null>("get_window_state", { windowId })
      .then((ws) => {
        if (!ws) return;
        try {
          const cfg = JSON.parse(ws.config || "{}");
          if (typeof cfg.locked === "boolean") {
            setLocked(cfg.locked);
            stateRef.current.locked = cfg.locked;
          }
          if (typeof cfg.ignoreCursor === "boolean") {
            setIgnoreCursor(cfg.ignoreCursor);
            stateRef.current.ignoreCursor = cfg.ignoreCursor;
            win.setIgnoreCursorEvents(cfg.ignoreCursor).catch(() => {});
          }
          const restoredLayer = restoreWidgetWindowLayer(cfg);
          setWindowLayer(restoredLayer);
          stateRef.current.windowLayer = restoredLayer;
          void applyWindowLayer(restoredLayer);
          const restoredAppearance = normalizeWidgetAppearance(cfg.appearance, type);
          setAppearance(restoredAppearance);
          stateRef.current.appearance = restoredAppearance;
          if (
            typeof cfg.displayPlacement === "object" &&
            cfg.displayPlacement !== null &&
            !Array.isArray(cfg.displayPlacement)
          ) {
            displayPlacementRef.current = cfg.displayPlacement;
          }
          if (Array.isArray(cfg.displayProfiles)) {
            displayProfilesRef.current = cfg.displayProfiles.filter(isDisplayProfile).slice(-8);
          }
        } catch {
          /* ignore */
        }
      })
      .catch(() => {
        /* 新窗口无状态 */
      })
      .finally(() => {
        // A loaded widget is active by definition. Refresh the restore flag
        // even when it has not moved or resized. Native startup recovery uses
        // an in-memory snapshot captured before WebViews are created, so this
        // write cannot overwrite the display metadata used for migration.
        if (!disposed && !userClosedRef.current) void saveWindowState(true);
      });

    return () => {
      disposed = true;
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, []);

  // Windows can restore non-client chrome when a session resumes. Keep the
  // widget frameless without attaching a native backdrop or window region;
  // the WebView owns the complete visual surface and its rounded clipping.
  useEffect(() => {
    const win = getCurrentWindow();
    let disposed = false;
    let unlistenFocus: (() => void) | undefined;

    const ensureFrameless = async () => {
      try {
        if (await win.isDecorated()) await win.setDecorations(false);
        await win.setShadow(false);
        await invoke("refresh_widget_native_surface", {
          windowLabel: win.label,
        });
        if (stateRef.current.windowLayer === "desktop") {
          await invoke("set_widget_desktop_layer", {
            windowLabel: win.label,
            enabled: true,
          });
        }
      } catch (error) {
        if (!disposed) console.warn("Restore frameless widget window failed", error);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") void ensureFrameless();
    };

    const decorationWatchdog = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void win
        .isDecorated()
        .then((decorated) => {
          if (decorated) void ensureFrameless();
        })
        .catch(() => {});
    }, 1_500);

    void ensureFrameless();
    void win
      .onFocusChanged(({ payload: focused }) => {
        if (focused) void ensureFrameless();
      })
      .then((unlisten) => {
        if (disposed) unlisten();
        else unlistenFocus = unlisten;
      })
      .catch(() => {});
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      disposed = true;
      window.clearInterval(decorationWatchdog);
      unlistenFocus?.();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  // 保存当前窗口位置和状态到 window_states 表
  const saveWindowState = async (restoreOnStart = true) => {
    try {
      const { locked, ignoreCursor, windowLayer, appearance, widgetType, widgetId } =
        stateRef.current;
      const win = getCurrentWindow();
      const windowId = win.label;
      const pos = await win.outerPosition();
      const size = await win.outerSize();
      const factor = await win.scaleFactor();
      const allMonitors = await availableMonitors().catch(() => []);
      const centerX = pos.x + size.width / 2;
      const centerY = pos.y + size.height / 2;
      // `outerPosition()` is physical while some Windows desktop-hosted
      // WebViews expose monitor work areas in DPI-virtualized coordinates.
      // Prefer the native current-monitor query so saving after a display
      // switch updates only that display's profile. Use geometric matching
      // only as a fallback for runtimes that cannot resolve child windows.
      const nativeActiveMonitor = await currentMonitor().catch(() => null);
      const activeMonitor =
        nativeActiveMonitor ??
        allMonitors.find((monitor) => {
          const area = monitor.workArea;
          return (
            centerX >= area.position.x &&
            centerX < area.position.x + area.size.width &&
            centerY >= area.position.y &&
            centerY < area.position.y + area.size.height
          );
        });
      const positionChangeVersion = positionChangeVersionRef.current;
      const hasExplicitPositionChange =
        positionChangeVersion > persistedPositionChangeVersionRef.current;
      // Legacy builds persisted only `displayPlacement` and could drop the
      // per-monitor profile list.  Recreate the current monitor's first
      // profile in that case; once profiles exist, passive display recovery
      // must never rewrite them.
      const needsInitialDisplayProfile = displayProfilesRef.current.length === 0;
      const shouldPersistDisplayProfile = hasExplicitPositionChange || needsInitialDisplayProfile;
      if (activeMonitor && shouldPersistDisplayProfile) {
        const area = activeMonitor.workArea;
        const availableX = Math.max(1, area.size.width - size.width);
        const availableY = Math.max(1, area.size.height - size.height);
        const profile: DisplayProfile = {
          monitorName: activeMonitor.name,
          monitorScaleFactor: activeMonitor.scaleFactor,
          workArea: {
            x: area.position.x,
            y: area.position.y,
            width: area.size.width,
            height: area.size.height,
          },
          logicalBounds: {
            x: (pos.x - area.position.x) / factor,
            y: (pos.y - area.position.y) / factor,
          },
        };
        displayProfilesRef.current = [
          ...displayProfilesRef.current.filter((saved) => !sameDisplayProfile(saved, profile)),
          profile,
        ].slice(-8);
        displayPlacementRef.current = {
          version: 2,
          monitorName: activeMonitor.name,
          monitorScaleFactor: activeMonitor.scaleFactor,
          workArea: {
            x: area.position.x,
            y: area.position.y,
            width: area.size.width,
            height: area.size.height,
          },
          physicalSize: {
            width: size.width,
            height: size.height,
          },
          normalizedX: Math.max(0, Math.min(1, (pos.x - area.position.x) / availableX)),
          normalizedY: Math.max(0, Math.min(1, (pos.y - area.position.y) / availableY)),
        };
      }
      const cfg = JSON.stringify({
        mode: "widget",
        widget_type: widgetType,
        widget_id: widgetId,
        restore_on_start: restoreOnStart,
        locked,
        ignoreCursor,
        alwaysOnTop: windowLayer === "top",
        desktopLayer: windowLayer === "desktop",
        appearance,
        displayPlacement: displayPlacementRef.current,
        displayProfiles: displayProfilesRef.current,
      });
      await invoke("save_window_state", {
        input: {
          window_id: windowId,
          window_type: "widget",
          x: pos.x / factor,
          y: pos.y / factor,
          width: size.width / factor,
          height: size.height / factor,
          monitor_id:
            activeMonitor?.name ??
            (typeof displayPlacementRef.current?.monitorName === "string"
              ? displayPlacementRef.current.monitorName
              : null),
          always_on_top: windowLayer === "top",
          always_on_bottom: windowLayer === "desktop",
          skip_taskbar: true,
          decorations: false,
          transparent: true,
          fullscreen: false,
          maximized: false,
          minimized: false,
          locked,
          visible: restoreOnStart,
          config: cfg,
        },
      });
      if (positionChangeVersion > persistedPositionChangeVersionRef.current) {
        persistedPositionChangeVersionRef.current = positionChangeVersion;
      }
    } catch (e) {
      console.error("Save window state failed:", e);
    }
  };

  // 移动和缩放后即时保存，避免应用退出阶段来不及写入最后位置。
  useEffect(() => {
    const win = getCurrentWindow();
    let disposed = false;
    let unlistenMoved: (() => void) | undefined;
    let unlistenResized: (() => void) | undefined;

    const scheduleSave = () => {
      if (userClosedRef.current) return;
      if (positionSaveTimer.current) clearTimeout(positionSaveTimer.current);
      positionSaveTimer.current = setTimeout(() => {
        saveWindowState(true).catch(() => {});
      }, 900);
    };

    Promise.all([win.onMoved(scheduleSave), win.onResized(scheduleSave)])
      .then(([moved, resized]) => {
        if (disposed) {
          moved();
          resized();
          return;
        }
        unlistenMoved = moved;
        unlistenResized = resized;
      })
      .catch(() => {
        /* 窗口关闭过程中监听注册失败无需处理 */
      });

    return () => {
      disposed = true;
      if (positionSaveTimer.current) clearTimeout(positionSaveTimer.current);
      unlistenMoved?.();
      unlistenResized?.();
      if (!userClosedRef.current) saveWindowState(true).catch(() => {});
    };
  }, []);

  const handleMouseEnter = () => {
    if (ignoreCursor) return; // 忽略鼠标模式下不响应 hover
    if (hideTimer.current) clearTimeout(hideTimer.current);
    setHovered(true);
  };

  const handleMouseLeave = () => {
    hideTimer.current = setTimeout(() => {
      setHovered(false);
      setShowSizePicker(false);
      setShowMonitorPicker(false);
    }, 300);
  };

  const handleClose = async () => {
    try {
      userClosedRef.current = true;
      if (positionSaveTimer.current) clearTimeout(positionSaveTimer.current);
      await saveWindowState(false);
      const win = getCurrentWindow();
      await win.close();
    } catch (e) {
      console.error("Close failed:", e);
    }
  };

  const handleResize = async (sizeKey: WidgetSizeKey) => {
    try {
      positionChangeVersionRef.current += 1;
      const size = WIDGET_SIZES[sizeKey];
      const win = getCurrentWindow();
      const { LogicalSize } = await import("@tauri-apps/api/dpi");
      await win.setSize(new LogicalSize(size.width, size.height));
      setShowSizePicker(false);
    } catch (e) {
      console.error("Resize failed:", e);
    }
  };

  const applyWindowLayer = async (layer: WidgetWindowLayer) => {
    const win = getCurrentWindow();
    if (layer === "desktop") {
      await win.setAlwaysOnTop(false);
      await invoke("set_widget_desktop_layer", {
        windowLabel: win.label,
        enabled: true,
      });
      return;
    }

    await invoke("set_widget_desktop_layer", {
      windowLabel: win.label,
      enabled: false,
    });
    await win.setAlwaysOnTop(layer === "top");
  };

  const cycleWindowLayer = async () => {
    try {
      const next = nextWidgetWindowLayer(windowLayer);
      await applyWindowLayer(next);
      stateRef.current.windowLayer = next;
      setWindowLayer(next);
      void saveWindowState(true);
    } catch (e) {
      console.error("Change widget window layer failed:", e);
    }
  };

  const toggleLock = () => {
    setLocked((v) => !v);
  };

  const toggleIgnoreCursor = async () => {
    try {
      const win = getCurrentWindow();
      const next = !ignoreCursor;
      // 开启忽略鼠标时，必须先隐藏 hover 控件，否则无法再关闭
      if (next) {
        setHovered(false);
        setShowSizePicker(false);
        setShowMonitorPicker(false);
      }
      await win.setIgnoreCursorEvents(next);
      setIgnoreCursor(next);
    } catch (e) {
      console.error("Toggle ignore-cursor failed:", e);
    }
  };

  const cycleAppearance = () => {
    const next = nextWidgetAppearance(appearance, widgetType);
    setAppearance(next);
    stateRef.current.appearance = next;
    void saveWindowState(true);
  };

  const loadMonitors = async () => {
    try {
      const all = await availableMonitors();
      const current = await currentMonitor();
      const list: MonitorInfo[] = all.map((m, idx) => {
        const isCurrent = current != null && m.name === current.name;
        return {
          name: m.name ?? `monitor-${idx}`,
          label: isCurrent ? `显示器 ${idx + 1}（当前）` : `显示器 ${idx + 1}`,
          x: m.position.x,
          y: m.position.y,
          width: m.size.width,
          height: m.size.height,
        };
      });
      setMonitors(list);
    } catch (e) {
      console.error("Load monitors failed:", e);
    }
  };

  const moveToMonitor = async (m: MonitorInfo) => {
    try {
      positionChangeVersionRef.current += 1;
      const win = getCurrentWindow();
      const { LogicalPosition, LogicalSize } = await import("@tauri-apps/api/dpi");
      const isDesktopLayer = stateRef.current.windowLayer === "desktop";
      if (isDesktopLayer) {
        await invoke("set_widget_desktop_layer", {
          windowLabel: win.label,
          enabled: false,
        });
      }
      // 保持窗口尺寸不变，平移到目标显示器的左上角
      const size = await win.outerSize();
      const factor = await win.scaleFactor();
      const w = size.width / factor;
      const h = size.height / factor;
      await win.setPosition(new LogicalPosition(m.x, m.y));
      await win.setSize(new LogicalSize(w, h));
      if (isDesktopLayer) {
        await invoke("set_widget_desktop_layer", {
          windowLabel: win.label,
          enabled: true,
        });
      }
      setShowMonitorPicker(false);
    } catch (e) {
      console.error("Move to monitor failed:", e);
    }
  };

  // 整个卡片可拖动：鼠标按下时，若目标不是交互元素且未锁定，则触发窗口拖动
  const handleDragMouseDown = (e: React.MouseEvent) => {
    if (locked) return; // 锁定位置时禁止拖动
    const target = e.target as HTMLElement;
    // 排除交互元素及其子元素
    if (isWidgetInteractionTarget(target)) return;
    // 避免右键和中键触发
    if (e.button !== 0) return;
    positionChangeVersionRef.current += 1;
    getCurrentWindow()
      .startDragging()
      .catch(() => {});
  };

  if (!widgetType || !hasValidInitialWidget) {
    closeInvalidWindow("widgetType 无效");
    return null;
  }

  const liquidGlassAvailable = supportsLiquidGlass(widgetType);
  const nextAppearance = nextWidgetAppearance(appearance, widgetType);
  const appearanceTitle = `${WIDGET_APPEARANCE_LABELS[appearance]}模式（点击切换${WIDGET_APPEARANCE_LABELS[nextAppearance]}）`;
  const followingWindowLayer = nextWidgetWindowLayer(windowLayer);
  const windowLayerTitle = `窗口层级：${WIDGET_WINDOW_LAYER_LABELS[windowLayer]}（点击切换为${WIDGET_WINDOW_LAYER_LABELS[followingWindowLayer]}）`;

  return (
    <div
      className={`widget-display-container appearance-${appearance} ${hovered ? "has-window-chrome" : ""}`}
      data-liquid-glass={liquidGlassAvailable ? "supported" : undefined}
      data-widget-type={widgetType ?? undefined}
      data-window-layer={windowLayer}
      onMouseDown={handleDragMouseDown}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* Drag bar — 悬停时淡入显示，不占空间 */}
      {hovered && (
        <div className="widget-drag-bar">
          <span className="drag-dots">⠿</span>
          <span className="drag-hint">{locked ? "已锁定" : "拖动移动"}</span>
        </div>
      )}

      {/* Hover controls */}
      {hovered && (
        <div className="widget-hover-controls">
          <button
            className={`widget-ctrl-btn widget-layer-btn ${windowLayer !== "normal" ? "active" : ""}`}
            onClick={cycleWindowLayer}
            title={windowLayerTitle}
            aria-label={windowLayerTitle}
          >
            <span aria-hidden="true">
              {windowLayer === "desktop" ? "🖥" : windowLayer === "top" ? "📌" : "○"}
            </span>
          </button>
          <button
            className={`widget-ctrl-btn ${locked ? "active" : ""}`}
            onClick={toggleLock}
            title={locked ? "解锁位置" : "锁定位置"}
          >
            🔒
          </button>
          <button
            className={`widget-ctrl-btn ${ignoreCursor ? "active" : ""}`}
            onClick={toggleIgnoreCursor}
            title={ignoreCursor ? "恢复鼠标点击" : "忽略鼠标（点击穿透）"}
          >
            🖱
          </button>
          <button
            className="widget-ctrl-btn"
            onClick={async () => {
              await loadMonitors();
              setShowMonitorPicker(!showMonitorPicker);
              setShowSizePicker(false);
            }}
            title="切换显示器"
          >
            🖥
          </button>
          <button
            className="widget-ctrl-btn"
            onClick={() => {
              setShowSizePicker(!showSizePicker);
              setShowMonitorPicker(false);
            }}
            title="尺寸"
          >
            ⬜
          </button>
          <button
            className={`widget-ctrl-btn widget-appearance-btn ${appearance !== "solid" ? "active" : ""}`}
            onClick={cycleAppearance}
            title={appearanceTitle}
            aria-label={appearanceTitle}
          >
            <span aria-hidden="true">
              {appearance === "liquid" ? "◒" : appearance === "frosted" ? "◐" : "●"}
            </span>
          </button>
          <button className="widget-ctrl-btn" onClick={handleClose} title="关闭">
            ✕
          </button>
          {showSizePicker && (
            <div className="widget-size-picker">
              {Object.entries(WIDGET_SIZES).map(([key, size]) => (
                <button
                  key={key}
                  className="widget-size-btn"
                  onClick={() => handleResize(key as WidgetSizeKey)}
                >
                  {size.label} {size.width}×{size.height}
                </button>
              ))}
            </div>
          )}
          {showMonitorPicker && (
            <div className="widget-monitor-picker widget-size-picker">
              {monitors.length === 0 && (
                <div style={{ padding: "4px 8px", color: "#888" }}>无可用显示器</div>
              )}
              {monitors.map((m, idx) => (
                <button
                  key={`${m.name}-${idx}`}
                  className="widget-size-btn widget-monitor-btn"
                  onClick={() => moveToMonitor(m)}
                >
                  {m.label} ({m.width}×{m.height})
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Widget content */}
      <div className="widget-content">
        <FitScaler>
          <WidgetRenderer
            widgetId={widgetType}
            mode="standalone"
            config={parseWidgetConfig(definition?.default_config)}
            className=""
          />
        </FitScaler>
      </div>
    </div>
  );
}
