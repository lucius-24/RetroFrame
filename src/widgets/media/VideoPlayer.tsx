/**
 * Video Player Widget (PRD Section 3, Goal #3).
 *
 * Supports MP4/WebM video playback with controls.
 */

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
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
  const [controlsVisible, setControlsVisible] = useState(true);
  const [seeking, setSeeking] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = null;
  }, []);

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    clearHideTimer();
    if (playing && !seeking) {
      hideTimerRef.current = setTimeout(() => setControlsVisible(false), 1800);
    }
  }, [clearHideTimer, playing, seeking]);

  useEffect(() => {
    if (playing) revealControls();
    else {
      clearHideTimer();
      setControlsVisible(true);
    }
    return clearHideTimer;
  }, [clearHideTimer, playing, revealControls]);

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

  const togglePlay = async () => {
    if (!videoRef.current) return;
    if (!videoRef.current.paused) {
      videoRef.current.pause();
    } else {
      await videoRef.current.play().catch(() => undefined);
    }
  };

  const seek = (value: number) => {
    if (!videoRef.current || !Number.isFinite(value)) return;
    const nextTime = Math.min(Math.max(value, 0), duration || 0);
    videoRef.current.currentTime = nextTime;
    setCurrentTime(nextTime);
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
    <div
      className={`video-player ${playing ? "is-playing" : "is-paused"} ${controlsVisible ? "controls-visible" : ""} ${className}`}
      onPointerEnter={revealControls}
      onPointerMove={revealControls}
      onPointerLeave={() => {
        clearHideTimer();
        if (playing && !seeking) setControlsVisible(false);
      }}
    >
      <video
        ref={videoRef}
        src={src}
        autoPlay={autoPlay}
        loop={loop}
        muted={muted}
        className="video-element"
        onTimeUpdate={() => setCurrentTime(videoRef.current?.currentTime || 0)}
        onLoadedMetadata={() => {
          const nextDuration = videoRef.current?.duration || 0;
          setDuration(Number.isFinite(nextDuration) ? nextDuration : 0);
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onClick={() => void togglePlay()}
      />
      <div className="video-controls">
        <input
          className="video-progress"
          type="range"
          aria-label="视频播放进度"
          min={0}
          max={duration || 0}
          step="0.01"
          value={Math.min(currentTime, duration || 0)}
          style={
            {
              "--video-progress": `${duration > 0 ? (currentTime / duration) * 100 : 0}%`,
            } as CSSProperties
          }
          onChange={(event) => seek(Number(event.target.value))}
          onPointerDown={() => {
            setSeeking(true);
            clearHideTimer();
            setControlsVisible(true);
          }}
          onPointerUp={() => {
            setSeeking(false);
            revealControls();
          }}
        />
        <div className="video-control-row">
          <button
            type="button"
            className="video-ctrl-btn"
            aria-label={playing ? "暂停视频" : "播放视频"}
            onClick={() => void togglePlay()}
          >
            {playing ? "⏸" : "▶"}
          </button>
          <span className="video-time">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>
          <span className="video-control-spacer" />
          <button
            type="button"
            className="video-ctrl-btn"
            aria-label="选择视频文件"
            onClick={pickFile}
          >
            📂
          </button>
        </div>
      </div>
    </div>
  );
}
