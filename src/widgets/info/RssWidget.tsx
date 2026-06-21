import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";

interface RssItem {
  title: string;
  link: string;
  description: string;
  pub_date: string;
}

interface RssWidgetProps {
  url?: string;
  maxItems?: number;
  className?: string;
}

export function RssWidget({
  url = "",
  maxItems = 10,
  className = "",
}: RssWidgetProps) {
  const [items, setItems] = useState<RssItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!url) return;

    const fetchRss = async () => {
      try {
        const result = await invoke<RssItem[]>("fetch_rss", { url, maxItems });
        setItems(result);
        setError(null);
      } catch (err) {
        setError(String(err));
      }
    };

    fetchRss();
    const timer = setInterval(fetchRss, 300000); // 5 min
    return () => clearInterval(timer);
  }, [url, maxItems]);

  if (!url) {
    return (
      <div className={`rss-widget ${className}`}>
        <div className="rss-empty">未配置 RSS 源</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={`rss-widget ${className}`}>
        <div className="rss-error">⚠ {error}</div>
      </div>
    );
  }

  return (
    <div className={`rss-widget ${className}`}>
      <div className="rss-header">
        <span className="rss-title">📡 信息流</span>
        <span className="rss-count">{items.length} 条</span>
      </div>
      <div className="rss-list">
        {items.map((item, i) => (
          <a
            key={i}
            href={item.link}
            target="_blank"
            rel="noopener noreferrer"
            className="rss-item"
          >
            <span className="rss-item-title">{item.title}</span>
            <span className="rss-item-date">
              {item.pub_date ? new Date(item.pub_date).toLocaleDateString("zh-CN") : ""}
            </span>
          </a>
        ))}
      </div>
    </div>
  );
}
