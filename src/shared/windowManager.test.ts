import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const invoke = vi.fn().mockResolvedValue(undefined);
  const instances: Array<{
    label: string;
    options: Record<string, unknown>;
    setFocus: ReturnType<typeof vi.fn>;
    close: ReturnType<typeof vi.fn>;
  }> = [];
  const WebviewWindow = vi.fn(function (
    this: object,
    label: string,
    options: Record<string, unknown>,
  ) {
    const instance = {
      label,
      options,
      setFocus: vi.fn().mockResolvedValue(undefined),
      close: vi.fn().mockResolvedValue(undefined),
    };
    instances.push(instance);
    return instance;
  });
  const getByLabel = vi.fn().mockResolvedValue(null);
  Object.assign(WebviewWindow, { getByLabel });
  return { invoke, instances, WebviewWindow, getByLabel };
});

vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke }));
vi.mock("@tauri-apps/api/webviewWindow", () => ({ WebviewWindow: mocks.WebviewWindow }));

describe("windowManager", () => {
  beforeEach(() => {
    mocks.invoke.mockClear();
    mocks.instances.length = 0;
    mocks.WebviewWindow.mockClear();
    mocks.getByLabel.mockClear();
    mocks.getByLabel.mockResolvedValue(null);
    vi.resetModules();
  });

  it("cascades new widget windows and persists their state", async () => {
    const manager = await import("./windowManager");

    await manager.createWidgetWindow("clock", "com.retroframe.clock.digital");
    await manager.createWidgetWindow("weather", "com.retroframe.weather");

    expect(mocks.instances[0].options).toMatchObject({
      x: 80,
      y: 80,
      width: 380,
      height: 240,
      shadow: false,
    });
    expect(mocks.instances[1].options).toMatchObject({ x: 140, y: 140, width: 380, height: 240 });
    expect(mocks.invoke).toHaveBeenCalledWith(
      "save_window_state",
      expect.objectContaining({
        input: expect.objectContaining({
          window_id: "widget-clock",
          config: JSON.stringify({
            mode: "widget",
            widget_type: "com.retroframe.clock.digital",
            widget_id: "clock",
            restore_on_start: true,
          }),
        }),
      }),
    );
  });

  it("focuses an existing window instead of creating a duplicate", async () => {
    const manager = await import("./windowManager");

    const first = await manager.openWidgetWindow("clock", "com.retroframe.clock.digital");
    const second = await manager.openWidgetWindow("clock", "com.retroframe.clock.digital");

    expect(first.alreadyOpen).toBe(false);
    expect(second.alreadyOpen).toBe(true);
    expect(second.window).toBe(first.window);
    expect(mocks.WebviewWindow).toHaveBeenCalledTimes(1);
    expect(mocks.instances[0].setFocus).toHaveBeenCalledTimes(1);
  });

  it("focuses a window restored by the backend", async () => {
    const restored = {
      setFocus: vi.fn().mockResolvedValue(undefined),
      close: vi.fn().mockResolvedValue(undefined),
    };
    mocks.getByLabel.mockResolvedValueOnce(restored);
    const manager = await import("./windowManager");

    const result = await manager.openWidgetWindow("weather", "com.retroframe.weather");

    expect(result).toEqual({ window: restored, alreadyOpen: true });
    expect(restored.setFocus).toHaveBeenCalledTimes(1);
    expect(mocks.WebviewWindow).not.toHaveBeenCalled();
    expect(mocks.invoke).toHaveBeenCalledWith("ensure_widget_window_visible", {
      windowLabel: "widget-weather",
    });
  });

  it("recreates a cached window when focusing it fails", async () => {
    const manager = await import("./windowManager");
    await manager.createWidgetWindow("clock", "com.retroframe.clock.digital");
    mocks.instances[0].setFocus.mockRejectedValueOnce(new Error("closed"));

    await manager.createWidgetWindow("clock", "com.retroframe.clock.digital");

    expect(mocks.WebviewWindow).toHaveBeenCalledTimes(2);
  });
});
