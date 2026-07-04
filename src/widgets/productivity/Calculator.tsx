/**
 * Calculator Widget — 简单计算器
 * 显示屏 + 按钮网格（0-9, +, -, *, /, =, C, .），用 eval 计算（仅允许数字和运算符）
 */
import { useState } from "react";

export function Calculator({ className = "" }: { className?: string }) {
  const [expr, setExpr] = useState("");
  const [result, setResult] = useState("0");

  const press = (key: string) => {
    if (key === "C") {
      setExpr("");
      setResult("0");
      return;
    }
    if (key === "=") {
      // 安全校验：只允许数字、运算符、小数点、括号和空白
      if (!/^[0-9+\-*/.()\s]+$/.test(expr)) {
        setResult("错误");
        return;
      }
      try {
        // eslint-disable-next-line no-eval
        const r = eval(expr || "0");
        setResult(Number.isFinite(r) ? String(r) : "错误");
      } catch {
        setResult("错误");
      }
      return;
    }
    setExpr((e) => e + key);
  };

  const keys = ["7", "8", "9", "/", "4", "5", "6", "*", "1", "2", "3", "-", "0", ".", "=", "+"];

  return (
    <div className={`calculator ${className}`}>
      <div className="calc-display">
        <div className="calc-expr">{expr || "0"}</div>
        <div className="calc-result">{result}</div>
      </div>
      <div className="calc-grid">
        <button className="calc-key calc-clear" onClick={() => press("C")}>C</button>
        {keys.map((k) => (
          <button
            key={k}
            className={`calc-key ${k === "=" ? "calc-eq" : ""}`}
            onClick={() => press(k)}
          >
            {k}
          </button>
        ))}
      </div>
    </div>
  );
}
