import { useEditorStore } from "./editorStore";

export function LayersPanel() {
  const { widgets, selectedId, selectWidget, reorderWidget, removeWidget } =
    useEditorStore();

  const sorted = [...widgets].sort((a, b) => b.z_index - a.z_index);

  const moveUp = (id: string) => {
    const w = widgets.find((w) => w.id === id);
    if (w) reorderWidget(id, w.z_index + 1);
  };

  const moveDown = (id: string) => {
    const w = widgets.find((w) => w.id === id);
    if (w && w.z_index > 0) reorderWidget(id, w.z_index - 1);
  };

  return (
    <div className="layers-panel">
      <div className="panel-header">
        <h3>图层</h3>
      </div>
      <div className="layer-list">
        {sorted.map((w) => (
          <div
            key={w.id}
            className={`layer-item ${selectedId === w.id ? "selected" : ""}`}
            onClick={() => selectWidget(w.id)}
          >
            <span className="layer-name">{w.name || w.widget_type}</span>
            <div className="layer-actions">
              <button
                className="layer-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  moveUp(w.id);
                }}
                title="上移"
              >
                ▲
              </button>
              <button
                className="layer-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  moveDown(w.id);
                }}
                title="下移"
              >
                ▼
              </button>
              <button
                className="layer-btn danger"
                onClick={(e) => {
                  e.stopPropagation();
                  removeWidget(w.id);
                }}
                title="删除"
              >
                ✕
              </button>
            </div>
          </div>
        ))}
        {sorted.length === 0 && (
          <div className="layer-empty">暂无组件</div>
        )}
      </div>
    </div>
  );
}
