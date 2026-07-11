/**
 * Snake Game Widget — 贪吃蛇
 * 15x15 网格，方向键控制，记录最高分到 localStorage
 */
import { useState, useEffect, useRef, useCallback } from "react";

const GRID = 15; // 网格大小
const CELL = 20; // 单元像素
const SPEED = 130; // 每步间隔(ms)
const BEST_KEY = "snake_best_score";

type Pt = { x: number; y: number };

// 生成不与蛇身重叠的食物
function spawnFood(snake: Pt[]): Pt {
  while (true) {
    const f = { x: Math.floor(Math.random() * GRID), y: Math.floor(Math.random() * GRID) };
    if (!snake.some((s) => s.x === f.x && s.y === f.y)) return f;
  }
}

export function Snake({ className = "" }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const snakeRef = useRef<Pt[]>([{ x: 7, y: 7 }]);
  const dirRef = useRef<Pt>({ x: 1, y: 0 });
  const foodRef = useRef<Pt>(spawnFood(snakeRef.current));
  const rafRef = useRef<number>(0);
  const lastRef = useRef<number>(0);

  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => Number(localStorage.getItem(BEST_KEY)) || 0);
  const [over, setOver] = useState(false);

  // 重置游戏
  const reset = useCallback(() => {
    snakeRef.current = [{ x: 7, y: 7 }];
    dirRef.current = { x: 1, y: 0 };
    foodRef.current = spawnFood(snakeRef.current);
    setScore(0);
    setOver(false);
  }, []);

  // 键盘控制方向
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const d = dirRef.current;
      const map: Record<string, Pt> = {
        ArrowUp: { x: 0, y: -1 },
        ArrowDown: { x: 0, y: 1 },
        ArrowLeft: { x: -1, y: 0 },
        ArrowRight: { x: 1, y: 0 },
      };
      const nd = map[e.key];
      if (!nd) return;
      // 禁止180度反向
      if (nd.x + d.x === 0 && nd.y + d.y === 0) return;
      dirRef.current = nd;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // 游戏主循环
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = GRID * CELL;
    canvas.height = GRID * CELL;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const loop = (t: number) => {
      rafRef.current = requestAnimationFrame(loop);
      if (t - lastRef.current < SPEED) return;
      lastRef.current = t;

      if (over) return;
      const snake = snakeRef.current;
      const dir = dirRef.current;
      const head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };

      // 撞墙或撞自己 => 游戏结束
      if (
        head.x < 0 ||
        head.y < 0 ||
        head.x >= GRID ||
        head.y >= GRID ||
        snake.some((s) => s.x === head.x && s.y === head.y)
      ) {
        setOver(true);
        setBest((b) => {
          const nb = Math.max(b, score);
          localStorage.setItem(BEST_KEY, String(nb));
          return nb;
        });
        return;
      }

      snake.unshift(head);
      if (head.x === foodRef.current.x && head.y === foodRef.current.y) {
        setScore((s) => s + 1);
        foodRef.current = spawnFood(snake);
      } else {
        snake.pop();
      }

      // 绘制
      ctx.fillStyle = "#0a0e1a";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#ff4466";
      ctx.fillRect(foodRef.current.x * CELL + 2, foodRef.current.y * CELL + 2, CELL - 4, CELL - 4);
      ctx.fillStyle = "#00ffaa";
      for (const s of snake) ctx.fillRect(s.x * CELL + 1, s.y * CELL + 1, CELL - 2, CELL - 2);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [over, score]);

  return (
    <div className={`snake-game ${className}`}>
      <div className="sg-score">
        分数 {score} · 最高 {best}
        {over ? " · 已结束" : ""}
      </div>
      <canvas ref={canvasRef} className="sg-canvas" />
      <button className="sg-btn" onClick={reset}>
        {over ? "重新开始" : "重置"}
      </button>
    </div>
  );
}
