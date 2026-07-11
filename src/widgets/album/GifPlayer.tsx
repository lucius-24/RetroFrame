/**
 * GIF Player Widget (PRD Section 9.6).
 *
 * Play GIF/APNG files with file picker, play/pause, drag-drop.
 */

import { useEffect, useState, useRef } from "react";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";

interface GifPlayerProps {
  src?: string;
  loop?: boolean;
  className?: string;
}

export function GifPlayer({ src: propSrc, className = "" }: GifPlayerProps) {
  const [src, setSrc] = useState(propSrc || "");
  const [paused, setPaused] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const restartTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const objectUrl = useRef<string | null>(null);

  useEffect(
    () => () => {
      if (restartTimer.current) clearTimeout(restartTimer.current);
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    },
    [],
  );

  // Pick GIF file via dialog
  const pickFile = async () => {
    try {
      const selected = await open({
        multiple: false,
        filters: [{ name: "GIF/APNG", extensions: ["gif", "apng", "png", "webp"] }],
        title: "选择 GIF 文件",
      });
      if (selected) {
        const path = await invoke<string>("authorize_media_file", { path: selected });
        const url = convertFileSrc(path);
        setSrc(url);
        setPaused(false);
      }
    } catch (err) {
      console.error("File pick failed:", err);
    }
  };

  // Toggle play/pause (animate first frame trick)
  const togglePause = () => {
    if (!imgRef.current) return;
    if (paused) {
      // Resume: reload the image
      imgRef.current.src = src;
      setPaused(false);
    } else {
      // Pause: capture current frame as static
      const canvas = document.createElement("canvas");
      canvas.width = imgRef.current.naturalWidth;
      canvas.height = imgRef.current.naturalHeight;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(imgRef.current, 0, 0);
        imgRef.current.src = canvas.toDataURL("image/png");
        setPaused(true);
      }
    }
  };

  // Restart GIF
  const restart = () => {
    if (!imgRef.current) return;
    imgRef.current.src = "";
    if (restartTimer.current) clearTimeout(restartTimer.current);
    restartTimer.current = setTimeout(() => {
      if (imgRef.current) imgRef.current.src = src;
    }, 50);
    setPaused(false);
  };

  // Drag-drop
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (
      file &&
      (file.type === "image/gif" || file.type === "image/apng" || file.type === "image/png")
    ) {
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
      objectUrl.current = URL.createObjectURL(file);
      setSrc(objectUrl.current);
      setPaused(false);
    }
  };

  if (!src) {
    return (
      <div
        className={`gif-player gif-empty ${className} ${dragOver ? "drag-over" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
      >
        <div className="gif-empty-icon">🎞</div>
        <div className="gif-empty-text">拖拽 GIF 到此处</div>
        <button className="gif-pick-btn" onClick={pickFile}>
          选择文件
        </button>
      </div>
    );
  }

  return (
    <div className={`gif-player ${className}`}>
      <img ref={imgRef} src={src} alt="GIF" className={`gif-image ${paused ? "paused" : ""}`} />
      <div className="gif-controls">
        <button className="gif-ctrl-btn" onClick={togglePause}>
          {paused ? "▶" : "⏸"}
        </button>
        <button className="gif-ctrl-btn" onClick={restart}>
          ⟲
        </button>
        <button className="gif-ctrl-btn" onClick={pickFile}>
          📂
        </button>
      </div>
    </div>
  );
}
