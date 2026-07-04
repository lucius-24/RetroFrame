import { useEffect, useCallback, useRef } from "react";
import { useEditorStore } from "./editorStore";
import { Canvas } from "./Canvas";
import { WidgetLibrary } from "./WidgetLibrary";
import { LayersPanel } from "./LayersPanel";
import { PropertiesPanel } from "./PropertiesPanel";
import "./editor.css";

interface SceneEditorProps {
  sceneId: string;
  onClose?: () => void;
}

export function SceneEditor({ sceneId: _sceneId, onClose }: SceneEditorProps) {
  const {
    sceneName,
    isDirty,
    lastSavedAt,
    zoom,
    setZoom,
    undo,
    redo,
    saveScene,
    showGrid,
    toggleGrid,
    snapToGrid,
    toggleSnap,
  } = useEditorStore();

  // 用 useRef 持有最新 zoom，避免 handleKeyDown 依赖 zoom 导致
  // 每次缩放都重建 keydown listener（listener 重建会短暂漏掉按键）
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;

  // Keyboard shortcuts — 依赖数组只放稳定回调，zoom 通过 ref 读取
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      const ctrl = e.ctrlKey || e.metaKey;

      if (ctrl && e.key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      }
      if (ctrl && (e.key === "y" || (e.key === "z" && e.shiftKey))) {
        e.preventDefault();
        redo();
      }
      if (ctrl && e.key === "s") {
        e.preventDefault();
        saveScene();
      }
      if (ctrl && e.key === "=") {
        e.preventDefault();
        setZoom(zoomRef.current + 0.1);
      }
      if (ctrl && e.key === "-") {
        e.preventDefault();
        setZoom(zoomRef.current - 0.1);
      }
      if (ctrl && e.key === "0") {
        e.preventDefault();
        setZoom(1);
      }
    },
    [undo, redo, saveScene, setZoom],
  );

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  // Auto-save every 30s if dirty
  // 用 useRef 持有 isDirty，避免每次 dirty 状态变化都重建 interval
  const isDirtyRef = useRef(isDirty);
  isDirtyRef.current = isDirty;
  useEffect(() => {
    const timer = setInterval(() => {
      if (isDirtyRef.current) saveScene();
    }, 30000);
    return () => clearInterval(timer);
  }, [saveScene]);

  return (
    <div className="scene-editor">
      {/* Top toolbar */}
      <div className="editor-toolbar">
        <div className="toolbar-left">
          {onClose && (
            <button className="toolbar-btn" onClick={onClose}>
              ← 返回
            </button>
          )}
          <span className="toolbar-title">{sceneName}</span>
          {isDirty && <span className="toolbar-dirty">● 未保存</span>}
          {lastSavedAt && (
            <span className="toolbar-saved">
              已保存 {new Date(lastSavedAt).toLocaleTimeString()}
            </span>
          )}
        </div>
        <div className="toolbar-center">
          <button className="toolbar-btn" onClick={undo} title="撤销 (Ctrl+Z)">
            ↩
          </button>
          <button className="toolbar-btn" onClick={redo} title="重做 (Ctrl+Y)">
            ↪
          </button>
          <span className="toolbar-separator" />
          <button
            className={`toolbar-btn ${showGrid ? "active" : ""}`}
            onClick={toggleGrid}
            title="网格"
          >
            #
          </button>
          <button
            className={`toolbar-btn ${snapToGrid ? "active" : ""}`}
            onClick={toggleSnap}
            title="吸附"
          >
            ⊞
          </button>
          <span className="toolbar-separator" />
          <button
            className="toolbar-btn"
            onClick={() => setZoom(zoom - 0.1)}
            title="缩小"
          >
            −
          </button>
          <span className="toolbar-zoom">{Math.round(zoom * 100)}%</span>
          <button
            className="toolbar-btn"
            onClick={() => setZoom(zoom + 0.1)}
            title="放大"
          >
            +
          </button>
          <button
            className="toolbar-btn"
            onClick={() => setZoom(1)}
            title="重置缩放"
          >
            1:1
          </button>
        </div>
        <div className="toolbar-right">
          <button className="toolbar-btn primary" onClick={saveScene}>
            保存
          </button>
        </div>
      </div>

      {/* Main content: 3-panel layout */}
      <div className="editor-content">
        <div className="editor-left">
          <WidgetLibrary />
          <LayersPanel />
        </div>
        <div className="editor-center">
          <Canvas width={800} height={600} />
        </div>
        <div className="editor-right">
          <PropertiesPanel />
        </div>
      </div>
    </div>
  );
}
