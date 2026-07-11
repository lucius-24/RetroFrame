/**
 * Video Player Widget (PRD Section 3, Goal #3).
 *
 * Supports MP4/WebM video playback with controls.
 */

import { useState, useRef } from "react";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";

interface VideoPlayerProps {
  src?: string;
  autoPlay?: boolean;
  loop?: boolean;
  muted?: boolean;
  className?: string;
}

export function VideoPlayer({
  src: propSrc,
  autoPlay = true,
  loop = true,
  muted = true,
  className = "",
}: VideoPlayerProps) {
  const [src, setSrc] = useState(propSrc || "");
  const [playing, setPlaying] = useState(autoPlay);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);

  const pickFile = async () => {
    try {
      const selected = await open({
        multiple: false,
        filters: [{ name: "Video", extensions: ["mp4", "webm", "ogg", "mov"] }],
        title: "选择视频文件",
      });
      if (selected) {
        const path = await invoke<string>("authorize_media_file", { path: selected });
        const url = convertFileSrc(path);
        setSrc(url);
        setPlaying(true);
      }
    } catch (err) {
      console.error("File pick failed:", err);
    }
  };

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (playing) {
      videoRef.current.pause();
    } else {
      videoRef.current.play();
    }
    setPlaying(!playing);
  };

  const formatTime = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = Math.floor(s % 60);
    return `${mins}:${String(secs).padStart(2, "0")}`;
  };

  if (!src) {
    return (
      <div className={`video-player video-empty ${className}`}>
        <div className="video-empty-icon">🎬</div>
        <div className="video-empty-text">选择视频文件</div>
        <button className="video-pick-btn" onClick={pickFile}>
          选择文件
        </button>
      </div>
    );
  }

  return (
    <div className={`video-player ${className}`}>
      <video
        ref={videoRef}
        src={src}
        autoPlay={autoPlay}
        loop={loop}
        muted={muted}
        className="video-element"
        onTimeUpdate={() => setCurrentTime(videoRef.current?.currentTime || 0)}
        onLoadedMetadata={() => setDuration(videoRef.current?.duration || 0)}
        onClick={togglePlay}
      />
      <div className="video-controls">
        <button className="video-ctrl-btn" onClick={togglePlay}>
          {playing ? "⏸" : "▶"}
        </button>
        <span className="video-time">
          {formatTime(currentTime)} / {formatTime(duration)}
        </span>
        <button className="video-ctrl-btn" onClick={pickFile}>
          📂
        </button>
      </div>
    </div>
  );
}
