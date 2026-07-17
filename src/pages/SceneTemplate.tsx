import { useEffect, useState } from "react";
import { SceneBuilder } from "../features/scene/SceneBuilder";
import {
  deleteCustomScene,
  getAllScenes,
  getCurrentScene,
  setCurrentScene,
  type SceneConfig,
} from "../features/scene/sceneStore";
import { BUILTIN_THEMES } from "../features/themes/themeEngine";
import { WIDGET_BY_TYPE } from "../widgets/catalog";
import { notify } from "../shared/notifications";

interface SceneTemplateProps {
  onBack: () => void;
}

export function SceneTemplate({ onBack }: SceneTemplateProps) {
  const [scenes, setScenes] = useState<SceneConfig[]>(getAllScenes());
  const [currentId, setCurrentId] = useState(getCurrentScene().id);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [builderSeed, setBuilderSeed] = useState<SceneConfig | undefined>();

  useEffect(() => {
    setScenes(getAllScenes());
    setCurrentId(getCurrentScene().id);
  }, []);

  const openBuilder = (scene?: SceneConfig) => {
    setBuilderSeed(scene);
    setBuilderOpen(true);
  };

  const selectScene = (scene: SceneConfig) => {
    setCurrentScene(scene.id);
    setCurrentId(scene.id);
    notify("success", "场景已启用", scene.name);
  };

  const deleteScene = async (scene: SceneConfig) => {
    if (!window.confirm(`确定删除“${scene.name}”吗？`)) return;
    await deleteCustomScene(scene.id);
    setScenes(getAllScenes());
    setCurrentId(getCurrentScene().id);
    notify("info", "场景已删除", scene.name);
  };

  if (builderOpen) {
    return (
      <SceneBuilder
        initialScene={builderSeed}
        onCancel={() => {
          setBuilderOpen(false);
          setBuilderSeed(undefined);
        }}
        onSaved={(saved, activated) => {
          setScenes(getAllScenes());
          if (activated) setCurrentId(saved.id);
          setBuilderOpen(false);
          setBuilderSeed(undefined);
          notify("success", activated ? "场景已保存并启用" : "场景已保存", saved.name);
        }}
      />
    );
  }

  return (
    <div className="app scene-template-page">
      <header className="app-header">
        <button className="header-btn" onClick={onBack}>
          ← 返回
        </button>
        <div className="scene-page-title">
          <h1>场景模板</h1>
          <span>选择现有场景，或进入统一编排器创建自己的 4×3 布局</span>
        </div>
        <button className="header-btn scene-create-btn" onClick={() => openBuilder()}>
          ＋ 创建场景
        </button>
      </header>

      <main className="app-main">
        <div className="scene-template-grid">
          {scenes.map((scene) => {
            const active = scene.id === currentId;
            const theme = BUILTIN_THEMES.find((item) => item.id === scene.theme);
            const usage = scene.widgets.reduce((total, widget) => total + widget.w * widget.h, 0);
            return (
              <article key={scene.id} className={`scene-template-card ${active ? "active" : ""}`}>
                <div
                  className="scene-preview"
                  style={{
                    background: theme?.vars["--bg-card"] || "#0c1428",
                    borderColor: theme?.vars["--border-bright"] || "rgba(0,229,255,0.2)",
                  }}
                >
                  <div className="scene-preview-grid">
                    {scene.widgets.map((slot) => {
                      const widget = WIDGET_BY_TYPE.get(slot.widgetId);
                      return (
                        <div
                          key={slot.id}
                          className="scene-preview-cell"
                          style={{
                            gridColumn: `${slot.x + 1} / span ${slot.w}`,
                            gridRow: `${slot.y + 1} / span ${slot.h}`,
                            background: theme?.vars["--bg-panel"] || "#0a1020",
                            borderColor: theme?.vars["--border"] || "rgba(255,255,255,0.08)",
                          }}
                        >
                          <span className="scene-preview-icon">{widget?.icon || "?"}</span>
                          <span className="scene-preview-size">
                            {slot.w}×{slot.h}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  {active && <span className="scene-active-flag">当前使用</span>}
                </div>

                <div className="scene-info">
                  <div className="scene-name">
                    {scene.isCustom ? (
                      <span className="scene-custom-badge">自定义</span>
                    ) : (
                      <span className="scene-template-badge">内置模板</span>
                    )}
                    {scene.name}
                  </div>
                  <div className="scene-desc">{scene.description}</div>
                  <div className="scene-meta">
                    <span>{scene.widgets.length} 个组件</span>
                    <span>·</span>
                    <span>{usage}/12 格</span>
                    <span>·</span>
                    <span>{theme?.name || scene.theme}</span>
                  </div>
                </div>

                <div className="scene-actions scene-actions-refined">
                  <button
                    className="scene-action-btn scene-action-select"
                    onClick={() => selectScene(scene)}
                  >
                    {active ? "✓ 正在使用" : "启用场景"}
                  </button>
                  <button
                    className="scene-action-btn scene-action-edit"
                    onClick={() => openBuilder(scene)}
                  >
                    {scene.isCustom ? "编辑布局" : "以此创建"}
                  </button>
                  {scene.isCustom && (
                    <button
                      className="scene-action-btn scene-action-delete"
                      onClick={() => deleteScene(scene)}
                      aria-label={`删除${scene.name}`}
                    >
                      删除
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </main>
    </div>
  );
}
