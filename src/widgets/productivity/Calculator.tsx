/**
 * Calculator Widget — 简单计算器
 * 显示屏 + 按钮网格（0-9, +, -, *, /, =, C, .），用 eval 计算（仅允许数字和运算符）
 */
import { useState } from "react";

export function evaluateExpression(input: string): number {
  const matchedTokens = input.match(/\d+(?:\.\d+)?|[()+\-*/]/g);
  if (!matchedTokens || matchedTokens.join("") !== input.replace(/\s/g, "")) {
    throw new Error("Invalid expression");
  }
  const tokens: string[] = matchedTokens;
  let position = 0;

  const parsePrimary = (): number => {
    const token = tokens[position++];
    if (token === "+") return parsePrimary();
    if (token === "-") return -parsePrimary();
    if (token === "(") {
      const value = parseAdditive();
      if (tokens[position++] !== ")") throw new Error("Missing closing parenthesis");
      return value;
    }
    const value = Number(token);
    if (!token || !Number.isFinite(value)) throw new Error("Expected a number");
    return value;
  };

  const parseMultiplicative = (): number => {
    let value = parsePrimary();
    while (tokens[position] === "*" || tokens[position] === "/") {
      const operator = tokens[position++];
      const right = parsePrimary();
      value = operator === "*" ? value * right : value / right;
    }
    return value;
  };

  function parseAdditive(): number {
    let value = parseMultiplicative();
    while (tokens[position] === "+" || tokens[position] === "-") {
      const operator = tokens[position++];
      const right = parseMultiplicative();
      value = operator === "+" ? value + right : value - right;
    }
    return value;
  }

  const result = parseAdditive();
  if (position !== tokens.length || !Number.isFinite(result)) throw new Error("Invalid expression");
  return result;
}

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
        const r = evaluateExpression(expr || "0");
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
        <button className="calc-key calc-clear" onClick={() => press("C")}>
          C
        </button>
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
