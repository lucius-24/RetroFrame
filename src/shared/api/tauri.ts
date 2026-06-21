import { invoke } from "@tauri-apps/api/core";

// ── System Metrics ─────────────────────────────────────────────

export interface SystemMetrics {
  cpu_usage: number;
  memory_total: number;
  memory_used: number;
  memory_usage: number;
  uptime: number;
  timestamp: string;
}

export interface MemoryInfo {
  total: number;
  used: number;
  usage: number;
  total_display: string;
  used_display: string;
}

export async function getSystemMetrics(): Promise<SystemMetrics> {
  return invoke<SystemMetrics>("get_system_metrics");
}

export async function getMemoryInfo(): Promise<MemoryInfo> {
  return invoke<MemoryInfo>("get_memory_info");
}

export async function getCpuCores(): Promise<number> {
  return invoke<number>("get_cpu_cores");
}

// ── Scenes ─────────────────────────────────────────────────────

export interface Scene {
  id: string;
  name: string;
  description: string;
  thumbnail: string | null;
  layout_mode: string;
  monitor_id: string | null;
  background_config: string;
  automation_config: string;
  is_default: boolean;
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface SceneWithWidgets {
  scene_id: string;
  scene_name: string;
  description: string;
  layout_mode: string;
  monitor_id: string | null;
  background_config: string;
  widgets: WidgetInstance[];
}

export interface WidgetInstance {
  id: string;
  scene_id: string;
  widget_type: string;
  plugin_id: string | null;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  z_index: number;
  rotation: number;
  style_config: string;
  data_config: string;
  behavior_config: string;
  window_config: string;
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

export async function listScenes(): Promise<Scene[]> {
  return invoke<Scene[]>("list_scenes");
}

export async function loadScene(sceneId: string): Promise<SceneWithWidgets> {
  return invoke<SceneWithWidgets>("load_scene", { sceneId });
}

// ── Widget Definitions ─────────────────────────────────────────

export interface WidgetDefinition {
  id: string;
  name: string;
  category: string;
  version: string;
  source: string;
  manifest: string;
  default_config: string;
  installed_at: string;
}

export async function listWidgetDefinitions(
  category?: string,
): Promise<WidgetDefinition[]> {
  return invoke<WidgetDefinition[]>("list_widget_definitions", { category });
}

export async function getWidgetDefinition(
  id: string,
): Promise<WidgetDefinition> {
  return invoke<WidgetDefinition>("get_widget_definition", { id });
}

// ── App ────────────────────────────────────────────────────────

export async function getAppVersion(): Promise<string> {
  return invoke<string>("get_app_version");
}
