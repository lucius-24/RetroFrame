/**
 * Real-time music spectrum widget.
 *
 * System and microphone modes consume 64 FFT bands produced by the native
 * WASAPI capture service. Demo mode is kept as an explicit fallback instead
 * of silently pretending generated motion is live audio.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { useScheduler } from "../../shared/useScheduler";

interface MusicSpectrumProps {
  className?: string;
}

type VisualMode = "bars" | "wave" | "circular";
type AudioSource = "system" | "microphone" | "demo";

interface AudioSpectrumFrame {
  bands: number[];
  level: number;
  source: string;
  deviceName: string;
  status: "idle" | "starting" | "active" | "silent" | "error";
  error?: string | null;
}

const SOURCE_KEY = "music_spectrum_source";
const BAND_COUNT = 64;

const MODES: { id: VisualMode; label: string; icon: string }[] = [
  { id: "bars", label: "频谱条", icon: "▮" },
  { id: "wave", label: "波形", icon: "〜" },
  { id: "circular", label: "圆形", icon: "◯" },
];

const SOURCES: { id: AudioSource; label: string; icon: string }[] = [
  { id: "system", label: "系统扬声器", icon: "🔊" },
  { id: "microphone", label: "麦克风", icon: "🎙" },
  { id: "demo", label: "演示动画", icon: "✦" },
];

function isAudioSource(value: unknown): value is AudioSource {
  return value === "system" || value === "microphone" || value === "demo";
}

/**
 * Lift quiet and mid-level bands while softly compressing loud peaks. This
 * fills the canvas at normal listening volume without making every band clip.
 */
export function amplifySpectrumBand(value: number): number {
  const normalized = Math.min(1, Math.max(0, value));
  if (normalized === 0) return 0;
  return Math.min(1, Math.pow(normalized, 0.78) * 1.38);
}

export function MusicSpectrum({ className = "" }: MusicSpectrumProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<VisualMode>("bars");
  const [source, setSource] = useState<AudioSource>("system");
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [capture, setCapture] = useState<
    Pick<AudioSpectrumFrame, "status" | "deviceName" | "error">
  >({ status: "idle", deviceName: "", error: null });
  const frameRef = useRef(0);
  const liveDataRef = useRef<number[]>(new Array(BAND_COUNT).fill(0));
  const displayDataRef = useRef<number[]>(new Array(BAND_COUNT).fill(0));
  const animRef = useRef(0);
  const sourceRef = useRef(source);
  const statusRef = useRef<AudioSpectrumFrame["status"]>("idle");

  sourceRef.current = source;
  statusRef.current = capture.status;

  useEffect(() => {
    if (!isTauri()) {
      setSource("demo");
      setSettingsLoaded(true);
      return;
    }
    invoke<string>("get_setting", { key: SOURCE_KEY })
      .then((saved) => {
        try {
          const parsed: unknown = JSON.parse(saved || '"system"');
          if (isAudioSource(parsed)) setSource(parsed);
        } catch {
          // Keep the safe default source.
        }
      })
      .catch(() => {})
      .finally(() => {
        setSettingsLoaded(true);
      });
  }, []);

  useEffect(() => {
    if (!settingsLoaded) return;
    if (isTauri()) {
      void invoke("set_setting", { key: SOURCE_KEY, value: JSON.stringify(source) }).catch(
        () => {},
      );
    }
    liveDataRef.current.fill(0);
    if (source === "demo" || !isTauri()) {
      setCapture({ status: "idle", deviceName: "", error: null });
      return;
    }

    let disposed = false;
    let acquired = false;
    setCapture({ status: "starting", deviceName: "", error: null });
    void invoke<AudioSpectrumFrame>("start_audio_spectrum", { source })
      .then((frame) => {
        if (disposed) {
          void invoke("stop_audio_spectrum").catch(() => undefined);
          return;
        }
        acquired = true;
        if (sourceRef.current !== source) return;
        liveDataRef.current = frame.bands.slice(0, BAND_COUNT);
        setCapture({ status: frame.status, deviceName: frame.deviceName, error: frame.error });
      })
      .catch((error) => {
        if (sourceRef.current !== source) return;
        setCapture({
          status: "error",
          deviceName: "",
          error: String(error || "音频设备不可用"),
        });
      });
    return () => {
      disposed = true;
      if (acquired) void invoke("stop_audio_spectrum").catch(() => undefined);
    };
  }, [settingsLoaded, source]);

  const pollSpectrum = useCallback(async () => {
    if (!settingsLoaded || !isTauri() || source === "demo") return;
    try {
      const frame = await invoke<AudioSpectrumFrame>("get_audio_spectrum");
      if (sourceRef.current !== source) return;
      if (frame.source !== source) {
        if (isAudioSource(frame.source) && frame.source !== "demo") setSource(frame.source);
        return;
      }
      liveDataRef.current = frame.bands.slice(0, BAND_COUNT);
      setCapture((current) => {
        if (
          current.status === frame.status &&
          current.deviceName === frame.deviceName &&
          current.error === frame.error
        ) {
          return current;
        }
        return { status: frame.status, deviceName: frame.deviceName, error: frame.error };
      });
    } catch (error) {
      setCapture({ status: "error", deviceName: "", error: String(error) });
    }
  }, [settingsLoaded, source]);

  useScheduler(pollSpectrum, 50, { immediate: true });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = 384;
    const height = 128;
    canvas.width = width;
    canvas.height = height;

    const draw = () => {
      frameRef.current += 1;
      const frame = frameRef.current;
      const useDemo = sourceRef.current === "demo" || statusRef.current === "error";

      for (let index = 0; index < BAND_COUNT; index += 1) {
        let target = 0;
        if (isActive && useDemo) {
          target = Math.random() * 0.28 + Math.sin(frame * 0.045 + index * 0.27) * 0.18 + 0.28;
        } else if (isActive) {
          target = liveDataRef.current[index] ?? 0;
        }
        const smoothing = target > displayDataRef.current[index] ? 0.46 : 0.18;
        displayDataRef.current[index] += (target - displayDataRef.current[index]) * smoothing;
      }

      const liquidSurface = canvas.closest(".appearance-liquid") !== null;
      if (liquidSurface) {
        ctx.clearRect(0, 0, width, height);
      } else {
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, width, height);
      }
      const data = displayDataRef.current;

      if (mode === "bars") {
        const barWidth = width / data.length;
        for (let index = 0; index < data.length; index += 1) {
          const barHeight = amplifySpectrumBand(data[index]) * height * 0.97;
          const hue = 180 + (index / data.length) * 160;
          ctx.fillStyle = `hsl(${hue}, 100%, 55%)`;
          ctx.fillRect(
            index * barWidth + 1,
            height - barHeight,
            Math.max(1, barWidth - 1),
            barHeight,
          );
        }
      } else if (mode === "wave") {
        ctx.beginPath();
        ctx.strokeStyle = "#00e5ff";
        ctx.lineWidth = 2;
        for (let index = 0; index < data.length; index += 1) {
          const x = (index / (data.length - 1)) * width;
          const direction = index % 2 === 0 ? 1 : -1;
          const y = height / 2 + direction * amplifySpectrumBand(data[index]) * height * 0.46;
          if (index === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      } else {
        const centerX = width / 2;
        const centerY = height / 2;
        const radius = Math.min(centerX, centerY) * 0.48;
        ctx.beginPath();
        for (let index = 0; index <= data.length; index += 1) {
          const dataIndex = index % data.length;
          const angle = (dataIndex / data.length) * Math.PI * 2 - Math.PI / 2;
          const distance = radius + amplifySpectrumBand(data[dataIndex]) * radius * 0.82;
          const x = centerX + Math.cos(angle) * distance;
          const y = centerY + Math.sin(angle) * distance;
          if (index === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fillStyle = "rgba(0, 229, 255, 0.15)";
        ctx.fill();
        ctx.strokeStyle = "rgba(0, 229, 255, 0.85)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      animRef.current = requestAnimationFrame(draw);
    };

    animRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animRef.current);
  }, [mode, isActive]);

  const currentSource = SOURCES.find((item) => item.id === source) ?? SOURCES[0];
  const sourceStatus = !settingsLoaded
    ? "正在读取音频设置"
    : source === "demo"
      ? "演示动画"
      : capture.status === "error"
        ? `${currentSource.label}不可用 · 演示中`
        : capture.status === "starting"
          ? `正在连接${currentSource.label}`
          : capture.status === "silent"
            ? `${currentSource.label} · 静音`
            : capture.deviceName || currentSource.label;

  const cycleSource = () => {
    const index = SOURCES.findIndex((item) => item.id === source);
    setSource(SOURCES[(index + 1) % SOURCES.length].id);
  };

  return (
    <div className={`music-spectrum ${className}`}>
      <div className="ms-canvas-wrapper">
        <canvas ref={canvasRef} className="ms-canvas" />
        <div
          className={`ms-source-status ${capture.status === "error" ? "error" : ""}`}
          title={capture.error || sourceStatus}
        >
          <span aria-hidden="true">{currentSource.icon}</span>
          <span>{sourceStatus}</span>
        </div>
        <div className="ms-controls-overlay">
          <button
            type="button"
            className="ms-mode-btn"
            onClick={cycleSource}
            disabled={!settingsLoaded}
            title={`切换音频源（当前：${currentSource.label}）`}
            aria-label={`切换音频源，当前为${currentSource.label}`}
          >
            {currentSource.icon}
          </button>
          <button
            type="button"
            className="ms-mode-btn"
            onClick={() => setIsActive(!isActive)}
            title={isActive ? "暂停频谱" : "继续频谱"}
            aria-label={isActive ? "暂停频谱" : "继续频谱"}
          >
            {isActive ? "⏸" : "▶"}
          </button>
          {MODES.map((item) => (
            <button
              type="button"
              key={item.id}
              className={`ms-mode-btn ${mode === item.id ? "active" : ""}`}
              onClick={() => setMode(item.id)}
              title={item.label}
              aria-label={item.label}
            >
              {item.icon}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
