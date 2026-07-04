/**
 * Regex Tester Widget — 正则表达式测试器
 * 输入正则模式与测试文本，下方高亮显示所有匹配项
 */
import { useState, useMemo } from "react";

export function RegexTester({ className = "" }: { className?: string }) {
  const [pattern, setPattern] = useState("\\d+");
  const [text, setText] = useState("电话 13800138000，邮编 100089");

  // 计算匹配结果，按片段拆分以便高亮
  const { matches, error } = useMemo(() => {
    if (!pattern) return { matches: [] as string[], error: null };
    try {
      const re = new RegExp(pattern, "g");
      const found: string[] = [];
      let m: RegExpExecArray | null;
      while ((m = re.exec(text)) !== null) {
        found.push(m[0]);
        if (m.index === re.lastIndex) re.lastIndex++;
      }
      return { matches: found, error: null };
    } catch (e) {
      return { matches: [] as string[], error: String((e as Error).message) };
    }
  }, [pattern, text]);

  // 按匹配项切分文本用于高亮渲染
  const segments = useMemo(() => {
    if (error || !pattern) return [{ text, match: false }];
    try {
      const re = new RegExp(pattern, "g");
      const parts: { text: string; match: boolean }[] = [];
      let last = 0;
      let m: RegExpExecArray | null;
      while ((m = re.exec(text)) !== null) {
        if (m.index > last) parts.push({ text: text.slice(last, m.index), match: false });
        parts.push({ text: m[0], match: true });
        last = m.index + m[0].length;
        if (m.index === re.lastIndex) re.lastIndex++;
      }
      if (last < text.length) parts.push({ text: text.slice(last), match: false });
      return parts;
    } catch {
      return [{ text, match: false }];
    }
  }, [pattern, text, error]);

  return (
    <div className={`regex-tester ${className}`}>
      <input
        className="rt-pattern"
        placeholder="正则模式，例如 \\d+"
        value={pattern}
        onChange={(e) => setPattern(e.target.value)}
      />
      <textarea
        className="rt-text"
        placeholder="测试文本"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={2}
      />
      {error ? (
        <div className="rt-error">⚠ {error}</div>
      ) : (
        <>
          <div className="rt-highlight">
            {segments.map((seg, i) => (
              <span key={i} className={seg.match ? "rt-match" : ""}>
                {seg.text}
              </span>
            ))}
          </div>
          <div className="rt-count">匹配 {matches.length} 项</div>
        </>
      )}
    </div>
  );
}
