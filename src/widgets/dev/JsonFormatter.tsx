/**
 * JSON Formatter Widget — JSON 格式化工具
 * 上方输入 JSON，下方显示格式化/压缩结果，错误时显示红色提示
 */
import { useState } from "react";

export function JsonFormatter({ className = "" }: { className?: string }) {
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [error, setError] = useState<string | null>(null);

  // 格式化（美化）JSON
  const format = () => {
    try {
      const parsed = JSON.parse(input);
      setOutput(JSON.stringify(parsed, null, 2));
      setError(null);
    } catch (e) {
      setError(String((e as Error).message));
      setOutput("");
    }
  };

  // 压缩 JSON
  const minify = () => {
    try {
      const parsed = JSON.parse(input);
      setOutput(JSON.stringify(parsed));
      setError(null);
    } catch (e) {
      setError(String((e as Error).message));
      setOutput("");
    }
  };

  return (
    <div className={`json-formatter ${className}`}>
      <textarea
        className="jf-input"
        placeholder='输入 JSON，例如 {"name":"RetroFrame"}'
        value={input}
        onChange={(e) => setInput(e.target.value)}
        rows={3}
      />
      <div className="jf-actions">
        <button className="jf-btn" onClick={format}>
          格式化
        </button>
        <button className="jf-btn" onClick={minify}>
          压缩
        </button>
      </div>
      {error && <div className="jf-error">⚠ {error}</div>}
      {!error && output && <pre className="jf-output">{output}</pre>}
    </div>
  );
}
