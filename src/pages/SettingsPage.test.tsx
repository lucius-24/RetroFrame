import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dismissAllNotifications, NotificationToast, setDnd } from "../shared/notifications";
import { SettingsPage } from "./SettingsPage";

const invoke = vi.hoisted(() => vi.fn());

vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri: () => true }));

describe("SettingsPage", () => {
  beforeEach(() => {
    dismissAllNotifications();
    setDnd(false);
    invoke.mockReset();
    invoke.mockImplementation((command: string) => {
      if (command === "list_settings") return Promise.resolve([]);
      if (command === "is_auto_start_enabled") return Promise.resolve(false);
      if (command === "get_app_version") return Promise.resolve("0.1.0");
      if (command === "get_update_configuration") {
        return Promise.resolve({ configured: false, message: "当前版本使用手动安装包更新" });
      }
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

  it("restores every persisted control without reapplying global appearance", async () => {
    invoke.mockImplementation((command: string) => {
      if (command === "list_settings") {
        return Promise.resolve([
          ["start_minimized", "true"],
          ["close_to_tray", "false"],
          ["hour_format", '"12h"'],
          ["animation_level", '"reduced"'],
          ["transparency", "false"],
          ["low_power", "true"],
        ]);
      }
      if (command === "is_auto_start_enabled") return Promise.resolve(false);
      if (command === "get_app_version") return Promise.resolve("0.1.0");
      if (command === "get_update_configuration") {
        return Promise.resolve({ configured: false, message: "当前版本使用手动安装包更新" });
      }
      return Promise.resolve(undefined);
    });

    document.documentElement.dataset.transparency = "enabled";
    document.documentElement.dataset.lowPower = "disabled";

    render(
      <SettingsPage
        onBack={vi.fn()}
        onOpenDataSources={vi.fn()}
        themeIdx={0}
        onThemeChange={vi.fn()}
      />,
    );

    await waitFor(() => {
      const switches = screen.getAllByRole("switch");
      expect(switches[1]).toHaveAttribute("aria-checked", "true");
      expect(switches[2]).toHaveAttribute("aria-checked", "false");
      expect(switches[3]).toHaveAttribute("aria-checked", "false");
      expect(switches[4]).toHaveAttribute("aria-checked", "true");
    });

    const selects = screen.getAllByRole("combobox");
    expect(selects[1]).toHaveValue("12h");
    expect(selects[2]).toHaveValue("reduced");
    expect(document.documentElement.dataset.transparency).toBe("enabled");
    expect(document.documentElement.dataset.lowPower).toBe("disabled");
    expect(screen.getByRole("button", { name: "检查" })).toBeDisabled();
    expect(screen.getByText("当前版本使用手动安装包更新")).toBeInTheDocument();
  });

  it("does not replace the active theme while opening settings", async () => {
    invoke.mockImplementation((command: string) => {
      if (command === "list_settings") return Promise.resolve([["theme", '"retro-amber"']]);
      if (command === "is_auto_start_enabled") return Promise.resolve(false);
      if (command === "get_app_version") return Promise.resolve("0.1.0");
      if (command === "get_update_configuration") {
        return Promise.resolve({ configured: false, message: "当前版本使用手动安装包更新" });
      }
      return Promise.resolve(undefined);
    });
    const onThemeChange = vi.fn();

    render(
      <SettingsPage
        onBack={vi.fn()}
        onOpenDataSources={vi.fn()}
        themeIdx={0}
        onThemeChange={onThemeChange}
      />,
    );

    await waitFor(() => expect(invoke).toHaveBeenCalledWith("list_settings"));
    expect(onThemeChange).not.toHaveBeenCalled();
  });
});
