/**
 * Theme system (PRD Section 9.18, 6.5).
 *
 * Each theme has an optional `scanlines` property.
 * Themes like CRT Terminal have scanlines, others don't.
 */

export interface Theme {
  id: string;
  name: string;
  scanlines: boolean;
  vars: Record<string, string>;
}

export const BUILTIN_THEMES: Theme[] = [
  {
    id: "retro-70", name: "Retro 70", scanlines: true,
    vars: {
      "--bg-deep": "#1a1008", "--bg-panel": "#241a0e", "--bg-card": "#2e2214", "--bg-card-hover": "#3a2c1a",
      "--border": "rgba(255, 170, 60, 0.1)", "--border-bright": "rgba(255, 170, 60, 0.25)",
      "--neon-green": "#ffaa33", "--neon-cyan": "#ffcc66", "--neon-blue": "#cc8822", "--neon-purple": "#aa6633",
      "--neon-orange": "#ff8833", "--neon-red": "#cc4422", "--neon-yellow": "#ffcc00",
      "--text-primary": "#f0e0c0", "--text-secondary": "rgba(200, 170, 120, 0.6)", "--text-dim": "rgba(160, 130, 80, 0.35)",
      "--glow-green": "0 0 8px rgba(255,170,60,0.4), 0 0 20px rgba(255,170,60,0.15)",
      "--glow-cyan": "0 0 8px rgba(255,200,100,0.4), 0 0 20px rgba(255,200,100,0.15)",
      "--glow-text": "0 0 6px rgba(255,170,60,0.3)",
    },
  },
  {
    id: "crt-terminal", name: "CRT Terminal", scanlines: true,
    vars: {
      "--bg-deep": "#040812", "--bg-panel": "#0a1020", "--bg-card": "#0c1428", "--bg-card-hover": "#101a34",
      "--border": "rgba(0, 255, 170, 0.08)", "--border-bright": "rgba(0, 255, 170, 0.2)",
      "--neon-green": "#00ffaa", "--neon-cyan": "#00e5ff", "--neon-blue": "#4488ff", "--neon-purple": "#aa66ff",
      "--neon-orange": "#ff8844", "--neon-red": "#ff4466", "--neon-yellow": "#ffcc00",
      "--text-primary": "#e0f0e8", "--text-secondary": "rgba(160, 220, 200, 0.6)", "--text-dim": "rgba(120, 180, 160, 0.35)",
      "--glow-green": "0 0 8px rgba(0,255,170,0.4), 0 0 20px rgba(0,255,170,0.15)",
      "--glow-cyan": "0 0 8px rgba(0,229,255,0.4), 0 0 20px rgba(0,229,255,0.15)",
      "--glow-text": "0 0 6px rgba(0,255,170,0.3)",
    },
  },
  {
    id: "pixel-arcade", name: "Pixel Arcade", scanlines: true,
    vars: {
      "--bg-deep": "#0a000a", "--bg-panel": "#140014", "--bg-card": "#1e001e", "--bg-card-hover": "#2a002a",
      "--border": "rgba(255, 0, 200, 0.1)", "--border-bright": "rgba(255, 0, 200, 0.3)",
      "--neon-green": "#00ff66", "--neon-cyan": "#00ffff", "--neon-blue": "#6644ff", "--neon-purple": "#ff00cc",
      "--neon-orange": "#ff6600", "--neon-red": "#ff0044", "--neon-yellow": "#ffff00",
      "--text-primary": "#f0e0ff", "--text-secondary": "rgba(200, 160, 255, 0.6)", "--text-dim": "rgba(160, 100, 200, 0.35)",
      "--glow-green": "0 0 8px rgba(0,255,100,0.5), 0 0 20px rgba(0,255,100,0.2)",
      "--glow-cyan": "0 0 8px rgba(0,255,255,0.5), 0 0 20px rgba(0,255,255,0.2)",
      "--glow-text": "0 0 6px rgba(255,0,200,0.3)",
    },
  },
  {
    id: "space-console", name: "Space Console", scanlines: true,
    vars: {
      "--bg-deep": "#020208", "--bg-panel": "#080812", "--bg-card": "#0e0e1e", "--bg-card-hover": "#141428",
      "--border": "rgba(100, 140, 255, 0.08)", "--border-bright": "rgba(100, 140, 255, 0.2)",
      "--neon-green": "#44ff88", "--neon-cyan": "#66ccff", "--neon-blue": "#5588ff", "--neon-purple": "#8866ff",
      "--neon-orange": "#ff8855", "--neon-red": "#ff5566", "--neon-yellow": "#ffdd44",
      "--text-primary": "#c8d8f0", "--text-secondary": "rgba(140, 170, 220, 0.6)", "--text-dim": "rgba(100, 130, 180, 0.35)",
      "--glow-green": "0 0 8px rgba(68,255,136,0.4), 0 0 20px rgba(68,255,136,0.15)",
      "--glow-cyan": "0 0 8px rgba(102,204,255,0.4), 0 0 20px rgba(102,204,255,0.15)",
      "--glow-text": "0 0 6px rgba(100,140,255,0.3)",
    },
  },
  {
    id: "minimal-glass", name: "Minimal Glass", scanlines: false,
    vars: {
      "--bg-deep": "#0f0f14", "--bg-panel": "#16161e", "--bg-card": "rgba(255,255,255,0.04)", "--bg-card-hover": "rgba(255,255,255,0.07)",
      "--border": "rgba(255,255,255,0.06)", "--border-bright": "rgba(255,255,255,0.12)",
      "--neon-green": "#7ec8e3", "--neon-cyan": "#a0d2db", "--neon-blue": "#6c8ebf", "--neon-purple": "#9673a6",
      "--neon-orange": "#d4a574", "--neon-red": "#c76b6b", "--neon-yellow": "#d4c87a",
      "--text-primary": "#d8dee9", "--text-secondary": "rgba(200, 210, 220, 0.5)", "--text-dim": "rgba(160, 170, 180, 0.3)",
      "--glow-green": "0 0 6px rgba(126,200,227,0.3)", "--glow-cyan": "0 0 6px rgba(160,210,219,0.3)", "--glow-text": "none",
    },
  },
  {
    id: "industrial-panel", name: "Industrial Panel", scanlines: false,
    vars: {
      "--bg-deep": "#1a1a1a", "--bg-panel": "#222222", "--bg-card": "#2a2a2a", "--bg-card-hover": "#333333",
      "--border": "rgba(255, 200, 50, 0.08)", "--border-bright": "rgba(255, 200, 50, 0.2)",
      "--neon-green": "#88cc44", "--neon-cyan": "#44cccc", "--neon-blue": "#4488cc", "--neon-purple": "#8866aa",
      "--neon-orange": "#cc8833", "--neon-red": "#cc4444", "--neon-yellow": "#ffcc33",
      "--text-primary": "#e8e0d0", "--text-secondary": "rgba(200, 190, 170, 0.6)", "--text-dim": "rgba(160, 150, 130, 0.35)",
      "--glow-green": "0 0 6px rgba(136,204,68,0.3)", "--glow-cyan": "0 0 6px rgba(68,204,204,0.3)", "--glow-text": "0 0 4px rgba(255,200,50,0.2)",
    },
  },
  {
    id: "macintosh-classic", name: "Macintosh Classic", scanlines: false,
    vars: {
      "--bg-deep": "#e8e0d0", "--bg-panel": "#f0e8d8", "--bg-card": "#f5f0e5", "--bg-card-hover": "#eae5d5",
      "--border": "rgba(0, 0, 0, 0.1)", "--border-bright": "rgba(0, 0, 0, 0.2)",
      "--neon-green": "#333333", "--neon-cyan": "#333333", "--neon-blue": "#333333", "--neon-purple": "#333333",
      "--neon-orange": "#333333", "--neon-red": "#333333", "--neon-yellow": "#333333",
      "--text-primary": "#1a1a1a", "--text-secondary": "rgba(0, 0, 0, 0.5)", "--text-dim": "rgba(0, 0, 0, 0.25)",
      "--glow-green": "none", "--glow-cyan": "none", "--glow-text": "none",
    },
  },
  {
    id: "windows-95", name: "Windows 95", scanlines: false,
    vars: {
      "--bg-deep": "#008080", "--bg-panel": "#c0c0c0", "--bg-card": "#c0c0c0", "--bg-card-hover": "#d0d0d0",
      "--border": "rgba(0, 0, 0, 0.3)", "--border-bright": "rgba(0, 0, 0, 0.5)",
      "--neon-green": "#000000", "--neon-cyan": "#000000", "--neon-blue": "#000080", "--neon-purple": "#800080",
      "--neon-orange": "#000000", "--neon-red": "#ff0000", "--neon-yellow": "#000000",
      "--text-primary": "#000000", "--text-secondary": "rgba(0, 0, 0, 0.6)", "--text-dim": "rgba(0, 0, 0, 0.3)",
      "--glow-green": "none", "--glow-cyan": "none", "--glow-text": "none",
    },
  },
  {
    id: "cyberpunk", name: "Cyberpunk", scanlines: true,
    vars: {
      "--bg-deep": "#0d0208", "--bg-panel": "#150510", "--bg-card": "#1a0818", "--bg-card-hover": "#220a20",
      "--border": "rgba(255, 0, 100, 0.1)", "--border-bright": "rgba(255, 0, 100, 0.25)",
      "--neon-green": "#39ff14", "--neon-cyan": "#00fff5", "--neon-blue": "#4d4dff", "--neon-purple": "#ff00ff",
      "--neon-orange": "#ff6e27", "--neon-red": "#ff003c", "--neon-yellow": "#f5ff00",
      "--text-primary": "#ffccdd", "--text-secondary": "rgba(255, 150, 200, 0.6)", "--text-dim": "rgba(200, 100, 150, 0.35)",
      "--glow-green": "0 0 10px rgba(57,255,20,0.5), 0 0 25px rgba(57,255,20,0.2)",
      "--glow-cyan": "0 0 10px rgba(0,255,245,0.5), 0 0 25px rgba(0,255,245,0.2)",
      "--glow-text": "0 0 8px rgba(255,0,100,0.4)",
    },
  },
  {
    id: "flip-clock", name: "Flip Clock", scanlines: false,
    vars: {
      "--bg-deep": "#1a1a2e", "--bg-panel": "#16213e", "--bg-card": "#0f3460", "--bg-card-hover": "#1a4080",
      "--border": "rgba(0, 200, 255, 0.08)", "--border-bright": "rgba(0, 200, 255, 0.2)",
      "--neon-green": "#00d4aa", "--neon-cyan": "#00c8ff", "--neon-blue": "#4488ff", "--neon-purple": "#7744ff",
      "--neon-orange": "#ff8844", "--neon-red": "#ff4466", "--neon-yellow": "#ffcc00",
      "--text-primary": "#e0f0ff", "--text-secondary": "rgba(160, 200, 240, 0.6)", "--text-dim": "rgba(120, 160, 200, 0.35)",
      "--glow-green": "0 0 8px rgba(0,212,170,0.4), 0 0 20px rgba(0,212,170,0.15)",
      "--glow-cyan": "0 0 8px rgba(0,200,255,0.4), 0 0 20px rgba(0,200,255,0.15)",
      "--glow-text": "0 0 6px rgba(0,200,255,0.3)",
    },
  },
];

/// Apply a theme by setting CSS custom properties on :root.
export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  for (const [key, value] of Object.entries(theme.vars)) {
    root.style.setProperty(key, value);
  }
  // Toggle scanline overlay
  root.setAttribute("data-scanlines", theme.scanlines ? "true" : "false");
}
