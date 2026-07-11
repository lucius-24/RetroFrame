/**
 * Game of Life Widget — 康威生命游戏
 * 30x20 网格，随机初始化，每200ms更新一代
 */
import { useCallback, useState, useEffect, useRef } from "react";
import { useScheduler } from "../../shared/useScheduler";

const COLS = 30;
const ROWS = 20;
const CELL = 12;

// 随机初始化网格
function initGrid(): number[][] {
  return Array.from({ length: ROWS }, () =>
    Array.from({ length: COLS }, () => (Math.random() < 0.3 ? 1 : 0)),
  );
}

// 计算下一代
function nextGen(grid: number[][]): number[][] {
  const out = grid.map((r) => [...r]);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = (x + dx + COLS) % COLS;
          const ny = (y + dy + ROWS) % ROWS;
          n += grid[ny][nx];
        }
      }
      // 生命游戏规则
      if (grid[y][x] === 1) out[y][x] = n === 2 || n === 3 ? 1 : 0;
      else out[y][x] = n === 3 ? 1 : 0;
    }
  }
  return out;
}

export function GameOfLife({ className = "" }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gridRef = useRef<number[][]>(initGrid());
  const [gen, setGen] = useState(0);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const grid = gridRef.current;
    ctx.fillStyle = "#0a0e1a";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#00e5ff";
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (grid[y][x]) ctx.fillRect(x * CELL + 1, y * CELL + 1, CELL - 2, CELL - 2);
      }
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = COLS * CELL;
    canvas.height = ROWS * CELL;
    draw();
  }, [draw]);

  useScheduler(() => {
    gridRef.current = nextGen(gridRef.current);
    setGen((g) => g + 1);
    draw();
  }, 200);

  return (
    <div className={`game-of-life ${className}`}>
      <div className="gol-gen">第 {gen} 代</div>
      <canvas ref={canvasRef} className="gol-canvas" />
    </div>
  );
}
