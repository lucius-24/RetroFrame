/**
 * YouTube 订阅统计组件
 * 通过频道页面抓取订阅数、观看数、视频数，无需 API Key。
 * 频道ID支持：@handle（如 @MrBeast）或 channel/UCxxxx 格式。
 */

import { useCallback, useState, useEffect } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { getErrorMessage } from "../../shared/errors";
import { useScheduler } from "../../shared/useScheduler";

interface YoutubeStatsProps {
  channelId?: string;
  className?: string;
}

interface YoutubeData {
  title: string;
  subscribers: string;
  subscriber_count: number;
  view_count: number;
  video_count: number;
  channel_id: string;
}

const CHANNEL_KEY = "youtube_channel_id";

function formatNumber(n: number): string {
  if (n >= 1_000_000_000) return (n / 1_000_000_000).toFixed(1) + "B";
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(1) + "K";
  return String(n);
}

export function YoutubeStats({
  channelId: propChannelId = "@MrBeast",
  className = "",
}: YoutubeStatsProps) {
  const [channelId, setChannelId] = useState(propChannelId);
  const [data, setData] = useState<YoutubeData | null>(null);
  const [editing, setEditing] = useState(false);
  const [editChannel, setEditChannel] = useState(channelId);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Load saved channel from settings
  useEffect(() => {
    if (!isTauri()) return;
    invoke<string>("get_setting", { key: CHANNEL_KEY })
      .catch(() => "")
      .then((saved) => {
        const v = saved ? saved.replace(/"/g, "") : "";
        if (v) {
          setChannelId(v);
          setEditChannel(v);
        }
      });
  }, []);

  // Fetch data
  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    if (!isTauri()) {
      setError("YouTube 数据仅在桌面应用中可用");
      setLoading(false);
      return;
    }
    try {
      const result = await invoke<YoutubeData>("fetch_youtube_stats", { channelId });
      setData(result);
    } catch (e) {
      console.error("YouTube fetch failed:", e);
      const message = getErrorMessage(e);
      setError(
        message.includes("Network timeout") || message === "NETWORK_TIMEOUT"
          ? "连接 YouTube 超时，请稍后重试"
          : message,
      );
    }
    setLoading(false);
  }, [channelId]);
  useEffect(() => {
    fetchData();
  }, [fetchData]);
  useScheduler(fetchData, 600000);

  const saveChannel = async () => {
    setChannelId(editChannel);
    setEditing(false);
    try {
      await invoke("set_setting", { key: CHANNEL_KEY, value: JSON.stringify(editChannel) });
    } catch (e) {
      console.error("Save failed:", e);
    }
  };

  return (
    <div className={`social-widget youtube-widget ${className}`}>
      <div className="social-header">
        <div className="social-icon youtube-icon">▶</div>
        {editing ? (
          <div className="social-edit">
            <input
              className="social-input"
              aria-label="YouTube 频道"
              value={editChannel}
              onChange={(e) => setEditChannel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void saveChannel();
                if (e.key === "Escape") setEditing(false);
              }}
              placeholder="@handle 或 channel/UC..."
              autoFocus
            />
            <button
              type="button"
              className="social-save"
              onClick={saveChannel}
              aria-label="确认频道修改"
              title="确认频道修改"
            >
              ✓
            </button>
          </div>
        ) : (
          <div
            className="social-name widget-card-title"
            onClick={() => {
              setEditing(true);
              setEditChannel(channelId);
            }}
            title="点击修改频道"
          >
            {data?.title || channelId}
            <button type="button" className="social-edit-btn" aria-label="编辑 YouTube 频道">
              ✎
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="social-loading">加载中...</div>
      ) : error ? (
        <div className="social-error">{error}</div>
      ) : data ? (
        <div className="social-stats">
          <div className="social-stat">
            <span className="social-stat-value">{formatNumber(data.subscriber_count)}</span>
            <span className="social-stat-label">订阅</span>
          </div>
          <div className="social-stat">
            <span className="social-stat-value">{formatNumber(data.view_count)}</span>
            <span className="social-stat-label">观看</span>
          </div>
          <div className="social-stat">
            <span className="social-stat-value">{formatNumber(data.video_count)}</span>
            <span className="social-stat-label">视频</span>
          </div>
        </div>
      ) : (
        <div className="social-error">无法获取数据</div>
      )}
    </div>
  );
}
