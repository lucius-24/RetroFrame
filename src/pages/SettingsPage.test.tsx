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

  afterEach(() => {
    delete document.documentElement.dataset.marketColorMode;
    vi.restoreAllMocks();
  });

  it("rolls back an optimistic setting when persistence fails", async () => {
    render(
      <>
        <SettingsPage
          onBack={vi.fn()}
          onOpenDataSources={vi.fn()}
          onOpenDiagnostics={vi.fn()}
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

  it("does not let an older failed save roll back a newer value", async () => {
    let rejectFirst!: (reason: Error) => void;
    let resolveSecond!: () => void;
    const firstSave = new Promise<void>((_resolve, reject) => {
      rejectFirst = reject;
    });
    const secondSave = new Promise<void>((resolve) => {
      resolveSecond = resolve;
    });
    let saveCount = 0;
    invoke.mockImplementation((command: string) => {
      if (command === "list_settings") return Promise.resolve([]);
      if (command === "is_auto_start_enabled") return Promise.resolve(false);
      if (command === "get_app_version") return Promise.resolve("0.1.0");
      if (command === "get_update_configuration") {
        return Promise.resolve({ configured: false, message: "当前版本使用手动安装包更新" });
      }
      if (command === "set_setting") {
        saveCount += 1;
        return saveCount === 1 ? firstSave : secondSave;
      }
      return Promise.resolve(undefined);
    });

    render(
      <SettingsPage
        onBack={vi.fn()}
        onOpenDataSources={vi.fn()}
        onOpenDiagnostics={vi.fn()}
        themeIdx={0}
        onThemeChange={vi.fn()}
      />,
    );

    await screen.findByText("当前版本使用手动安装包更新");
    const select = screen.getByRole("combobox", { name: "动画等级" });
    fireEvent.change(select, { target: { value: "reduced" } });
    fireEvent.change(select, { target: { value: "none" } });
    expect(select).toHaveValue("none");

    rejectFirst(new Error("older write failed"));
    await waitFor(() => expect(saveCount).toBe(2));
    expect(select).toHaveValue("none");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    resolveSecond();
    await waitFor(() => expect(select).toHaveValue("none"));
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
          ["market_color_mode", '"international"'],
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
        onOpenDiagnostics={vi.fn()}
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
    expect(selects[3]).toHaveValue("international");
    expect(document.documentElement.dataset.transparency).toBe("enabled");
    expect(document.documentElement.dataset.lowPower).toBe("disabled");
    expect(screen.getByRole("button", { name: "检查" })).toBeDisabled();
    expect(screen.getByText("当前版本使用手动安装包更新")).toBeInTheDocument();
  });

  it("applies and persists the selected market color convention", async () => {
    invoke.mockImplementation((command: string) => {
      if (command === "list_settings") return Promise.resolve([]);
      if (command === "is_auto_start_enabled") return Promise.resolve(false);
      if (command === "get_app_version") return Promise.resolve("0.1.0");
      if (command === "get_update_configuration") {
        return Promise.resolve({ configured: false, message: "当前版本使用手动安装包更新" });
      }
      if (command === "set_setting") return Promise.resolve(undefined);
      return Promise.resolve(undefined);
    });

    render(
      <SettingsPage
        onBack={vi.fn()}
        onOpenDataSources={vi.fn()}
        onOpenDiagnostics={vi.fn()}
        themeIdx={0}
        onThemeChange={vi.fn()}
      />,
    );

    const select = await screen.findByRole("combobox", { name: "行情涨跌颜色" });
    fireEvent.change(select, { target: { value: "international" } });

    await waitFor(() =>
      expect(invoke).toHaveBeenCalledWith("set_setting", {
        key: "market_color_mode",
        value: '"international"',
      }),
    );
    expect(document.documentElement.dataset.marketColorMode).toBe("international");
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
        onOpenDiagnostics={vi.fn()}
        themeIdx={0}
        onThemeChange={onThemeChange}
      />,
    );

    await waitFor(() => expect(invoke).toHaveBeenCalledWith("list_settings"));
    expect(onThemeChange).not.toHaveBeenCalled();
  });

  it("shows product identity and jumps to about when opened from the version shortcut", async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;

    render(
      <SettingsPage
        onBack={vi.fn()}
        onOpenDataSources={vi.fn()}
        onOpenDiagnostics={vi.fn()}
        themeIdx={0}
        onThemeChange={vi.fn()}
        initialSection="about"
      />,
    );

    expect(screen.getByText("桌面信息场景系统")).toBeInTheDocument();
    expect(screen.getByText("lucius-24")).toBeInTheDocument();
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "start" });
  });
});
