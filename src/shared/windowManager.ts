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
  stateConfig?: Record<string, unknown>;
}

const windows = new Map<string, WebviewWindow>();

export interface OpenWindowResult {
  window: WebviewWindow | null;
  alreadyOpen: boolean;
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

async function openWindow(opts: CreateWindowOpts): Promise<OpenWindowResult> {
  // Restored windows are created by Rust before the frontend map exists, so
  // query both the local cache and Tauri's live window registry.
  const existing = windows.get(opts.windowId) ?? (await WebviewWindow.getByLabel(opts.windowId));
  if (existing) {
    try {
      // A restored desktop-layer window can remain attached to coordinates
      // belonging to a disconnected monitor. Rescue it before focusing so an
      // "already added" action always reveals the existing widget.
      if (opts.mode === "widget") {
        await invoke("ensure_widget_window_visible", {
          windowLabel: opts.windowId,
        }).catch(() => false);
      }
      await existing.setFocus();
      windows.set(opts.windowId, existing);
      return { window: existing, alreadyOpen: true };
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
        config: JSON.stringify(merged.stateConfig ?? { mode: opts.mode }),
      },
    });

    return { window: win, alreadyOpen: false };
  } catch (err) {
    console.error(`[WindowManager] Failed to create ${opts.windowId}:`, err);
    return { window: null, alreadyOpen: false };
  }
}

export async function createWindow(opts: CreateWindowOpts): Promise<WebviewWindow | null> {
  return (await openWindow(opts)).window;
}

function widgetWindowOptions(
  widgetId: string,
  widgetType: string,
  opts?: Partial<CreateWindowOpts>,
): CreateWindowOpts {
  const windowId = `widget-${widgetId}`;
  return {
    windowId,
    mode: "widget",
    title: widgetType,
    url: `index.html?widget=${encodeURIComponent(widgetType)}&id=${encodeURIComponent(widgetId)}`,
    stateConfig: {
      mode: "widget",
      widget_type: widgetType,
      widget_id: widgetId,
      restore_on_start: true,
    },
    ...opts,
  };
}

export async function openWidgetWindow(
  widgetId: string,
  widgetType: string,
  opts?: Partial<CreateWindowOpts>,
): Promise<OpenWindowResult> {
  return openWindow(widgetWindowOptions(widgetId, widgetType, opts));
}

export async function createWidgetWindow(
  widgetId: string,
  widgetType: string,
  opts?: Partial<CreateWindowOpts>,
): Promise<WebviewWindow | null> {
  return (await openWidgetWindow(widgetId, widgetType, opts)).window;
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
