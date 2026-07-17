/**
 * Window manager — creates and manages Tauri WebviewWindows.
 */

import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import { invoke } from "@tauri-apps/api/core";

export type WindowMode = "normal" | "frameless" | "widget" | "embedded" | "fullscreen";

export interface CreateWindowOpts {
  windowId: string;
  mode: WindowMode;
  title?: string;
  url?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  minWidth?: number;
  minHeight?: number;
  alwaysOnTop?: boolean;
  showInTaskbar?: boolean;
  transparent?: boolean;
  decorations?: boolean;
  resizable?: boolean;
  fullscreen?: boolean;
  center?: boolean;
}

const windows = new Map<string, WebviewWindow>();

const LEGACY_WIDGET_SIZE = { width: 380, height: 240 };

const WIDGET_TYPE_DEFAULTS: Record<string, Partial<CreateWindowOpts>> = {
  "com.retroframe.productivity.todo": {
    width: 240,
    height: 160,
    minWidth: 220,
    minHeight: 140,
  },
};

export function getWidgetWindowDefaults(widgetType: string): Partial<CreateWindowOpts> {
  return WIDGET_TYPE_DEFAULTS[widgetType] ?? {};
}

export function shouldMigrateLegacyWidgetSize(
  widgetType: string,
  width: number,
  height: number,
): boolean {
  return (
    widgetType in WIDGET_TYPE_DEFAULTS &&
    Math.abs(width - LEGACY_WIDGET_SIZE.width) < 1 &&
    Math.abs(height - LEGACY_WIDGET_SIZE.height) < 1
  );
}

/** Counter for cascading widget positions. */
let widgetOffset = 0;

function nextWidgetPosition(): { x: number; y: number } {
  const offset = widgetOffset * 60;
  widgetOffset = (widgetOffset + 1) % 8; // Reset after 8 to avoid going off screen
  return { x: 80 + offset, y: 80 + offset };
}

const MODE_DEFAULTS: Record<WindowMode, Partial<CreateWindowOpts>> = {
  normal: {
    width: 1200,
    height: 800,
    minWidth: 600,
    minHeight: 400,
    decorations: true,
    resizable: true,
    center: true,
    showInTaskbar: true,
  },
  frameless: {
    width: 1200,
    height: 800,
    minWidth: 400,
    minHeight: 300,
    decorations: false,
    resizable: true,
    center: true,
    showInTaskbar: true,
  },
  widget: {
    width: 380,
    height: 240,
    minWidth: 100,
    minHeight: 100,
    decorations: false,
    resizable: true,
    alwaysOnTop: true,
    showInTaskbar: false,
    transparent: true,
  },
  embedded: {
    width: 380,
    height: 240,
    decorations: false,
    showInTaskbar: false,
    transparent: true,
  },
  fullscreen: {
    fullscreen: true,
    decorations: false,
    resizable: false,
    alwaysOnTop: true,
    showInTaskbar: false,
  },
};

export async function createWindow(opts: CreateWindowOpts): Promise<WebviewWindow | null> {
  // If window already exists, focus it
  const existing = windows.get(opts.windowId);
  if (existing) {
    try {
      await existing.setFocus();
      return existing;
    } catch {
      windows.delete(opts.windowId);
    }
  }

  const defaults = MODE_DEFAULTS[opts.mode];
  const merged = { ...defaults, ...opts };

  // Auto-position widget windows to avoid overlap
  if (merged.mode === "widget" && merged.x === undefined && merged.y === undefined) {
    const pos = nextWidgetPosition();
    merged.x = pos.x;
    merged.y = pos.y;
  }

  const url = merged.url || "index.html";

  try {
    const win = new WebviewWindow(opts.windowId, {
      url,
      title: merged.title || "RetroFrame",
      width: merged.width,
      height: merged.height,
      minWidth: merged.minWidth,
      minHeight: merged.minHeight,
      x: merged.x,
      y: merged.y,
      center: merged.center,
      resizable: merged.resizable,
      fullscreen: merged.fullscreen,
      decorations: merged.decorations,
      alwaysOnTop: merged.alwaysOnTop,
      skipTaskbar: !merged.showInTaskbar,
      transparent: merged.transparent,
      shadow: merged.mode !== "widget" && merged.mode !== "embedded",
    });

    windows.set(opts.windowId, win);

    // Save state
    await invoke("save_window_state", {
      input: {
        window_id: opts.windowId,
        window_type: opts.mode,
        x: merged.x || 0,
        y: merged.y || 0,
        width: merged.width || 800,
        height: merged.height || 600,
        always_on_top: merged.alwaysOnTop || false,
        skip_taskbar: !merged.showInTaskbar,
        decorations: merged.decorations ?? true,
        transparent: merged.transparent || false,
        fullscreen: merged.fullscreen || false,
        locked: false,
        visible: true,
        config: JSON.stringify({ mode: opts.mode }),
      },
    });

    return win;
  } catch (err) {
    console.error(`[WindowManager] Failed to create ${opts.windowId}:`, err);
    return null;
  }
}

export async function createWidgetWindow(
  widgetId: string,
  widgetType: string,
  opts?: Partial<CreateWindowOpts>,
): Promise<WebviewWindow | null> {
  const windowId = `widget-${widgetId}`;
  const widgetOpts = { ...getWidgetWindowDefaults(widgetType), ...opts };
  // 仅在新窗口创建后补充 widget_type 信息；已存在窗口直接返回，避免覆盖位置
  const existed = windows.has(windowId);
  return createWindow({
    windowId,
    mode: "widget",
    title: widgetType,
    url: `index.html?widget=${encodeURIComponent(widgetType)}&id=${encodeURIComponent(widgetId)}`,
    ...widgetOpts,
  }).then((win) => {
    if (win && !existed) {
      // 补充保存 widget_type 到 config，供启动时恢复使用
      // 此处只更新 config 字段；位置由 createWindow 内部已保存
      invoke("save_window_state", {
        input: {
          window_id: windowId,
          window_type: "widget",
          x: widgetOpts.x ?? 80,
          y: widgetOpts.y ?? 80,
          width: widgetOpts.width ?? 380,
          height: widgetOpts.height ?? 240,
          always_on_top: widgetOpts.alwaysOnTop ?? true,
          skip_taskbar: !(widgetOpts.showInTaskbar ?? false),
          decorations: widgetOpts.decorations ?? false,
          transparent: widgetOpts.transparent ?? true,
          fullscreen: widgetOpts.fullscreen ?? false,
          locked: false,
          visible: true,
          config: JSON.stringify({ mode: "widget", widget_type: widgetType, widget_id: widgetId }),
        },
      }).catch(() => {
        /* 上层 createWindow 已保存过基础信息 */
      });
    }
    return win;
  });
}

export async function closeWindow(windowId: string): Promise<void> {
  const win = windows.get(windowId);
  if (win) {
    try {
      await win.close();
    } catch {
      /* already closed */
    }
    windows.delete(windowId);
  }
}

export function getOpenWindows(): Map<string, WebviewWindow> {
  return new Map(windows);
}

export async function setAlwaysOnTop(windowId: string, always: boolean): Promise<void> {
  const win = windows.get(windowId);
  if (win) await win.setAlwaysOnTop(always);
}

export async function setIgnoreCursorEvents(windowId: string, ignore: boolean): Promise<void> {
  const win = windows.get(windowId);
  if (win) await win.setIgnoreCursorEvents(ignore);
}

export async function toggleFullscreen(windowId: string): Promise<void> {
  const win = windows.get(windowId);
  if (win) {
    const isFs = await win.isFullscreen();
    await win.setFullscreen(!isFs);
  }
}
