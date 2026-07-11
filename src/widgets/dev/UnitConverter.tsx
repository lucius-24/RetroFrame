/**
 * UnitConverter Widget — 单位转换器
 * 分类：长度（米/厘米/英寸/英尺）、重量（千克/克/磅/盎司），两个输入框 + 单位下拉，实时转换
 */
import { useState } from "react";

// 单位换算系数（以基准单位为 1）
const UNITS: Record<string, Record<string, number>> = {
  长度: { 米: 1, 厘米: 100, 英寸: 39.3701, 英尺: 3.28084 },
  重量: { 千克: 1, 克: 1000, 磅: 2.20462, 盎司: 35.274 },
};

export function UnitConverter({ className = "" }: { className?: string }) {
  const [category, setCategory] = useState<string>("长度");
  const [value, setValue] = useState("1");
  const [from, setFrom] = useState("米");
  const [to, setTo] = useState("厘米");

  const units = Object.keys(UNITS[category]);

  // from -> 基准 -> to
  const convert = () => {
    const n = parseFloat(value);
    if (Number.isNaN(n)) return "—";
    const base = n / UNITS[category][from];
    const out = base * UNITS[category][to];
    if (Math.abs(out) < 1e-4) return "0";
    return parseFloat(out.toPrecision(8)).toString();
  };

  const switchCategory = (c: string) => {
    setCategory(c);
    const us = Object.keys(UNITS[c]);
    setFrom(us[0]);
    setTo(us[1]);
  };

  return (
    <div className={`unit-converter ${className}`}>
      <div className="uc-tabs">
        {Object.keys(UNITS).map((c) => (
          <button
            key={c}
            className={`uc-tab ${c === category ? "uc-active" : ""}`}
            onClick={() => switchCategory(c)}
          >
            {c}
          </button>
        ))}
      </div>
      <div className="uc-row">
        <input
          className="uc-input"
          type="number"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <select className="uc-select" value={from} onChange={(e) => setFrom(e.target.value)}>
          {units.map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
        </select>
      </div>
      <div className="uc-equals">=</div>
      <div className="uc-row">
        <input className="uc-input uc-result" value={convert()} readOnly />
        <select className="uc-select" value={to} onChange={(e) => setTo(e.target.value)}>
          {units.map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
