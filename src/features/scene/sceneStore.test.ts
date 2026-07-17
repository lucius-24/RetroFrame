import { beforeEach, describe, expect, it, vi } from "vitest";

const invoke = vi.fn().mockResolvedValue(null);

vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri: () => true }));

describe("sceneStore", () => {
  beforeEach(() => {
    invoke.mockClear();
    invoke.mockResolvedValue(null);
    vi.resetModules();
  });

  it("creates, updates, and deletes a custom scene", async () => {
    const store = await import("./sceneStore");
    const scene = await store.createCustomScene("Focus", "minimal-glass");

    await store.addWidgetToScene(scene.id, "com.retroframe.clock.digital");
    expect(store.getAllScenes().find((item) => item.id === scene.id)?.widgets).toHaveLength(1);

    await store.removeWidgetFromScene(scene.id, scene.widgets[0].id);
    expect(store.getAllScenes().find((item) => item.id === scene.id)?.widgets).toHaveLength(0);

    await store.deleteCustomScene(scene.id);
    expect(store.getAllScenes().some((item) => item.id === scene.id)).toBe(false);
    expect(invoke).toHaveBeenCalledWith(
      "set_setting",
      expect.objectContaining({ key: "custom_scenes" }),
    );
  });

  it("returns fresh scene snapshots so consecutive UI updates are observable", async () => {
    const store = await import("./sceneStore");
    const scene = await store.createCustomScene("Reactive", "crt-terminal");
    const before = store.getAllScenes();

    await store.addWidgetToScene(scene.id, "clock", "medium");
    const after = store.getAllScenes();

    expect(after).not.toBe(before);
    expect(after.find((item) => item.id === scene.id)?.widgets).toHaveLength(1);
    expect(before.find((item) => item.id === scene.id)?.widgets).toHaveLength(0);
  });

  it("saves a complete custom scene draft atomically", async () => {
    const store = await import("./sceneStore");
    const saved = await store.saveCustomScene({
      name: "Dashboard",
      theme: "crt-terminal",
      widgets: [{ id: "draft", widgetId: "clock", x: 0, y: 0, w: 2, h: 1 }],
    });

    expect(saved).toMatchObject({ name: "Dashboard", isCustom: true });
    expect(store.getAllScenes().find((scene) => scene.id === saved.id)?.widgets).toHaveLength(1);
    expect(invoke).toHaveBeenLastCalledWith(
      "set_setting",
      expect.objectContaining({ key: "custom_scenes" }),
    );
  });

  it("packs mixed widget sizes into the 4 by 3 scene grid", async () => {
    const store = await import("./sceneStore");
    const scene = await store.createCustomScene("Mixed", "crt-terminal");

    expect(await store.addWidgetToScene(scene.id, "large", "large")).toBe(true);
    expect(await store.addWidgetToScene(scene.id, "medium", "medium")).toBe(true);
    expect(await store.addWidgetToScene(scene.id, "wide", "wide")).toBe(true);
    expect(await store.addWidgetToScene(scene.id, "small-1", "small")).toBe(true);
    expect(await store.addWidgetToScene(scene.id, "small-2", "small")).toBe(true);
    expect(await store.addWidgetToScene(scene.id, "overflow", "small")).toBe(false);

    expect(scene.widgets.map(({ x, y, w, h }) => ({ x, y, w, h }))).toEqual([
      { x: 0, y: 0, w: 2, h: 2 },
      { x: 2, y: 0, w: 2, h: 1 },
      { x: 0, y: 2, w: 4, h: 1 },
      { x: 2, y: 1, w: 1, h: 1 },
      { x: 3, y: 1, w: 1, h: 1 },
    ]);
    expect(store.canPlaceWidgetInScene(scene, "small")).toBe(false);
  });

  it("resizes and relocates an existing scene widget when space permits", async () => {
    const store = await import("./sceneStore");
    const scene = await store.createCustomScene("Resize", "crt-terminal");
    await store.addWidgetToScene(scene.id, "clock", "small");
    await store.addWidgetToScene(scene.id, "weather", "large");

    const clock = scene.widgets.find((widget) => widget.widgetId === "clock")!;
    expect(await store.resizeWidgetInScene(scene.id, clock.id, "wide")).toBe(true);
    expect(clock).toMatchObject({ x: 0, y: 2, w: 4, h: 1 });
  });

  it("falls back to the default scene when persisted state is invalid", async () => {
    invoke.mockImplementation((_command: string, args?: { key?: string }) => {
      if (args?.key === "custom_scenes") return Promise.resolve("not-json");
      if (args?.key === "current_scene") return Promise.resolve(JSON.stringify("missing"));
      return Promise.resolve(null);
    });
    const store = await import("./sceneStore");

    await store.initScene();

    expect(store.getCurrentScene().id).toBe("default");
  });

  it("removes retired widgets from saved custom scenes", async () => {
    const customScene = {
      id: "custom-cleanup",
      name: "Cleanup",
      description: "",
      theme: "crt-terminal",
      isCustom: true,
      widgets: [
        { id: "keep", widgetId: "com.retroframe.clock.digital", x: 0, y: 0, w: 1, h: 1 },
        {
          id: "remove",
          widgetId: "com.retroframe.productivity.calculator",
          x: 1,
          y: 0,
          w: 1,
          h: 1,
        },
      ],
    };
    invoke.mockImplementation((_command: string, args?: { key?: string }) => {
      if (args?.key === "custom_scenes") return Promise.resolve(JSON.stringify([customScene]));
      return Promise.resolve(null);
    });
    const store = await import("./sceneStore");

    await store.initScene();

    expect(store.getAllScenes().find((scene) => scene.id === customScene.id)?.widgets).toEqual([
      customScene.widgets[0],
    ]);
    expect(invoke).toHaveBeenCalledWith(
      "set_setting",
      expect.objectContaining({ key: "custom_scenes" }),
    );
  });

  it("notifies subscribers once and supports unsubscribe", async () => {
    const store = await import("./sceneStore");
    const listener = vi.fn();
    const unsubscribe = store.onSceneChange(listener);

    store.setCurrentScene("stock-ticker");
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    store.setCurrentScene("default");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("persists built-in scene edits as overrides without mutating defaults", async () => {
    const store = await import("./sceneStore");
    const originalCount = store.BUILTIN_SCENES[0].widgets.length;
    const replacement = [
      {
        id: "edited",
        widgetId: "com.retroframe.clock.digital",
        x: 0,
        y: 0,
        w: 2,
        h: 1,
      },
    ];

    await store.replaceSceneWidgets("default", replacement);

    expect(store.getCurrentScene().widgets).toEqual(replacement);
    expect(store.BUILTIN_SCENES[0].widgets).toHaveLength(originalCount);
    expect(invoke).toHaveBeenCalledWith(
      "set_setting",
      expect.objectContaining({ key: "scene_overrides" }),
    );
  });
});
