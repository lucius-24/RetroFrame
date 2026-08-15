import { BUILTIN_THEMES } from "./themeEngine";
import { AppSelect } from "../../shared/AppSelect";

/**
 * 主题下拉：在通用 AppSelect 基础上为每个选项渲染主题色板圆点。
 * 顶栏、设置页、场景构建器共用，保证所有入口视觉与状态一致。
 */
export function ThemeSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (idx: number) => void;
}) {
  return (
    <AppSelect
      ariaLabel="界面主题"
      value={value}
      options={BUILTIN_THEMES.map((t) => ({ value: t.id, label: t.name }))}
      onChange={(v) => {
        const idx = BUILTIN_THEMES.findIndex((t) => t.id === v);
        if (idx >= 0) onChange(idx);
      }}
      renderOption={(o) => (
        <>
          <span className="app-select-swatch" data-theme={o.value} aria-hidden="true" />
          <span className="app-select-name">{o.label}</span>
        </>
      )}
    />
  );
}
