import { invoke } from "@tauri-apps/api/core";

// ── System Metrics ─────────────────────────────────────────────

export interface MemoryInfo {
  total: number;
  used: number;
  usage: number;
  total_display: string;
  used_display: string;
}

export async function getMemoryInfo(): Promise<MemoryInfo> {
  return invoke<MemoryInfo>("get_memory_info");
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

export async function getWidgetDefinition(id: string): Promise<WidgetDefinition> {
  return invoke<WidgetDefinition>("get_widget_definition", { id });
}

// ── App ────────────────────────────────────────────────────────

export async function getAppVersion(): Promise<string> {
  return invoke<string>("get_app_version");
}
