/**
 * QuickNote Widget — 快速笔记
 * textarea 自动保存到 localStorage，顶部显示字符数
 */
import { useState, useEffect } from "react";

const STORAGE_KEY = "quick_note";

export function QuickNote({ className = "" }: { className?: string }) {
  const [text, setText] = useState("");

  // 加载笔记
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved !== null) setText(saved);
    } catch {}
  }, []);

  // 自动保存（500ms 防抖）
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, text);
      } catch {}
    }, 500);
    return () => clearTimeout(timer);
  }, [text]);

  return (
    <div className={`quick-note ${className}`}>
      <div className="qn-header">
        <span>📝 快速笔记</span>
        <span className="qn-count">{text.length} 字</span>
      </div>
      <textarea
        className="qn-textarea"
        placeholder="在这里记录灵感、待办或想法..."
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
    </div>
  );
}
