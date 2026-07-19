export type MarketColorMode = "mainland" | "international";
export type MarketMovement = "up" | "down" | "flat";

export const DEFAULT_MARKET_COLOR_MODE: MarketColorMode = "mainland";

export function parseMarketColorMode(value: string): MarketColorMode {
  return value === "international" ? "international" : "mainland";
}

export function getMarketMovement(value: number): MarketMovement {
  if (value > 0) return "up";
  if (value < 0) return "down";
  return "flat";
}

export function getMarketArrow(movement: MarketMovement): "▲" | "▼" | "—" {
  if (movement === "up") return "▲";
  if (movement === "down") return "▼";
  return "—";
}

export function getPercentageChange(current: number, previous: number): number {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous === 0) return 0;
  return ((current - previous) / previous) * 100;
}
