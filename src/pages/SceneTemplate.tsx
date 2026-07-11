/**
 * Scene Template Page (PRD Section 6.2).
 *
 * Unified view: 5 preset scenes + custom scenes.
 * Users can preview, select, and create custom templates.
 */

import { BUILTIN_THEMES } from "../features/themes/themeEngine";
import { useState, useEffect } from "react";
import {
  getAllScenes,
  getCurrentScene,
  setCurrentScene,
  createCustomScene,
  deleteCustomScene,
  addWidgetToScene,
  type SceneConfig,
} from "../features/scene/sceneStore";
import { WIDGET_BY_TYPE, WIDGET_CATALOG } from "../widgets/catalog";
import { notify } from "../shared/notifications";
import "../widgets/widgets.css";
import "../styles/pages.css";

interface SceneTemplateProps {
  onBack: () => void;
  onEditScene: (scene: SceneConfig) => void;
}

export function SceneTemplate({ onBack, onEditScene }: SceneTemplateProps) {
  const [scenes, setScenes] = useState<SceneConfig[]>(getAllScenes());
  const [currentId, setCurrentId] = useState(getCurrentScene().id);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newTheme, setNewTheme] = useState("crt-terminal");
  const [showAddWidget, setShowAddWidget] = useState<string | null>(null);

  useEffect(() => {
    setScenes(getAllScenes());
  }, []);

  const handleSelect = (scene: SceneConfig) => {
    setCurrentId(scene.id);
    setCurrentScene(scene.id);
    setScenes(getAllScenes());
    notify("success", "已切换场景", scene.name);
  };

  const handleCreate = async () => {
    if (!newName.trim()) return;
    const scene = await createCustomScene(newName.trim(), newTheme);
    setScenes(getAllScenes());
    setNewName("");
    setShowCreate(false);
    notify("success", "场景已创建", scene.name);
  };

  const handleDelete = async (sceneId: string) => {
    if (!confirm("确定删除此场景？")) return;
    await deleteCustomScene(sceneId);
    setScenes(getAllScenes());
    setCurrentId(getCurrentScene().id);
    notify("info", "场景已删除", "");
  };

  const handleAddWidget = async (sceneId: string, widgetType: string) => {
    await addWidgetToScene(sceneId, widgetType);
    setScenes(getAllScenes());
    setShowAddWidget(null);
    notify("success", "组件已添加", WIDGET_BY_TYPE.get(widgetType)?.name || "");
  };

  return (
    <div className="app">
      <header className="app-header">
        <button className="header-btn" onClick={onBack}>
          ← 返回
        </button>
        <h1>场景模板</h1>
        <button className="header-btn scene-create-btn" onClick={() => setShowCreate(!showCreate)}>
          {showCreate ? "✕ 取消" : "+ 创建场景"}
        </button>
      </header>

      <main className="app-main">
        {/* Create form */}
        {showCreate && (
          <div className="scene-create-form">
            <input
              className="scene-create-input"
              placeholder="场景名称"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleCreate()}
              autoFocus
            />
            <select
              className="scene-create-select"
              value={newTheme}
              onChange={(e) => setNewTheme(e.target.value)}
            >
              {BUILTIN_THEMES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <button className="scene-create-confirm" onClick={handleCreate}>
              创建
            </button>
          </div>
        )}

        {/* Scene cards */}
        <div className="scene-template-grid">
          {scenes.map((scene) => {
            const isActive = scene.id === currentId;
            const theme = BUILTIN_THEMES.find((t) => t.id === scene.theme);

            return (
              <div key={scene.id} className={`scene-template-card ${isActive ? "active" : ""}`}>
                {/* Preview area */}
                <div
                  className="scene-preview"
                  style={{
                    background: theme?.vars["--bg-card"] || "#0c1428",
                    borderColor: theme?.vars["--border-bright"] || "rgba(0,229,255,0.2)",
                  }}
                >
                  <div className="scene-preview-grid">
                    {scene.widgets.slice(0, 9).map((slot, i) => {
                      const def = WIDGET_BY_TYPE.get(slot.widgetId);
                      return (
                        <div
                          key={i}
                          className="scene-preview-cell"
                          style={{
                            gridColumn: `${slot.x + 1} / span ${slot.w}`,
                            gridRow: `${slot.y + 1} / span ${slot.h}`,
                            background: theme?.vars["--bg-panel"] || "#0a1020",
                            borderColor: theme?.vars["--border"] || "rgba(255,255,255,0.08)",
                          }}
                        >
                          <span className="scene-preview-icon">{def?.icon || "?"}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Info */}
                <div className="scene-info">
                  <div className="scene-name">
                    {scene.isCustom && <span className="scene-custom-badge">自定义</span>}
                    {scene.name}
                  </div>
                  <div className="scene-desc">{scene.description}</div>
                  <div className="scene-meta">
                    <span>{scene.widgets.length} 个组件</span>
                    <span>·</span>
                    <span>{theme?.name || scene.theme}</span>
                  </div>
                </div>

                {/* Actions */}
                <div className="scene-actions">
                  <button
                    className="scene-action-btn scene-action-edit"
                    onClick={() => onEditScene(scene)}
                  >
                    编辑场景
                  </button>
                  <button
                    className="scene-action-btn scene-action-select"
                    onClick={() => handleSelect(scene)}
                  >
                    {isActive ? "✓ 当前" : "使用此场景"}
                  </button>
                  {scene.isCustom && (
                    <>
                      <button
                        className="scene-action-btn scene-action-add"
                        onClick={() =>
                          setShowAddWidget(showAddWidget === scene.id ? null : scene.id)
                        }
                      >
                        + 组件
                      </button>
                      <button
                        className="scene-action-btn scene-action-delete"
                        onClick={() => handleDelete(scene.id)}
                      >
                        🗑
                      </button>
                    </>
                  )}
                </div>

                {/* Add widget picker */}
                {showAddWidget === scene.id && (
                  <div className="scene-add-widget-picker">
                    {WIDGET_CATALOG.map((w) => (
                      <button
                        key={w.id}
                        className="scene-add-widget-option"
                        onClick={() => handleAddWidget(scene.id, w.type)}
                      >
                        {w.icon} {w.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
