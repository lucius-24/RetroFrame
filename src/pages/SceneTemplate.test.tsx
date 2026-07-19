import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SceneTemplate } from "./SceneTemplate";

const sceneState = vi.hoisted(() => {
  const original = {
    id: "custom-test",
    name: "默认桌面 副本",
    description: "自定义组合 · 1 个组件",
    theme: "crt-terminal",
    widgets: [{ id: "clock", widgetId: "com.retroframe.clock.digital", x: 0, y: 0, w: 1, h: 1 }],
    isCustom: true,
  };
  let scene = { ...original, widgets: original.widgets.map((widget) => ({ ...widget })) };
  return {
    reset() {
      scene = { ...original, widgets: original.widgets.map((widget) => ({ ...widget })) };
    },
    getScene: () => scene,
    rename: vi.fn(async (_id: string, name: string) => {
      scene = { ...scene, name };
      return scene;
    }),
  };
});

vi.mock("../features/scene/sceneStore", () => ({
  getAllScenes: () => [sceneState.getScene()],
  getCurrentScene: () => sceneState.getScene(),
  setCurrentScene: vi.fn(),
  deleteCustomScene: vi.fn(),
  renameCustomScene: sceneState.rename,
}));

vi.mock("../features/scene/SceneBuilder", () => ({
  SceneBuilder: () => null,
}));

describe("SceneTemplate custom-scene rename", () => {
  beforeEach(() => {
    sceneState.reset();
    sceneState.rename.mockClear();
  });

  it("renames a custom scene inline without opening the layout editor", async () => {
    render(<SceneTemplate onBack={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "重命名默认桌面 副本" }));
    const input = screen.getByRole("textbox", { name: "重命名默认桌面 副本" });
    fireEvent.change(input, { target: { value: "工作场景" } });
    fireEvent.click(screen.getByRole("button", { name: "确认重命名" }));

    await waitFor(() => expect(sceneState.rename).toHaveBeenCalledWith("custom-test", "工作场景"));
    expect(screen.getByText("工作场景")).toBeInTheDocument();
  });
});
