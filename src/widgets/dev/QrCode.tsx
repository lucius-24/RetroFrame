/**
 * QrCode Widget — 二维码生成器（伪二维码）
 * 基于文本 hash 生成确定性黑白方块矩阵，含三个定位角，纯 canvas 绘制
 */
import { useState, useRef, useEffect } from "react";

// 字符串 hash（djb2）
const hashStr = (s: string) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) & 0xffffffff;
  return h >>> 0;
};

// 基于种子的确定性伪随机数生成器（mulberry32）
const mulberry32 = (seed: number) => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const SIZE = 21; // QR 版本 1 的尺寸

export function QrCode({ className = "" }: { className?: string }) {
  const [text, setText] = useState("https://github.com");
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const cell = 10;
    const padding = 20;
    canvas.width = SIZE * cell + padding * 2;
    canvas.height = canvas.width;

    // 白色背景
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#000";

    const rng = mulberry32(hashStr(text));

    // 绘制数据区（跳过三个定位角）
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const inFinder =
          (x < 7 && y < 7) ||
          (x >= SIZE - 7 && y < 7) ||
          (x < 7 && y >= SIZE - 7);
        if (inFinder) continue;
        if (rng() > 0.5) ctx.fillRect(padding + x * cell, padding + y * cell, cell, cell);
      }
    }

    // 绘制定位角：7x7 黑边 + 5x5 白心 + 3x3 黑心
    const drawFinder = (ox: number, oy: number) => {
      ctx.fillStyle = "#000";
      ctx.fillRect(padding + ox * cell, padding + oy * cell, 7 * cell, 7 * cell);
      ctx.fillStyle = "#fff";
      ctx.fillRect(padding + (ox + 1) * cell, padding + (oy + 1) * cell, 5 * cell, 5 * cell);
      ctx.fillStyle = "#000";
      ctx.fillRect(padding + (ox + 2) * cell, padding + (oy + 2) * cell, 3 * cell, 3 * cell);
    };
    drawFinder(0, 0);
    drawFinder(SIZE - 7, 0);
    drawFinder(0, SIZE - 7);
  }, [text]);

  return (
    <div className={`qr-code ${className}`}>
      <div className="qr-header">二维码生成器</div>
      <input
        className="qr-input"
        placeholder="输入文本或链接"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <canvas ref={canvasRef} className="qr-canvas" />
    </div>
  );
}
