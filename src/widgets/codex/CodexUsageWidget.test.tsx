import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CodexUsageWidget } from "./CodexUsageWidget";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri: () => true }));

describe("CodexUsageWidget", () => {
  beforeEach(() => {
    invoke.mockReset();
    invoke.mockResolvedValue({
      available: true,
      planType: "plus",
      windows: [
        { label: "5 小时", usedPercent: 42, windowDurationMins: 300, resetsAt: null },
        { label: "周", usedPercent: 18, windowDurationMins: 10080, resetsAt: null },
      ],
      resetCards: 2,
      updatedAt: "2026-07-17T12:00:00Z",
    });
  });

  it("shows every returned limit dynamically and exposes read-only refresh", async () => {
    render(<CodexUsageWidget />);

    expect(await screen.findByText("5 小时额度")).toBeInTheDocument();
    expect(screen.getByText("周额度")).toBeInTheDocument();
    expect(screen.getByText("PLUS")).toBeInTheDocument();
    expect(screen.getByText("重置卡").parentElement).toHaveTextContent("2");

    fireEvent.click(screen.getByRole("button", { name: "刷新 Codex 用量" }));
    await waitFor(() => expect(invoke).toHaveBeenCalledTimes(2));
  });
});
