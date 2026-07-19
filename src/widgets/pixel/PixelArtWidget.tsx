/**
 * Immersive pixel gallery and low-resolution canvas animations.
 * Built-in artwork is original and rendered locally without network assets.
 */

import { useEffect, useRef, useState } from "react";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { PIXEL_ART_SCENES } from "./pixelScenes";

interface PixelArtWidgetProps {
  className?: string;
}

type PixelMode =
  | "gallery"
  | "fire"
  | "rain"
  | "starfield"
  | "matrix"
  | "ocean"
  | "snow"
  | "city"
  | "image";

const MODES: Array<{ id: PixelMode; label: string }> = [
  { id: "gallery", label: "🎨 像素画廊" },
  { id: "fire", label: "🔥 像素火焰" },
  { id: "rain", label: "🌧 像素雨幕" },
  { id: "starfield", label: "✨ 星空穿梭" },
  { id: "matrix", label: "💚 代码雨" },
  { id: "ocean", label: "🌊 月下海浪" },
  { id: "snow", label: "❄ 雪夜小镇" },
  { id: "city", label: "🌆 霓虹都市" },
  { id: "image", label: "🖼 本地图片" },
];

const COLORS = {
  fire: ["#ff2010", "#ff5a16", "#ff9426", "#ffd34d", "#fff3a0", "#ffffff"],
  rain: ["#17365f", "#245d8b", "#348ac2", "#54b4de", "#8be0f5", "#d7f7ff"],
  starfield: ["#ffffff", "#c6d8ff", "#a897ff", "#64e8ff"],
  matrix: ["#063b20", "#087a35", "#10ad4d", "#24dd67", "#9dffb4"],
};

type Particle = { x: number; y: number; v: number; c: number; drift: number };

export function PixelArtWidget({ className = "" }: PixelArtWidgetProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<PixelMode>("gallery");
  const [sceneIndex, setSceneIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [imageSrc, setImageSrc] = useState("");
  const [showPicker, setShowPicker] = useState(false);
  const frameRef = useRef(0);

  const changeScene = (direction: number) => {
    setSceneIndex((current) =>
      (current + direction + PIXEL_ART_SCENES.length) % PIXEL_ART_SCENES.length,
    );
  };

  useEffect(() => {
    if (mode !== "gallery" || !autoPlay) return;
    const timer = window.setInterval(() => changeScene(1), 8000);
    return () => window.clearInterval(timer);
  }, [mode, autoPlay]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || mode === "image") return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = 96;
    const height = 64;
    canvas.width = width;
    canvas.height = height;
    ctx.imageSmoothingEnabled = false;

    if (mode === "gallery") {
      PIXEL_ART_SCENES[sceneIndex].draw(ctx, width, height);
      return;
    }

    let particles: Particle[] = [];
    let animationId = 0;
    let lastFrame = 0;

    const makeParticle = (overrides: Partial<Particle> = {}): Particle => ({
      x: Math.random() * width,
      y: Math.random() * height,
      v: Math.random() * 2 + 0.5,
      c: 0,
      drift: Math.random() - 0.5,
      ...overrides,
    });

    if (mode === "fire") {
      particles = Array.from({ length: 320 }, () =>
        makeParticle({ y: height - Math.random() * 12, v: -Math.random() * 2.4 - 0.4 }),
      );
    } else if (mode === "rain") {
      particles = Array.from({ length: 135 }, (_, index) =>
        makeParticle({ v: Math.random() * 3 + 1.5, c: index % COLORS.rain.length }),
      );
    } else if (mode === "starfield") {
      particles = Array.from({ length: 110 }, (_, index) =>
        makeParticle({ v: Math.random() * 0.8 + 0.15, c: index % COLORS.starfield.length }),
      );
    } else if (mode === "matrix") {
      particles = Array.from({ length: 44 }, (_, index) =>
        makeParticle({ x: Math.floor(Math.random() * width), c: index % COLORS.matrix.length }),
      );
    } else if (mode === "snow") {
      particles = Array.from({ length: 125 }, (_, index) =>
        makeParticle({ v: Math.random() * 0.7 + 0.25, c: index % 3 }),
      );
    } else if (mode === "city") {
      particles = Array.from({ length: 18 }, (_, index) =>
        makeParticle({ x: Math.random() * width, y: 57 + (index % 3) * 2, v: 0.4 + Math.random() }),
      );
    }

    const paintOcean = () => {
      ctx.fillStyle = "#071329";
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#f4e8c1";
      ctx.fillRect(70, 8, 9, 9);
      ctx.fillStyle = "#071329";
      ctx.fillRect(70, 8, 3, 3);
      const waveColors = ["#102c4a", "#15415e", "#1d6178", "#2a8491", "#6cc3bd"];
      for (let row = 0; row < 5; row++) {
        const y = 33 + row * 6;
        ctx.fillStyle = waveColors[row];
        ctx.fillRect(0, y, width, 7);
        ctx.fillStyle = row > 2 ? "#a5e0ce" : "#4f91a0";
        for (let x = -8; x < width; x += 14) {
          const offset = Math.round(Math.sin(frameRef.current * 0.08 + row) * 4);
          ctx.fillRect(x + offset, y, 7, 1);
        }
      }
      ctx.fillStyle = "#0b1d27";
      ctx.fillRect(0, 29, 23, 5);
      ctx.fillRect(8, 24, 12, 6);
      ctx.fillStyle = "#f0b35c";
      ctx.fillRect(75, 19, 1, 13);
      ctx.fillRect(73, 29, 5, 1);
    };

    const paintSnowTown = () => {
      ctx.fillStyle = "#0a1430";
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#24345b";
      ctx.fillRect(0, 44, width, 20);
      const houses = [4, 25, 48, 72];
      houses.forEach((x, index) => {
        ctx.fillStyle = index % 2 ? "#253047" : "#30384a";
        ctx.fillRect(x, 36 - (index % 2) * 4, 17, 17 + (index % 2) * 4);
        ctx.fillStyle = "#d7edf0";
        ctx.fillRect(x - 2, 34 - (index % 2) * 4, 21, 3);
        ctx.fillStyle = "#ffd36b";
        ctx.fillRect(x + 4, 41, 3, 4);
        ctx.fillRect(x + 11, 41, 3, 4);
      });
      ctx.fillStyle = "#eaf6f5";
      ctx.fillRect(0, 53, width, 11);
    };

    const paintCity = () => {
      ctx.fillStyle = "#050513";
      ctx.fillRect(0, 0, width, height);
      const buildings = [
        [0, 16, 18, "#14142c"],
        [17, 8, 16, "#111b35"],
        [32, 22, 15, "#1e1333"],
        [46, 5, 18, "#101c34"],
        [63, 14, 16, "#20132e"],
        [78, 2, 18, "#10162a"],
      ] as const;
      buildings.forEach(([x, y, buildingWidth, color], buildingIndex) => {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, buildingWidth, 55 - y);
        for (let wy = y + 5; wy < 51; wy += 7) {
          for (let wx = x + 3; wx < x + buildingWidth - 2; wx += 6) {
            ctx.fillStyle = (wx + wy + buildingIndex + frameRef.current / 12) % 4 < 2 ? "#ffcf55" : "#16445f";
            ctx.fillRect(wx, wy, 2, 2);
          }
        }
      });
      ctx.fillStyle = "#141421";
      ctx.fillRect(0, 55, width, 9);
      ctx.fillStyle = "#d83e9d";
      ctx.fillRect(35, 27, 3, 18);
      ctx.fillStyle = "#21d4cf";
      ctx.fillRect(68, 21, 4, 20);
    };

    const render = (timestamp: number) => {
      animationId = requestAnimationFrame(render);
      if (timestamp - lastFrame < 48) return;
      lastFrame = timestamp;
      frameRef.current += 1;

      const colors = mode in COLORS ? COLORS[mode as keyof typeof COLORS] : COLORS.fire;

      if (mode === "ocean") {
        paintOcean();
        return;
      }
      if (mode === "snow") paintSnowTown();
      else if (mode === "city") paintCity();
      else {
        ctx.fillStyle = mode === "rain" ? "rgba(3, 12, 28, .34)" : "rgba(0, 0, 0, .2)";
        ctx.fillRect(0, 0, width, height);
      }

      if (mode === "fire") {
        for (const particle of particles) {
          particle.y += particle.v;
          particle.x += particle.drift;
          particle.c = Math.min(COLORS.fire.length - 1, particle.c + 0.04);
          if (particle.y < 8 || particle.c >= COLORS.fire.length - 1) {
            particle.y = height;
            particle.x = Math.random() * width;
            particle.c = 0;
          }
          ctx.fillStyle = colors[Math.floor(particle.c)];
          ctx.fillRect(Math.floor(particle.x), Math.floor(particle.y), 2, 2);
        }
      } else if (mode === "rain") {
        for (const particle of particles) {
          particle.y += particle.v;
          particle.x += 0.35;
          if (particle.y > height) {
            particle.y = -3;
            particle.x = Math.random() * width;
          }
          ctx.fillStyle = colors[particle.c];
          ctx.fillRect(Math.floor(particle.x), Math.floor(particle.y), 1, 4);
        }
      } else if (mode === "starfield") {
        for (const particle of particles) {
          particle.x += particle.v;
          if (particle.x > width) {
            particle.x = 0;
            particle.y = Math.random() * height;
          }
          ctx.globalAlpha = 0.45 + 0.55 * Math.abs(Math.sin(frameRef.current * 0.08 + particle.x));
          ctx.fillStyle = colors[particle.c];
          ctx.fillRect(Math.floor(particle.x), Math.floor(particle.y), particle.v > 0.65 ? 2 : 1, 1);
        }
        ctx.globalAlpha = 1;
      } else if (mode === "matrix") {
        for (const particle of particles) {
          particle.y += particle.v;
          if (particle.y > height) {
            particle.y = -5;
            particle.x = Math.floor(Math.random() * width);
          }
          const char = String.fromCharCode(0x30a0 + Math.floor(Math.random() * 80));
          ctx.font = "5px monospace";
          ctx.fillStyle = colors[particle.c];
          ctx.fillText(char, particle.x, particle.y);
        }
      } else if (mode === "snow") {
        for (const particle of particles) {
          particle.y += particle.v;
          particle.x += Math.sin(frameRef.current * 0.04 + particle.y) * 0.15;
          if (particle.y > height) {
            particle.y = -2;
            particle.x = Math.random() * width;
          }
          ctx.fillStyle = particle.c === 0 ? "#ffffff" : "#b9d9ef";
          ctx.fillRect(Math.floor(particle.x), Math.floor(particle.y), particle.c === 0 ? 2 : 1, 1);
        }
      } else if (mode === "city") {
        for (const particle of particles) {
          particle.x += particle.v;
          if (particle.x > width) particle.x = -4;
          ctx.fillStyle = particle.c % 2 ? "#ff3f9f" : "#3ef4e4";
          ctx.fillRect(Math.floor(particle.x), Math.floor(particle.y), 4, 1);
        }
      }
    };

    animationId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animationId);
  }, [mode, sceneIndex]);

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
        setMode("image");
      }
    } catch (error) {
      console.error("File pick failed:", error);
    }
  };

  const selectMode = (nextMode: PixelMode) => {
    if (nextMode === "image") void pickImage();
    else setMode(nextMode);
    setShowPicker(false);
  };

  const activeScene = PIXEL_ART_SCENES[sceneIndex];

  return (
    <div className={`pixel-art-widget ${className}`} data-pixel-mode={mode}>
      <div className="pa-canvas-container">
        {mode === "image" && imageSrc ? (
          <img src={imageSrc} alt="本地像素画" className="pa-image" />
        ) : (
          <canvas ref={canvasRef} className="pa-canvas" aria-label="像素画布" />
        )}

        {mode === "gallery" && (
          <div key={activeScene.id} className="pa-caption" aria-live="polite">
            <strong>{activeScene.name}</strong>
            <span>{activeScene.subtitle}</span>
            <i>{sceneIndex + 1}/{PIXEL_ART_SCENES.length}</i>
          </div>
        )}

        <div className="pa-controls-overlay">
          <button
            className="pa-mode-btn"
            onClick={() => setShowPicker((visible) => !visible)}
            aria-expanded={showPicker}
            title="切换像素画或动画"
          >
            {MODES.find((item) => item.id === mode)?.label ?? "选择"}
          </button>
        </div>

        {mode === "gallery" && (
          <div className="pa-gallery-controls" aria-label="像素画轮播控制">
            <button onClick={() => changeScene(-1)} aria-label="上一幅像素画">‹</button>
            <button onClick={() => setAutoPlay((playing) => !playing)} aria-label={autoPlay ? "暂停轮播" : "继续轮播"}>
              {autoPlay ? "Ⅱ" : "▶"}
            </button>
            <button onClick={() => changeScene(1)} aria-label="下一幅像素画">›</button>
          </div>
        )}
      </div>

      {showPicker && (
        <div className="pa-picker" onClick={(event) => event.stopPropagation()}>
          {MODES.map((item) => (
            <button
              key={item.id}
              className={`pa-option ${item.id === mode ? "active" : ""}`}
              onClick={() => selectMode(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
