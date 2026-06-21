/**
 * Widget display page — renders a single widget in its own window.
 * Dragging via Tauri startDragging() API.
 */

import { useEffect, useState, useRef } from "react";
import { WidgetRenderer } from "./widgets";
import { getWidgetDefinition } from "./shared/api/tauri";
import { applyTheme, BUILTIN_THEMES } from "./features/themes/themeEngine";
import { getCurrentWindow } from "@tauri-apps/api/window";
import "./widgets/widgets.css";
import "./widgets/widgetDisplay.css";

function parseParams() {
  const params = new URLSearchParams(window.location.search);
  const widget = params.get("widget");
  if (!widget) return null;
  return { widgetType: widget, widgetId: params.get("id") || "default" };
}

export function WidgetDisplay() {
  const params = parseParams();
  const [config, setConfig] = useState<Record<string, unknown>>({});
  const dragRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    applyTheme(BUILTIN_THEMES[1]);
    if (params) {
      getWidgetDefinition(params.widgetType).then((def) => {
        try { setConfig(JSON.parse(def.default_config || "{}")); }
        catch { setConfig({}); }
      }).catch(() => setConfig({}));
    }
  }, []);

  // Manual drag via Tauri API
  useEffect(() => {
    const el = dragRef.current;
    if (!el) return;

    const handleMouseDown = async (e: MouseEvent) => {
      e.preventDefault();
      try {
        const win = getCurrentWindow();
        await win.startDragging();
      } catch (err) {
        console.error("startDragging failed:", err);
      }
    };

    el.addEventListener("mousedown", handleMouseDown);
    return () => el.removeEventListener("mousedown", handleMouseDown);
  }, []);

  if (!params) {
    return <div style={{ color: "#ff4466", padding: 24, fontFamily: "monospace" }}>Missing ?widget= parameter</div>;
  }

  return (
    <div className="widget-display-container">
      <div className="widget-drag-bar" ref={dragRef}>
        <div className="widget-drag-dots">···</div>
      </div>
      <div className="widget-content">
        <WidgetRenderer widgetId={params.widgetType} config={config} />
      </div>
    </div>
  );
}
