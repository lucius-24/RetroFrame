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
  return { invoke, instances, WebviewWindow };
});

vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke }));
vi.mock("@tauri-apps/api/webviewWindow", () => ({ WebviewWindow: mocks.WebviewWindow }));

describe("windowManager", () => {
  beforeEach(() => {
    mocks.invoke.mockClear();
    mocks.instances.length = 0;
    mocks.WebviewWindow.mockClear();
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
      expect.objectContaining({ input: expect.objectContaining({ window_id: "widget-clock" }) }),
    );
  });

  it("focuses an existing window instead of creating a duplicate", async () => {
    const manager = await import("./windowManager");

    const first = await manager.createWidgetWindow("clock", "com.retroframe.clock.digital");
    const second = await manager.createWidgetWindow("clock", "com.retroframe.clock.digital");

    expect(second).toBe(first);
    expect(mocks.WebviewWindow).toHaveBeenCalledTimes(1);
    expect(mocks.instances[0].setFocus).toHaveBeenCalledTimes(1);
  });

  it("uses a compact default and migrates the legacy size for the todo widget", async () => {
    const manager = await import("./windowManager");

    await manager.createWidgetWindow("todo-list", "com.retroframe.productivity.todo");

    expect(mocks.instances[0].options).toMatchObject({
      width: 240,
      height: 160,
      minWidth: 220,
      minHeight: 140,
    });
    expect(
      manager.shouldMigrateLegacyWidgetSize("com.retroframe.productivity.todo", 380, 240),
    ).toBe(true);
    expect(
      manager.shouldMigrateLegacyWidgetSize("com.retroframe.productivity.todo", 560, 360),
    ).toBe(false);
    expect(mocks.invoke).toHaveBeenLastCalledWith(
      "save_window_state",
      expect.objectContaining({ input: expect.objectContaining({ width: 240, height: 160 }) }),
    );
  });

  it("recreates a cached window when focusing it fails", async () => {
    const manager = await import("./windowManager");
    await manager.createWidgetWindow("clock", "com.retroframe.clock.digital");
    mocks.instances[0].setFocus.mockRejectedValueOnce(new Error("closed"));

    await manager.createWidgetWindow("clock", "com.retroframe.clock.digital");

    expect(mocks.WebviewWindow).toHaveBeenCalledTimes(2);
  });
});
