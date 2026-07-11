import { useEffect, useCallback, useRef, useState } from "react";
import { useEditorStore } from "./editorStore";
import { Canvas } from "./Canvas";
import { WidgetLibrary } from "./WidgetLibrary";
import { LayersPanel } from "./LayersPanel";
import { PropertiesPanel } from "./PropertiesPanel";
import { loadScene } from "../../shared/api/tauri";
import { replaceSceneWidgets, type SceneConfig } from "../scene/sceneStore";
import { WIDGET_BY_TYPE } from "../../widgets/catalog";
import "./editor.css";

interface SceneEditorProps {
  sceneId: string;
  initialScene?: SceneConfig;
  onClose?: () => void;
}

const GRID_CELL_SIZE = 200;

export function SceneEditor({ sceneId, initialScene, onClose }: SceneEditorProps) {
  const {
    sceneName,
    isDirty,
    isSaving,
    saveError,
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
    setScene,
    widgets,
    markSaved,
  } = useEditorStore();
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const fallbackMode = useRef(false);
  const initialSceneRef = useRef(initialScene);
  const widgetsRef = useRef(widgets);
  const isDirtyRef = useRef(isDirty);
  const onCloseRef = useRef(onClose);
  initialSceneRef.current = initialScene;
  widgetsRef.current = widgets;
  isDirtyRef.current = isDirty;
  onCloseRef.current = onClose;

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setLoadError(null);
    loadScene(sceneId)
      .then((scene) => {
        if (cancelled) return;
        fallbackMode.current = false;
        setScene(
          scene.scene_id,
          scene.scene_name,
          scene.widgets.map((widget) => ({
            id: widget.id,
            widget_type: widget.widget_type,
            name: widget.name,
            x: widget.x,
            y: widget.y,
            width: widget.width,
            height: widget.height,
            z_index: widget.z_index,
            rotation: widget.rotation,
            style_config: widget.style_config,
            data_config: widget.data_config,
            enabled: widget.enabled,
          })),
        );
        setIsLoading(false);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const fallback = initialSceneRef.current;
        if (fallback) {
          fallbackMode.current = true;
          setScene(
            fallback.id,
            fallback.name,
            fallback.widgets.map((widget, index) => ({
              id: widget.id,
              widget_type: widget.widgetId,
              name: WIDGET_BY_TYPE.get(widget.widgetId)?.name || widget.widgetId,
              x: widget.x * GRID_CELL_SIZE,
              y: widget.y * GRID_CELL_SIZE,
              width: widget.w * GRID_CELL_SIZE,
              height: widget.h * GRID_CELL_SIZE,
              z_index: index,
              rotation: 0,
              style_config: "{}",
              data_config: "{}",
              enabled: true,
            })),
          );
          setLoadError(null);
        } else {
          setLoadError(error instanceof Error ? error.message : String(error));
        }
        setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sceneId, setScene]);

  const handleSave = useCallback(async () => {
    if (!fallbackMode.current) {
      await saveScene();
      return;
    }
    await replaceSceneWidgets(
      sceneId,
      widgetsRef.current.map((widget) => ({
        id: widget.id,
        widgetId: widget.widget_type,
        x: Math.max(0, Math.round(widget.x / GRID_CELL_SIZE)),
        y: Math.max(0, Math.round(widget.y / GRID_CELL_SIZE)),
        w: Math.max(1, Math.round(widget.width / GRID_CELL_SIZE)),
        h: Math.max(1, Math.round(widget.height / GRID_CELL_SIZE)),
      })),
    );
    markSaved();
  }, [markSaved, saveScene, sceneId]);

  const handleClose = useCallback(() => {
    if (isDirtyRef.current && !window.confirm("当前场景有未保存的修改，确定要离开吗？")) return;
    onCloseRef.current?.();
  }, []);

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
        handleSave().catch(() => {});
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
      if (e.key === "Escape" && onCloseRef.current) {
        handleClose();
      }
    },
    [undo, redo, handleSave, handleClose, setZoom],
  );

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  // Auto-save every 30s if dirty
  // 用 useRef 持有 isDirty，避免每次 dirty 状态变化都重建 interval
  useEffect(() => {
    const timer = setInterval(() => {
      if (isDirtyRef.current) handleSave().catch(() => {});
    }, 30000);
    return () => clearInterval(timer);
  }, [handleSave]);

  return (
    <div className="scene-editor">
      {/* Top toolbar */}
      <div className="editor-toolbar">
        <div className="toolbar-left">
          {onClose && (
            <button className="toolbar-btn" onClick={handleClose}>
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
          <button className="toolbar-btn" aria-label="撤销" onClick={undo} title="撤销 (Ctrl+Z)">
            ↩
          </button>
          <button className="toolbar-btn" aria-label="重做" onClick={redo} title="重做 (Ctrl+Y)">
            ↪
          </button>
          <span className="toolbar-separator" />
          <button
            className={`toolbar-btn ${showGrid ? "active" : ""}`}
            aria-label="显示网格"
            aria-pressed={showGrid}
            onClick={toggleGrid}
            title="网格"
          >
            #
          </button>
          <button
            className={`toolbar-btn ${snapToGrid ? "active" : ""}`}
            aria-label="吸附网格"
            aria-pressed={snapToGrid}
            onClick={toggleSnap}
            title="吸附"
          >
            ⊞
          </button>
          <span className="toolbar-separator" />
          <button
            className="toolbar-btn"
            aria-label="缩小"
            onClick={() => setZoom(zoom - 0.1)}
            title="缩小"
          >
            −
          </button>
          <span className="toolbar-zoom">{Math.round(zoom * 100)}%</span>
          <button
            className="toolbar-btn"
            aria-label="放大"
            onClick={() => setZoom(zoom + 0.1)}
            title="放大"
          >
            +
          </button>
          <button
            className="toolbar-btn"
            aria-label="重置缩放"
            onClick={() => setZoom(1)}
            title="重置缩放"
          >
            1:1
          </button>
        </div>
        <div className="toolbar-right">
          <button
            className="toolbar-btn primary"
            onClick={() => handleSave().catch(() => {})}
            disabled={isSaving || isLoading || Boolean(loadError)}
          >
            {isSaving ? "保存中…" : "保存"}
          </button>
        </div>
      </div>

      {/* Main content: 3-panel layout */}
      {loadError && (
        <div className="editor-state error" role="alert">
          场景加载失败：{loadError}
        </div>
      )}
      {saveError && (
        <div className="editor-state error" role="alert">
          场景保存失败：{saveError}
        </div>
      )}
      {isLoading ? (
        <div className="editor-state" role="status">
          正在加载场景…
        </div>
      ) : (
        !loadError && (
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
        )
      )}
    </div>
  );
}
