export type WidgetWindowLayer = "desktop" | "normal" | "top";

export const WIDGET_WINDOW_LAYER_LABELS: Record<WidgetWindowLayer, string> = {
  desktop: "桌面层",
  normal: "普通窗口层",
  top: "置顶层",
};

export function restoreWidgetWindowLayer(config: Record<string, unknown>): WidgetWindowLayer {
  if (config.desktopLayer === true) return "desktop";
  return config.alwaysOnTop === false ? "normal" : "top";
}

export function nextWidgetWindowLayer(layer: WidgetWindowLayer): WidgetWindowLayer {
  if (layer === "top") return "desktop";
  if (layer === "desktop") return "normal";
  return "top";
}
