import { useEffect, useState } from "react";
import { SceneBuilder } from "../features/scene/SceneBuilder";
import {
  deleteCustomScene,
  getAllScenes,
  getCurrentScene,
  renameCustomScene,
  setCurrentScene,
  type SceneConfig,
} from "../features/scene/sceneStore";
import { BUILTIN_THEMES } from "../features/themes/themeEngine";
import { WIDGET_BY_TYPE } from "../widgets/catalog";
import { notify } from "../shared/notifications";
import { getErrorMessage } from "../shared/errors";
import { PageHeader } from "../shared/PageHeader";

interface SceneTemplateProps {
  onBack: () => void;
  onSceneSelected?: (scene: SceneConfig) => void;
}

export function SceneTemplate({ onBack, onSceneSelected }: SceneTemplateProps) {
  const [scenes, setScenes] = useState<SceneConfig[]>(getAllScenes());
  const [currentId, setCurrentId] = useState(getCurrentScene().id);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [builderSeed, setBuilderSeed] = useState<SceneConfig | undefined>();
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [renameSaving, setRenameSaving] = useState(false);

  useEffect(() => {
    setScenes(getAllScenes());
    setCurrentId(getCurrentScene().id);
  }, []);

  const openBuilder = (scene?: SceneConfig) => {
    setBuilderSeed(scene);
    setBuilderOpen(true);
  };

  const selectScene = async (scene: SceneConfig) => {
    try {
      const selected = await setCurrentScene(scene.id);
      setCurrentId(selected.id);
      onSceneSelected?.(selected);
      notify("success", "场景已启用", selected.name);
    } catch (error) {
      notify("error", "场景启用失败", getErrorMessage(error), false);
    }
  };

  const deleteScene = async (scene: SceneConfig) => {
    if (!window.confirm(`确定删除“${scene.name}”吗？`)) return;
    try {
      await deleteCustomScene(scene.id);
      setScenes(getAllScenes());
      setCurrentId(getCurrentScene().id);
      notify("info", "场景已删除", scene.name);
    } catch (error) {
      notify("error", "场景删除失败", getErrorMessage(error), false);
    }
  };

  const beginRename = (scene: SceneConfig) => {
    setRenamingId(scene.id);
    setRenameValue(scene.name);
  };

  const cancelRename = () => {
    setRenamingId(null);
    setRenameValue("");
  };

  const submitRename = async (scene: SceneConfig) => {
    const nextName = renameValue.trim();
    if (!nextName) {
      notify("error", "名称不能为空", "请输入场景名称", false);
      return;
    }
    if (nextName === scene.name) {
      cancelRename();
      return;
    }

    setRenameSaving(true);
    try {
      const renamed = await renameCustomScene(scene.id, nextName);
      setScenes((current) => current.map((item) => (item.id === renamed.id ? renamed : item)));
      cancelRename();
      notify("success", "场景已重命名", renamed.name);
    } catch (error) {
      notify("error", "重命名失败", getErrorMessage(error), false);
    } finally {
      setRenameSaving(false);
    }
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
      <PageHeader
        title="场景"
        subtitle="选择、创建或编辑 4×3 场景布局"
        onBack={onBack}
        actions={
          <button className="header-btn scene-create-btn" onClick={() => openBuilder()}>
            ＋ 创建场景
          </button>
        }
      />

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
                    {renamingId === scene.id ? (
                      <form
                        className="scene-rename-form"
                        onSubmit={(event) => {
                          event.preventDefault();
                          void submitRename(scene);
                        }}
                      >
                        <input
                          autoFocus
                          className="scene-rename-input"
                          aria-label={`重命名${scene.name}`}
                          value={renameValue}
                          maxLength={40}
                          disabled={renameSaving}
                          onChange={(event) => setRenameValue(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === "Escape") cancelRename();
                          }}
                        />
                        <button
                          type="submit"
                          className="scene-rename-confirm"
                          aria-label="确认重命名"
                          disabled={renameSaving || !renameValue.trim()}
                        >
                          ✓
                        </button>
                        <button
                          type="button"
                          className="scene-rename-cancel"
                          aria-label="取消重命名"
                          disabled={renameSaving}
                          onClick={cancelRename}
                        >
                          ×
                        </button>
                      </form>
                    ) : (
                      <>
                        <span className="scene-name-text">{scene.name}</span>
                        {scene.isCustom && (
                          <button
                            type="button"
                            className="scene-rename-trigger"
                            aria-label={`重命名${scene.name}`}
                            title="重命名场景"
                            onClick={() => beginRename(scene)}
                          >
                            ✎
                          </button>
                        )}
                      </>
                    )}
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
