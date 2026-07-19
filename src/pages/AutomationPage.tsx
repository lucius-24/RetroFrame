import { useCallback, useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { notify } from "../shared/notifications";
import { getErrorMessage } from "../shared/errors";
import { getAllScenes } from "../features/scene/sceneStore";
import { PageHeader } from "../shared/PageHeader";

type RunStatus = "success" | "failed";

interface ScheduleTrigger {
  type: "schedule";
  time: string;
  weekdays?: number[];
}

type RuleAction =
  | { type: "switch_scene"; sceneId: string }
  | { type: "notification"; message: string }
  | { type: "open_url"; url: string };

interface AutomationRule {
  id: string;
  name: string;
  trigger: ScheduleTrigger;
  action: RuleAction;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
  lastRunAt?: string;
  lastScheduledFor?: string;
  lastStatus?: RunStatus;
  lastMessage?: string;
  nextRunAt?: string;
}

interface RuleExecution {
  ruleId: string;
  status: RunStatus;
  message: string;
  executedAt: string;
  scheduledFor?: string;
}

interface AutomationRuntimeStatus {
  running: boolean;
  lastCheckAt?: string;
  checkIntervalSeconds: number;
  catchUpHours: number;
}

interface AutomationPageProps {
  onBack: () => void;
}

type TriggerMode = "daily" | "weekdays";
type ActionType = RuleAction["type"];

interface RuleDraft {
  id?: string;
  name: string;
  time: string;
  triggerMode: TriggerMode;
  weekdays: number[];
  actionType: ActionType;
  sceneId: string;
  message: string;
  url: string;
  enabled: boolean;
}

interface RuleTemplate {
  id: string;
  icon: string;
  name: string;
  description: string;
  draft: Omit<RuleDraft, "name">;
}

const WEEKDAYS = [
  { value: 1, label: "一" },
  { value: 2, label: "二" },
  { value: 3, label: "三" },
  { value: 4, label: "四" },
  { value: 5, label: "五" },
  { value: 6, label: "六" },
  { value: 7, label: "日" },
] as const;

const BASE_DRAFT: Omit<RuleDraft, "name"> = {
  time: "09:00",
  triggerMode: "daily",
  weekdays: [1, 2, 3, 4, 5],
  actionType: "switch_scene",
  sceneId: "",
  message: "",
  url: "",
  enabled: true,
};

const RULE_TEMPLATES: RuleTemplate[] = [
  {
    id: "daily-scene",
    icon: "◫",
    name: "每日切换场景",
    description: "每天在固定时间进入指定场景",
    draft: { ...BASE_DRAFT },
  },
  {
    id: "workday-scene",
    icon: "▦",
    name: "工作日切换场景",
    description: "周一至周五按时切换工作或休息场景",
    draft: { ...BASE_DRAFT, time: "09:00", triggerMode: "weekdays" },
  },
  {
    id: "scheduled-notification",
    icon: "◇",
    name: "定时系统提醒",
    description: "通过 Windows 系统通知发送提醒内容",
    draft: {
      ...BASE_DRAFT,
      time: "18:00",
      triggerMode: "weekdays",
      actionType: "notification",
      message: "该休息一下了",
    },
  },
  {
    id: "scheduled-url",
    icon: "↗",
    name: "定时打开网址",
    description: "按时打开受安全校验的 HTTP/HTTPS 地址",
    draft: {
      ...BASE_DRAFT,
      time: "08:30",
      actionType: "open_url",
      url: "https://",
    },
  },
];

const ACTION_META: Record<ActionType, { label: string; icon: string }> = {
  switch_scene: { label: "切换场景", icon: "◫" },
  notification: { label: "系统通知", icon: "◇" },
  open_url: { label: "打开网址", icon: "↗" },
};

function actionDetail(action: RuleAction, sceneNames: Map<string, string>) {
  if (action.type === "switch_scene") return sceneNames.get(action.sceneId) || action.sceneId;
  if (action.type === "notification") return action.message;
  return action.url;
}

function triggerDetail(trigger: ScheduleTrigger) {
  if (!trigger.weekdays?.length) return `每天 ${trigger.time}`;
  const labels = trigger.weekdays
    .map((day) => WEEKDAYS.find((item) => item.value === day)?.label)
    .filter(Boolean)
    .join("、");
  return `周${labels} ${trigger.time}`;
}

function displayDateTime(value?: string) {
  if (!value) return "尚未执行";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function draftFromRule(rule: AutomationRule): RuleDraft {
  return {
    id: rule.id,
    name: rule.name,
    time: rule.trigger.time,
    triggerMode: rule.trigger.weekdays?.length ? "weekdays" : "daily",
    weekdays: rule.trigger.weekdays?.length ? [...rule.trigger.weekdays] : [1, 2, 3, 4, 5],
    actionType: rule.action.type,
    sceneId: rule.action.type === "switch_scene" ? rule.action.sceneId : "",
    message: rule.action.type === "notification" ? rule.action.message : "",
    url: rule.action.type === "open_url" ? rule.action.url : "",
    enabled: rule.enabled,
  };
}

export function AutomationPage({ onBack }: AutomationPageProps) {
  const [rules, setRules] = useState<AutomationRule[]>([]);
  const [draft, setDraft] = useState<RuleDraft | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [runtime, setRuntime] = useState<AutomationRuntimeStatus | null>(null);
  const scenes = useMemo(() => getAllScenes(), []);
  const sceneNames = useMemo(
    () => new Map(scenes.map((scene) => [scene.id, scene.name])),
    [scenes],
  );

  const loadRules = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const [nextRules, nextRuntime] = await Promise.all([
        invoke<AutomationRule[]>("list_automation_rules"),
        invoke<AutomationRuntimeStatus>("get_automation_runtime_status"),
      ]);
      setRules(nextRules);
      setRuntime(nextRuntime);
    } catch (error) {
      setRuntime(null);
      notify("error", "自动化规则读取失败", getErrorMessage(error), false);
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRules();
    let disposed = false;
    let unlisten: (() => void) | undefined;
    listen("automation-rules-changed", () => void loadRules(true))
      .then((cleanup) => {
        if (disposed) cleanup();
        else unlisten = cleanup;
      })
      .catch(() => {});
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [loadRules]);

  const startTemplate = (template: RuleTemplate) => {
    const firstScene = scenes[0]?.id || "";
    setDraft({
      ...template.draft,
      weekdays: [...template.draft.weekdays],
      sceneId: template.draft.sceneId || firstScene,
      name: template.name,
    });
  };

  const saveDraft = async () => {
    if (!draft) return;
    if (!draft.name.trim()) {
      notify("error", "无法保存规则", "请输入规则名称", false);
      return;
    }
    if (draft.triggerMode === "weekdays" && draft.weekdays.length === 0) {
      notify("error", "无法保存规则", "请至少选择一天", false);
      return;
    }
    const action: RuleAction =
      draft.actionType === "switch_scene"
        ? { type: "switch_scene", sceneId: draft.sceneId }
        : draft.actionType === "notification"
          ? { type: "notification", message: draft.message.trim() }
          : { type: "open_url", url: draft.url.trim() };
    setSaving(true);
    try {
      await invoke("save_automation_rule", {
        input: {
          id: draft.id,
          name: draft.name.trim(),
          trigger: {
            type: "schedule",
            time: draft.time,
            weekdays: draft.triggerMode === "weekdays" ? [...draft.weekdays].sort() : undefined,
          },
          action,
          enabled: draft.enabled,
        },
      });
      setDraft(null);
      await loadRules(true);
      notify("success", draft.id ? "规则已更新" : "规则已创建", draft.name);
    } catch (error) {
      notify("error", "自动化规则保存失败", getErrorMessage(error), false);
    } finally {
      setSaving(false);
    }
  };

  const toggleRule = async (rule: AutomationRule) => {
    try {
      await invoke("set_automation_rule_enabled", { id: rule.id, enabled: !rule.enabled });
      await loadRules(true);
    } catch (error) {
      notify("error", "规则状态更新失败", getErrorMessage(error), false);
    }
  };

  const runRule = async (rule: AutomationRule) => {
    setRunningId(rule.id);
    try {
      const execution = await invoke<RuleExecution>("run_automation_rule", { id: rule.id });
      await loadRules(true);
      notify(
        execution.status === "success" ? "success" : "error",
        execution.status === "success" ? "规则执行成功" : "规则执行失败",
        execution.message,
        execution.status === "success",
      );
    } catch (error) {
      notify("error", "规则执行失败", getErrorMessage(error), false);
    } finally {
      setRunningId(null);
    }
  };

  const deleteRule = async (rule: AutomationRule) => {
    if (!window.confirm(`确定删除规则“${rule.name}”吗？`)) return;
    try {
      await invoke("delete_automation_rule", { id: rule.id });
      await loadRules(true);
      notify("info", "规则已删除", rule.name);
    } catch (error) {
      notify("error", "规则删除失败", getErrorMessage(error), false);
    }
  };

  const toggleWeekday = (weekday: number) => {
    if (!draft) return;
    setDraft({
      ...draft,
      weekdays: draft.weekdays.includes(weekday)
        ? draft.weekdays.filter((day) => day !== weekday)
        : [...draft.weekdays, weekday],
    });
  };

  return (
    <div className="app automation-page">
      <PageHeader
        title="自动化规则"
        subtitle="后台持续运行 · 支持休眠补偿"
        onBack={onBack}
        actions={
          <button className="header-btn" onClick={() => void loadRules()} disabled={loading}>
            ↻ 刷新
          </button>
        }
      />

      <main className="app-main automation-main">
        <section className="settings-section automation-runtime-strip" aria-label="自动化状态">
          <div>
            <span className={`automation-runtime-pulse ${runtime?.running ? "" : "offline"}`} />
            后台规则服务
            <strong className={runtime?.running ? "" : "offline"}>
              {runtime?.running ? "运行中" : "未连接"}
            </strong>
          </div>
          <span>
            {runtime?.running
              ? `每 ${runtime.checkIntervalSeconds} 秒检查 · 最长补偿 ${runtime.catchUpHours} 小时 · 上次检查 ${displayDateTime(runtime.lastCheckAt)}`
              : "无法确认后台调度状态，请刷新或查看诊断"}
          </span>
        </section>

        <section className="settings-section">
          <div className="settings-title automation-section-title">
            <span>规则运行台</span>
            <span>{rules.length} 条规则</span>
          </div>
          {loading ? (
            <div className="automation-empty">正在读取后台规则…</div>
          ) : rules.length === 0 ? (
            <div className="automation-empty">
              <strong>还没有自动化规则</strong>
              <span>从下方模板创建后，可立即运行验证效果。</span>
            </div>
          ) : (
            <div className="auto-rule-list">
              {rules.map((rule) => {
                const actionMeta = ACTION_META[rule.action.type];
                return (
                  <article
                    key={rule.id}
                    className={`auto-rule-card ${rule.enabled ? "" : "disabled"}`}
                  >
                    <div className="auto-rule-card-main">
                      <div className="auto-rule-identity">
                        <span className="auto-rule-name">{rule.name}</span>
                        <span
                          className={`auto-rule-status ${rule.lastStatus || "idle"}`}
                          title={rule.lastMessage || "尚未执行"}
                        >
                          {rule.lastStatus === "success"
                            ? "上次成功"
                            : rule.lastStatus === "failed"
                              ? "上次失败"
                              : "待验证"}
                        </span>
                      </div>
                      <div className="auto-rule-flow">
                        <div className="auto-rule-node auto-rule-trigger">
                          <span className="auto-rule-icon">◷</span>
                          <div className="auto-rule-node-text">
                            <span className="auto-rule-node-label">计划</span>
                            <span className="auto-rule-node-detail">
                              {triggerDetail(rule.trigger)}
                            </span>
                          </div>
                        </div>
                        <span className="auto-rule-arrow">→</span>
                        <div className="auto-rule-node auto-rule-action">
                          <span className="auto-rule-icon">{actionMeta.icon}</span>
                          <div className="auto-rule-node-text">
                            <span className="auto-rule-node-label">{actionMeta.label}</span>
                            <span className="auto-rule-node-detail">
                              {actionDetail(rule.action, sceneNames)}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="auto-rule-timeline">
                        <span>
                          下次 <strong>{displayDateTime(rule.nextRunAt)}</strong>
                        </span>
                        <span>
                          上次 <strong>{displayDateTime(rule.lastRunAt)}</strong>
                        </span>
                        {rule.lastMessage && (
                          <span title={rule.lastMessage}>{rule.lastMessage}</span>
                        )}
                      </div>
                    </div>
                    <div className="auto-rule-actions">
                      <button
                        className="auto-rule-run"
                        onClick={() => void runRule(rule)}
                        disabled={runningId === rule.id}
                      >
                        {runningId === rule.id ? "执行中" : "▶ 立即运行"}
                      </button>
                      <button
                        className={`toggle-btn ${rule.enabled ? "on" : ""}`}
                        role="switch"
                        aria-label={`${rule.name}启用状态`}
                        aria-checked={rule.enabled}
                        onClick={() => void toggleRule(rule)}
                      >
                        <span className="toggle-thumb" />
                      </button>
                      <div className="auto-rule-secondary">
                        <button
                          className="auto-rule-edit"
                          aria-label={`编辑规则${rule.name}`}
                          onClick={() => setDraft(draftFromRule(rule))}
                        >
                          编辑
                        </button>
                        <button
                          className="auto-rule-delete"
                          aria-label={`删除规则${rule.name}`}
                          onClick={() => void deleteRule(rule)}
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {draft ? (
          <section className="settings-section automation-editor">
            <div className="settings-title automation-section-title">
              <span>{draft.id ? "编辑规则" : "创建规则"}</span>
              <button className="header-btn" onClick={() => setDraft(null)}>
                取消
              </button>
            </div>
            <div className="auto-create-form">
              <div className="auto-field">
                <label className="auto-field-label" htmlFor="automation-rule-name">
                  规则名称
                </label>
                <input
                  id="automation-rule-name"
                  className="countdown-input auto-field-input"
                  value={draft.name}
                  maxLength={40}
                  onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                />
              </div>

              <div className="automation-form-grid">
                <div className="auto-field">
                  <label className="auto-field-label" htmlFor="automation-trigger-mode">
                    重复方式
                  </label>
                  <select
                    id="automation-trigger-mode"
                    className="settings-select auto-field-input"
                    value={draft.triggerMode}
                    onChange={(event) =>
                      setDraft({ ...draft, triggerMode: event.target.value as TriggerMode })
                    }
                  >
                    <option value="daily">每天</option>
                    <option value="weekdays">指定星期</option>
                  </select>
                </div>
                <div className="auto-field">
                  <label className="auto-field-label" htmlFor="automation-time">
                    执行时间
                  </label>
                  <input
                    id="automation-time"
                    type="time"
                    className="settings-select auto-field-input"
                    value={draft.time}
                    onChange={(event) => setDraft({ ...draft, time: event.target.value })}
                  />
                </div>
              </div>

              {draft.triggerMode === "weekdays" && (
                <div className="auto-field">
                  <span className="auto-field-label">执行星期</span>
                  <div className="automation-weekdays" aria-label="执行星期">
                    {WEEKDAYS.map((weekday) => (
                      <button
                        key={weekday.value}
                        type="button"
                        className={draft.weekdays.includes(weekday.value) ? "active" : ""}
                        aria-pressed={draft.weekdays.includes(weekday.value)}
                        onClick={() => toggleWeekday(weekday.value)}
                      >
                        {weekday.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="auto-field">
                <label className="auto-field-label" htmlFor="automation-action-type">
                  执行动作
                </label>
                <select
                  id="automation-action-type"
                  className="settings-select auto-field-input"
                  value={draft.actionType}
                  onChange={(event) =>
                    setDraft({ ...draft, actionType: event.target.value as ActionType })
                  }
                >
                  <option value="switch_scene">切换场景</option>
                  <option value="notification">系统通知</option>
                  <option value="open_url">打开网址</option>
                </select>
              </div>

              {draft.actionType === "switch_scene" && (
                <div className="auto-field">
                  <label className="auto-field-label" htmlFor="automation-scene">
                    目标场景
                  </label>
                  <select
                    id="automation-scene"
                    className="settings-select auto-field-input"
                    value={draft.sceneId}
                    onChange={(event) => setDraft({ ...draft, sceneId: event.target.value })}
                  >
                    {scenes.map((scene) => (
                      <option key={scene.id} value={scene.id}>
                        {scene.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {draft.actionType === "notification" && (
                <div className="auto-field">
                  <label className="auto-field-label" htmlFor="automation-message">
                    通知内容
                  </label>
                  <input
                    id="automation-message"
                    className="countdown-input auto-field-input"
                    value={draft.message}
                    maxLength={160}
                    onChange={(event) => setDraft({ ...draft, message: event.target.value })}
                  />
                </div>
              )}
              {draft.actionType === "open_url" && (
                <div className="auto-field">
                  <label className="auto-field-label" htmlFor="automation-url">
                    HTTP/HTTPS 网址
                  </label>
                  <input
                    id="automation-url"
                    type="url"
                    className="countdown-input auto-field-input"
                    value={draft.url}
                    onChange={(event) => setDraft({ ...draft, url: event.target.value })}
                  />
                </div>
              )}

              <div className="auto-create-actions">
                <button
                  className="settings-action-btn"
                  onClick={() => void saveDraft()}
                  disabled={saving}
                >
                  {saving ? "保存中…" : draft.id ? "保存修改" : "创建并启用"}
                </button>
                <button className="header-btn" onClick={() => setDraft(null)} disabled={saving}>
                  取消
                </button>
              </div>
            </div>
          </section>
        ) : (
          <section className="settings-section">
            <div className="settings-title">新建规则</div>
            <p className="auto-section-desc">只展示已经接通后台执行链路的自动化模板。</p>
            <div className="auto-tpl-grid">
              {RULE_TEMPLATES.map((template) => (
                <button
                  key={template.id}
                  className="auto-tpl-card"
                  onClick={() => startTemplate(template)}
                >
                  <span className="auto-tpl-icon">{template.icon}</span>
                  <span className="auto-tpl-info">
                    <span className="auto-tpl-name">{template.name}</span>
                    <span className="auto-tpl-desc">{template.description}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
