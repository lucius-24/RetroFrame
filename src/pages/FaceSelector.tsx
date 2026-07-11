/**
 * Face Selector (PRD Section 6.2).
 *
 * Shows available faces and allows switching between them.
 * Each face is a themed combination of widgets with a specific layout.
 */

import { useState } from "react";
import { BUILTIN_FACES, type Face } from "../features/faces/faceEngine";
import { applyTheme, BUILTIN_THEMES } from "../features/themes/themeEngine";
import { WidgetRenderer } from "../widgets";
import "../widgets/widgets.css";
import "../styles/pages.css";

interface FaceSelectorProps {
  onBack: () => void;
  onThemeChange: (idx: number) => void;
}

export function FaceSelector({ onBack, onThemeChange }: FaceSelectorProps) {
  const [selectedFace, setSelectedFace] = useState<Face | null>(null);

  const selectFace = (face: Face) => {
    setSelectedFace(face);

    // Apply the face's theme
    const themeIdx = BUILTIN_THEMES.findIndex((t) => t.id === face.theme);
    if (themeIdx >= 0) {
      onThemeChange(themeIdx);
      applyTheme(BUILTIN_THEMES[themeIdx]);
    }
  };

  if (selectedFace) {
    return (
      <div className="app">
        <header className="app-header">
          <button className="header-btn" onClick={() => setSelectedFace(null)}>
            ← 返回
          </button>
          <h1>
            {selectedFace.icon} {selectedFace.name}
          </h1>
          <span />
        </header>
        <main className="app-main">
          <div className="face-grid">
            {selectedFace.widgets.map((w, i) => (
              <div key={i} className="widget-card">
                <WidgetRenderer widgetId={w.widgetId} config={w.config || {}} />
              </div>
            ))}
          </div>
          <div className="status-bar">
            <span className="status-dot" /> FACE: {selectedFace.name.toUpperCase()}
            <span className="status-sep">│</span> WIDGETS: {selectedFace.widgets.length}
            <span className="status-sep">│</span> THEME: {selectedFace.theme.toUpperCase()}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="app-header">
        <button className="header-btn" onClick={onBack}>
          ← 返回
        </button>
        <h1>场景模板</h1>
        <span />
      </header>
      <main className="app-main">
        <div className="face-list">
          {BUILTIN_FACES.map((face) => (
            <div key={face.id} className="face-card" onClick={() => selectFace(face)}>
              <div className="face-icon">{face.icon}</div>
              <div className="face-info">
                <div className="face-name">{face.name}</div>
                <div className="face-desc">{face.description}</div>
                <div className="face-meta">
                  <span className="face-theme">{face.theme}</span>
                  <span className="face-count">{face.widgets.length} 组件</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
