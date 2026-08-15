import { useMemo, useState, type CSSProperties } from "react";
import { BUILTIN_THEMES } from "../themes/themeEngine";
import { AppSelect } from "../../shared/AppSelect";
import { WIDGET_BY_TYPE, WIDGET_CATALOG, WIDGET_CATEGORIES } from "../../widgets/catalog";
import {
  BUILTIN_SCENES,
  SCENE_WIDGET_SIZES,
  saveCustomScene,
  setCurrentScene,
  type SceneConfig,
  type SceneWidgetSizeKey,
  type WidgetSlot,
} from "./sceneStore";
import {
  addDraftWidget,
  cloneDraftWidgets,
  findDraftPosition,
  getDraftSizeKey,
  getDraftUsage,
  moveDraftWidget,
  repackDraftWidgets,
  resizeDraftWidget,
} from "./sceneDraft";
import "./sceneBuilder.css";

interface SceneBuilderProps {
  initialScene?: SceneConfig;
  onCancel: () => void;
  onSaved: (scene: SceneConfig, activated: boolean) => void;
}

const STEP_LABELS = ["基础设置", "编排组件", "确认保存"];

export function SceneBuilder({ initialScene, onCancel, onSaved }: SceneBuilderProps) {
  const isEditing = Boolean(initialScene?.isCustom);
  const initialTemplate = initialScene && !initialScene.isCustom ? initialScene : undefined;
  const [step, setStep] = useState(isEditing ? 2 : 1);
  const [name, setName] = useState(
    isEditing ? initialScene!.name : initialTemplate ? `${initialTemplate.name} 副本` : "我的场景",
  );
  const [theme, setTheme] = useState(initialScene?.theme || "crt-terminal");
  const [sourceId, setSourceId] = useState(initialTemplate?.id || "blank");
  const [widgets, setWidgets] = useState<WidgetSlot[]>(
    initialScene ? cloneDraftWidgets(initialScene.widgets) : [],
  );
  const [selectedSize, setSelectedSize] = useState<SceneWidgetSizeKey>("small");
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(widgets[0]?.id || null);
  const [category, setCategory] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  const usage = getDraftUsage(widgets);
  const selectedSlot = widgets.find((widget) => widget.id === selectedSlotId) || null;
  const filteredWidgets = useMemo(
    () =>
      WIDGET_CATALOG.filter(
        (widget) =>
          (!category || widget.category === category) &&
          (!search.trim() || widget.name.toLowerCase().includes(search.trim().toLowerCase())),
      ),
    [category, search],
  );

  const chooseTemplate = (scene?: SceneConfig) => {
    setSourceId(scene?.id || "blank");
    setTheme(scene?.theme || "crt-terminal");
    setWidgets(scene ? cloneDraftWidgets(scene.widgets) : []);
    setSelectedSlotId(null);
    setMessage("");
    if (scene) setName(`${scene.name} 副本`);
  };

  const addWidget = (widgetId: string) => {
    const next = addDraftWidget(widgets, widgetId, selectedSize);
    if (!next) {
      setMessage("当前尺寸没有足够空间，请选择更小尺寸或调整现有组件。");
      return;
    }
    setWidgets(next);
    setSelectedSlotId(next[next.length - 1].id);
    setMessage("");
  };

  const resizeWidget = (slotId: string, size: SceneWidgetSizeKey) => {
    const next = resizeDraftWidget(widgets, slotId, size);
    if (!next) {
      setMessage("目标尺寸无法放入当前布局，原尺寸已保留。");
      return;
    }
    setWidgets(next);
    setMessage("");
  };

  const moveSelected = (dx: number, dy: number) => {
    if (!selectedSlot) return;
    const next = moveDraftWidget(
      widgets,
      selectedSlot.id,
      selectedSlot.x + dx,
      selectedSlot.y + dy,
    );
    if (!next) {
      setMessage("该方向没有可用空间。");
      return;
    }
    setWidgets(next);
    setMessage("");
  };

  const removeSelected = () => {
    if (!selectedSlot) return;
    setWidgets((current) => current.filter((widget) => widget.id !== selectedSlot.id));
    setSelectedSlotId(null);
    setMessage("");
  };

  const autoArrange = () => {
    const packed = repackDraftWidgets(widgets);
    if (packed) setWidgets(packed);
    setMessage(packed ? "组件已按从大到小的当前顺序重新排列。" : "无法重新排列当前组件。");
  };

  const handleSave = async (activate: boolean) => {
    if (!name.trim() || widgets.length === 0) return;
    setSaving(true);
    setMessage("");
    try {
      const scene = await saveCustomScene({
        id: isEditing ? initialScene!.id : undefined,
        name,
        theme,
        widgets,
      });
      if (activate) await setCurrentScene(scene.id);
      onSaved(scene, activate);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "场景保存失败");
      setSaving(false);
    }
  };

  return (
    <div className="scene-builder" role="dialog" aria-modal="true" aria-label="场景编排器">
      <header className="scene-builder-header">
        <div>
          <span className="scene-builder-kicker">SCENE COMPOSER / 4×3</span>
          <h2>{isEditing ? `编辑 · ${initialScene!.name}` : "创建新场景"}</h2>
        </div>
        <button className="scene-builder-close" onClick={onCancel} aria-label="关闭场景编排器">
          ×
        </button>
      </header>

      <ol className="scene-builder-steps" aria-label="创建步骤">
        {STEP_LABELS.map((label, index) => {
          const number = index + 1;
          return (
            <li key={label} className={step === number ? "active" : step > number ? "done" : ""}>
              <span>{step > number ? "✓" : number}</span>
              {label}
            </li>
          );
        })}
      </ol>

      <main className="scene-builder-main">
        {step === 1 && (
          <section className="scene-builder-setup">
            <div className="scene-builder-fields">
              <label>
                <span>场景名称</span>
                <input value={name} onChange={(event) => setName(event.target.value)} autoFocus />
              </label>
              <label>
                <span>界面主题</span>
                <AppSelect
                  ariaLabel="界面主题"
                  value={theme}
                  options={BUILTIN_THEMES.map((item) => ({ value: item.id, label: item.name }))}
                  onChange={setTheme}
                  renderOption={(o) => (
                    <>
                      <span className="app-select-swatch" data-theme={o.value} aria-hidden="true" />
                      <span className="app-select-name">{o.label}</span>
                    </>
                  )}
                />
              </label>
            </div>

            <div className="scene-builder-section-title">
              <div>
                <strong>选择起点</strong>
                <span>从空白画布开始，或复制一套可继续修改的内置布局</span>
              </div>
            </div>
            <div className="scene-starter-grid">
              <button
                className={`scene-starter-card ${sourceId === "blank" ? "active" : ""}`}
                onClick={() => chooseTemplate()}
              >
                <span className="scene-starter-blank">＋</span>
                <strong>空白场景</strong>
                <small>从 0 开始编排</small>
              </button>
              {BUILTIN_SCENES.map((scene) => (
                <button
                  key={scene.id}
                  className={`scene-starter-card ${sourceId === scene.id ? "active" : ""}`}
                  onClick={() => chooseTemplate(scene)}
                >
                  <SceneMiniGrid scene={scene} />
                  <strong>{scene.name}</strong>
                  <small>
                    {scene.widgets.length} 个组件 · {scene.description}
                  </small>
                </button>
              ))}
            </div>
          </section>
        )}

        {step === 2 && (
          <section className="scene-compose-layout">
            <div className="scene-compose-stage">
              <div className="scene-compose-toolbar">
                <div>
                  <strong>{name || "未命名场景"}</strong>
                  <span>
                    {usage}/12 格 · {widgets.length} 个组件
                  </span>
                </div>
                <button onClick={autoArrange} disabled={widgets.length < 2}>
                  自动整理
                </button>
              </div>
              <div className="scene-compose-canvas" aria-label="4×3 场景画布">
                {Array.from({ length: 12 }, (_, index) => (
                  <span key={index} className="scene-compose-cell" />
                ))}
                {widgets.map((slot) => {
                  const definition = WIDGET_BY_TYPE.get(slot.widgetId);
                  return (
                    <button
                      key={slot.id}
                      className={`scene-compose-widget ${selectedSlotId === slot.id ? "selected" : ""}`}
                      style={{
                        gridColumn: `${slot.x + 1} / span ${slot.w}`,
                        gridRow: `${slot.y + 1} / span ${slot.h}`,
                      }}
                      onClick={() => setSelectedSlotId(slot.id)}
                      aria-label={`选择${definition?.name || slot.widgetId}`}
                    >
                      <span className="scene-compose-widget-icon">{definition?.icon || "?"}</span>
                      <strong>{definition?.name || slot.widgetId}</strong>
                      <small>
                        {slot.w}×{slot.h}
                      </small>
                    </button>
                  );
                })}
              </div>

              {selectedSlot && (
                <div className="scene-selection-bar">
                  <div>
                    <span>{WIDGET_BY_TYPE.get(selectedSlot.widgetId)?.icon}</span>
                    <strong>{WIDGET_BY_TYPE.get(selectedSlot.widgetId)?.name}</strong>
                  </div>
                  <AppSelect
                    ariaLabel="调整选中组件尺寸"
                    value={getDraftSizeKey(selectedSlot) || "small"}
                    options={Object.entries(SCENE_WIDGET_SIZES).map(([key, size]) => ({
                      value: key,
                      label: `${size.label} · ${size.detail}`,
                    }))}
                    onChange={(v) => resizeWidget(selectedSlot.id, v as SceneWidgetSizeKey)}
                  />
                  <div className="scene-move-pad" aria-label="移动选中组件">
                    <button onClick={() => moveSelected(-1, 0)} aria-label="向左移动">
                      ←
                    </button>
                    <button onClick={() => moveSelected(0, -1)} aria-label="向上移动">
                      ↑
                    </button>
                    <button onClick={() => moveSelected(0, 1)} aria-label="向下移动">
                      ↓
                    </button>
                    <button onClick={() => moveSelected(1, 0)} aria-label="向右移动">
                      →
                    </button>
                  </div>
                  <button className="scene-remove-selected" onClick={removeSelected}>
                    移除
                  </button>
                </div>
              )}
            </div>

            <aside className="scene-compose-library">
              <div className="scene-library-heading">
                <strong>添加组件</strong>
                <span>先选尺寸，再选择组件</span>
              </div>
              <div className="scene-builder-sizes" role="group" aria-label="新组件尺寸">
                {Object.entries(SCENE_WIDGET_SIZES).map(([key, size]) => {
                  const sizeKey = key as SceneWidgetSizeKey;
                  const available = Boolean(findDraftPosition(widgets, size));
                  return (
                    <button
                      key={key}
                      className={selectedSize === key ? "active" : ""}
                      disabled={!available}
                      onClick={() => setSelectedSize(sizeKey)}
                    >
                      <span
                        className="scene-builder-size-shape"
                        style={{ "--w": size.w, "--h": size.h } as CSSProperties}
                      />
                      <strong>{size.label}</strong>
                      <small>{size.detail}</small>
                    </button>
                  );
                })}
              </div>
              <input
                className="scene-library-search"
                aria-label="搜索场景组件"
                placeholder="搜索组件…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <div className="scene-library-categories">
                <button className={!category ? "active" : ""} onClick={() => setCategory(null)}>
                  全部
                </button>
                {WIDGET_CATEGORIES.map((item) => (
                  <button
                    key={item}
                    className={category === item ? "active" : ""}
                    onClick={() => setCategory(category === item ? null : item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
              <div className="scene-library-list">
                {filteredWidgets.map((widget) => (
                  <button
                    key={widget.id}
                    disabled={!findDraftPosition(widgets, SCENE_WIDGET_SIZES[selectedSize])}
                    onClick={() => addWidget(widget.type)}
                  >
                    <span>{widget.icon}</span>
                    <strong>{widget.name}</strong>
                    <small>＋ {SCENE_WIDGET_SIZES[selectedSize].detail}</small>
                  </button>
                ))}
              </div>
            </aside>
          </section>
        )}

        {step === 3 && (
          <section className="scene-builder-review">
            <div className="scene-review-preview">
              <SceneMiniGrid scene={{ id: "draft", name, description: "", theme, widgets }} />
            </div>
            <div className="scene-review-details">
              <span className="scene-builder-kicker">READY TO SAVE</span>
              <h3>{name}</h3>
              <dl>
                <div>
                  <dt>主题</dt>
                  <dd>{BUILTIN_THEMES.find((item) => item.id === theme)?.name}</dd>
                </div>
                <div>
                  <dt>组件</dt>
                  <dd>{widgets.length} 个</dd>
                </div>
                <div>
                  <dt>占用</dt>
                  <dd>{usage}/12 格</dd>
                </div>
              </dl>
              <p>保存后仍可从场景页面继续编辑。选择“保存并启用”会立即切换到此场景。</p>
            </div>
          </section>
        )}
      </main>

      {message && (
        <div className="scene-builder-message" role="status">
          {message}
        </div>
      )}
      <footer className="scene-builder-footer">
        <button
          onClick={step === 1 || (isEditing && step === 2) ? onCancel : () => setStep(step - 1)}
        >
          {step === 1 || (isEditing && step === 2) ? "取消" : "上一步"}
        </button>
        <span>修改只保存在草稿中，完成前不会影响现有场景</span>
        {step < 3 ? (
          <button
            className="primary"
            disabled={(step === 1 && !name.trim()) || (step === 2 && widgets.length === 0)}
            onClick={() => setStep(step + 1)}
          >
            {step === 1 ? "开始编排" : "检查并保存"} →
          </button>
        ) : (
          <div className="scene-save-actions">
            <button disabled={saving} onClick={() => handleSave(false)}>
              仅保存
            </button>
            <button className="primary" disabled={saving} onClick={() => handleSave(true)}>
              {saving ? "保存中…" : "保存并启用"}
            </button>
          </div>
        )}
      </footer>
    </div>
  );
}

function SceneMiniGrid({ scene }: { scene: SceneConfig }) {
  return (
    <span className="scene-mini-grid" aria-hidden="true">
      {scene.widgets.map((slot) => (
        <span
          key={slot.id}
          style={{
            gridColumn: `${slot.x + 1} / span ${slot.w}`,
            gridRow: `${slot.y + 1} / span ${slot.h}`,
          }}
        >
          {WIDGET_BY_TYPE.get(slot.widgetId)?.icon || "?"}
        </span>
      ))}
    </span>
  );
}
