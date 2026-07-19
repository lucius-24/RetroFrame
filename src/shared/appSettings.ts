import { invoke, isTauri } from "@tauri-apps/api/core";
import { emit, listen, type UnlistenFn } from "@tauri-apps/api/event";
import {
  DEFAULT_MARKET_COLOR_MODE,
  parseMarketColorMode,
  type MarketColorMode,
} from "./marketColors";

export type AnimationLevel = "full" | "reduced" | "none";
const MARKET_COLOR_MODE_EVENT = "market-color-mode-changed";

export interface AppearanceSettings {
  animationLevel: AnimationLevel;
  transparency: boolean;
  lowPower: boolean;
  marketColorMode: MarketColorMode;
}

export const DEFAULT_APPEARANCE_SETTINGS: AppearanceSettings = {
  animationLevel: "full",
  transparency: true,
  lowPower: false,
  marketColorMode: DEFAULT_MARKET_COLOR_MODE,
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
    marketColorMode: parseMarketColorMode(
      parseStoredString(settings.market_color_mode, DEFAULT_MARKET_COLOR_MODE),
    ),
  };
}

export function applyAppearanceSettings(settings: AppearanceSettings): void {
  const root = document.documentElement;
  root.dataset.animationLevel = settings.animationLevel;
  root.dataset.transparency = settings.transparency ? "enabled" : "disabled";
  root.dataset.lowPower = settings.lowPower ? "enabled" : "disabled";
  applyMarketColorMode(settings.marketColorMode);
}

function applyMarketColorMode(mode: MarketColorMode): void {
  document.documentElement.dataset.marketColorMode = mode;
}

export async function broadcastMarketColorMode(mode: MarketColorMode): Promise<void> {
  if (!isTauri()) return;
  await emit(MARKET_COLOR_MODE_EVENT, mode);
}

export async function listenForMarketColorMode(): Promise<UnlistenFn> {
  if (!isTauri()) return () => undefined;
  return listen<string>(MARKET_COLOR_MODE_EVENT, (event) => {
    applyMarketColorMode(parseMarketColorMode(event.payload));
  });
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
