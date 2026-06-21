import { useEffect } from "react";
import { useSceneStore } from "./sceneStore";
import { WidgetErrorBoundary } from "./WidgetErrorBoundary";
import { WidgetRenderer } from "../../widgets";
import type { WidgetInstance } from "./sceneStore";

interface SceneRuntimeProps {
  sceneId?: string;
  className?: string;
}

function parseConfig(json: string): Record<string, unknown> {
  try {
    return JSON.parse(json);
  } catch {
    return {};
  }
}

function WidgetSlot({ widget }: { widget: WidgetInstance }) {
  if (!widget.enabled) return null;

  const styleConfig = parseConfig(widget.style_config);
  const dataConfig = parseConfig(widget.data_config);

  const mergedConfig = { ...dataConfig, ...styleConfig };

  return (
    <div
      className="widget-slot"
      style={{
        position: "absolute",
        left: widget.x,
        top: widget.y,
        width: widget.width,
        height: widget.height,
        zIndex: widget.z_index,
        transform: widget.rotation ? `rotate(${widget.rotation}deg)` : undefined,
      }}
    >
      <WidgetErrorBoundary widgetId={widget.widget_type}>
        <WidgetRenderer
          widgetId={widget.widget_type}
          config={mergedConfig}
          className="scene-widget"
        />
      </WidgetErrorBoundary>
    </div>
  );
}

export function SceneRuntime({ sceneId, className = "" }: SceneRuntimeProps) {
  const { activeScene, sceneState, error, loadScene, unloadScene } =
    useSceneStore();

  useEffect(() => {
    if (sceneId) {
      loadScene(sceneId);
    }
    return () => {
      unloadScene();
    };
  }, [sceneId, loadScene, unloadScene]);

  if (sceneState === "loading") {
    return (
      <div className={`scene-runtime loading ${className}`}>
        <span>加载中...</span>
      </div>
    );
  }

  if (sceneState === "error") {
    return (
      <div className={`scene-runtime error ${className}`}>
        <span>场景加载失败: {error}</span>
        {sceneId && (
          <button onClick={() => loadScene(sceneId)}>重试</button>
        )}
      </div>
    );
  }

  if (!activeScene) {
    return (
      <div className={`scene-runtime empty ${className}`}>
        <span>未选择场景</span>
      </div>
    );
  }

  const bgConfig = parseConfig(activeScene.background_config);

  return (
    <div
      className={`scene-runtime active ${className}`}
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        overflow: "hidden",
        background: (bgConfig.color as string) || "transparent",
      }}
    >
      <div className="scene-widgets">
        {activeScene.widgets.map((widget) => (
          <WidgetSlot key={widget.id} widget={widget} />
        ))}
      </div>
    </div>
  );
}
