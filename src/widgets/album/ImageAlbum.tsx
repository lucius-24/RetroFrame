/**
 * Image Album Widget (PRD Section 9.5).
 * Visual effects: fade, kenburns, film, polaroid, crt, vhs, vintage, vignette.
 * Persists directory and effect to DB.
 */

import { useState, useEffect, useCallback, useRef } from "react";
import { invoke, convertFileSrc } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { useScheduler } from "../../shared/useScheduler";

interface ImageAlbumProps {
  sourceDirs?: string[];
  mode?: "sequential" | "random" | "shuffle";
  transition?: string;
  intervalSec?: number;
  showInfo?: boolean;
  className?: string;
}

const STORAGE_KEY = "album_directory";
const EFFECT_KEY = "album_effect";

const EFFECTS = [
  { id: "fade", label: "淡入淡出" },
  { id: "kenburns", label: "Ken Burns" },
  { id: "film", label: "胶片" },
  { id: "polaroid", label: "拍立得" },
  { id: "crt", label: "CRT" },
  { id: "vhs", label: "VHS" },
  { id: "vintage", label: "老照片" },
  { id: "vignette", label: "暗角" },
  { id: "none", label: "无效果" },
];

function mediaFileName(source: string): string {
  const withoutQuery = source.split("?")[0];
  try {
    return decodeURIComponent(withoutQuery).split(/[\\/]/).pop() || "媒体文件";
  } catch {
    return withoutQuery.split(/[\\/]/).pop() || "媒体文件";
  }
}

export function ImageAlbum({
  sourceDirs = [],
  mode = "sequential",
  transition = "fade",
  intervalSec = 8,
  showInfo = true,
  className = "",
}: ImageAlbumProps) {
  const sourceDirectory = sourceDirs[0] || "";
  const [images, setImages] = useState<string[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [directory, setDirectory] = useState(sourceDirectory);
  const [paused, setPaused] = useState(false);
  const [effect, setEffect] = useState(transition);
  const [showEffectPicker, setShowEffectPicker] = useState(false);
  const [corruptCount, setCorruptCount] = useState(0);
  const [mediaOrientation, setMediaOrientation] = useState<"unknown" | "portrait" | "landscape">(
    "unknown",
  );
  const initialized = useRef(false);

  // Load saved directory and effect from DB
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    if (sourceDirectory) {
      setDirectory(sourceDirectory);
      return;
    }

    invoke<string>("get_setting", { key: STORAGE_KEY })
      .then((v) => {
        if (v) {
          const dir = v.replace(/"/g, "");
          if (dir) setDirectory(dir);
        }
      })
      .catch(() => {});

    invoke<string>("get_setting", { key: EFFECT_KEY })
      .then((v) => {
        if (v) {
          const eff = v.replace(/"/g, "");
          if (eff) setEffect(eff);
        }
      })
      .catch(() => {});
  }, [sourceDirectory]);

  // Save directory to DB
  const saveDirectory = async (dir: string) => {
    setDirectory(dir);
    try {
      await invoke("set_setting", { key: STORAGE_KEY, value: JSON.stringify(dir) });
    } catch (e) {
      console.error("Failed to save album directory:", e);
    }
  };

  // Save effect to DB
  const saveEffect = async (eff: string) => {
    setEffect(eff);
    setShowEffectPicker(false);
    try {
      await invoke("set_setting", { key: EFFECT_KEY, value: JSON.stringify(eff) });
    } catch (e) {
      console.error("Failed to save album effect:", e);
    }
  };

  // Load images from directory
  const loadImages = useCallback(async (dir: string) => {
    if (!dir) return;
    try {
      const files = await invoke<string[]>("list_images_in_dir", { directory: dir });
      if (files.length === 0) {
        setError("目录中没有找到图片或视频");
        setImages([]);
        return;
      }
      const urls = files.map((file) => convertFileSrc(file));
      setImages(urls);
      setError(null);
      setCurrentIndex(0);
    } catch (err: unknown) {
      // 区分错误类型，提供明确提示（PRD 20.2: "目录失效时有明确提示"）
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("Not a directory") || msg.includes("FileNotAccessible")) {
        setError("目录失效或不可访问，请重新选择目录");
      } else if (msg.includes("permission") || msg.includes("denied")) {
        setError("目录无访问权限");
      } else {
        setError(`加载失败: ${msg}`);
      }
      setImages([]);
    }
  }, []);

  useEffect(() => {
    if (directory) loadImages(directory);
  }, [directory, loadImages]);

  useEffect(() => {
    setMediaOrientation("unknown");
  }, [currentIndex]);

  // Auto-advance timer
  useScheduler(
    () => {
      if (images.length <= 1 || paused) return;
      setCurrentIndex((prev) => {
        if (mode === "random" || mode === "shuffle") {
          let next = Math.floor(Math.random() * images.length);
          while (next === prev && images.length > 1) {
            next = Math.floor(Math.random() * images.length);
          }
          return next;
        }
        return (prev + 1) % images.length;
      });
    },
    Math.max(1, intervalSec) * 1000,
  );

  // Pick directory via Tauri dialog
  const pickDirectory = async () => {
    try {
      const selected = await open({ directory: true, multiple: false, title: "选择图片目录" });
      if (selected) saveDirectory(selected as string);
    } catch {
      const dir = prompt("输入图片目录路径:", directory || "C:\\Users\\Lucius\\Pictures");
      if (dir) saveDirectory(dir);
    }
  };

  const goNext = () => {
    if (images.length > 0) setCurrentIndex((prev) => (prev + 1) % images.length);
  };
  const goPrev = () => {
    if (images.length > 0) setCurrentIndex((prev) => (prev - 1 + images.length) % images.length);
  };

  const handleMediaError = useCallback(() => {
    setCorruptCount((count) => count + 1);
    if (images.length > 1) {
      setCurrentIndex((index) => index % (images.length - 1));
    }
  }, [images.length]);

  if (!directory || images.length === 0) {
    return (
      <div className={`album-empty ${className}`}>
        <div className="album-empty-icon">📷</div>
        <div className="album-empty-text">{error || "未配置图片目录"}</div>
        <button className="album-pick-btn" onClick={pickDirectory}>
          选择目录
        </button>
      </div>
    );
  }

  const currentImage = images[currentIndex];
  const fileName = mediaFileName(currentImage);
  // 判断当前文件是否为视频（PRD 9.5, 20.2: 图片+视频混播）
  const videoExt = ["mp4", "webm", "mov", "mkv", "avi", "m4v"];
  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  const isVideo = videoExt.includes(ext);

  const updateMediaOrientation = (width: number, height: number) => {
    if (width <= 0 || height <= 0) return;
    setMediaOrientation(height > width ? "portrait" : "landscape");
  };

  return (
    <div className={`image-album ${className}`} data-effect={effect}>
      {/* Image with effect */}
      <div
        className={`album-image-wrapper album-effect-${effect} album-orientation-${mediaOrientation}`}
        data-orientation={mediaOrientation}
      >
        {!isVideo && mediaOrientation === "portrait" && (
          <div
            className="album-image-backdrop"
            style={{ backgroundImage: `url(${JSON.stringify(currentImage)})` }}
            aria-hidden="true"
          />
        )}
        {isVideo ? (
          <video
            key={`cur-${currentIndex}`}
            src={currentImage}
            className="album-image album-image-foreground"
            autoPlay
            loop
            muted
            playsInline
            onLoadedMetadata={(event) =>
              updateMediaOrientation(
                event.currentTarget.videoWidth,
                event.currentTarget.videoHeight,
              )
            }
            onError={handleMediaError}
          />
        ) : (
          <img
            key={`cur-${currentIndex}`}
            src={currentImage}
            alt={fileName}
            className="album-image album-image-foreground"
            onLoad={(event) =>
              updateMediaOrientation(
                event.currentTarget.naturalWidth,
                event.currentTarget.naturalHeight,
              )
            }
            onError={handleMediaError}
          />
        )}
        {/* VHS overlay */}
        {effect === "vhs" && <div className="album-vhs-overlay" />}
        {/* CRT scanlines */}
        {effect === "crt" && <div className="album-crt-overlay" />}
        {/* Vignette */}
        {(effect === "vignette" || effect === "film" || effect === "vintage") && (
          <div className="album-vignette-overlay" />
        )}
        {/* Film grain */}
        {(effect === "film" || effect === "vintage") && <div className="album-grain-overlay" />}
      </div>

      {/* Controls */}
      <div className="album-controls">
        <button type="button" className="album-ctrl-btn" onClick={goPrev} aria-label="上一张">
          ‹
        </button>
        <button
          type="button"
          className="album-ctrl-btn"
          onClick={() => setPaused(!paused)}
          aria-label={paused ? "继续播放" : "暂停播放"}
        >
          {paused ? "▶" : "⏸"}
        </button>
        <button type="button" className="album-ctrl-btn" onClick={goNext} aria-label="下一张">
          ›
        </button>
        <button
          type="button"
          className="album-ctrl-btn"
          onClick={() => setShowEffectPicker(!showEffectPicker)}
          aria-label="选择显示效果"
        >
          🎨
        </button>
        <button
          type="button"
          className="album-ctrl-btn album-dir-btn"
          onClick={pickDirectory}
          aria-label="选择图片目录"
        >
          📂
        </button>
      </div>

      {/* Effect picker */}
      {showEffectPicker && (
        <div className="album-effect-picker">
          {EFFECTS.map((e) => (
            <button
              type="button"
              key={e.id}
              className={`album-effect-btn ${e.id === effect ? "active" : ""}`}
              onClick={() => saveEffect(e.id)}
            >
              {e.label}
            </button>
          ))}
        </div>
      )}

      {/* Info */}
      {showInfo && (
        <div className="album-info">
          <span className="album-counter">
            {currentIndex + 1} / {images.length}
          </span>
          <span className="album-filename">
            {fileName}
            {isVideo ? " 🎬" : ""}
          </span>
          <span className="album-mode">
            {paused ? "已暂停" : mode === "random" ? "随机" : "顺序"}
            {corruptCount > 0 && ` · ⚠${corruptCount}损坏`}
          </span>
        </div>
      )}
    </div>
  );
}
