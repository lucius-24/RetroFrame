/**
 * TodoList Widget — 待办清单
 * 输入框 + 添加按钮，列表项带勾选与删除，localStorage 持久化
 */
import { useEffect, useState } from "react";

interface TodoItem {
  id: number;
  text: string;
  done: boolean;
}

const STORAGE_KEY = "todo_list";

export function TodoList({ className = "" }: { className?: string }) {
  const [items, setItems] = useState<TodoItem[]>([]);
  const [text, setText] = useState("");

  // 从 localStorage 加载
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setItems(JSON.parse(saved));
    } catch {}
  }, []);

  // 保存到 localStorage
  const save = (next: TodoItem[]) => {
    setItems(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {}
  };

  const add = () => {
    const t = text.trim();
    if (!t) return;
    save([...items, { id: Date.now(), text: t, done: false }]);
    setText("");
  };

  const toggle = (id: number) =>
    save(items.map((i) => (i.id === id ? { ...i, done: !i.done } : i)));
  const remove = (id: number) => save(items.filter((i) => i.id !== id));

  const done = items.filter((i) => i.done).length;

  return (
    <div className={`todo-list ${className}`}>
      <div className="tl-header">
        <span className="widget-card-title">待办清单</span>{" "}
        <span className="tl-count">
          {done}/{items.length}
        </span>
      </div>
      <div className="tl-input-row">
        <input
          className="tl-input"
          aria-label="新增待办"
          placeholder="新增待办..."
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
        />
        <button className="tl-add-btn" aria-label="添加待办" onClick={add}>
          +
        </button>
      </div>
      <div className="tl-items">
        {items.map((i) => (
          <div key={i.id} className={`tl-item ${i.done ? "tl-done" : ""}`}>
            <input type="checkbox" checked={i.done} onChange={() => toggle(i.id)} />
            <span className="tl-text">{i.text}</span>
            <button className="tl-del" onClick={() => remove(i.id)}>
              ✕
            </button>
          </div>
        ))}
        {items.length === 0 && <div className="tl-empty">暂无待办</div>}
      </div>
    </div>
  );
}
