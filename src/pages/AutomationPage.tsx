/**
 * Automation Rules UI (PRD Section 9.17).
 * Full form with trigger config + action config.
 */

import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { notify } from "../shared/notifications";
import "../widgets/widgets.css";
import "../styles/pages.css";

interface Rule {
  id: string;
  name: string;
  triggerType: string;
  triggerConfig: string;
  actionType: string;
  actionConfig: string;
  enabled: boolean;
}

interface AutomationPageProps {
  onBack: () => void;
}

const TRIGGER_TYPES = [
  { value: "time", label: "指定时间", configFields: [{ key: "time", label: "时间 (HH:MM)", placeholder: "09:00" }] },
  { value: "weekday", label: "星期", configFields: [{ key: "days", label: "星期几 (1-7)", placeholder: "1,2,3,4,5" }] },
  { value: "startup", label: "系统启动", configFields: [] },
  { value: "manual", label: "手工触发", configFields: [] },
];

const ACTION_TYPES = [
  { value: "switch_scene", label: "切换场景", configFields: [{ key: "scene_name", label: "场景名称", placeholder: "工作场景" }] },
  { value: "show_widget", label: "显示组件", configFields: [{ key: "widget_id", label: "组件 ID", placeholder: "widget-xxx" }] },
  { value: "hide_widget", label: "隐藏组件", configFields: [{ key: "widget_id", label: "组件 ID", placeholder: "widget-xxx" }] },
  { value: "notify", label: "发送通知", configFields: [{ key: "message", label: "通知内容", placeholder: "提醒内容" }] },
  { value: "open_url", label: "打开 URL", configFields: [{ key: "url", label: "网址", placeholder: "https://example.com" }] },
];

const STORAGE_KEY = "automation_rules";

export function AutomationPage({ onBack }: AutomationPageProps) {
  const [rules, setRules] = useState<Rule[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState("");
  const [triggerType, setTriggerType] = useState("time");
  const [actionType, setActionType] = useState("switch_scene");
  const [triggerConfig, setTriggerConfig] = useState<Record<string, string>>({ time: "09:00" });
  const [actionConfig, setActionConfig] = useState<Record<string, string>>({ scene_name: "" });

  useEffect(() => {
    invoke<string>("get_setting", { key: STORAGE_KEY })
      .then((v) => {
        try { setRules(JSON.parse(v || "[]")); } catch { setRules([]); }
      })
      .catch(() => setRules([]));
  }, []);

  const saveRules = async (newRules: Rule[]) => {
    setRules(newRules);
    try { await invoke("set_setting", { key: STORAGE_KEY, value: JSON.stringify(newRules) }); }
    catch (e) { console.error("Save failed:", e); }
  };

  const addRule = () => {
    if (!name.trim()) return;
    const newRule: Rule = {
      id: Date.now().toString(),
      name: name.trim(),
      triggerType,
      triggerConfig: JSON.stringify(triggerConfig),
      actionType,
      actionConfig: JSON.stringify(actionConfig),
      enabled: true,
    };
    saveRules([...rules, newRule]);
    setName("");
    setTriggerConfig({ time: "09:00" });
    setActionConfig({ scene_name: "" });
    setShowAdd(false);
    notify("success", "规则已创建", name.trim());
  };

  const toggleRule = (id: string) => {
    saveRules(rules.map(r => r.id === id ? { ...r, enabled: !r.enabled } : r));
  };

  const deleteRule = (id: string) => {
    saveRules(rules.filter(r => r.id !== id));
  };

  const currentTrigger = TRIGGER_TYPES.find(t => t.value === triggerType)!;
  const currentAction = ACTION_TYPES.find(a => a.value === actionType)!;

  return (
    <div className="app">
      <header className="app-header">
        <button className="header-btn" onClick={onBack}>← 返回</button>
        <h1>自动化规则</h1>
        <span />
      </header>
      <main className="app-main">
        <div className="settings-section">
          <div className="settings-title">规则管理</div>
          <p style={{ fontSize: "0.75rem", color: "var(--text-dim)", marginBottom: 12 }}>
            设置触发条件和执行动作，自动化管理场景和组件。
          </p>

          {rules.length === 0 && !showAdd && (
            <div style={{ textAlign: "center", padding: 20, color: "var(--text-dim)" }}>
              暂无自动化规则
            </div>
          )}

          {rules.map(rule => (
            <div key={rule.id} className="settings-row" style={{ opacity: rule.enabled ? 1 : 0.5 }}>
              <div>
                <div>{rule.name}</div>
                <div className="settings-desc">
                  {TRIGGER_TYPES.find(t => t.value === rule.triggerType)?.label} → {ACTION_TYPES.find(a => a.value === rule.actionType)?.label}
                </div>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <button className={`toggle-btn ${rule.enabled ? "on" : ""}`} onClick={() => toggleRule(rule.id)}>
                  <div className="toggle-thumb" />
                </button>
                <button className="header-btn" onClick={() => deleteRule(rule.id)} style={{ fontSize: "0.6rem" }}>✕</button>
              </div>
            </div>
          ))}

          {showAdd && (
            <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 10 }}>
              <input className="countdown-input" placeholder="规则名称" value={name}
                onChange={e => setName(e.target.value)} />

              <div>
                <label style={{ fontSize: "0.7rem", color: "var(--text-dim)", marginBottom: 4, display: "block" }}>触发条件</label>
                <select className="settings-select" value={triggerType}
                  onChange={e => { setTriggerType(e.target.value); setTriggerConfig({}); }}>
                  {TRIGGER_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
                {currentTrigger.configFields.map(f => (
                  <input key={f.key} className="countdown-input" style={{ marginTop: 6 }}
                    placeholder={f.placeholder} value={triggerConfig[f.key] || ""}
                    onChange={e => setTriggerConfig({ ...triggerConfig, [f.key]: e.target.value })} />
                ))}
              </div>

              <div>
                <label style={{ fontSize: "0.7rem", color: "var(--text-dim)", marginBottom: 4, display: "block" }}>执行动作</label>
                <select className="settings-select" value={actionType}
                  onChange={e => { setActionType(e.target.value); setActionConfig({}); }}>
                  {ACTION_TYPES.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
                </select>
                {currentAction.configFields.map(f => (
                  <input key={f.key} className="countdown-input" style={{ marginTop: 6 }}
                    placeholder={f.placeholder} value={actionConfig[f.key] || ""}
                    onChange={e => setActionConfig({ ...actionConfig, [f.key]: e.target.value })} />
                ))}
              </div>

              <div style={{ display: "flex", gap: 6 }}>
                <button className="settings-action-btn" onClick={addRule}
                  disabled={!name.trim()}
                  style={{ opacity: name.trim() ? 1 : 0.5 }}>创建规则</button>
                <button className="header-btn" onClick={() => setShowAdd(false)}>取消</button>
              </div>
            </div>
          )}

          {!showAdd && (
            <button className="settings-action-btn" style={{ marginTop: 12, width: "100%" }}
              onClick={() => setShowAdd(true)}>+ 添加规则</button>
          )}
        </div>
      </main>
    </div>
  );
}
