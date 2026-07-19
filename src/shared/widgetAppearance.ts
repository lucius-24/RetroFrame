export type WidgetAppearance = "solid" | "frosted" | "liquid";

export const CODEX_USAGE_WIDGET = "com.retroframe.codex.usage";

export function supportsLiquidGlass(widgetType: string | null): boolean {
  return widgetType === CODEX_USAGE_WIDGET;
}

export function defaultWidgetAppearance(widgetType: string | null): WidgetAppearance {
  return supportsLiquidGlass(widgetType) ? "liquid" : "frosted";
}

export function normalizeWidgetAppearance(
  value: unknown,
  widgetType: string | null,
): WidgetAppearance {
  if (value === "solid" || value === "frosted") return value;
  if (value === "liquid" && supportsLiquidGlass(widgetType)) return value;
  return defaultWidgetAppearance(widgetType);
}

export function nextWidgetAppearance(
  current: WidgetAppearance,
  widgetType: string | null,
): WidgetAppearance {
  if (!supportsLiquidGlass(widgetType)) {
    return current === "solid" ? "frosted" : "solid";
  }

  if (current === "liquid") return "frosted";
  if (current === "frosted") return "solid";
  return "liquid";
}

export const WIDGET_APPEARANCE_LABELS: Record<WidgetAppearance, string> = {
  liquid: "液态玻璃",
  frosted: "毛玻璃",
  solid: "不透明",
};
