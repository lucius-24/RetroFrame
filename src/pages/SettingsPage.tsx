/**
 * Settings Page (PRD Section 10).
 *
 * Full interactive settings with toggles, selects, actions.
 */

import { useEffect, useRef, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { applyTheme, BUILTIN_THEMES } from "../features/themes/themeEngine";
import { getErrorMessage } from "../shared/errors";
import { notify } from "../shared/notifications";
import {
  applyAppearanceSettings,
  broadcastMarketColorMode,
  parseStoredBoolean,
  parseStoredString,
  readAppearanceSettings,
  type AnimationLevel,
} from "../shared/appSettings";
import { type MarketColorMode } from "../shared/marketColors";
import { PageHeader } from "../shared/PageHeader";
import retroFrameLogo from "../assets/retroframe-logo.png";

interface SettingsPageProps {
  onBack: () => void;
  onOpenDataSources: () => void;
  onOpenDiagnostics: () => void;
  themeIdx: number;
  onThemeChange: (idx: number) => void;
  initialSection?: "top" | "about";
}

export function SettingsPage({
  onBack,
  onOpenDataSources,
  onOpenDiagnostics,
  themeIdx,
  onThemeChange,
  initialSection = "top",
}: SettingsPageProps) {
  const [autoStart, setAutoStart] = useState(false);
  const [startMinimized, setStartMinimized] = useState(false);
  const [closeToTray, setCloseToTray] = useState(true);
  const [animationLevel, setAnimationLevel] = useState<AnimationLevel>("full");
  const [lowPower, setLowPower] = useState(false);
  const [transparency, setTransparency] = useState(true);
  const [marketColorMode, setMarketColorMode] = useState<MarketColorMode>("mainland");
  const [dbVersion, setDbVersion] = useState("—");
  const [appVersion, setAppVersion] = useState("—");
  const [hourFormat, setHourFormat] = useState("24h");
  const saveQueues = useRef<Record<string, Promise<void>>>({});
  const saveRevisions = useRef<Record<string, number>>({});
  const aboutSectionRef = useRef<HTMLDivElement>(null);
  const [updateState, setUpdateState] = useState<{
    checking: boolean;
    available: boolean;
    configured: boolean;
    message: string;
    version?: string;
    body?: string;
    installing: boolean;
  }>({
    checking: false,
    available: false,
    configured: false,
    message: "正在读取更新配置…",
    installing: false,
  });

  useEffect(() => {
    // Load settings from DB
    invoke<[string, string][]>("list_settings")
      .then((pairs) => {
        const map: Record<string, string> = {};
        for (const [k, v] of pairs) map[k] = v;
        setDbVersion(map.schemaVersion || "—");
        setStartMinimized(parseStoredBoolean(map.start_minimized, false));
        setCloseToTray(parseStoredBoolean(map.close_to_tray, true));
        setHourFormat(parseStoredString(map.hour_format, "24h"));
        const appearance = readAppearanceSettings(map);
        setAnimationLevel(appearance.animationLevel);
        setTransparency(appearance.transparency);
        setLowPower(appearance.lowPower);
        setMarketColorMode(appearance.marketColorMode);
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
    if (isTauri()) {
      invoke<{ configured: boolean; message: string }>("get_update_configuration")
        .then((result) => {
          setUpdateState((state) => ({
            ...state,
            configured: result.configured,
            message: result.message,
          }));
        })
        .catch((error) => {
          setUpdateState((state) => ({
            ...state,
            configured: false,
            message: `读取更新配置失败: ${getErrorMessage(error)}`,
          }));
        });
    } else {
      setUpdateState((state) => ({
        ...state,
        configured: false,
        message: "更新检查仅在桌面应用中可用",
      }));
    }
  }, []);

  useEffect(() => {
    if (initialSection !== "about") return;
    aboutSectionRef.current?.scrollIntoView({ block: "start" });
  }, [initialSection]);

  const save = async (
    key: string,
    value: string | boolean,
  ): Promise<"saved" | "failed" | "superseded"> => {
    const revision = (saveRevisions.current[key] ?? 0) + 1;
    saveRevisions.current[key] = revision;
    const previous = saveQueues.current[key] ?? Promise.resolve();
    const operation = previous.then(() =>
      invoke("set_setting", { key, value: JSON.stringify(value) }),
    );
    saveQueues.current[key] = operation.then(
      () => undefined,
      () => undefined,
    );
    try {
      await operation;
      return "saved";
    } catch (e) {
      if (saveRevisions.current[key] !== revision) return "superseded";
      console.error("Save failed:", e);
      notify("error", "保存设置失败", getErrorMessage(e), false);
      return "failed";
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
      <PageHeader title="设置" onBack={onBack} />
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
              if ((await save("start_minimized", v)) === "failed") setStartMinimized(previous);
            }}
          />
          <SettingsToggle
            label="关闭时最小化到托盘"
            value={closeToTray}
            desc="点击关闭按钮时最小化而非退出"
            onChange={async (v) => {
              const previous = closeToTray;
              setCloseToTray(v);
              if ((await save("close_to_tray", v)) === "failed") setCloseToTray(previous);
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
              if ((await save("theme", v)) === "failed" && previousIdx >= 0) {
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
              if ((await save("hour_format", v)) === "failed") setHourFormat(previous);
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
              const next = v as AnimationLevel;
              setAnimationLevel(next);
              applyAppearanceSettings({
                animationLevel: next,
                transparency,
                lowPower,
                marketColorMode,
              });
              if ((await save("animation_level", next)) === "failed") {
                setAnimationLevel(previous);
                applyAppearanceSettings({
                  animationLevel: previous,
                  transparency,
                  lowPower,
                  marketColorMode,
                });
              }
            }}
          />
          <SettingsSelect
            label="行情涨跌颜色"
            value={marketColorMode}
            options={[
              { value: "mainland", label: "内地模式 · 红涨绿跌" },
              { value: "international", label: "国际模式 · 绿涨红跌" },
            ]}
            onChange={async (v) => {
              const previous = marketColorMode;
              const next = v as MarketColorMode;
              setMarketColorMode(next);
              applyAppearanceSettings({
                animationLevel,
                transparency,
                lowPower,
                marketColorMode: next,
              });
              if ((await save("market_color_mode", next)) === "failed") {
                setMarketColorMode(previous);
                applyAppearanceSettings({
                  animationLevel,
                  transparency,
                  lowPower,
                  marketColorMode: previous,
                });
              } else {
                void broadcastMarketColorMode(next).catch(() => undefined);
              }
            }}
          />
          <SettingsToggle
            label="透明效果"
            value={transparency}
            desc="窗口和组件的透明/毛玻璃效果"
            onChange={async (v) => {
              const previous = transparency;
              setTransparency(v);
              applyAppearanceSettings({
                animationLevel,
                transparency: v,
                lowPower,
                marketColorMode,
              });
              if ((await save("transparency", v)) === "failed") {
                setTransparency(previous);
                applyAppearanceSettings({
                  animationLevel,
                  transparency: previous,
                  lowPower,
                  marketColorMode,
                });
              }
            }}
          />
          <SettingsToggle
            label="低功耗模式"
            value={lowPower}
            desc="降低刷新频率，减少动画，节省电量"
            onChange={async (v) => {
              const previous = lowPower;
              setLowPower(v);
              applyAppearanceSettings({
                animationLevel,
                transparency,
                lowPower: v,
                marketColorMode,
              });
              if ((await save("low_power", v)) === "failed") {
                setLowPower(previous);
                applyAppearanceSettings({
                  animationLevel,
                  transparency,
                  lowPower: previous,
                  marketColorMode,
                });
              }
            }}
          />
          <SettingsInfo label="默认显示器" value="跟随 Windows 主显示器" />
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
          <SettingsInfo label="缓存策略" value="实时请求，不写入本地缓存" />
          <SettingsInfo label="数据目录" value="%APPDATA%\RetroFrame" />
          <SettingsInfo label="配置备份" value="使用下方导出与导入功能" />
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
          <SettingsInfo label="数据收集" value="不收集或上传使用数据" />
          <div className="settings-row">
            <div>
              <div className="settings-label">诊断与日志</div>
              <div className="settings-desc">查看运行信息，复制或导出诊断包</div>
            </div>
            <button className="settings-action-btn" onClick={onOpenDiagnostics}>
              打开诊断
            </button>
          </div>
          <SettingsInfo label="API Key" value="当前数据源无需密钥" />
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
        <div className="settings-section settings-about" id="settings-about" ref={aboutSectionRef}>
          <div className="settings-title">关于 RetroFrame</div>
          <div className="settings-about-brand">
            <img src={retroFrameLogo} alt="RetroFrame" className="settings-about-logo" />
            <div className="settings-about-identity">
              <strong>RetroFrame</strong>
              <span>桌面信息场景系统</span>
            </div>
            <span className="settings-about-version">
              {appVersion === "—" ? "读取版本…" : `v${appVersion}`}
            </span>
          </div>
          <SettingsInfo label="作者" value="lucius-24" />
          <SettingsInfo label="平台" value="Windows 10/11 x64" />
          <SettingsInfo label="框架" value="Tauri 2 + React 19 + Rust" />
          <SettingsInfo label="数据库" value="SQLite (rusqlite)" />
          <SettingsInfo label="许可证" value="MIT" />
          <div className="settings-row">
            <span>检查更新</span>
            <button
              className="settings-action-btn"
              onClick={checkForUpdates}
              disabled={!updateState.configured || updateState.checking || updateState.installing}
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
