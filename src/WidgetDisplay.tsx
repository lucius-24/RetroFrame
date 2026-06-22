/**
 * Widget Display Window — standalone widget popup.
 *
 * Features:
 * - Hover to show controls, mouse away to hide
 * - Multiple size presets
 * - Frameless, draggable
 */

import { useEffect, useState, useRef } from "react";
import { WidgetRenderer } from "./widgets";
import { getWidgetDefinition } from "./shared/api/tauri";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { WIDGET_SIZES, type WidgetSizeKey } from "./features/scene/sceneStore";
import "./widgets/widgetDisplay.css";

export function WidgetDisplay() {
  const [widgetType, setWidgetType] = useState<string | null>(null);
  const [definition, setDefinition] = useState<any>(null);
  const [hovered, setHovered] = useState(false);
  const [showSizePicker, setShowSizePicker] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const type = params.get("widget");
    // setWidgetId removed
    setWidgetType(type);

    if (type) {
      getWidgetDefinition(type).then(setDefinition).catch(() => {});
    }
  }, []);

  const handleMouseEnter = () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    setHovered(true);
  };

  const handleMouseLeave = () => {
    hideTimer.current = setTimeout(() => {
      setHovered(false);
      setShowSizePicker(false);
    }, 300);
  };

  const handleClose = async () => {
    try {
      const win = getCurrentWindow();
      await win.close();
    } catch (e) {
      console.error("Close failed:", e);
    }
  };

  const handleResize = async (sizeKey: WidgetSizeKey) => {
    try {
      const size = WIDGET_SIZES[sizeKey];
      const win = getCurrentWindow();
      const { LogicalSize } = await import("@tauri-apps/api/dpi");
      await win.setSize(new LogicalSize(size.width, size.height));
      setShowSizePicker(false);
    } catch (e) {
      console.error("Resize failed:", e);
    }
  };

  if (!widgetType) {
    return <div className="widget-display-container">加载中...</div>;
  }

  return (
    <div
      className="widget-display-container"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* Drag bar — always present for dragging */}
      <div className="widget-drag-bar" data-tauri-drag-region>
        <span className="drag-dots">···</span>
      </div>

      {/* Hover controls */}
      {hovered && (
        <div className="widget-hover-controls">
          <button className="widget-ctrl-btn" onClick={handleClose} title="关闭">✕</button>
          <button className="widget-ctrl-btn" onClick={() => setShowSizePicker(!showSizePicker)} title="尺寸">⬜</button>
          {showSizePicker && (
            <div className="widget-size-picker">
              {Object.entries(WIDGET_SIZES).map(([key, size]) => (
                <button key={key} className="widget-size-btn" onClick={() => handleResize(key as WidgetSizeKey)}>
                  {size.label} {size.width}×{size.height}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Widget content */}
      <div className="widget-content">
        <WidgetRenderer
          widgetId={widgetType}
          
          config={definition?.default_config || "{}"}
          className=""
        />
      </div>
    </div>
  );
}
