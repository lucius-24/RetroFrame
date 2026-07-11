import { useState, useEffect } from "react";
import { useEditorStore, type EditorWidget } from "./editorStore";
import type { WidgetDefinition } from "../../shared/api/tauri";
import { listWidgetDefinitions } from "../../shared/api/tauri";
import { v4 as uuidv4 } from "uuid";

export function WidgetLibrary() {
  const [definitions, setDefinitions] = useState<WidgetDefinition[]>([]);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState<string | null>(null);
  const addWidget = useEditorStore((s) => s.addWidget);

  useEffect(() => {
    listWidgetDefinitions()
      .then((items) => {
        setDefinitions(items);
        setError(null);
      })
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : String(reason)),
      );
  }, []);

  const filtered = definitions.filter(
    (d) =>
      !filter || d.name.includes(filter) || d.category.includes(filter) || d.id.includes(filter),
  );

  const categories = [...new Set(filtered.map((d) => d.category))];

  const handleAdd = (def: WidgetDefinition) => {
    const manifest = JSON.parse(def.manifest || "{}");
    const [defaultW, defaultH] = manifest.default_size || [200, 200];

    const widget: EditorWidget = {
      id: uuidv4(),
      widget_type: def.id,
      name: def.name,
      x: 100,
      y: 100,
      width: defaultW,
      height: defaultH,
      z_index: useEditorStore.getState().widgets.length,
      rotation: 0,
      style_config: "{}",
      data_config: def.default_config,
      enabled: true,
    };
    addWidget(widget);
  };

  const categoryLabels: Record<string, string> = {
    time_date: "时间日期",
    album_media: "相册媒体",
    weather_life: "天气生活",
    efficiency: "效率工具",
    finance: "金融行情",
    system_monitor: "系统监控",
    developer: "开发者工具",
    network_security: "网络安全",
    entertainment: "娱乐像素",
    custom: "自定义",
  };

  return (
    <div className="widget-library">
      <div className="panel-header">
        <h3>组件库</h3>
        <input
          type="text"
          placeholder="搜索组件..."
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="search-input"
          aria-label="搜索组件库"
        />
      </div>
      <div className="widget-list">
        {error && (
          <div className="layer-empty" role="alert">
            组件库加载失败：{error}
          </div>
        )}
        {categories.map((cat) => (
          <div key={cat} className="widget-category">
            <div className="category-label">{categoryLabels[cat] || cat}</div>
            {filtered
              .filter((d) => d.category === cat)
              .map((def) => (
                <button
                  key={def.id}
                  className="widget-item"
                  onClick={() => handleAdd(def)}
                  title={def.id}
                >
                  <span className="widget-item-name">{def.name}</span>
                  <span className="widget-item-version">{def.version}</span>
                </button>
              ))}
          </div>
        ))}
      </div>
    </div>
  );
}
