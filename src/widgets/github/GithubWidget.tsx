/**
 * GitHub Widget (PRD Section 9.13).
 * Repo stats with PR/Commit info, configurable owner/repo.
 */

import { useCallback, useState, useEffect } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { useScheduler } from "../../shared/useScheduler";

interface GithubWidgetProps {
  owner?: string;
  repo?: string;
  className?: string;
}

interface GithubData {
  stars: number;
  forks: number;
  open_issues: number;
  watchers: number;
  language?: string;
  updated_at?: string;
}

interface GithubStats {
  open_prs: number;
  recent_commits: Array<{ sha: string; message: string; date: string }>;
}

const OWNER_KEY = "github_owner";
const REPO_KEY = "github_repo";

export function GithubWidget({
  owner: propOwner = "lucius-24",
  repo: propRepo = "RetroFrame",
  className = "",
}: GithubWidgetProps) {
  const [owner, setOwner] = useState(propOwner);
  const [repo, setRepo] = useState(propRepo);
  const [data, setData] = useState<GithubData | null>(null);
  const [stats, setStats] = useState<GithubStats | null>(null);
  const [editing, setEditing] = useState(false);
  const [editOwner, setEditOwner] = useState(owner);
  const [editRepo, setEditRepo] = useState(repo);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Load saved repo from DB
  useEffect(() => {
    if (!isTauri()) return;
    Promise.all([
      invoke<string>("get_setting", { key: OWNER_KEY }).catch(() => ""),
      invoke<string>("get_setting", { key: REPO_KEY }).catch(() => ""),
    ]).then(([o, r]) => {
      const savedOwner = o ? o.replace(/"/g, "") : "";
      const savedRepo = r ? r.replace(/"/g, "") : "";
      if (savedOwner && savedRepo) {
        setOwner(savedOwner);
        setRepo(savedRepo);
        setEditOwner(savedOwner);
        setEditRepo(savedRepo);
      }
    });
  }, []);

  // Fetch repo data
  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    if (!isTauri()) {
      setError("GitHub 数据仅在桌面应用中可用");
      setLoading(false);
      return;
    }
    try {
      const result = await invoke<GithubData>("fetch_github_repo", { owner, repo });
      setData(result);
    } catch (e) {
      console.error("GitHub fetch failed:", e);
      setError(String(e));
    }
    setLoading(false);
  }, [owner, repo]);

  const fetchStats = useCallback(async () => {
    if (!isTauri()) return;
    try {
      const result = await invoke<GithubStats>("fetch_github_stats", { owner, repo });
      setStats(result);
    } catch (e) {
      console.error("GitHub stats failed:", e);
    }
  }, [owner, repo]);

  const refresh = useCallback(async () => {
    await Promise.allSettled([fetchData(), fetchStats()]);
  }, [fetchData, fetchStats]);

  useEffect(() => {
    refresh();
  }, [refresh]);
  useScheduler(refresh, 1800000);

  const saveRepo = async () => {
    setOwner(editOwner);
    setRepo(editRepo);
    setEditing(false);
    try {
      await invoke("set_setting", { key: OWNER_KEY, value: JSON.stringify(editOwner) });
      await invoke("set_setting", { key: REPO_KEY, value: JSON.stringify(editRepo) });
    } catch (e) {
      console.error("Save failed:", e);
    }
  };

  return (
    <div className={`github-widget ${className}`}>
      <div className="gh-header">
        {editing ? (
          <div className="gh-edit">
            <input
              className="gh-input"
              value={editOwner}
              onChange={(e) => setEditOwner(e.target.value)}
              placeholder="owner"
            />
            <span>/</span>
            <input
              className="gh-input"
              value={editRepo}
              onChange={(e) => setEditRepo(e.target.value)}
              placeholder="repo"
            />
            <button className="gh-save" onClick={saveRepo}>
              ✓
            </button>
          </div>
        ) : (
          <div
            className="gh-repo-name widget-card-title"
            onClick={() => {
              setEditing(true);
              setEditOwner(owner);
              setEditRepo(repo);
            }}
          >
            {owner}/{repo}
            <button className="gh-edit-btn">✎</button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="gh-loading">加载中...</div>
      ) : error ? (
        <div className="gh-error">{error}</div>
      ) : data ? (
        <>
          <div className="gh-stats">
            <div className="gh-stat">
              <span className="gh-stat-value">☆ {data.stars}</span>
              <span className="gh-stat-label">Stars</span>
            </div>
            <div className="gh-stat">
              <span className="gh-stat-value">⑂ {data.forks}</span>
              <span className="gh-stat-label">Forks</span>
            </div>
            <div className="gh-stat">
              <span className="gh-stat-value">⊙ {data.open_issues}</span>
              <span className="gh-stat-label">Issues</span>
            </div>
            <div className="gh-stat">
              <span className="gh-stat-value">👁 {data.watchers}</span>
              <span className="gh-stat-label">Watch</span>
            </div>
          </div>

          {stats && (
            <div className="gh-extra">
              <span className="gh-extra-item">PR: {stats.open_prs}</span>
              {stats.recent_commits.length > 0 && (
                <span className="gh-extra-item" title={stats.recent_commits[0].message}>
                  最近: {stats.recent_commits[0].sha}
                </span>
              )}
            </div>
          )}
        </>
      ) : (
        <div className="gh-error">无法获取数据</div>
      )}
    </div>
  );
}
