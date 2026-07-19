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
let initializationPromise: Promise<void> | null = null;
let selectionRevision = 0;

export function getAllScenes(): SceneConfig[] {
  // UI consumers need a new snapshot after every mutation. Returning the
  // mutable backing array makes React bail out of consecutive setState calls
  // because the reference has not changed.
  return cloneScenes(allScenes);
}
export function getCurrentScene(): SceneConfig {
  return allScenes.find((s) => s.id === currentSceneId) || allScenes[0];
}

function publishScene(scene: SceneConfig) {
  const snapshot = cloneScenes([scene])[0];
  listeners.forEach((listener) => listener(snapshot));
  return snapshot;
}

export async function setCurrentScene(sceneId: string): Promise<SceneConfig> {
  const scene = allScenes.find((item) => item.id === sceneId);
  if (!scene) return cloneScenes([getCurrentScene()])[0];

  await invoke("set_setting", { key: "current_scene", value: JSON.stringify(sceneId) });
  currentSceneId = sceneId;
  selectionRevision += 1;
  const theme = BUILTIN_THEMES.find((t) => t.id === scene.theme);
  if (theme) applyTheme(theme);
  const snapshot = publishScene(scene);
  return snapshot;
}

export function onSceneChange(listener: (scene: SceneConfig) => void) {
  listeners.push(listener);
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}

export async function renameCustomScene(sceneId: string, name: string): Promise<SceneConfig> {
  const scene = allScenes.find((item) => item.id === sceneId);
  if (!scene) throw new Error("Scene not found");
  if (!scene.isCustom) throw new Error("Built-in scenes cannot be renamed");

  const nextName = name.trim();
  if (!nextName) throw new Error("Scene name cannot be empty");

  const previousName = scene.name;
  scene.name = nextName;
  try {
    await saveCustomScenes();
  } catch (error) {
    scene.name = previousName;
    throw error;
  }
  if (scene.id === currentSceneId) listeners.forEach((listener) => listener(scene));
  return cloneScenes([scene])[0];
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
  const previousScenes = cloneScenes(allScenes);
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
  try {
    await saveCustomScenes();
  } catch (error) {
    allScenes = previousScenes;
    throw error;
  }
  if (scene.id === currentSceneId) listeners.forEach((listener) => listener(scene));
  return cloneScenes([scene])[0];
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

/** Persist the active visual theme as part of the scene itself. */
export async function updateSceneTheme(sceneId: string, themeId: string): Promise<SceneConfig> {
  const scene = allScenes.find((item) => item.id === sceneId);
  if (!scene) throw new Error(`Scene not found: ${sceneId}`);
  if (!BUILTIN_THEMES.some((theme) => theme.id === themeId)) {
    throw new Error(`Theme not found: ${themeId}`);
  }
  if (scene.theme === themeId) return cloneScenes([scene])[0];

  const previousTheme = scene.theme;
  const wasOverridden = overriddenBuiltInIds.has(sceneId);
  scene.theme = themeId;
  try {
    if (BUILTIN_SCENES.some((builtin) => builtin.id === sceneId)) {
      overriddenBuiltInIds.add(sceneId);
      const overrides = allScenes.filter((item) => overriddenBuiltInIds.has(item.id));
      await invoke("set_setting", { key: "scene_overrides", value: JSON.stringify(overrides) });
    } else {
      await saveCustomScenes();
    }
  } catch (error) {
    scene.theme = previousTheme;
    if (!wasOverridden) overriddenBuiltInIds.delete(sceneId);
    throw error;
  }

  return sceneId === currentSceneId ? publishScene(scene) : cloneScenes([scene])[0];
}

export async function deleteCustomScene(sceneId: string) {
  const scene = allScenes.find((item) => item.id === sceneId);
  if (!scene?.isCustom) throw new Error("Custom scene not found");

  const previousScenes = cloneScenes(allScenes);
  const previousSceneId = currentSceneId;
  allScenes = allScenes.filter((item) => item.id !== sceneId);
  try {
    await saveCustomScenes();
    if (previousSceneId === sceneId) await setCurrentScene("default");
  } catch (error) {
    allScenes = previousScenes;
    currentSceneId = previousSceneId;
    // A failed current-scene write may follow a successful custom-scene write.
    // Restore both persisted values on a best-effort basis before surfacing the error.
    await Promise.allSettled([
      saveCustomScenes(),
      invoke("set_setting", {
        key: "current_scene",
        value: JSON.stringify(previousSceneId),
      }),
    ]);
    throw error;
  }
}

async function saveCustomScenes() {
  const custom = allScenes.filter((s) => s.isCustom);
  await invoke("set_setting", { key: "custom_scenes", value: JSON.stringify(custom) });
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

async function initializeScene() {
  const revisionAtStart = selectionRevision;

  if (!isTauri()) {
    if (selectionRevision === revisionAtStart) currentSceneId = "default";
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
    // A user choice made while initialization was reading persisted settings
    // always wins over the older value from disk.
    if (selectionRevision === revisionAtStart && saved) {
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
    if (selectionRevision === revisionAtStart) currentSceneId = "default";
  }

  const scene = getCurrentScene();
  if (!scene || scene.widgets.length === 0) {
    currentSceneId = "default";
  }

  const theme = BUILTIN_THEMES.find((t) => t.id === getCurrentScene().theme);
  if (theme) applyTheme(theme);
}

/**
 * Initialize once per application lifetime. React StrictMode mounts effects
 * twice in development; sharing this promise prevents two stale database reads
 * from racing with a user's scene selection.
 */
export function initScene(): Promise<void> {
  if (!initializationPromise) initializationPromise = initializeScene();
  return initializationPromise;
}
