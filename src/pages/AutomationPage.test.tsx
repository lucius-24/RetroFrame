import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AutomationPage } from "./AutomationPage";

const invoke = vi.hoisted(() => vi.fn());

vi.mock("@tauri-apps/api/core", () => ({ invoke }));

describe("AutomationPage", () => {
  beforeEach(() => {
    invoke.mockReset();
    invoke.mockImplementation((command: string) =>
      Promise.resolve(command === "get_setting" ? "[]" : undefined),
    );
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
