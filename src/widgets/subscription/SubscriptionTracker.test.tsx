import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SubscriptionTracker } from "./SubscriptionTracker";

const invoke = vi.hoisted(() => vi.fn());

vi.mock("@tauri-apps/api/core", () => ({ invoke }));

const storedSubscription = {
  id: "subscription-1",
  name: "京东PLUS",
  amount: 99,
  currency: "CNY",
  renewDate: "2099-12-31",
  category: "娱乐",
};

describe("SubscriptionTracker management", () => {
  beforeEach(() => {
    invoke.mockReset();
    invoke.mockImplementation((command: string) => {
      if (command === "get_setting") return Promise.resolve(JSON.stringify([storedSubscription]));
      return Promise.resolve(undefined);
    });
  });

  it("requires an explicit confirmation before deleting a subscription", async () => {
    render(<SubscriptionTracker className="widget-render widget-render--standalone" />);

    await screen.findByText("京东PLUS");
    fireEvent.click(screen.getByRole("button", { name: "管理" }));
    fireEvent.click(screen.getByRole("button", { name: "删除" }));

    expect(screen.getByText("京东PLUS")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "确认删除" }));

    await waitFor(() => {
      expect(invoke).toHaveBeenCalledWith("set_setting", {
        key: "subscriptions",
        value: "[]",
      });
    });
    expect(screen.queryByText("京东PLUS")).not.toBeInTheDocument();
  });

  it("edits all subscription fields and only saves on command", async () => {
    render(<SubscriptionTracker className="widget-render widget-render--standalone" />);

    await screen.findByText("京东PLUS");
    fireEvent.click(screen.getByRole("button", { name: "管理" }));
    fireEvent.click(screen.getByRole("button", { name: "编辑" }));

    const name = screen.getByLabelText("订阅名称");
    fireEvent.change(name, { target: { value: "云盘会员" } });
    fireEvent.blur(name);
    fireEvent.change(screen.getByLabelText("订阅金额"), { target: { value: "128" } });
    fireEvent.change(screen.getByLabelText("续费日期"), { target: { value: "2099-11-30" } });
    fireEvent.click(screen.getByRole("button", { name: "订阅分类" }));
    fireEvent.click(screen.getByRole("option", { name: "存储" }));

    expect(screen.getByRole("button", { name: "保存" })).toBeInTheDocument();
    expect(invoke).not.toHaveBeenCalledWith("set_setting", expect.anything());
    fireEvent.click(screen.getByRole("button", { name: "保存" }));

    await waitFor(() => {
      const savedCall = invoke.mock.calls.find(([command]) => command === "set_setting");
      expect(JSON.parse(savedCall?.[1].value)).toEqual([
        expect.objectContaining({
          name: "云盘会员",
          amount: 128,
          renewDate: "2099-11-30",
          category: "存储",
        }),
      ]);
    });
    expect(screen.getByText("云盘会员")).toBeInTheDocument();
  });
});
