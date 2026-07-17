/**
 * Scene store — widget sizes based on content density.
 *
 * 大卡片 2×2: 天气/股票/相册/像素/频谱/GitHub
 * 中卡片 2×1: 时钟/农历/世界时钟/订阅
 * 小卡片 1×1: CPU/内存/磁盘/网络/运行时间/日期/倒计时/纪念日/番茄钟/秒表
 */

import { invoke, isTauri } from "@tauri-apps/api/core";
import { applyTheme, BUILTIN_THEMES } from "../themes/themeEngine";
import { isRetiredWidgetType } from "../../widgets/catalog";

export interface WidgetSlot {
  id: string;
  widgetId: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SceneConfig {
  id: string;
  name: string;
  description: string;
  theme: string;
  widgets: WidgetSlot[];
  isCustom?: boolean;
}

export const SCENE_GRID = { columns: 4, rows: 3 } as const;

export const SCENE_WIDGET_SIZES = {
  small: { w: 1, h: 1, label: "小", detail: "1×1" },
  medium: { w: 2, h: 1, label: "中", detail: "2×1" },
  large: { w: 2, h: 2, label: "大", detail: "2×2" },
  wide: { w: 4, h: 1, label: "通栏", detail: "4×1" },
  tall: { w: 1, h: 2, label: "纵向", detail: "1×2" },
} as const;

export type SceneWidgetSizeKey = keyof typeof SCENE_WIDGET_SIZES;

export const BUILTIN_SCENES: SceneConfig[] = [
  {
    id: "default",
    name: "默认桌面",
    description: "天气(大) + 时钟(中) + 系统(小)",
    theme: "crt-terminal",
    widgets: [
      { id: "w1", widgetId: "com.retroframe.weather", x: 0, y: 0, w: 2, h: 2 },
      { id: "w2", widgetId: "com.retroframe.clock.flip", x: 2, y: 0, w: 2, h: 1 },
      { id: "w3", widgetId: "com.retroframe.date", x: 2, y: 1, w: 1, h: 1 },
      { id: "w4", widgetId: "com.retroframe.clock.lunar", x: 3, y: 1, w: 1, h: 1 },
      { id: "w5", widgetId: "com.retroframe.system.cpu", x: 0, y: 2, w: 1, h: 1 },
      { id: "w6", widgetId: "com.retroframe.system.memory", x: 1, y: 2, w: 1, h: 1 },
      { id: "w7", widgetId: "com.retroframe.system.network", x: 2, y: 2, w: 1, h: 1 },
      { id: "w8", widgetId: "com.retroframe.system.disk", x: 3, y: 2, w: 1, h: 1 },
    ],
  },
  {
    id: "stock-ticker",
    name: "复古股票机",
    description: "股票(大) + 时钟(中) + 监控(小)",
    theme: "retro-70",
    widgets: [
      { id: "w1", widgetId: "com.retroframe.stock", x: 0, y: 0, w: 2, h: 2 },
      { id: "w2", widgetId: "com.retroframe.clock.digital", x: 2, y: 0, w: 2, h: 1 },
      { id: "w3", widgetId: "com.retroframe.weather", x: 2, y: 1, w: 2, h: 1 },
      { id: "w4", widgetId: "com.retroframe.system.cpu", x: 0, y: 2, w: 1, h: 1 },
      { id: "w5", widgetId: "com.retroframe.system.memory", x: 1, y: 2, w: 1, h: 1 },
      { id: "w6", widgetId: "com.retroframe.github", x: 2, y: 2, w: 2, h: 1 },
    ],
  },
  {
    id: "space-capsule",
    name: "太空舱时钟",
    description: "时钟(大) + 日期(中) + 系统(小)",
    theme: "space-console",
    widgets: [
      { id: "w1", widgetId: "com.retroframe.clock.analog", x: 0, y: 0, w: 2, h: 2 },
      { id: "w2", widgetId: "com.retroframe.clock.world", x: 2, y: 0, w: 2, h: 1 },
      { id: "w3", widgetId: "com.retroframe.date", x: 2, y: 1, w: 1, h: 1 },
      { id: "w4", widgetId: "com.retroframe.clock.lunar", x: 3, y: 1, w: 1, h: 1 },
      { id: "w5", widgetId: "com.retroframe.system.cpu", x: 0, y: 2, w: 1, h: 1 },
      { id: "w6", widgetId: "com.retroframe.system.memory", x: 1, y: 2, w: 1, h: 1 },
      { id: "w7", widgetId: "com.retroframe.system.disk", x: 2, y: 2, w: 1, h: 1 },
      { id: "w8", widgetId: "com.retroframe.system.uptime", x: 3, y: 2, w: 1, h: 1 },
    ],
  },
  {
    id: "crt-monitor",
    name: "CRT 系统监视器",
    description: "时钟(中) + 系统(小) 全监控",
    theme: "crt-terminal",
    widgets: [
      { id: "w1", widgetId: "com.retroframe.clock.flip", x: 0, y: 0, w: 2, h: 1 },
      { id: "w2", widgetId: "com.retroframe.date", x: 2, y: 0, w: 1, h: 1 },
      { id: "w3", widgetId: "com.retroframe.system.uptime", x: 3, y: 0, w: 1, h: 1 },
      { id: "w4", widgetId: "com.retroframe.system.cpu", x: 0, y: 1, w: 1, h: 1 },
      { id: "w5", widgetId: "com.retroframe.system.memory", x: 1, y: 1, w: 1, h: 1 },
      { id: "w6", widgetId: "com.retroframe.system.network", x: 2, y: 1, w: 1, h: 1 },
      { id: "w7", widgetId: "com.retroframe.system.disk", x: 3, y: 1, w: 1, h: 1 },
      { id: "w8", widgetId: "com.retroframe.http_monitor", x: 0, y: 2, w: 2, h: 1 },
      { id: "w9", widgetId: "com.retroframe.github", x: 2, y: 2, w: 2, h: 1 },
    ],
  },
  {
    id: "pixel-weather",
    name: "像素天气站",
    description: "天气(大) + 像素(大) + 效率(小)",
    theme: "pixel-arcade",
    widgets: [
      { id: "w1", widgetId: "com.retroframe.weather", x: 0, y: 0, w: 2, h: 2 },
      { id: "w2", widgetId: "com.retroframe.pixel", x: 2, y: 0, w: 2, h: 2 },
      { id: "w3", widgetId: "com.retroframe.clock.digital", x: 0, y: 2, w: 1, h: 1 },
      { id: "w4", widgetId: "com.retroframe.date", x: 1, y: 2, w: 1, h: 1 },
      { id: "w5", widgetId: "com.retroframe.time.pomodoro", x: 2, y: 2, w: 1, h: 1 },
      { id: "w6", widgetId: "com.retroframe.time.stopwatch", x: 3, y: 2, w: 1, h: 1 },
    ],
  },
];

export const WIDGET_SIZES = {
  small: { width: 240, height: 160, label: "小" },
  medium: { width: 380, height: 240, label: "中" },
  large: { width: 560, height: 360, label: "大" },
  wide: { width: 640, height: 200, label: "宽" },
  tall: { width: 300, height: 480, label: "高" },
};

export type WidgetSizeKey = keyof typeof WIDGET_SIZES;

const cloneScenes = (scenes: SceneConfig[]) =>
  scenes.map((scene) => ({
    ...scene,
    widgets: scene.widgets.map((widget) => ({ ...widget })),
  }));

function withoutRetiredWidgets(scene: SceneConfig): SceneConfig {
  return {
    ...scene,
    widgets: scene.widgets.filter((widget) => !isRetiredWidgetType(widget.widgetId)),
  };
}

let allScenes: SceneConfig[] = cloneScenes(BUILTIN_SCENES);
let currentSceneId = "default";
let listeners: Array<(scene: SceneConfig) => void> = [];
let overriddenBuiltInIds = new Set<string>();

export function getAllScenes(): SceneConfig[] {
  // UI consumers need a new snapshot after every mutation. Returning the
  // mutable backing array makes React bail out of consecutive setState calls
  // because the reference has not changed.
  return cloneScenes(allScenes);
}
export function getCurrentScene(): SceneConfig {
  return allScenes.find((s) => s.id === currentSceneId) || allScenes[0];
}

export function setCurrentScene(sceneId: string) {
  currentSceneId = sceneId;
  const scene = getCurrentScene();
  const theme = BUILTIN_THEMES.find((t) => t.id === scene.theme);
  if (theme) applyTheme(theme);
  listeners.forEach((l) => l(scene));
  invoke("set_setting", { key: "current_scene", value: JSON.stringify(sceneId) }).catch(() => {});
}

export function onSceneChange(listener: (scene: SceneConfig) => void) {
  listeners.push(listener);
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}

export async function createCustomScene(name: string, theme: string): Promise<SceneConfig> {
  const scene: SceneConfig = {
    id: `custom-${Date.now()}`,
    name,
    description: "自定义场景",
    theme,
    widgets: [],
    isCustom: true,
  };
  allScenes.push(scene);
  await saveCustomScenes();
  return scene;
}

export interface CustomSceneInput {
  id?: string;
  name: string;
  description?: string;
  theme: string;
  widgets: WidgetSlot[];
}

/** Persist a complete custom-scene draft in one operation. */
export async function saveCustomScene(input: CustomSceneInput): Promise<SceneConfig> {
  const existing = input.id ? allScenes.find((scene) => scene.id === input.id) : undefined;
  if (existing && !existing.isCustom) {
    throw new Error("Built-in scenes cannot be overwritten");
  }

  const scene: SceneConfig = existing || {
    id: `custom-${Date.now()}`,
    name: "",
    description: "",
    theme: input.theme,
    widgets: [],
    isCustom: true,
  };
  scene.name = input.name.trim();
  scene.description = input.description?.trim() || `自定义组合 · ${input.widgets.length} 个组件`;
  scene.theme = input.theme;
  scene.widgets = input.widgets.map((widget) => ({ ...widget }));
  scene.isCustom = true;

  if (!existing) allScenes.push(scene);
  await saveCustomScenes();
  if (scene.id === currentSceneId) listeners.forEach((listener) => listener(scene));
  return cloneScenes([scene])[0];
}

function rectanglesOverlap(a: Pick<WidgetSlot, "x" | "y" | "w" | "h">, b: WidgetSlot) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function findAvailableSlot(widgets: WidgetSlot[], w: number, h: number) {
  for (let y = 0; y <= SCENE_GRID.rows - h; y += 1) {
    for (let x = 0; x <= SCENE_GRID.columns - w; x += 1) {
      const candidate = { x, y, w, h };
      if (!widgets.some((widget) => rectanglesOverlap(candidate, widget))) return { x, y };
    }
  }
  return null;
}

export function canPlaceWidgetInScene(
  scene: SceneConfig,
  size: SceneWidgetSizeKey,
  excludingSlotId?: string,
) {
  const preset = SCENE_WIDGET_SIZES[size];
  const widgets = excludingSlotId
    ? scene.widgets.filter((widget) => widget.id !== excludingSlotId)
    : scene.widgets;
  return findAvailableSlot(widgets, preset.w, preset.h) !== null;
}

export async function addWidgetToScene(
  sceneId: string,
  widgetId: string,
  size: SceneWidgetSizeKey = "small",
): Promise<boolean> {
  const scene = allScenes.find((s) => s.id === sceneId);
  if (!scene) return false;
  const preset = SCENE_WIDGET_SIZES[size];
  const position = findAvailableSlot(scene.widgets, preset.w, preset.h);
  if (!position) return false;
  scene.widgets.push({
    id: `w-${Date.now()}-${scene.widgets.length}`,
    widgetId,
    ...position,
    w: preset.w,
    h: preset.h,
  });
  await saveCustomScenes();
  if (sceneId === currentSceneId) listeners.forEach((l) => l(scene));
  return true;
}

export async function resizeWidgetInScene(
  sceneId: string,
  slotId: string,
  size: SceneWidgetSizeKey,
): Promise<boolean> {
  const scene = allScenes.find((item) => item.id === sceneId);
  const widget = scene?.widgets.find((item) => item.id === slotId);
  if (!scene || !widget) return false;
  const preset = SCENE_WIDGET_SIZES[size];
  const otherWidgets = scene.widgets.filter((item) => item.id !== slotId);
  const currentPlacement = { x: widget.x, y: widget.y, w: preset.w, h: preset.h };
  const fitsAtCurrentPosition =
    currentPlacement.x + preset.w <= SCENE_GRID.columns &&
    currentPlacement.y + preset.h <= SCENE_GRID.rows &&
    !otherWidgets.some((item) => rectanglesOverlap(currentPlacement, item));
  const position = fitsAtCurrentPosition
    ? { x: widget.x, y: widget.y }
    : findAvailableSlot(otherWidgets, preset.w, preset.h);
  if (!position) return false;
  Object.assign(widget, position, { w: preset.w, h: preset.h });
  await saveCustomScenes();
  if (sceneId === currentSceneId) listeners.forEach((listener) => listener(scene));
  return true;
}

export async function removeWidgetFromScene(sceneId: string, slotId: string) {
  const scene = allScenes.find((s) => s.id === sceneId);
  if (!scene) return;
  scene.widgets = scene.widgets.filter((w) => w.id !== slotId);
  await saveCustomScenes();
  if (sceneId === currentSceneId) listeners.forEach((l) => l(scene));
}

export async function replaceSceneWidgets(sceneId: string, widgets: WidgetSlot[]) {
  const scene = allScenes.find((item) => item.id === sceneId);
  if (!scene) throw new Error(`Scene not found: ${sceneId}`);
  scene.widgets = widgets.map((widget) => ({ ...widget }));
  if (BUILTIN_SCENES.some((builtin) => builtin.id === sceneId)) {
    overriddenBuiltInIds.add(sceneId);
    const overrides = allScenes.filter((item) => overriddenBuiltInIds.has(item.id));
    await invoke("set_setting", { key: "scene_overrides", value: JSON.stringify(overrides) });
  } else {
    await saveCustomScenes();
  }
  if (sceneId === currentSceneId) listeners.forEach((listener) => listener(scene));
}

export async function deleteCustomScene(sceneId: string) {
  allScenes = allScenes.filter((s) => s.id !== sceneId);
  if (currentSceneId === sceneId) setCurrentScene("default");
  await saveCustomScenes();
}

async function saveCustomScenes() {
  const custom = allScenes.filter((s) => s.isCustom);
  try {
    await invoke("set_setting", { key: "custom_scenes", value: JSON.stringify(custom) });
  } catch (e) {
    console.error("Save failed:", e);
  }
}

async function loadCustomScenes() {
  allScenes = cloneScenes(BUILTIN_SCENES);
  try {
    const data = await invoke<string>("get_setting", { key: "custom_scenes" });
    if (data) {
      const custom: SceneConfig[] = JSON.parse(data);
      const cleanedCustom = custom.map((s) =>
        withoutRetiredWidgets({
          ...s,
          widgets: s.widgets.map((widget) => ({ ...widget })),
          isCustom: true,
        }),
      );
      allScenes = [...cloneScenes(BUILTIN_SCENES), ...cleanedCustom];
      if (
        cleanedCustom.some((scene, index) => scene.widgets.length !== custom[index].widgets.length)
      ) {
        await invoke("set_setting", {
          key: "custom_scenes",
          value: JSON.stringify(cleanedCustom),
        });
      }
    }
  } catch {
    allScenes = cloneScenes(BUILTIN_SCENES);
  }

  try {
    const data = await invoke<string>("get_setting", { key: "scene_overrides" });
    const overrides: SceneConfig[] = data ? JSON.parse(data) : [];
    const cleanedOverrides = overrides.map(withoutRetiredWidgets);
    overriddenBuiltInIds = new Set(cleanedOverrides.map((scene) => scene.id));
    const overrideMap = new Map(cleanedOverrides.map((scene) => [scene.id, scene]));
    allScenes = allScenes.map((scene) => {
      const override = overrideMap.get(scene.id);
      return override
        ? withoutRetiredWidgets({ ...scene, ...override, isCustom: scene.isCustom })
        : scene;
    });
    if (
      cleanedOverrides.some(
        (scene, index) => scene.widgets.length !== overrides[index].widgets.length,
      )
    ) {
      await invoke("set_setting", {
        key: "scene_overrides",
        value: JSON.stringify(cleanedOverrides),
      });
    }
  } catch {
    overriddenBuiltInIds = new Set();
  }
}

export async function initScene() {
  if (!isTauri()) {
    currentSceneId = "default";
    const previewTheme = BUILTIN_THEMES.find((theme) => theme.id === getCurrentScene().theme);
    if (previewTheme) applyTheme(previewTheme);
    return;
  }
  try {
    await loadCustomScenes();
  } catch (e) {
    console.error("Failed to load custom scenes:", e);
    allScenes = cloneScenes(BUILTIN_SCENES);
  }

  try {
    const saved = await invoke<string>("get_setting", { key: "current_scene" });
    if (saved) {
      const id = JSON.parse(saved);
      const found = allScenes.find((s) => s.id === id);
      if (found && found.widgets.length > 0) {
        currentSceneId = id;
      } else {
        currentSceneId = "default";
      }
    }
  } catch (e) {
    console.error("Failed to load current scene:", e);
    currentSceneId = "default";
  }

  const scene = getCurrentScene();
  if (!scene || scene.widgets.length === 0) {
    currentSceneId = "default";
  }

  const theme = BUILTIN_THEMES.find((t) => t.id === getCurrentScene().theme);
  if (theme) applyTheme(theme);
}
