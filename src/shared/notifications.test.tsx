import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  dismissAllNotifications,
  NotificationToast,
  notify,
  setDnd,
  useNotifications,
} from "./notifications";

function NotificationCount() {
  return <output aria-label="notification count">{useNotifications().length}</output>;
}

beforeEach(() => {
  vi.useFakeTimers();
  act(() => {
    dismissAllNotifications();
    setDnd(false);
  });
});

afterEach(() => {
  act(() => {
    dismissAllNotifications();
    setDnd(false);
  });
  vi.useRealTimers();
});

describe("notifications", () => {
  it("merges duplicate notifications and resets their auto-close timer", () => {
    render(<NotificationToast />);

    act(() => notify("success", "已保存", "设置已更新"));
    act(() => vi.advanceTimersByTime(3000));
    act(() => notify("success", "已保存", "设置已更新"));

    expect(screen.getByText("×2")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(4999));
    expect(screen.getByText("已保存")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByText("已保存")).not.toBeInTheDocument();
  });

  it("keeps errors in DND mode and exposes accessible dismissal controls", () => {
    render(<NotificationToast />);
    act(() => {
      notify("info", "同步完成", "普通提示");
      notify("error", "同步失败", "网络不可用");
      setDnd(true);
    });

    expect(screen.queryByText("同步完成")).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("同步失败");
    expect(screen.getByRole("button", { name: /免打扰/ })).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByRole("button", { name: "关闭同步失败通知" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps the DND control visible when ordinary notifications are cleared", () => {
    render(<NotificationToast />);
    act(() => notify("info", "同步完成", "普通提示"));

    fireEvent.click(screen.getByTitle("开启免打扰模式（仅错误弹窗）"));

    expect(screen.queryByText("同步完成")).not.toBeInTheDocument();
    const dndButton = screen.getByTitle("免打扰已开启（错误仍弹出），点击关闭");
    expect(dndButton).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(dndButton);
    expect(screen.queryByRole("button", { name: /免打扰|通知/ })).not.toBeInTheDocument();

    act(() => notify("success", "恢复成功", "普通通知可以再次显示"));
    expect(screen.getByText("恢复成功")).toBeInTheDocument();
  });

  it("caps the queue and releases timers for evicted notifications", () => {
    render(<NotificationCount />);

    act(() => {
      for (let index = 0; index < 21; index += 1) {
        notify("info", `消息 ${index}`, "内容");
      }
    });

    expect(screen.getByLabelText("notification count")).toHaveTextContent("20");
    expect(vi.getTimerCount()).toBe(20);
  });
});
