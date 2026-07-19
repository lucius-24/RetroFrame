export type WidgetAppearance = "solid" | "frosted" | "liquid";

export const CODEX_USAGE_WIDGET = "com.retroframe.codex.usage";
export const LIQUID_GLASS_WIDGETS = new Set([
  CODEX_USAGE_WIDGET,
  "com.retroframe.weather",
  "com.retroframe.weather.hourly",
  "com.retroframe.system.cpu",
  "com.retroframe.system.memory",
  "com.retroframe.system.disk",
  "com.retroframe.system.network",
  "com.retroframe.system.uptime",
  "com.retroframe.clock.digital",
  "com.retroframe.date",
  "com.retroframe.clock.world",
  "com.retroframe.time.countdown",
  "com.retroframe.time.anniversary",
  "com.retroframe.time.pomodoro",
  "com.retroframe.stock",
  "com.retroframe.finance.exchange",
  "com.retroframe.finance.crypto",
  "com.retroframe.finance.fund",
  "com.retroframe.finance.gold",
  "com.retroframe.subscription",
  "com.retroframe.http_monitor",
  "com.retroframe.github",
  "com.retroframe.social.bilibili",
  "com.retroframe.social.youtube",
  "com.retroframe.productivity.todo",
  "com.retroframe.date.calendar.month",
  "com.retroframe.clock.lunar",
  "com.retroframe.time.stopwatch",
  "com.retroframe.clock.analog",
  "com.retroframe.clock.flip",
  "com.retroframe.music.spectrum",
]);

export function supportsLiquidGlass(widgetType: string | null): boolean {
  return widgetType != null && LIQUID_GLASS_WIDGETS.has(widgetType);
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
