import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";

export interface AppSelectOption {
  value: string;
  label: string;
}

/**
 * 全局统一自定义下拉：原生 <select> 的弹出列表由操作系统渲染、无法定制，
 * 且玻璃卡片的 backdrop-filter 会形成层叠上下文盖住普通弹层。
 * 这里用 button + listbox 实现，弹出面板通过 portal 挂到 document.body
 * （position: fixed），彻底逃离任何层叠上下文；空间不足时自动向上翻转。
 */
export function AppSelect({
  value,
  options,
  onChange,
  ariaLabel,
  className = "",
  disabled = false,
  renderOption,
}: {
  value: string;
  options: AppSelectOption[];
  onChange: (value: string) => void;
  ariaLabel?: string;
  className?: string;
  disabled?: boolean;
  renderOption?: (option: AppSelectOption) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<CSSProperties | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);

  const placeMenu = useCallback(() => {
    const el = rootRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const estHeight = Math.min(options.length * 30 + 10, window.innerHeight * 0.55);
    const below = rect.bottom + 6;
    // 下方放不下且上方空间更充裕时翻转到触发器上方
    const flipUp =
      below + estHeight > window.innerHeight && rect.top - 6 - estHeight > 0;
    setMenuStyle({
      position: "fixed",
      top: flipUp ? undefined : below,
      bottom: flipUp ? window.innerHeight - rect.top + 6 : undefined,
      right: window.innerWidth - rect.right,
      // 触发器宽度已由测量层锁定为最长选项宽，菜单同宽即可完整容纳所有选项
      width: rect.width,
      maxHeight: Math.floor(window.innerHeight * 0.55),
    });
  }, [options.length]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      const t = e.target as Node;
      if (rootRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    // 视口变化时直接关闭，避免 fixed 定位漂移
    const onReflow = () => setOpen(false);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onReflow);
    window.addEventListener("scroll", onReflow, true);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onReflow);
      window.removeEventListener("scroll", onReflow, true);
    };
  }, [open]);

  const current = options.find((o) => o.value === value);

  return (
    <div className="app-select" ref={rootRef}>
      {/* 宽度基准：隐藏测量层渲染全部选项（含自定义图标），组件宽度恒等于最长选项，
          选中值切换时按钮宽度不变，弹出菜单（minWidth = 触发器）与触发器严格同宽 */}
      <span
        className={`app-select-trigger app-select-measure${className ? ` ${className}` : ""}`}
        aria-hidden="true"
      >
        {options.map((o) => (
          <span className="app-select-measure-item" key={o.value}>
            {renderOption ? (
              renderOption(o)
            ) : (
              <span className="app-select-name">{o.label}</span>
            )}
            <svg className="app-select-chevron" viewBox="0 0 10 6">
              <path d="M1 1l4 4 4-4" />
            </svg>
          </span>
        ))}
      </span>
      <button
        type="button"
        className={`app-select-trigger${className ? ` ${className}` : ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          placeMenu();
          setOpen(!open);
        }}
      >
        <span className="app-select-value">{current?.label ?? value}</span>
        <svg
          className={`app-select-chevron${open ? " is-open" : ""}`}
          viewBox="0 0 10 6"
          aria-hidden="true"
        >
          <path d="M1 1l4 4 4-4" />
        </svg>
      </button>
      {open &&
        menuStyle &&
        createPortal(
          <ul
            className="app-select-menu"
            role="listbox"
            aria-label={ariaLabel}
            ref={menuRef}
            style={menuStyle}
          >
            {options.map((o) => (
              <li
                key={o.value}
                role="option"
                aria-selected={o.value === value}
                className={`app-select-option${o.value === value ? " is-active" : ""}`}
                onClick={() => {
                  onChange(o.value);
                  setOpen(false);
                }}
              >
                {renderOption ? (
                  renderOption(o)
                ) : (
                  <span className="app-select-name">{o.label}</span>
                )}
              </li>
            ))}
          </ul>,
          document.body,
        )}
    </div>
  );
}
