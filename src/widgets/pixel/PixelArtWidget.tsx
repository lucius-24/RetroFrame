/**
 * Pixel Art Widget (PRD Section 9.6).
 *
 * Built-in pixel animations: fire, rain, starfield, matrix.
 * Supports pixel art image display with nearest-neighbor scaling.
 */

import { useState, useEffect, useRef } from "react";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";

interface PixelArtWidgetProps {
  className?: string;
}

type AnimationType = "fire" | "rain" | "starfield" | "matrix" | "image";

const ANIMATIONS = [
  { id: "fire", label: "🔥 像素火焰" },
  { id: "rain", label: "🌧 雨雪效果" },
  { id: "starfield", label: "✨ 星空动画" },
  { id: "matrix", label: "💚 黑客帝国" },
  { id: "image", label: "🖼 像素图片" },
];

const COLORS = {
  fire: ["#ff0000", "#ff4400", "#ff8800", "#ffcc00", "#ffff00", "#ffffff"],
  rain: ["#003366", "#004488", "#0066aa", "#0088cc", "#00aaee", "#00ccff"],
  starfield: ["#ffffff", "#ccccff", "#aaaaff", "#8888ff"],
  matrix: ["#003300", "#006600", "#009900", "#00cc00", "#00ff00"],
};

export function PixelArtWidget({ className = "" }: PixelArtWidgetProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [animType, setAnimType] = useState<AnimationType>("fire");
  const [imageSrc, setImageSrc] = useState<string>("");
  const [showPicker, setShowPicker] = useState(false);
  const frameRef = useRef(0);

  // Canvas animation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = 64;
    const h = 48;
    canvas.width = w;
    canvas.height = h;

    let particles: Array<{ x: number; y: number; v: number; c: number }> = [];
    let animId: number;

    const initParticles = () => {
      particles = [];
      if (animType === "fire") {
        for (let i = 0; i < 200; i++) {
          particles.push({
            x: Math.random() * w,
            y: h - Math.random() * 10,
            v: -Math.random() * 2 - 0.5,
            c: 0,
          });
        }
      } else if (animType === "rain") {
        for (let i = 0; i < 100; i++) {
          particles.push({
            x: Math.random() * w,
            y: Math.random() * h,
            v: Math.random() * 3 + 1,
            c: Math.floor(Math.random() * 6),
          });
        }
      } else if (animType === "starfield") {
        for (let i = 0; i < 80; i++) {
          particles.push({
            x: Math.random() * w,
            y: Math.random() * h,
            v: Math.random() * 0.5 + 0.1,
            c: Math.floor(Math.random() * 4),
          });
        }
      } else if (animType === "matrix") {
        for (let i = 0; i < 30; i++) {
          particles.push({
            x: Math.floor(Math.random() * w),
            y: Math.random() * h,
            v: Math.random() * 2 + 0.5,
            c: Math.floor(Math.random() * 5),
          });
        }
      }
    };

    initParticles();

    const render = () => {
      frameRef.current++;
      ctx.fillStyle = "rgba(0, 0, 0, 0.15)";
      ctx.fillRect(0, 0, w, h);

      const colors = animType in COLORS ? COLORS[animType as keyof typeof COLORS] : COLORS.fire;

      if (animType === "fire") {
        // Fire rises from bottom
        for (const p of particles) {
          p.y += p.v;
          p.x += (Math.random() - 0.5) * 2;
          p.c = Math.min(5, p.c + 0.05);
          if (p.y < 0 || p.c >= 5) {
            p.y = h;
            p.x = Math.random() * w;
            p.c = 0;
          }
          const ci = Math.floor(p.c) % colors.length;
          ctx.fillStyle = colors[ci];
          ctx.fillRect(Math.floor(p.x), Math.floor(p.y), 1, 1);
        }
      } else if (animType === "rain") {
        // Rain falls down
        for (const p of particles) {
          p.y += p.v;
          if (p.y > h) {
            p.y = 0;
            p.x = Math.random() * w;
          }
          ctx.fillStyle = colors[p.c % colors.length];
          ctx.fillRect(Math.floor(p.x), Math.floor(p.y), 1, 2);
        }
      } else if (animType === "starfield") {
        // Stars twinkle
        for (const p of particles) {
          p.x += p.v;
          if (p.x > w) {
            p.x = 0;
            p.y = Math.random() * h;
          }
          const brightness = 0.5 + 0.5 * Math.sin(frameRef.current * 0.05 + p.x);
          ctx.globalAlpha = brightness;
          ctx.fillStyle = colors[p.c % colors.length];
          ctx.fillRect(Math.floor(p.x), Math.floor(p.y), 1, 1);
        }
        ctx.globalAlpha = 1;
      } else if (animType === "matrix") {
        // Matrix rain
        for (const p of particles) {
          p.y += p.v;
          if (p.y > h) {
            p.y = 0;
            p.x = Math.floor(Math.random() * w);
          }
          const char = String.fromCharCode(0x30a0 + Math.floor(Math.random() * 96));
          ctx.fillStyle = colors[p.c % colors.length];
          ctx.font = "3px monospace";
          ctx.fillText(char, p.x, p.y);
          // Trail
          ctx.fillStyle = colors[0];
          ctx.fillText(char, p.x, p.y - 3);
        }
      }

      animId = requestAnimationFrame(render);
    };

    if (animType !== "image") {
      animId = requestAnimationFrame(render);
    }

    return () => {
      if (animId) cancelAnimationFrame(animId);
    };
  }, [animType]);

  // Load pixel art image
  const pickImage = async () => {
    try {
      const selected = await open({
        multiple: false,
        filters: [{ name: "Pixel Art", extensions: ["png", "gif", "bmp", "webp"] }],
        title: "选择像素图片",
      });
      if (selected) {
        const path = await invoke<string>("authorize_media_file", { path: selected });
        setImageSrc(convertFileSrc(path));
        setAnimType("image");
      }
    } catch (err) {
      console.error("File pick failed:", err);
    }
  };

  return (
    <div className={`pixel-art-widget ${className}`}>
      <div className="pa-canvas-container">
        {animType === "image" && imageSrc ? (
          <img src={imageSrc} alt="Pixel Art" className="pa-image" />
        ) : (
          <canvas ref={canvasRef} className="pa-canvas" />
        )}
        <div className="pa-controls-overlay">
          <button
            className="pa-mode-btn"
            onClick={() => setShowPicker(!showPicker)}
            title="切换动画"
          >
            {ANIMATIONS.find((a) => a.id === animType)?.label || "选择"}
          </button>
        </div>
      </div>

      {showPicker && (
        <div className="pa-picker" onClick={(e) => e.stopPropagation()}>
          {ANIMATIONS.map((a) => (
            <button
              key={a.id}
              className={`pa-option ${a.id === animType ? "active" : ""}`}
              onClick={() => {
                if (a.id === "image") {
                  pickImage();
                } else {
                  setAnimType(a.id as AnimationType);
                }
                setShowPicker(false);
              }}
            >
              {a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
