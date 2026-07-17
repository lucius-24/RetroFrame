import { useState } from "react";

export interface MarketEditorRow {
  code: string;
  name: string;
  value?: number;
  change?: number;
}

interface MarketListEditorProps {
  title: string;
  rows: MarketEditorRow[];
  valueLabel?: string;
  changeLabel?: string;
  onSave: (rows: MarketEditorRow[]) => void;
  onReset: () => void;
  onClose: () => void;
}

export function MarketListEditor({
  title,
  rows,
  valueLabel,
  changeLabel,
  onSave,
  onReset,
  onClose,
}: MarketListEditorProps) {
  const [draft, setDraft] = useState(rows.map((row) => ({ ...row })));

  const update = (index: number, patch: Partial<MarketEditorRow>) => {
    setDraft((current) =>
      current.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row)),
    );
  };

  const commit = () => {
    const seen = new Set<string>();
    const normalized = draft
      .map((row) => ({
        ...row,
        code: row.code.trim().toUpperCase(),
        name: row.name.trim() || row.code.trim().toUpperCase(),
      }))
      .filter((row) => {
        if (!row.code || seen.has(row.code)) return false;
        seen.add(row.code);
        return true;
      })
      .slice(0, 6);
    onSave(normalized);
  };

  return (
    <div className="market-editor" role="dialog" aria-label={`${title}配置`}>
      <div className="market-editor-header">
        <strong>{title}</strong>
        <button type="button" onClick={onClose} aria-label="关闭配置">
          ✕
        </button>
      </div>

      <div className="market-editor-list">
        {draft.map((row, index) => (
          <div className="market-editor-row" key={`${row.code}-${index}`}>
            <input
              aria-label={`第 ${index + 1} 项代码`}
              value={row.code}
              placeholder="代码"
              onChange={(event) => update(index, { code: event.target.value })}
            />
            <input
              aria-label={`第 ${index + 1} 项名称`}
              value={row.name}
              placeholder="名称"
              onChange={(event) => update(index, { name: event.target.value })}
            />
            {valueLabel && (
              <input
                aria-label={`第 ${index + 1} 项${valueLabel}`}
                value={row.value ?? 0}
                type="number"
                step="any"
                onChange={(event) => update(index, { value: Number(event.target.value) })}
              />
            )}
            {changeLabel && (
              <input
                aria-label={`第 ${index + 1} 项${changeLabel}`}
                value={row.change ?? 0}
                type="number"
                step="any"
                onChange={(event) => update(index, { change: Number(event.target.value) })}
              />
            )}
            <button
              type="button"
              className="market-editor-remove"
              onClick={() => setDraft((current) => current.filter((_, i) => i !== index))}
              aria-label={`删除 ${row.name || row.code || `第 ${index + 1} 项`}`}
            >
              −
            </button>
          </div>
        ))}
      </div>

      <div className="market-editor-actions">
        <button
          type="button"
          onClick={() =>
            setDraft((current) => [
              ...current,
              { code: "", name: "", value: valueLabel ? 0 : undefined, change: 0 },
            ])
          }
          disabled={draft.length >= 6}
        >
          ＋ 添加
        </button>
        <button type="button" onClick={onReset}>
          恢复默认
        </button>
        <button type="button" className="market-editor-save" onClick={commit}>
          保存
        </button>
      </div>
    </div>
  );
}
