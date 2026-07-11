/**
 * Color Palette Widget — 调色板组件
 * 5组预设配色，每组5个颜色，每3秒切换下一组，点击复制到剪贴板
 */
import { useEffect, useRef, useState } from "react";
import { useScheduler } from "../../shared/useScheduler";

// 5组预设配色方案
const PALETTES: string[][] = [
  ["#ff6b6b", "#feca57", "#48dbfb", "#1dd1a1", "#5f27cd"],
  ["#0abde3", "#00d2d3", "#54a0ff", "#5f27cd", "#341f97"],
  ["#ff9ff3", "#f368e0", "#ee5a6f", "#ff9f43", "#feca57"],
  ["#1dd1a1", "#10ac84", "#2ed573", "#7bed9f", "#a8e6cf"],
  ["#222f3e", "#576574", "#8395a7", "#c8d6e5", "#f1f2f6"],
];

export function ColorPalette({ className = "" }: { className?: string }) {
  const [idx, setIdx] = useState(0);
  const [copied, setCopied] = useState<string | null>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // 每3秒切换到下一组
  useScheduler(() => setIdx((prev) => (prev + 1) % PALETTES.length), 3000);
  useEffect(
    () => () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    },
    [],
  );

  // 复制颜色到剪贴板
  const copyColor = async (color: string) => {
    try {
      await navigator.clipboard.writeText(color);
      setCopied(color);
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
      copiedTimer.current = setTimeout(() => setCopied((c) => (c === color ? null : c)), 1000);
    } catch {
      /* 剪贴板不可用时静默忽略 */
    }
  };

  return (
    <div className={`color-palette ${className}`}>
      <div className="cp-swatches">
        {PALETTES[idx].map((color) => (
          <button
            key={color}
            className="cp-swatch"
            style={{ background: color }}
            onClick={() => copyColor(color)}
            title={`点击复制 ${color}`}
          >
            {copied === color ? "✓" : ""}
          </button>
        ))}
      </div>
      <div className="cp-info">
        <span className="cp-index">
          {idx + 1} / {PALETTES.length}
        </span>
        <span className="cp-hint">{copied ? `已复制 ${copied}` : "点击颜色复制"}</span>
      </div>
    </div>
  );
}
