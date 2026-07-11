import { useEditorStore } from "./editorStore";

export function PropertiesPanel() {
  const { widgets, selectedId, updateWidget, pushHistory } = useEditorStore();
  const selected = widgets.find((w) => w.id === selectedId);

  if (!selected) {
    return (
      <div className="properties-panel">
        <div className="panel-header">
          <h3>属性</h3>
        </div>
        <div className="properties-empty">选择一个组件查看属性</div>
      </div>
    );
  }

  const handleChange = (key: string, value: string | number | boolean) => {
    updateWidget(selected.id, { [key]: value });
  };

  return (
    <div className="properties-panel">
      <div className="panel-header">
        <h3>属性</h3>
        <span className="properties-type">{selected.widget_type}</span>
      </div>

      <div className="properties-section">
        <div className="section-label">基本信息</div>
        <label className="prop-field">
          <span>名称</span>
          <input
            type="text"
            value={selected.name}
            onChange={(e) => handleChange("name", e.target.value)}
            onBlur={pushHistory}
          />
        </label>
      </div>

      <div className="properties-section">
        <div className="section-label">布局</div>
        <div className="prop-grid">
          <label className="prop-field">
            <span>X</span>
            <input
              type="number"
              value={Math.round(selected.x)}
              onChange={(e) => handleChange("x", Number(e.target.value))}
              onBlur={pushHistory}
            />
          </label>
          <label className="prop-field">
            <span>Y</span>
            <input
              type="number"
              value={Math.round(selected.y)}
              onChange={(e) => handleChange("y", Number(e.target.value))}
              onBlur={pushHistory}
            />
          </label>
          <label className="prop-field">
            <span>宽</span>
            <input
              type="number"
              value={Math.round(selected.width)}
              onChange={(e) =>
                handleChange("width", Math.max(20, Number(e.target.value)))
              }
              onBlur={pushHistory}
            />
          </label>
          <label className="prop-field">
            <span>高</span>
            <input
              type="number"
              value={Math.round(selected.height)}
              onChange={(e) =>
                handleChange("height", Math.max(20, Number(e.target.value)))
              }
              onBlur={pushHistory}
            />
          </label>
          <label className="prop-field">
            <span>旋转</span>
            <input
              type="number"
              value={Math.round(selected.rotation)}
              onChange={(e) => handleChange("rotation", Number(e.target.value))}
              onBlur={pushHistory}
            />
          </label>
          <label className="prop-field">
            <span>层级</span>
            <input
              type="number"
              value={selected.z_index}
              onChange={(e) =>
                handleChange("z_index", Math.max(0, Number(e.target.value)))
              }
              onBlur={pushHistory}
            />
          </label>
        </div>
      </div>

      <div className="properties-section">
        <div className="section-label">状态</div>
        <label className="prop-field checkbox">
          <input
            type="checkbox"
            checked={selected.enabled}
            onChange={(e) => {
              handleChange("enabled", e.target.checked);
              pushHistory();
            }}
          />
          <span>启用</span>
        </label>
      </div>
    </div>
  );
}
