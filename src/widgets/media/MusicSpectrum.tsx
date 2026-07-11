/**
 * Music Spectrum Widget (PRD Section 9.14).
 * Fixed canvas size like pixel art - CSS scales it up.
 */

import { useState, useEffect, useRef } from "react";

interface MusicSpectrumProps {
  className?: string;
}

type VisualMode = "bars" | "wave" | "circular";

const MODES: { id: VisualMode; label: string; icon: string }[] = [
  { id: "bars", label: "频谱条", icon: "▮" },
  { id: "wave", label: "波形", icon: "〜" },
  { id: "circular", label: "圆形", icon: "◯" },
];

export function MusicSpectrum({ className = "" }: MusicSpectrumProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<VisualMode>("bars");
  const [isActive, setIsActive] = useState(true);
  const frameRef = useRef(0);
  const dataRef = useRef<number[]>(new Array(64).fill(0));
  const animRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Fixed size like pixel art - CSS will scale
    const W = 384;
    const H = 128;
    canvas.width = W;
    canvas.height = H;

    const draw = () => {
      if (!ctx) return;
      if (frameRef.current === 0) {
        ctx.fillStyle = "#ff0000";
        ctx.fillRect(0, 0, W, H);
      }
      frameRef.current++;
      const frame = frameRef.current;

      // Update data
      for (let i = 0; i < 64; i++) {
        const target = isActive
          ? Math.random() * 0.5 + Math.sin(frame * 0.04 + i * 0.25) * 0.3 + 0.4
          : Math.random() * 0.05;
        dataRef.current[i] += (target - dataRef.current[i]) * 0.15;
      }

      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, W, H);

      const data = dataRef.current;

      if (mode === "bars") {
        const barW = W / data.length;
        for (let i = 0; i < data.length; i++) {
          const barH = data[i] * H * 0.9;
          const x = i * barW;
          const hue = 180 + (i / data.length) * 160;
          ctx.fillStyle = `hsl(${hue}, 100%, 55%)`;
          ctx.fillRect(x + 1, H - barH, barW - 1, barH);
        }
      } else if (mode === "wave") {
        ctx.beginPath();
        ctx.strokeStyle = "#00e5ff";
        ctx.lineWidth = 2;
        for (let i = 0; i < data.length; i++) {
          const x = (i / (data.length - 1)) * W;
          const y = H / 2 + (data[i] - 0.5) * H * 0.8;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      } else if (mode === "circular") {
        const cx = W / 2;
        const cy = H / 2;
        const r = Math.min(cx, cy) * 0.5;
        ctx.beginPath();
        for (let i = 0; i <= data.length; i++) {
          const idx = i % data.length;
          const angle = (idx / data.length) * Math.PI * 2 - Math.PI / 2;
          const dist = r + data[idx] * r * 0.6;
          const x = cx + Math.cos(angle) * dist;
          const y = cy + Math.sin(angle) * dist;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fillStyle = "rgba(0, 229, 255, 0.15)";
        ctx.fill();
        ctx.strokeStyle = "rgba(0, 229, 255, 0.8)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      animRef.current = requestAnimationFrame(draw);
    };

    animRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animRef.current);
  }, [mode, isActive]);

  return (
    <div className={`music-spectrum ${className}`}>
      <div className="ms-canvas-wrapper">
        <canvas ref={canvasRef} className="ms-canvas" />
        <div className="ms-controls-overlay">
          <button
            className="ms-mode-btn"
            onClick={() => setIsActive(!isActive)}
            title={isActive ? "暂停" : "播放"}
          >
            {isActive ? "⏸" : "▶"}
          </button>
          {MODES.map((m) => (
            <button
              key={m.id}
              className={`ms-mode-btn ${mode === m.id ? "active" : ""}`}
              onClick={() => setMode(m.id)}
              title={m.label}
            >
              {m.icon}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
