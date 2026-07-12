export type AnimationLevel = "full" | "reduced" | "none";

export interface AppearanceSettings {
  animationLevel: AnimationLevel;
  transparency: boolean;
  lowPower: boolean;
}

export const DEFAULT_APPEARANCE_SETTINGS: AppearanceSettings = {
  animationLevel: "full",
  transparency: true,
  lowPower: false,
};

export function parseStoredString(value: string | undefined, fallback: string): string {
  if (value === undefined) return fallback;
  try {
    const parsed: unknown = JSON.parse(value);
    return typeof parsed === "string" ? parsed : fallback;
  } catch {
    return value;
  }
}

export function parseStoredBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  try {
    const parsed: unknown = JSON.parse(value);
    if (typeof parsed === "boolean") return parsed;
    if (parsed === "true") return true;
    if (parsed === "false") return false;
  } catch {
    if (value === "true") return true;
    if (value === "false") return false;
  }
  return fallback;
}

export function readAppearanceSettings(settings: Record<string, string>): AppearanceSettings {
  const animation = parseStoredString(
    settings.animation_level,
    DEFAULT_APPEARANCE_SETTINGS.animationLevel,
  );
  const animationLevel: AnimationLevel =
    animation === "reduced" || animation === "none" ? animation : "full";

  return {
    animationLevel,
    transparency: parseStoredBoolean(
      settings.transparency,
      DEFAULT_APPEARANCE_SETTINGS.transparency,
    ),
    lowPower: parseStoredBoolean(settings.low_power, DEFAULT_APPEARANCE_SETTINGS.lowPower),
  };
}

export function applyAppearanceSettings(settings: AppearanceSettings): void {
  const root = document.documentElement;
  root.dataset.animationLevel = settings.animationLevel;
  root.dataset.transparency = settings.transparency ? "enabled" : "disabled";
  root.dataset.lowPower = settings.lowPower ? "enabled" : "disabled";
}

export async function loadAndApplyAppearanceSettings(): Promise<AppearanceSettings> {
  let appearance = DEFAULT_APPEARANCE_SETTINGS;
  if (isTauri()) {
    const pairs = await invoke<[string, string][]>("list_settings");
    appearance = readAppearanceSettings(Object.fromEntries(pairs));
  }
  applyAppearanceSettings(appearance);
  return appearance;
}
import { invoke, isTauri } from "@tauri-apps/api/core";
