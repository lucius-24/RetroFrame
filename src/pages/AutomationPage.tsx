/**
 * Automation Rules UI (PRD Section 9.17).
 * 模板化创建 + 可视化规则列表，降低使用门槛。
 */

import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { notify } from "../shared/notifications";
import { getErrorMessage } from "../shared/errors";
import { getAllScenes } from "../features/scene/sceneStore";
import { WIDGET_BY_ID, WIDGET_CATALOG } from "../widgets/catalog";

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

// ── 触发类型 ──
const TRIGGER_TYPES: Record<string, { label: string; icon: string }> = {
  time: { label: "定时触发", icon: "⏰" },
  weekday: { label: "按星期", icon: "📅" },
  startup: { label: "开机启动", icon: "🚀" },
  manual: { label: "手动触发", icon: "👆" },
};

// ── 动作类型 ──
const ACTION_TYPES: Record<string, { label: string; icon: string; field: string }> = {
  switch_scene: { label: "切换场景", icon: "🎭", field: "scene_id" },
  show_widget: { label: "显示组件", icon: "🧩", field: "widget_id" },
  hide_widget: { label: "隐藏组件", icon: "👻", field: "widget_id" },
  notify: { label: "发送通知", icon: "🔔", field: "message" },
  open_url: { label: "打开网址", icon: "🔗", field: "url" },
};

// ── 规则模板：一键创建常见规则 ──
interface RuleTemplate {
  id: string;
  name: string;
  desc: string;
  icon: string;
  triggerType: string;
  triggerConfig: Record<string, string>;
  actionType: string;
  actionConfig: Record<string, string>;
  fields: TemplateField[];
}

interface TemplateField {
  key: string;
  label: string;
  placeholder: string;
  type?: "text" | "time" | "select-scene" | "select-widget";
  defaultValue?: string;
}

const RULE_TEMPLATES: RuleTemplate[] = [
  {
    id: "tpl-daily-scene",
    name: "每日定时切换场景",
    desc: "每天指定时间自动切换到目标场景",
    icon: "🌅",
    triggerType: "time",
    triggerConfig: { time: "09:00" },
    actionType: "switch_scene",
    actionConfig: { scene_id: "" },
    fields: [
      { key: "time", label: "触发时间", placeholder: "09:00", type: "time", defaultValue: "09:00" },
      { key: "scene_id", label: "目标场景", placeholder: "选择场景", type: "select-scene" },
    ],
  },
  {
    id: "tpl-workday-notify",
    name: "工作日提醒",
    desc: "周一至周五指定时间发送桌面通知",
    icon: "💼",
    triggerType: "weekday",
    triggerConfig: { days: "1,2,3,4,5", time: "18:00" },
    actionType: "notify",
    actionConfig: { message: "下班时间到了！" },
    fields: [
      { key: "time", label: "提醒时间", placeholder: "18:00", type: "time", defaultValue: "18:00" },
      { key: "message", label: "提醒内容", placeholder: "下班时间到了！" },
    ],
  },
  {
    id: "tpl-startup-widget",
    name: "开机显示组件",
    desc: "系统启动时自动打开指定组件卡片",
    icon: "🚀",
    triggerType: "startup",
    triggerConfig: {},
    actionType: "show_widget",
    actionConfig: { widget_id: "" },
    fields: [{ key: "widget_id", label: "组件", placeholder: "选择组件", type: "select-widget" }],
  },
  {
    id: "tpl-daily-url",
    name: "定时打开网址",
    desc: "每天指定时间自动打开一个网页",
    icon: "🔗",
    triggerType: "time",
    triggerConfig: { time: "08:30" },
    actionType: "open_url",
    actionConfig: { url: "https://news.example.com" },
    fields: [
      { key: "time", label: "触发时间", placeholder: "08:30", type: "time", defaultValue: "08:30" },
      { key: "url", label: "网址", placeholder: "https://..." },
    ],
  },
  {
    id: "tpl-manual-scene",
    name: "一键切换场景（手动）",
    desc: "创建一个手动按钮，随时切换场景",
    icon: "🎭",
    triggerType: "manual",
    triggerConfig: {},
    actionType: "switch_scene",
    actionConfig: { scene_id: "" },
    fields: [{ key: "scene_id", label: "目标场景", placeholder: "选择场景", type: "select-scene" }],
  },
  {
    id: "tpl-custom",
    name: "自定义规则",
    desc: "自由组合触发条件与执行动作",
    icon: "⚙️",
    triggerType: "time",
    triggerConfig: { time: "12:00" },
    actionConfig: { message: "自定义通知" },
    actionType: "notify",
    fields: [],
  },
];

const STORAGE_KEY = "automation_rules";

export function AutomationPage({ onBack }: AutomationPageProps) {
  const [rules, setRules] = useState<Rule[]>([]);
  const [activeTemplate, setActiveTemplate] = useState<RuleTemplate | null>(null);
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [ruleName, setRuleName] = useState("");
  const [scenes, setScenes] = useState(getAllScenes());

  useEffect(() => {
    invoke<string>("get_setting", { key: STORAGE_KEY })
      .then((v) => {
        try {
          setRules(JSON.parse(v || "[]"));
        } catch {
          setRules([]);
        }
      })
      .catch(() => setRules([]));
    setScenes(getAllScenes());
  }, []);

  const saveRules = async (newRules: Rule[]) => {
    try {
      await invoke("set_setting", { key: STORAGE_KEY, value: JSON.stringify(newRules) });
      setRules(newRules);
      return true;
    } catch (e) {
      console.error("Save failed:", e);
      notify("error", "自动化规则保存失败", getErrorMessage(e), false);
      return false;
    }
  };

  const startTemplate = (tpl: RuleTemplate) => {
    setActiveTemplate(tpl);
    setRuleName(tpl.name);
    // 初始化字段值
    const init: Record<string, string> = {};
    // 合并触发与动作配置的字段
    const allConfig = { ...tpl.triggerConfig, ...tpl.actionConfig };
    for (const f of tpl.fields) {
      init[f.key] = allConfig[f.key] || f.defaultValue || "";
    }
    setFieldValues(init);
  };

  const confirmCreate = async () => {
    if (!activeTemplate || !ruleName.trim()) return;
    const tpl = activeTemplate;

    // 分离字段值到触发/动作配置
    const triggerConfig: Record<string, string> = {};
    const actionConfig: Record<string, string> = {};
    for (const f of tpl.fields) {
      const val = fieldValues[f.key] || "";
      if (f.key in tpl.triggerConfig || ["time", "days"].includes(f.key)) {
        triggerConfig[f.key] = val;
      } else {
        actionConfig[f.key] = val;
      }
    }
    // 自定义模板：合并默认配置
    if (tpl.id === "tpl-custom") {
      if (tpl.triggerType === "time") {
        triggerConfig.time = fieldValues.time || "12:00";
      } else if (tpl.triggerType === "weekday") {
        triggerConfig.time = fieldValues.time || "12:00";
        triggerConfig.days = fieldValues.days || "1,2,3,4,5";
      }
      const actionField = ACTION_TYPES[tpl.actionType]?.field;
      if (actionField) {
        actionConfig[actionField] =
          fieldValues[actionField] || (actionField === "message" ? "通知" : "");
      }
    }
    const missingTemplateField = tpl.fields.find((field) => !fieldValues[field.key]?.trim());
    if (missingTemplateField) {
      notify("error", "无法创建规则", `请填写${missingTemplateField.label}`);
      return;
    }
    const requiredActionField = ACTION_TYPES[tpl.actionType]?.field;
    if (requiredActionField && !actionConfig[requiredActionField]?.trim()) {
      notify("error", "无法创建规则", "请完整配置执行动作");
      return;
    }

    const newRule: Rule = {
      id: Date.now().toString(),
      name: ruleName.trim(),
      triggerType: tpl.triggerType,
      triggerConfig: JSON.stringify(triggerConfig),
      actionType: tpl.actionType,
      actionConfig: JSON.stringify(actionConfig),
      enabled: true,
    };
    if (!(await saveRules([...rules, newRule]))) return;
    setActiveTemplate(null);
    setFieldValues({});
    setRuleName("");
    notify("success", "规则已创建", newRule.name);
  };

  const toggleRule = async (id: string) => {
    await saveRules(rules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)));
  };

  const deleteRule = async (id: string) => {
    const rule = rules.find((item) => item.id === id);
    if (!window.confirm(`确定删除规则“${rule?.name || id}”吗？`)) return;
    await saveRules(rules.filter((r) => r.id !== id));
  };

  const parseConfig = (s: string): Record<string, string> => {
    try {
      return JSON.parse(s || "{}");
    } catch {
      return {};
    }
  };

  return (
    <div className="app">
      <header className="app-header">
        <button className="header-btn" onClick={onBack}>
          ← 返回
        </button>
        <h1>自动化规则</h1>
        <span />
      </header>
      <main className="app-main">
        {/* 规则列表 */}
        {rules.length > 0 && (
          <div className="settings-section">
            <div className="settings-title">已创建规则（{rules.length}）</div>
            <div className="auto-rule-list">
              {rules.map((rule) => {
                const tc = parseConfig(rule.triggerConfig);
                const ac = parseConfig(rule.actionConfig);
                const triggerLabel = TRIGGER_TYPES[rule.triggerType]?.label || rule.triggerType;
                const actionLabel = ACTION_TYPES[rule.actionType]?.label || rule.actionType;
                const triggerIcon = TRIGGER_TYPES[rule.triggerType]?.icon || "❓";
                const actionIcon = ACTION_TYPES[rule.actionType]?.icon || "❓";
                return (
                  <div key={rule.id} className={`auto-rule-card ${rule.enabled ? "" : "disabled"}`}>
                    <div className="auto-rule-flow">
                      <div className="auto-rule-node auto-rule-trigger">
                        <span className="auto-rule-icon">{triggerIcon}</span>
                        <div className="auto-rule-node-text">
                          <span className="auto-rule-node-label">{triggerLabel}</span>
                          {(tc.time || tc.days) && (
                            <span className="auto-rule-node-detail">
                              {tc.days && `星期${tc.days} `}
                              {tc.time}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="auto-rule-arrow">→</span>
                      <div className="auto-rule-node auto-rule-action">
                        <span className="auto-rule-icon">{actionIcon}</span>
                        <div className="auto-rule-node-text">
                          <span className="auto-rule-node-label">{actionLabel}</span>
                          {(ac.scene_id || ac.widget_id || ac.message || ac.url) && (
                            <span className="auto-rule-node-detail">
                              {ac.scene_id && scenes.find((s) => s.id === ac.scene_id)?.name}
                              {ac.widget_id && WIDGET_BY_ID.get(ac.widget_id)?.name}
                              {ac.message && ac.message.slice(0, 20)}
                              {ac.url && ac.url.slice(0, 30)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="auto-rule-info">
                      <span className="auto-rule-name">{rule.name}</span>
                      <div className="auto-rule-actions">
                        <button
                          className={`toggle-btn ${rule.enabled ? "on" : ""}`}
                          role="switch"
                          aria-label={`${rule.name}启用状态`}
                          aria-checked={rule.enabled}
                          onClick={() => toggleRule(rule.id)}
                        >
                          <div className="toggle-thumb" />
                        </button>
                        <button
                          className="auto-rule-delete"
                          aria-label={`删除规则${rule.name}`}
                          onClick={() => deleteRule(rule.id)}
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 模板选择 / 创建表单 */}
        {!activeTemplate ? (
          <div className="settings-section">
            <div className="settings-title">新建规则 — 选择模板</div>
            <p className="auto-section-desc">点击模板快速创建规则，无需手动配置触发条件与动作。</p>
            <div className="auto-tpl-grid">
              {RULE_TEMPLATES.map((tpl) => (
                <button key={tpl.id} className="auto-tpl-card" onClick={() => startTemplate(tpl)}>
                  <span className="auto-tpl-icon">{tpl.icon}</span>
                  <div className="auto-tpl-info">
                    <div className="auto-tpl-name">{tpl.name}</div>
                    <div className="auto-tpl-desc">{tpl.desc}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="settings-section">
            <div className="settings-title">
              {activeTemplate.icon} {activeTemplate.name}
              <button className="header-btn auto-tpl-back" onClick={() => setActiveTemplate(null)}>
                ← 换模板
              </button>
            </div>
            <div className="auto-create-form">
              <label className="auto-field-label" htmlFor="automation-rule-name">
                规则名称
              </label>
              <input
                id="automation-rule-name"
                className="countdown-input auto-field-input"
                value={ruleName}
                onChange={(e) => setRuleName(e.target.value)}
                placeholder="给规则起个名字"
              />

              {activeTemplate.fields.map((f) => (
                <div key={f.key} className="auto-field">
                  <label className="auto-field-label" htmlFor={`automation-${f.key}`}>
                    {f.label}
                  </label>
                  {f.type === "time" ? (
                    <input
                      id={`automation-${f.key}`}
                      type="time"
                      className="settings-select auto-field-input"
                      value={fieldValues[f.key] || f.defaultValue || ""}
                      onChange={(e) => setFieldValues({ ...fieldValues, [f.key]: e.target.value })}
                    />
                  ) : f.type === "select-scene" ? (
                    <select
                      id={`automation-${f.key}`}
                      className="settings-select auto-field-input"
                      value={fieldValues[f.key] || ""}
                      onChange={(e) => setFieldValues({ ...fieldValues, [f.key]: e.target.value })}
                    >
                      <option value="">选择场景...</option>
                      {scenes.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  ) : f.type === "select-widget" ? (
                    <select
                      id={`automation-${f.key}`}
                      className="settings-select auto-field-input"
                      value={fieldValues[f.key] || ""}
                      onChange={(e) => setFieldValues({ ...fieldValues, [f.key]: e.target.value })}
                    >
                      <option value="">选择组件...</option>
                      {WIDGET_CATALOG.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.icon} {w.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id={`automation-${f.key}`}
                      className="countdown-input auto-field-input"
                      placeholder={f.placeholder}
                      value={fieldValues[f.key] || ""}
                      onChange={(e) => setFieldValues({ ...fieldValues, [f.key]: e.target.value })}
                    />
                  )}
                </div>
              ))}

              {activeTemplate.id === "tpl-custom" && (
                <>
                  <div className="auto-field">
                    <label className="auto-field-label" htmlFor="automation-trigger-type">
                      触发条件
                    </label>
                    <select
                      id="automation-trigger-type"
                      className="settings-select auto-field-input"
                      value={activeTemplate.triggerType}
                      onChange={(e) =>
                        setActiveTemplate({ ...activeTemplate, triggerType: e.target.value })
                      }
                    >
                      {Object.entries(TRIGGER_TYPES).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.icon} {v.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  {(activeTemplate.triggerType === "time" ||
                    activeTemplate.triggerType === "weekday") && (
                    <div className="auto-field">
                      <label className="auto-field-label" htmlFor="automation-custom-time">
                        触发时间
                      </label>
                      <input
                        id="automation-custom-time"
                        type="time"
                        className="settings-select auto-field-input"
                        value={fieldValues.time || "12:00"}
                        onChange={(e) => setFieldValues({ ...fieldValues, time: e.target.value })}
                      />
                    </div>
                  )}
                  {activeTemplate.triggerType === "weekday" && (
                    <div className="auto-field">
                      <label className="auto-field-label" htmlFor="automation-custom-days">
                        星期
                      </label>
                      <input
                        id="automation-custom-days"
                        className="countdown-input auto-field-input"
                        placeholder="1,2,3,4,5（周一至周五）"
                        value={fieldValues.days || "1,2,3,4,5"}
                        onChange={(e) => setFieldValues({ ...fieldValues, days: e.target.value })}
                      />
                    </div>
                  )}
                  <div className="auto-field">
                    <label className="auto-field-label" htmlFor="automation-action-type">
                      执行动作
                    </label>
                    <select
                      id="automation-action-type"
                      className="settings-select auto-field-input"
                      value={activeTemplate.actionType}
                      onChange={(e) =>
                        setActiveTemplate({ ...activeTemplate, actionType: e.target.value })
                      }
                    >
                      {Object.entries(ACTION_TYPES).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.icon} {v.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  {activeTemplate.actionType === "switch_scene" && (
                    <div className="auto-field">
                      <label className="auto-field-label" htmlFor="automation-custom-scene">
                        目标场景
                      </label>
                      <select
                        id="automation-custom-scene"
                        className="settings-select auto-field-input"
                        value={fieldValues.scene_id || ""}
                        onChange={(e) =>
                          setFieldValues({ ...fieldValues, scene_id: e.target.value })
                        }
                      >
                        <option value="">选择场景...</option>
                        {scenes.map((scene) => (
                          <option key={scene.id} value={scene.id}>
                            {scene.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {(activeTemplate.actionType === "show_widget" ||
                    activeTemplate.actionType === "hide_widget") && (
                    <div className="auto-field">
                      <label className="auto-field-label" htmlFor="automation-custom-widget">
                        目标组件
                      </label>
                      <select
                        id="automation-custom-widget"
                        className="settings-select auto-field-input"
                        value={fieldValues.widget_id || ""}
                        onChange={(e) =>
                          setFieldValues({ ...fieldValues, widget_id: e.target.value })
                        }
                      >
                        <option value="">选择组件...</option>
                        {WIDGET_CATALOG.map((widget) => (
                          <option key={widget.id} value={widget.id}>
                            {widget.icon} {widget.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {(activeTemplate.actionType === "notify" ||
                    activeTemplate.actionType === "open_url") && (
                    <div className="auto-field">
                      <label className="auto-field-label" htmlFor="automation-custom-action-value">
                        {activeTemplate.actionType === "notify" ? "通知内容" : "网址"}
                      </label>
                      <input
                        id="automation-custom-action-value"
                        type={activeTemplate.actionType === "open_url" ? "url" : "text"}
                        className="countdown-input auto-field-input"
                        placeholder={
                          activeTemplate.actionType === "notify"
                            ? "通知内容"
                            : "https://example.com"
                        }
                        value={fieldValues[ACTION_TYPES[activeTemplate.actionType].field] || ""}
                        onChange={(e) =>
                          setFieldValues({
                            ...fieldValues,
                            [ACTION_TYPES[activeTemplate.actionType].field]: e.target.value,
                          })
                        }
                      />
                    </div>
                  )}
                </>
              )}

              <div className="auto-create-actions">
                <button
                  className="settings-action-btn"
                  onClick={confirmCreate}
                  disabled={!ruleName.trim()}
                >
                  创建规则
                </button>
                <button className="header-btn" onClick={() => setActiveTemplate(null)}>
                  取消
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
