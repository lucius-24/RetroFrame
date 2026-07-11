/**
 * Settings Page (PRD Section 10).
 *
 * Full interactive settings with toggles, selects, actions.
 */

import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { applyTheme, BUILTIN_THEMES } from "../features/themes/themeEngine";
import { getErrorMessage } from "../shared/errors";
import { notify } from "../shared/notifications";

interface SettingsPageProps {
  onBack: () => void;
  onOpenDataSources: () => void;
  themeIdx: number;
  onThemeChange: (idx: number) => void;
}

export function SettingsPage({
  onBack,
  onOpenDataSources,
  themeIdx,
  onThemeChange,
}: SettingsPageProps) {
  const [autoStart, setAutoStart] = useState(false);
  const [startMinimized, setStartMinimized] = useState(false);
  const [closeToTray, setCloseToTray] = useState(true);
  const [animationLevel, setAnimationLevel] = useState("full");
  const [lowPower, setLowPower] = useState(false);
  const [transparency, setTransparency] = useState(true);
  const [dbVersion, setDbVersion] = useState("—");
  const [appVersion, setAppVersion] = useState("—");
  const [telemetry, setTelemetry] = useState(false);
  const [hourFormat, setHourFormat] = useState("24h");
  const [crashReport, setCrashReport] = useState(true);
  const [networkLog, setNetworkLog] = useState(false);
  const [updateState, setUpdateState] = useState<{
    checking: boolean;
    available: boolean;
    configured: boolean;
    message: string;
    version?: string;
    body?: string;
    installing: boolean;
  }>({ checking: false, available: false, configured: true, message: "", installing: false });

  useEffect(() => {
    // Load settings from DB
    invoke<[string, string][]>("list_settings")
      .then((pairs) => {
        const map: Record<string, string> = {};
        for (const [k, v] of pairs) map[k] = v;
        setDbVersion(map.schemaVersion || "—");
        if (map.hour_format) setHourFormat(map.hour_format.replace(/"/g, ""));
        if (map.theme) {
          const idx = BUILTIN_THEMES.findIndex((t) => t.id === map.theme.replace(/"/g, ""));
          if (idx >= 0) onThemeChange(idx);
        }
      })
      .catch(() => {});

    // Check actual auto-start state from Windows registry
    invoke<boolean>("is_auto_start_enabled")
      .then(setAutoStart)
      .catch(() => {});
    // 拉取应用版本
    invoke<string>("get_app_version")
      .then(setAppVersion)
      .catch(() => {});
  }, [onThemeChange]);

  const save = async (key: string, value: string) => {
    try {
      await invoke("set_setting", { key, value: JSON.stringify(value) });
      return true;
    } catch (e) {
      console.error("Save failed:", e);
      notify("error", "保存设置失败", getErrorMessage(e), false);
      return false;
    }
  };

  const toggleAutoStart = async (v: boolean) => {
    try {
      const result = await invoke<boolean>("set_auto_start", { enable: v });
      setAutoStart(result);
    } catch (e) {
      console.error("Auto-start toggle failed:", e);
      notify("error", "开机启动设置失败", getErrorMessage(e), false);
    }
  };

  const clearCache = async () => {
    // 当前未实现缓存层，此处仅提示用户
    notify("info", "无需清理", "当前版本未使用本地缓存");
  };

  const checkForUpdates = async () => {
    setUpdateState((s) => ({ ...s, checking: true, message: "" }));
    try {
      const result = await invoke<{
        available: boolean;
        configured: boolean;
        message?: string;
        version?: string;
        current_version?: string;
        body?: string;
      }>("check_for_updates");
      setUpdateState({
        checking: false,
        available: result.available,
        configured: result.configured,
        message:
          result.message || (result.available ? `发现新版本 v${result.version}` : "已是最新版本"),
        version: result.version,
        body: result.body,
        installing: false,
      });
    } catch (e: unknown) {
      setUpdateState({
        checking: false,
        available: false,
        configured: true,
        message: `检查失败: ${getErrorMessage(e)}`,
        installing: false,
      });
    }
  };

  const installUpdate = async () => {
    setUpdateState((s) => ({ ...s, installing: true, message: "正在下载并安装..." }));
    try {
      await invoke("install_update");
      setUpdateState((s) => ({ ...s, installing: false, message: "安装完成，应用即将重启" }));
    } catch (e: unknown) {
      setUpdateState((s) => ({
        ...s,
        installing: false,
        message: `安装失败: ${getErrorMessage(e)}`,
      }));
    }
  };

  return (
    <div className="app">
      <header className="app-header">
        <button className="header-btn" onClick={onBack}>
          ← 返回
        </button>
        <h1>设置</h1>
        <span />
      </header>
      <main className="app-main">
        {/* 通用 */}
        <div className="settings-section">
          <div className="settings-title">通用</div>
          <SettingsToggle
            label="开机自启动"
            value={autoStart}
            desc="Windows 登录时自动启动 RetroFrame（写入注册表）"
            onChange={toggleAutoStart}
          />
          <SettingsToggle
            label="启动后最小化"
            value={startMinimized}
            desc="启动后最小化到系统托盘"
            onChange={async (v) => {
              const previous = startMinimized;
              setStartMinimized(v);
              if (!(await save("start_minimized", String(v)))) setStartMinimized(previous);
            }}
          />
          <SettingsToggle
            label="关闭时最小化到托盘"
            value={closeToTray}
            desc="点击关闭按钮时最小化而非退出"
            onChange={async (v) => {
              const previous = closeToTray;
              setCloseToTray(v);
              if (!(await save("close_to_tray", String(v)))) setCloseToTray(previous);
            }}
          />
          <SettingsSelect
            label="主题"
            value={BUILTIN_THEMES[themeIdx].id}
            options={BUILTIN_THEMES.map((t) => ({ value: t.id, label: t.name }))}
            onChange={async (v) => {
              const previousIdx = themeIdx;
              const idx = BUILTIN_THEMES.findIndex((t) => t.id === v);
              if (idx >= 0) {
                onThemeChange(idx);
                applyTheme(BUILTIN_THEMES[idx]);
              }
              if (!(await save("theme", v)) && previousIdx >= 0) {
                onThemeChange(previousIdx);
                applyTheme(BUILTIN_THEMES[previousIdx]);
              }
            }}
          />
          <SettingsSelect
            label="时间格式"
            value={hourFormat}
            options={[
              { value: "24h", label: "24 小时制" },
              { value: "12h", label: "12 小时制" },
            ]}
            onChange={async (v) => {
              const previous = hourFormat;
              setHourFormat(v);
              if (!(await save("hour_format", v))) setHourFormat(previous);
            }}
          />
        </div>

        {/* 显示 */}
        <div className="settings-section">
          <div className="settings-title">显示</div>
          <SettingsSelect
            label="动画等级"
            value={animationLevel}
            options={[
              { value: "full", label: "完整动画" },
              { value: "reduced", label: "减少动画" },
              { value: "none", label: "关闭动画" },
            ]}
            onChange={async (v) => {
              const previous = animationLevel;
              setAnimationLevel(v);
              if (!(await save("animation_level", v))) setAnimationLevel(previous);
            }}
          />
          <SettingsToggle
            label="透明效果"
            value={transparency}
            desc="窗口和组件的透明/毛玻璃效果"
            onChange={async (v) => {
              const previous = transparency;
              setTransparency(v);
              if (!(await save("transparency", String(v)))) setTransparency(previous);
            }}
          />
          <SettingsToggle
            label="低功耗模式"
            value={lowPower}
            desc="降低刷新频率，减少动画，节省电量"
            onChange={async (v) => {
              const previous = lowPower;
              setLowPower(v);
              if (!(await save("low_power", String(v)))) setLowPower(previous);
            }}
          />
          <SettingsInfo label="默认显示器" value="主显示器（暂不支持切换）" />
          <SettingsInfo label="DPI 缩放" value="跟随系统" />
        </div>

        {/* 数据 */}
        <div className="settings-section">
          <div className="settings-title">数据</div>
          <div className="settings-row">
            <div>
              <div>数据源管理</div>
              <div className="settings-desc">集中配置天气、HTTP 与外部服务数据源</div>
            </div>
            <button className="settings-action-btn" onClick={onOpenDataSources}>
              管理
            </button>
          </div>
          <SettingsInfo label="数据库版本" value={`v${dbVersion}`} />
          <SettingsInfo label="缓存" value="未使用本地缓存" />
          <div className="settings-row">
            <span>清理缓存</span>
            <button className="settings-action-btn" onClick={clearCache}>
              清理
            </button>
          </div>
          <SettingsInfo label="数据目录" value="%APPDATA%\RetroFrame" />
          <SettingsInfo label="配置备份" value="未启用（请使用导出功能手动备份）" />
          <div className="settings-row">
            <span>配置导出</span>
            <button
              className="settings-action-btn"
              onClick={async () => {
                try {
                  const path = await invoke<string>("export_config_file");
                  notify("success", "配置已导出", path);
                } catch (e) {
                  console.error("Export failed:", e);
                  notify("error", "配置导出失败", getErrorMessage(e), false);
                }
              }}
            >
              导出
            </button>
          </div>
          <div className="settings-row">
            <span>配置导入</span>
            <button
              className="settings-action-btn"
              onClick={async () => {
                try {
                  await invoke<string>("import_config_file");
                  notify("success", "配置已导入", "重启 RetroFrame 后生效", false);
                } catch (e) {
                  console.error("Import failed:", e);
                  notify("error", "配置导入失败", getErrorMessage(e), false);
                }
              }}
            >
              导入
            </button>
          </div>
        </div>

        {/* 隐私与安全 */}
        <div className="settings-section">
          <div className="settings-title">隐私与安全</div>
          <SettingsToggle
            label="遥测"
            value={telemetry}
            desc="匿名使用数据（当前未实现）"
            onChange={async (v) => {
              const previous = telemetry;
              setTelemetry(v);
              if (!(await save("telemetry", String(v)))) setTelemetry(previous);
            }}
          />
          <SettingsToggle
            label="崩溃报告"
            value={crashReport}
            desc="本地保存崩溃日志，不上传"
            onChange={async (v) => {
              const previous = crashReport;
              setCrashReport(v);
              if (!(await save("crash_report", String(v)))) setCrashReport(previous);
            }}
          />
          <SettingsToggle
            label="网络请求日志"
            value={networkLog}
            desc="记录所有 HTTP 请求（调试用）"
            onChange={async (v) => {
              const previous = networkLog;
              setNetworkLog(v);
              if (!(await save("network_log", String(v)))) setNetworkLog(previous);
            }}
          />
          <SettingsInfo label="API Key 存储" value="未实现（数据源暂不使用密钥）" />
          <SettingsInfo label="本地数据加密" value="未启用" />
        </div>

        {/* 快捷键 */}
        <div className="settings-section">
          <div className="settings-title">快捷键</div>
          <SettingsInfo label="撤销" value="Ctrl + Z" />
          <SettingsInfo label="重做" value="Ctrl + Y" />
          <SettingsInfo label="保存场景" value="Ctrl + S" />
          <SettingsInfo label="删除组件" value="Delete / Backspace" />
          <SettingsInfo label="退出全屏" value="Escape" />
        </div>

        {/* 关于 */}
        <div className="settings-section">
          <div className="settings-title">关于</div>
          <SettingsInfo label="应用" value="RetroFrame" />
          <SettingsInfo label="版本" value={appVersion} />
          <SettingsInfo label="平台" value="Windows 10/11 x64" />
          <SettingsInfo label="框架" value="Tauri 2 + React 19 + Rust" />
          <SettingsInfo label="数据库" value="SQLite (rusqlite)" />
          <SettingsInfo label="许可证" value="MIT" />
          <div className="settings-row">
            <span>检查更新</span>
            <button
              className="settings-action-btn"
              onClick={checkForUpdates}
              disabled={updateState.checking || updateState.installing}
            >
              {updateState.checking ? "检查中..." : "检查"}
            </button>
          </div>
          {updateState.message && (
            <div className="settings-row">
              <span />
              <span className="settings-value">{updateState.message}</span>
            </div>
          )}
          {updateState.available && updateState.version && (
            <div className="settings-row">
              <span>新版本 v{updateState.version}</span>
              <button
                className="settings-action-btn"
                onClick={installUpdate}
                disabled={updateState.installing}
              >
                {updateState.installing ? "安装中..." : "立即安装"}
              </button>
            </div>
          )}
          {updateState.available && updateState.body && (
            <div className="settings-row">
              <span />
              <span
                className="settings-value"
                style={{ maxWidth: "360px", whiteSpace: "pre-wrap" }}
              >
                {updateState.body.slice(0, 200)}
              </span>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function SettingsToggle({
  label,
  value,
  desc,
  onChange,
}: {
  label: string;
  value: boolean;
  desc?: string;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="settings-row">
      <div>
        <div>{label}</div>
        {desc && <div className="settings-desc">{desc}</div>}
      </div>
      <button
        className={`toggle-btn ${value ? "on" : ""}`}
        type="button"
        role="switch"
        aria-label={label}
        aria-checked={value}
        onClick={() => onChange(!value)}
      >
        <div className="toggle-thumb" />
      </button>
    </div>
  );
}

function SettingsSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <div className="settings-row">
      <span>{label}</span>
      <select
        className="settings-select"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function SettingsInfo({ label, value }: { label: string; value: string }) {
  return (
    <div className="settings-row">
      <span>{label}</span>
      <span className="settings-value">{value}</span>
    </div>
  );
}
