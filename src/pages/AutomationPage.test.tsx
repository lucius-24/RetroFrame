import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AutomationPage } from "./AutomationPage";
import { dismissAllNotifications, NotificationToast, setDnd } from "../shared/notifications";

const invoke = vi.hoisted(() => vi.fn());

vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri: () => true }));

describe("AutomationPage", () => {
  beforeEach(() => {
    dismissAllNotifications();
    setDnd(false);
    invoke.mockReset();
    invoke.mockImplementation((command: string) =>
      Promise.resolve(command === "get_setting" ? "[]" : undefined),
    );
  });

  it("keeps the previous rules when persistence fails", async () => {
    invoke.mockImplementation((command: string) => {
      if (command === "get_setting") return Promise.resolve("[]");
      if (command === "set_setting") return Promise.reject(new Error("database unavailable"));
      return Promise.resolve(undefined);
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    render(
      <>
        <AutomationPage onBack={vi.fn()} />
        <NotificationToast />
      </>,
    );
    fireEvent.click(screen.getByRole("button", { name: /自定义规则/ }));
    fireEvent.change(screen.getByLabelText("执行动作"), { target: { value: "open_url" } });
    fireEvent.change(screen.getByLabelText("网址"), {
      target: { value: "https://example.com/news" },
    });
    fireEvent.click(screen.getByRole("button", { name: "创建规则" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("自动化规则保存失败");
    expect(screen.queryByText("https://example.com/news")).not.toBeInTheDocument();
    vi.restoreAllMocks();
  });

  it("creates a custom URL rule with the selected action configuration", async () => {
    render(<AutomationPage onBack={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /自定义规则/ }));
    fireEvent.change(screen.getByLabelText("执行动作"), { target: { value: "open_url" } });
    fireEvent.change(screen.getByLabelText("网址"), {
      target: { value: "https://example.com/news" },
    });
    fireEvent.click(screen.getByRole("button", { name: "创建规则" }));

    await waitFor(() => {
      expect(invoke).toHaveBeenCalledWith(
        "set_setting",
        expect.objectContaining({ key: "automation_rules" }),
      );
    });
    const saveCall = invoke.mock.calls.find(([command]) => command === "set_setting");
    const savedRules = JSON.parse(saveCall?.[1].value as string);
    expect(JSON.parse(savedRules[0].actionConfig)).toEqual({ url: "https://example.com/news" });
  });
});
