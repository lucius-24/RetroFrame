import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dismissAllNotifications, NotificationToast, setDnd } from "../shared/notifications";
import { SettingsPage } from "./SettingsPage";

const invoke = vi.hoisted(() => vi.fn());

vi.mock("@tauri-apps/api/core", () => ({ invoke }));

describe("SettingsPage", () => {
  beforeEach(() => {
    dismissAllNotifications();
    setDnd(false);
    invoke.mockReset();
    invoke.mockImplementation((command: string) => {
      if (command === "list_settings") return Promise.resolve([]);
      if (command === "is_auto_start_enabled") return Promise.resolve(false);
      if (command === "get_app_version") return Promise.resolve("0.1.0");
      if (command === "set_setting") return Promise.reject(new Error("database unavailable"));
      return Promise.resolve(undefined);
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => vi.restoreAllMocks());

  it("rolls back an optimistic setting when persistence fails", async () => {
    render(
      <>
        <SettingsPage
          onBack={vi.fn()}
          onOpenDataSources={vi.fn()}
          themeIdx={0}
          onThemeChange={vi.fn()}
        />
        <NotificationToast />
      </>,
    );

    const toggle = screen.getByRole("switch", { name: "启动后最小化" });
    expect(toggle).toHaveAttribute("aria-checked", "false");
    fireEvent.click(toggle);

    await waitFor(() => expect(toggle).toHaveAttribute("aria-checked", "false"));
    expect(screen.getByRole("alert")).toHaveTextContent("保存设置失败");
    expect(screen.getByRole("alert")).toHaveTextContent("database unavailable");
  });
});
