import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AutomationPage } from "./AutomationPage";
import { dismissAllNotifications, NotificationToast, setDnd } from "../shared/notifications";

const invoke = vi.hoisted(() => vi.fn());
const listen = vi.hoisted(() => vi.fn().mockResolvedValue(() => undefined));

vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri: () => true }));
vi.mock("@tauri-apps/api/event", () => ({ listen }));

const baseRule = {
  id: "rule-1",
  name: "工作日提醒",
  trigger: { type: "schedule", time: "18:00", weekdays: [1, 2, 3, 4, 5] },
  action: { type: "notification", message: "下班了" },
  enabled: true,
  createdAt: "2026-07-18T08:00:00Z",
  updatedAt: "2026-07-18T08:00:00Z",
  nextRunAt: "2026-07-20T10:00:00Z",
};

interface MockRuleInput {
  id?: string;
  name: string;
  trigger: Record<string, unknown>;
  action: Record<string, unknown>;
  enabled: boolean;
}

interface MockInvokeArgs {
  input?: MockRuleInput;
  id?: string;
  enabled?: boolean;
}

describe("AutomationPage authoritative rule workflow", () => {
  let rules: Array<Record<string, unknown>>;

  beforeEach(() => {
    dismissAllNotifications();
    setDnd(false);
    rules = [];
    invoke.mockReset();
    listen.mockClear();
    invoke.mockImplementation((command: string, args?: MockInvokeArgs) => {
      if (command === "list_automation_rules") return Promise.resolve(structuredClone(rules));
      if (command === "get_automation_runtime_status") {
        return Promise.resolve({
          running: true,
          lastCheckAt: "2026-07-18T10:00:00Z",
          checkIntervalSeconds: 15,
          catchUpHours: 12,
        });
      }
      if (command === "save_automation_rule") {
        const input = args?.input;
        if (!input) return Promise.reject(new Error("missing rule input"));
        const existing = rules.findIndex((rule) => rule.id === input.id);
        const saved = {
          ...(existing >= 0 ? rules[existing] : baseRule),
          ...input,
          id: input.id || "created-rule",
        };
        if (existing >= 0) rules[existing] = saved;
        else rules.push(saved);
        return Promise.resolve(saved);
      }
      if (command === "run_automation_rule") {
        rules = rules.map((rule) =>
          rule.id === args?.id
            ? {
                ...rule,
                lastRunAt: "2026-07-18T10:00:00Z",
                lastStatus: "success",
                lastMessage: "系统通知已发送",
              }
            : rule,
        );
        return Promise.resolve({
          ruleId: args?.id,
          status: "success",
          message: "系统通知已发送",
          executedAt: "2026-07-18T10:00:00Z",
        });
      }
      if (command === "set_automation_rule_enabled") return Promise.resolve(null);
      if (command === "delete_automation_rule") {
        rules = rules.filter((rule) => rule.id !== args?.id);
        return Promise.resolve(null);
      }
      return Promise.resolve(null);
    });
  });

  it("shows next run, last result, and only templates with real execution paths", async () => {
    rules = [
      {
        ...baseRule,
        lastRunAt: "2026-07-18T09:00:00Z",
        lastStatus: "success",
        lastMessage: "系统通知已发送",
      },
    ];
    render(<AutomationPage onBack={vi.fn()} />);

    expect(await screen.findByText("工作日提醒")).toBeInTheDocument();
    expect(screen.getByText("上次成功")).toBeInTheDocument();
    expect(screen.getByText("系统通知已发送")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /每日切换场景/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /定时系统提醒/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /开机显示组件/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /一键切换场景/ })).not.toBeInTheDocument();
  });

  it("creates a typed backend-owned notification rule", async () => {
    render(<AutomationPage onBack={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: /定时系统提醒/ }));
    fireEvent.change(screen.getByLabelText("通知内容"), { target: { value: "准备下班" } });
    fireEvent.click(screen.getByRole("button", { name: "创建并启用" }));

    await waitFor(() => {
      expect(invoke).toHaveBeenCalledWith("save_automation_rule", {
        input: expect.objectContaining({
          name: "定时系统提醒",
          trigger: { type: "schedule", time: "18:00", weekdays: [1, 2, 3, 4, 5] },
          action: { type: "notification", message: "准备下班" },
          enabled: true,
        }),
      });
    });
  });

  it("edits an existing rule and immediately runs it through backend commands", async () => {
    rules = [structuredClone(baseRule)];
    render(
      <>
        <AutomationPage onBack={vi.fn()} />
        <NotificationToast />
      </>,
    );
    expect(await screen.findByText("工作日提醒")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "编辑规则工作日提醒" }));
    fireEvent.change(screen.getByLabelText("通知内容"), { target: { value: "现在下班" } });
    fireEvent.click(screen.getByRole("button", { name: "保存修改" }));
    await waitFor(() => {
      expect(invoke).toHaveBeenCalledWith(
        "save_automation_rule",
        expect.objectContaining({
          input: expect.objectContaining({
            id: "rule-1",
            action: { type: "notification", message: "现在下班" },
          }),
        }),
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "▶ 立即运行" }));
    await waitFor(() =>
      expect(invoke).toHaveBeenCalledWith("run_automation_rule", { id: "rule-1" }),
    );
    expect(await screen.findByText("上次成功")).toBeInTheDocument();
  });

  it("keeps the editor open and reports a backend validation or persistence failure", async () => {
    invoke.mockImplementation((command: string) => {
      if (command === "list_automation_rules") return Promise.resolve([]);
      if (command === "get_automation_runtime_status") {
        return Promise.resolve({ running: true, checkIntervalSeconds: 15, catchUpHours: 12 });
      }
      if (command === "save_automation_rule")
        return Promise.reject(new Error("database unavailable"));
      return Promise.resolve(null);
    });
    render(
      <>
        <AutomationPage onBack={vi.fn()} />
        <NotificationToast />
      </>,
    );
    fireEvent.click(await screen.findByRole("button", { name: /定时系统提醒/ }));
    fireEvent.click(screen.getByRole("button", { name: "创建并启用" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("自动化规则保存失败");
    expect(screen.getByRole("button", { name: "创建并启用" })).toBeInTheDocument();
  });
});
