/**
 * Photo Wall Widget — 照片墙组件
 * 支持用户添加本地照片，3x3 网格展示，每 8 秒随机交换位置。
 * 照片路径持久化到 app_settings，重启后保留。
 *
 * 之前版本只是 9 个硬编码渐变色块，本次重做支持真实照片加载。
 */
import { useState, useEffect, useCallback } from "react";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { useScheduler } from "../../shared/useScheduler";

const STORAGE_KEY = "photo_wall_images";

// 默认渐变配色（用户未添加照片时显示，作为占位）
const FALLBACK_GRADIENTS = [
  "linear-gradient(135deg, #ff6b6b, #feca57)",
  "linear-gradient(135deg, #48dbfb, #0abde3)",
  "linear-gradient(135deg, #1dd1a1, #10ac84)",
  "linear-gradient(135deg, #f368e0, #ff9ff3)",
  "linear-gradient(135deg, #ee5a6f, #f29263)",
  "linear-gradient(135deg, #00d2d3, #54a0ff)",
  "linear-gradient(135deg, #5f27cd, #341f97)",
  "linear-gradient(135deg, #ff9f43, #ee5253)",
  "linear-gradient(135deg, #2ed573, #1dd1a1)",
];

interface PhotoWallProps {
  className?: string;
}

export function PhotoWall({ className = "" }: PhotoWallProps) {
  const [photos, setPhotos] = useState<string[]>([]); // 本地文件路径列表
  const [order, setOrder] = useState<number[]>(() => Array.from({ length: 9 }, (_, i) => i));
  const [showManageBar, setShowManageBar] = useState(false);

  // 加载已保存的照片路径
  useEffect(() => {
    invoke<string>("get_setting", { key: STORAGE_KEY })
      .then(async (v) => {
        try {
          const saved: unknown = JSON.parse(v || "[]");
          if (Array.isArray(saved) && saved.length > 0) {
            const authorized = await Promise.allSettled(
              saved
                .filter((path): path is string => typeof path === "string")
                .map((path) => invoke<string>("authorize_media_file", { path })),
            );
            setPhotos(
              authorized.flatMap((result) => (result.status === "fulfilled" ? [result.value] : [])),
            );
          }
        } catch {
          /* ignore */
        }
      })
      .catch(() => {});
  }, []);

  // 保存照片路径到 DB
  const savePhotos = useCallback(async (paths: string[]) => {
    try {
      await invoke("set_setting", { key: STORAGE_KEY, value: JSON.stringify(paths) });
    } catch (e) {
      console.error("保存照片列表失败:", e);
    }
  }, []);

  // 添加照片：打开文件选择对话框（多选）
  const addPhotos = useCallback(async () => {
    try {
      const selected = await open({
        multiple: true,
        filters: [{ name: "图片", extensions: ["jpg", "jpeg", "png", "gif", "webp", "bmp"] }],
      });
      if (!selected) return;
      const selectedPaths = Array.isArray(selected) ? selected : [selected];
      const paths = await Promise.all(
        selectedPaths.map((path) => invoke<string>("authorize_media_file", { path })),
      );
      if (paths.length === 0) return;
      // 合并去重后保存（最多 9 张，匹配 3x3 网格）
      const merged = [...photos];
      for (const p of paths) {
        if (!merged.includes(p)) merged.push(p);
      }
      const limited = merged.slice(0, 9);
      setPhotos(limited);
      await savePhotos(limited);
    } catch (e) {
      console.error("添加照片失败:", e);
    }
  }, [photos, savePhotos]);

  // 清空照片
  const clearPhotos = useCallback(async () => {
    setPhotos([]);
    await savePhotos([]);
  }, [savePhotos]);

  // 删除单张照片
  const removePhoto = useCallback(
    async (idx: number) => {
      const next = photos.filter((_, i) => i !== idx);
      setPhotos(next);
      await savePhotos(next);
    },
    [photos, savePhotos],
  );

  // 每 8 秒随机交换两张照片位置（照片≥2张时才有意义）
  const shuffle = useCallback(() => {
    setOrder((prev) => {
      if (prev.length < 2) return prev;
      const next = [...prev];
      const i = Math.floor(Math.random() * next.length);
      let j = Math.floor(Math.random() * next.length);
      while (j === i) j = Math.floor(Math.random() * next.length);
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }, []);
  useScheduler(shuffle, 8000);

  // 渲染 9 个格子：有照片用照片，无照片用渐变占位
  const tiles = order.map((photoIdx, pos) => {
    if (photoIdx < photos.length) {
      // 真实照片
      return {
        key: `photo-${photoIdx}`,
        style: {
          backgroundImage: `url(${convertFileSrc(photos[photoIdx])})`,
        } as React.CSSProperties,
        isPhoto: true,
        photoIdx,
      };
    }
    // 占位渐变
    const gradIdx = (photoIdx - photos.length) % FALLBACK_GRADIENTS.length;
    return {
      key: `grad-${pos}`,
      style: {
        backgroundImage:
          FALLBACK_GRADIENTS[gradIdx >= 0 ? gradIdx : photoIdx % FALLBACK_GRADIENTS.length],
      } as React.CSSProperties,
      isPhoto: false,
      photoIdx: -1,
    };
  });

  return (
    <div
      className={`photo-wall ${className}`}
      onMouseEnter={() => setShowManageBar(true)}
      onMouseLeave={() => setShowManageBar(false)}
    >
      {tiles.map((tile) => (
        <div
          key={tile.key}
          className="pw-tile"
          style={{
            ...tile.style,
            backgroundSize: "cover",
            backgroundPosition: "center",
            position: "relative",
          }}
          title={tile.isPhoto ? "右键删除" : undefined}
          onContextMenu={(e) => {
            if (tile.isPhoto) {
              e.preventDefault();
              removePhoto(tile.photoIdx);
            }
          }}
        />
      ))}
      {/* 管理工具条：悬停显示，避免遮挡照片 */}
      {showManageBar && (
        <div className="pw-manage-bar">
          <button className="pw-btn" onClick={addPhotos} title="添加照片（可多选）">
            + 添加照片
          </button>
          {photos.length > 0 && (
            <button className="pw-btn pw-btn-clear" onClick={clearPhotos} title="清空所有照片">
              清空
            </button>
          )}
          <span className="pw-count">{photos.length}/9 张照片</span>
        </div>
      )}
    </div>
  );
}
