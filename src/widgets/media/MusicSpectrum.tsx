/**
 * Music Spectrum Widget (PRD Section 9.14).
 * Audio visualizer with ResizeObserver for proper sizing.
 */

import { useState, useEffect, useRef, useCallback } from "react";

interface MusicSpectrumProps {
  className?: string;
}

type VisualMode = "bars" | "wave" | "circular";

const MODES: { id: VisualMode; label: string }[] = [
  { id: "bars", label: "频谱条" },
  { id: "wave", label: "波形" },
  { id: "circular", label: "圆形" },
];

export function MusicSpectrum({ className = "" }: MusicSpectrumProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<VisualMode>("bars");
  const [isActive, setIsActive] = useState(true);
  const frameRef = useRef(0);
  const dataRef = useRef<number[]>(new Array(64).fill(0));

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    if (w === 0 || h === 0) return;

    frameRef.current++;
    const frame = frameRef.current;

    // Update simulated data
    for (let i = 0; i < 64; i++) {
      const target = isActive
        ? Math.random() * 0.5 + Math.sin(frame * 0.04 + i * 0.25) * 0.3 + 0.4
        : Math.random() * 0.05;
      dataRef.current[i] += (target - dataRef.current[i]) * 0.15;
    }

    // Clear
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, h);

    const data = dataRef.current;

    if (mode === "bars") {
      const barW = w / data.length;
      for (let i = 0; i < data.length; i++) {
        const barH = data[i] * h * 0.9;
        const x = i * barW;
        const hue = 180 + (i / data.length) * 160;
        ctx.fillStyle = `hsla(${hue}, 100%, 60%, 0.9)`;
        ctx.fillRect(x + 1, h - barH, barW - 2, barH);
        // Glow
        ctx.shadowColor = `hsla(${hue}, 100%, 60%, 0.5)`;
        ctx.shadowBlur = 4;
        ctx.fillRect(x + 1, h - barH, barW - 2, barH);
        ctx.shadowBlur = 0;
      }
    } else if (mode === "wave") {
      ctx.beginPath();
      ctx.strokeStyle = "var(--neon-cyan, #00e5ff)";
      ctx.lineWidth = 2;
      ctx.shadowColor = "rgba(0, 229, 255, 0.5)";
      ctx.shadowBlur = 8;
      for (let i = 0; i < data.length; i++) {
        const x = (i / (data.length - 1)) * w;
        const y = h / 2 + (data[i] - 0.5) * h * 0.8;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
    } else if (mode === "circular") {
      const cx = w / 2;
      const cy = h / 2;
      const r = Math.min(cx, cy) * 0.6;
      ctx.beginPath();
      for (let i = 0; i <= data.length; i++) {
        const idx = i % data.length;
        const angle = (idx / data.length) * Math.PI * 2 - Math.PI / 2;
        const dist = r + data[idx] * r * 0.5;
        const x = cx + Math.cos(angle) * dist;
        const y = cy + Math.sin(angle) * dist;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, "rgba(0, 229, 255, 0.3)");
      grad.addColorStop(1, "rgba(170, 102, 255, 0.3)");
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = "rgba(0, 229, 255, 0.8)";
      ctx.lineWidth = 2;
      ctx.shadowColor = "rgba(0, 229, 255, 0.5)";
      ctx.shadowBlur = 10;
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    requestAnimationFrame(draw);
  }, [mode, isActive]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;

    const resize = () => {
      const rect = wrapper.getBoundingClientRect();
      canvas.width = Math.floor(rect.width);
      canvas.height = Math.floor(rect.height);
    };

    // Initial size
    resize();

    // Watch for size changes
    const observer = new ResizeObserver(resize);
    observer.observe(wrapper);

    // Start animation
    const animId = requestAnimationFrame(draw);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(animId);
    };
  }, [draw]);

  return (
    <div className={`music-spectrum ${className}`}>
      <div className="ms-header">
        <span className="ms-title">🎵 音乐频谱</span>
        <div className="ms-controls">
          <button className="ms-mode-btn" onClick={() => setIsActive(!isActive)}>
            {isActive ? "⏸" : "▶"}
          </button>
          {MODES.map(m => (
            <button key={m.id} className={`ms-mode-btn ${mode === m.id ? "active" : ""}`}
              onClick={() => setMode(m.id)}>{m.label}</button>
          ))}
        </div>
      </div>
      <div ref={wrapperRef} className="ms-canvas-wrapper">
        <canvas ref={canvasRef} className="ms-canvas" />
      </div>
      <div className="ms-status">
        <span>{isActive ? "可视化中" : "已暂停"}</span>
        <span>{MODES.find(m => m.id === mode)?.label}</span>
      </div>
    </div>
  );
}
