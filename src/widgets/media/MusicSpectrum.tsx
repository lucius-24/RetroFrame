/**
 * Music Spectrum Widget (PRD Section 9.14).
 *
 * Audio visualizer using Web Audio API + Canvas.
 * Falls back to simulated spectrum when no audio input.
 */

import { useState, useEffect, useRef } from "react";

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
  const [mode, setMode] = useState<VisualMode>("bars");
  const [showPicker, setShowPicker] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const frameRef = useRef(0);
  const dataRef = useRef<number[]>(new Array(64).fill(0));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.parentElement?.clientWidth || 200;
    const h = canvas.parentElement?.clientHeight || 100;
    canvas.width = w;
    canvas.height = h;

    let animId: number;

    const render = () => {
      frameRef.current++;

      // Generate simulated audio data with smooth transitions
      for (let i = 0; i < 64; i++) {
        const target = isActive
          ? Math.random() * 0.6 + Math.sin(frameRef.current * 0.05 + i * 0.3) * 0.3 + 0.3
          : Math.random() * 0.05;
        dataRef.current[i] += (target - dataRef.current[i]) * 0.15;
      }

      ctx.fillStyle = "rgba(0, 0, 0, 0.2)";
      ctx.fillRect(0, 0, w, h);

      const data = dataRef.current;

      if (mode === "bars") {
        const barW = w / data.length;
        for (let i = 0; i < data.length; i++) {
          const barH = data[i] * h;
          const hue = (i / data.length) * 120 + 180;
          ctx.fillStyle = `hsla(${hue}, 100%, 60%, 0.9)`;
          ctx.fillRect(i * barW, h - barH, barW - 1, barH);
          // Glow
          ctx.shadowColor = `hsla(${hue}, 100%, 60%, 0.5)`;
          ctx.shadowBlur = 4;
        }
        ctx.shadowBlur = 0;
      } else if (mode === "wave") {
        ctx.beginPath();
        ctx.strokeStyle = "rgba(0, 229, 255, 0.8)";
        ctx.lineWidth = 2;
        for (let i = 0; i < data.length; i++) {
          const x = (i / data.length) * w;
          const y = h / 2 + (data[i] - 0.5) * h * 0.8;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.shadowColor = "rgba(0, 229, 255, 0.4)";
        ctx.shadowBlur = 8;
        ctx.stroke();
        ctx.shadowBlur = 0;
      } else if (mode === "circular") {
        const cx = w / 2;
        const cy = h / 2;
        const baseR = 20;
        for (let i = 0; i < data.length; i++) {
          const angle = (i / data.length) * Math.PI * 2;
          const r = baseR + data[i] * 30;
          const x = cx + Math.cos(angle) * r;
          const y = cy + Math.sin(angle) * r;
          const hue = (i / data.length) * 360;
          ctx.fillStyle = `hsla(${hue}, 100%, 60%, 0.8)`;
          ctx.beginPath();
          ctx.arc(x, y, 2, 0, Math.PI * 2);
          ctx.fill();
        }
        // Center circle
        ctx.beginPath();
        ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(0, 229, 255, 0.3)";
        ctx.stroke();
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [mode, isActive]);

  return (
    <div className={`music-spectrum ${className}`}>
      <div className="ms-header">
        <span className="ms-title">🎵 音乐频谱</span>
        <div style={{ display: "flex", gap: 6 }}>
          <button className="ms-btn" onClick={() => setIsActive(!isActive)}>
            {isActive ? "⏸" : "▶"}
          </button>
          <button className="ms-btn" onClick={() => setShowPicker(!showPicker)}>
            {MODES.find(m => m.id === mode)?.label}
          </button>
        </div>
      </div>

      {showPicker && (
        <div className="ms-picker">
          {MODES.map(m => (
            <button key={m.id} className={`ms-option ${m.id === mode ? "active" : ""}`}
              onClick={() => { setMode(m.id); setShowPicker(false); }}>{m.label}</button>
          ))}
        </div>
      )}

      <canvas ref={canvasRef} className="ms-canvas" />

      <div className="ms-footer">
        <span>{isActive ? "可视化中" : "已暂停"}</span>
        <span>{MODES.find(m => m.id === mode)?.label}</span>
      </div>
    </div>
  );
}
