import { invoke } from "@tauri-apps/api/core";

export async function loadMarketList<T>(
  key: string,
  fallback: T[],
  validate: (value: unknown) => value is T,
): Promise<T[]> {
  try {
    const raw = await invoke<string>("get_setting", { key });
    const parsed: unknown = JSON.parse(raw || "null");
    return Array.isArray(parsed) && parsed.every(validate) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export async function saveMarketList<T>(key: string, rows: T[]): Promise<void> {
  await invoke("set_setting", { key, value: JSON.stringify(rows) });
}

export function isMarketBase(value: unknown): value is { code: string; name: string } {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.code === "string" && typeof row.name === "string";
}
