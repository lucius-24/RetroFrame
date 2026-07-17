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
  return allScenes;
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

export async function addWidgetToScene(sceneId: string, widgetId: string) {
  const scene = allScenes.find((s) => s.id === sceneId);
  if (!scene || scene.widgets.length >= 9) return;
  const maxY = scene.widgets.reduce((max, w) => Math.max(max, w.y + w.h), 0);
  const lastRow = scene.widgets.filter((w) => w.y + w.h === maxY);
  let nextX = lastRow.reduce((sum, w) => sum + w.w, 0);
  let nextY = maxY > 0 ? maxY - 1 : 0;
  if (nextX >= 4) {
    nextX = 0;
    nextY = maxY;
  }
  scene.widgets.push({ id: `w-${Date.now()}`, widgetId, x: nextX, y: nextY, w: 1, h: 1 });
  await saveCustomScenes();
  if (sceneId === currentSceneId) listeners.forEach((l) => l(scene));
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
