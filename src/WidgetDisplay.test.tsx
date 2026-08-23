import { render, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const invoke = vi.fn();
  const availableMonitors = vi.fn();
  const currentWindow = {
    label: "widget-weather",
    outerPosition: vi.fn().mockResolvedValue({ x: 260, y: 180 }),
    outerSize: vi.fn().mockResolvedValue({ width: 380, height: 240 }),
    scaleFactor: vi.fn().mockResolvedValue(1),
    setIgnoreCursorEvents: vi.fn().mockResolvedValue(undefined),
    setAlwaysOnTop: vi.fn().mockResolvedValue(undefined),
    isDecorated: vi.fn().mockResolvedValue(false),
    setDecorations: vi.fn().mockResolvedValue(undefined),
    setShadow: vi.fn().mockResolvedValue(undefined),
    onFocusChanged: vi.fn().mockResolvedValue(() => {}),
    onMoved: vi.fn().mockResolvedValue(() => {}),
    onResized: vi.fn().mockResolvedValue(() => {}),
    close: vi.fn().mockResolvedValue(undefined),
  };
  return { invoke, availableMonitors, currentWindow };
});

vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke }));
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => mocks.currentWindow,
  availableMonitors: mocks.availableMonitors,
  currentMonitor: vi.fn().mockResolvedValue(null),
}));
vi.mock("./shared/api/tauri", () => ({
  getWidgetDefinition: vi.fn().mockResolvedValue(null),
}));
vi.mock("./widgets", () => ({ WidgetRenderer: () => <div data-testid="widget" /> }));
vi.mock("./shared/FitScaler", () => ({
  FitScaler: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

describe("WidgetDisplay startup persistence", () => {
  beforeEach(() => {
    history.replaceState({}, "", "/?widget=com.retroframe.weather&id=weather");
    mocks.invoke.mockReset();
    mocks.availableMonitors.mockResolvedValue([
      {
        name: "\\\\.\\DISPLAY1",
        scaleFactor: 2,
        workArea: {
          position: { x: 0, y: 0 },
          size: { width: 2880, height: 1704 },
        },
      },
    ]);
    mocks.invoke.mockImplementation((command: string) => {
      if (command === "get_window_state") {
        return Promise.resolve({
          config: JSON.stringify({
            widget_type: "com.retroframe.weather",
            widget_id: "weather",
            restore_on_start: false,
            locked: true,
            ignoreCursor: false,
            alwaysOnTop: true,
            appearance: "liquid",
          }),
        });
      }
      return Promise.resolve(undefined);
    });
  });

  it("marks a loaded widget as restorable even when the previous record was closed", async () => {
    const { WidgetDisplay } = await import("./WidgetDisplay");
    render(<WidgetDisplay />);

    await waitFor(() => {
      expect(mocks.invoke).toHaveBeenCalledWith(
        "save_window_state",
        expect.objectContaining({
          input: expect.objectContaining({
            window_id: "widget-weather",
            visible: true,
            locked: true,
            config: expect.stringContaining('"restore_on_start":true'),
          }),
        }),
      );
    });
  });

  it("does not rewrite an existing display profile during passive startup recovery", async () => {
    const externalProfile = {
      monitorName: "\\\\.\\DISPLAY1",
      monitorScaleFactor: 2,
      workArea: { x: 0, y: 0, width: 3840, height: 2064 },
      logicalBounds: { x: 1176, y: 24 },
    };
    mocks.invoke.mockImplementation((command: string) => {
      if (command === "get_window_state") {
        return Promise.resolve({
          config: JSON.stringify({
            widget_type: "com.retroframe.weather",
            widget_id: "weather",
            displayProfiles: [externalProfile],
          }),
        });
      }
      return Promise.resolve(undefined);
    });

    const { WidgetDisplay } = await import("./WidgetDisplay");
    render(<WidgetDisplay />);

    await waitFor(() => {
      const save = mocks.invoke.mock.calls.find(([command]) => command === "save_window_state");
      expect(save).toBeDefined();
      const config = JSON.parse(save?.[1].input.config as string);
      expect(config.displayPlacement).toBeNull();
      expect(config.displayProfiles).toEqual([externalProfile]);
    });
  });
});
