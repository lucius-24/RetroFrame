import { render, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const invoke = vi.fn();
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
  return { invoke, currentWindow };
});

vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke }));
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => mocks.currentWindow,
  availableMonitors: vi.fn().mockResolvedValue([]),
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
});
