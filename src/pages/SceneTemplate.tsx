/**
 * Scene Template Page (PRD Section 6.2).
 *
 * Unified view: 5 preset scenes + custom scenes.
 * Users can preview, select, and create custom templates.
 */

import { BUILTIN_THEMES } from "../features/themes/themeEngine";
import { useState, useEffect, type CSSProperties } from "react";
import {
  getAllScenes,
  getCurrentScene,
  setCurrentScene,
  createCustomScene,
  deleteCustomScene,
  addWidgetToScene,
  removeWidgetFromScene,
  resizeWidgetInScene,
  canPlaceWidgetInScene,
  SCENE_GRID,
  SCENE_WIDGET_SIZES,
  type SceneWidgetSizeKey,
  type WidgetSlot,
  type SceneConfig,
} from "../features/scene/sceneStore";
import { WIDGET_BY_TYPE, WIDGET_CATALOG } from "../widgets/catalog";
import { notify } from "../shared/notifications";

interface SceneTemplateProps {
  onBack: () => void;
  onEditScene: (scene: SceneConfig) => void;
}

function getSlotSize(slot: WidgetSlot): SceneWidgetSizeKey | "custom" {
  const match = Object.entries(SCENE_WIDGET_SIZES).find(
    ([, preset]) => preset.w === slot.w && preset.h === slot.h,
  );
  return (match?.[0] as SceneWidgetSizeKey | undefined) ?? "custom";
}

export function SceneTemplate({ onBack, onEditScene }: SceneTemplateProps) {
  const [scenes, setScenes] = useState<SceneConfig[]>(getAllScenes());
  const [currentId, setCurrentId] = useState(getCurrentScene().id);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newTheme, setNewTheme] = useState("crt-terminal");
  const [showAddWidget, setShowAddWidget] = useState<string | null>(null);
  const [selectedSize, setSelectedSize] = useState<SceneWidgetSizeKey>("small");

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
    const added = await addWidgetToScene(sceneId, widgetType, selectedSize);
    if (!added) {
      notify("warning", "当前尺寸无法放入", "请选择更小的尺寸或先调整已有组件");
      return;
    }
    setScenes(getAllScenes());
    const size = SCENE_WIDGET_SIZES[selectedSize];
    notify(
      "success",
      "组件已添加",
      `${WIDGET_BY_TYPE.get(widgetType)?.name || ""} · ${size.label} ${size.detail}`,
    );
  };

  const handleResizeWidget = async (sceneId: string, slotId: string, size: SceneWidgetSizeKey) => {
    const resized = await resizeWidgetInScene(sceneId, slotId, size);
    if (!resized) {
      notify("warning", "没有足够空间", "组件尺寸保持不变");
      return;
    }
    setScenes(getAllScenes());
  };

  const handleRemoveWidget = async (sceneId: string, slotId: string) => {
    await removeWidgetFromScene(sceneId, slotId);
    setScenes(getAllScenes());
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
                    {scene.widgets.map((slot) => {
                      const def = WIDGET_BY_TYPE.get(slot.widgetId);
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
                          <span className="scene-preview-icon">{def?.icon || "?"}</span>
                          <span className="scene-preview-size">
                            {slot.w}×{slot.h}
                          </span>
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
                        onClick={() => {
                          setSelectedSize("small");
                          setShowAddWidget(showAddWidget === scene.id ? null : scene.id);
                        }}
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
                    <div className="scene-picker-heading">
                      <div>
                        <strong>选择组件尺寸</strong>
                        <span>4×3 网格 · 大小组件可自由组合</span>
                      </div>
                      <span className="scene-grid-usage">
                        {Math.min(
                          scene.widgets.reduce((total, slot) => total + slot.w * slot.h, 0),
                          SCENE_GRID.columns * SCENE_GRID.rows,
                        )}
                        /{SCENE_GRID.columns * SCENE_GRID.rows} 格
                      </span>
                    </div>

                    <div className="scene-size-options" role="group" aria-label="组件尺寸">
                      {Object.entries(SCENE_WIDGET_SIZES).map(([key, size]) => {
                        const sizeKey = key as SceneWidgetSizeKey;
                        const available = canPlaceWidgetInScene(scene, sizeKey);
                        return (
                          <button
                            key={key}
                            className={`scene-size-option ${selectedSize === key ? "active" : ""}`}
                            aria-pressed={selectedSize === key}
                            disabled={!available}
                            onClick={() => setSelectedSize(sizeKey)}
                          >
                            <span
                              className="scene-size-shape"
                              style={{ "--cols": size.w, "--rows": size.h } as CSSProperties}
                            />
                            <span>{size.label}</span>
                            <small>{size.detail}</small>
                          </button>
                        );
                      })}
                    </div>

                    <div className="scene-widget-options">
                      {WIDGET_CATALOG.map((widget) => (
                        <button
                          key={widget.id}
                          className="scene-add-widget-option"
                          disabled={!canPlaceWidgetInScene(scene, selectedSize)}
                          onClick={() => handleAddWidget(scene.id, widget.type)}
                        >
                          <span>{widget.icon}</span>
                          {widget.name}
                        </button>
                      ))}
                    </div>

                    {scene.widgets.length > 0 && (
                      <div className="scene-added-widgets">
                        <div className="scene-added-title">已添加 · 可随时调整尺寸</div>
                        {scene.widgets.map((slot) => {
                          const definition = WIDGET_BY_TYPE.get(slot.widgetId);
                          const sizeKey = getSlotSize(slot);
                          return (
                            <div key={slot.id} className="scene-added-row">
                              <span className="scene-added-name">
                                {definition?.icon || "?"} {definition?.name || slot.widgetId}
                              </span>
                              <select
                                className="scene-added-size"
                                aria-label={`调整${definition?.name || slot.widgetId}尺寸`}
                                value={sizeKey}
                                onChange={(event) => {
                                  if (event.target.value !== "custom") {
                                    handleResizeWidget(
                                      scene.id,
                                      slot.id,
                                      event.target.value as SceneWidgetSizeKey,
                                    );
                                  }
                                }}
                              >
                                {sizeKey === "custom" && (
                                  <option value="custom">
                                    自定义 {slot.w}×{slot.h}
                                  </option>
                                )}
                                {Object.entries(SCENE_WIDGET_SIZES).map(([key, size]) => (
                                  <option
                                    key={key}
                                    value={key}
                                    disabled={
                                      !canPlaceWidgetInScene(
                                        scene,
                                        key as SceneWidgetSizeKey,
                                        slot.id,
                                      )
                                    }
                                  >
                                    {size.label} · {size.detail}
                                  </option>
                                ))}
                              </select>
                              <button
                                className="scene-added-remove"
                                aria-label={`移除${definition?.name || slot.widgetId}`}
                                onClick={() => handleRemoveWidget(scene.id, slot.id)}
                              >
                                ×
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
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
