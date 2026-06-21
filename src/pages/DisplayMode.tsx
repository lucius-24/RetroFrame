/**
 * Display Mode (PRD Section 3, Goal #2).
 *
 * Fullscreen presentation mode for secondary monitors.
 * Hides all UI chrome, shows only widgets.
 */

import { useState, useEffect } from "react";
import { WidgetRenderer } from "../widgets";
import { applyTheme, BUILTIN_THEMES } from "../features/themes/themeEngine";
import "../widgets/widgets.css";

interface DisplayModeProps {
  widgets: string[];
  theme?: string;
  className?: string;
}

export function DisplayMode({ widgets, theme = "crt-terminal", className = "" }: DisplayModeProps) {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    // Apply theme
    const idx = BUILTIN_THEMES.findIndex(t => t.id === theme);
    if (idx >= 0) applyTheme(BUILTIN_THEMES[idx]);

    // Update clock
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, [theme]);

  return (
    <div className={`display-mode ${className}`}>
      <div className="display-grid">
        {widgets.map((widgetId, i) => (
          <div key={i} className="display-widget">
            <WidgetRenderer widgetId={widgetId} />
          </div>
        ))}
      </div>
      <div className="display-footer">
        <span className="display-time">
          {time.toLocaleTimeString("zh-CN", { hour12: false })}
        </span>
        <span className="display-label">RETROFRAME DISPLAY</span>
      </div>
    </div>
  );
}
