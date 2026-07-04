/**
 * Particle Field Widget — 粒子动画
 * 50个粒子自由移动、边界反弹，距离小于阈值时连线
 */
import { useEffect, useRef } from "react";

const W = 300;
const H = 200;
const COUNT = 50;
const LINK_DIST = 60;  // 连线距离阈值

type P = { x: number; y: number; vx: number; vy: number };

// 初始化粒子
function initParticles(): P[] {
  return Array.from({ length: COUNT }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    vx: (Math.random() - 0.5) * 1.2,
    vy: (Math.random() - 0.5) * 1.2,
  }));
}

export function ParticleField({ className = "" }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const particles = initParticles();
    let raf = 0;

    const render = () => {
      // 背景
      ctx.fillStyle = "#0a0e1a";
      ctx.fillRect(0, 0, W, H);

      // 更新位置并边界反弹
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0 || p.x > W) p.vx *= -1;
        if (p.y < 0 || p.y > H) p.vy *= -1;
      }

      // 连线（距离小于阈值）
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < LINK_DIST) {
            const alpha = (1 - dist / LINK_DIST) * 0.5;
            ctx.strokeStyle = `rgba(0, 229, 255, ${alpha})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.stroke();
          }
        }
      }

      // 粒子（青色）
      ctx.fillStyle = "#00e5ff";
      for (const p of particles) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
        ctx.fill();
      }

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className={`particle-field ${className}`}>
      <canvas ref={canvasRef} className="pf-canvas" />
    </div>
  );
}
