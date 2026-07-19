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
    const scene = await store.saveCustomScene({
      name: "Focus",
      theme: "minimal-glass",
      widgets: [{ id: "clock", widgetId: "clock", x: 0, y: 0, w: 1, h: 1 }],
    });

    const renamed = await store.renameCustomScene(scene.id, "  Deep Focus  ");
    expect(renamed.name).toBe("Deep Focus");
    expect(store.getAllScenes().find((item) => item.id === scene.id)?.name).toBe("Deep Focus");

    await store.deleteCustomScene(scene.id);
    expect(store.getAllScenes().some((item) => item.id === scene.id)).toBe(false);
    expect(invoke).toHaveBeenCalledWith(
      "set_setting",
      expect.objectContaining({ key: "custom_scenes" }),
    );
  });

  it("returns fresh scene snapshots so consecutive UI updates are observable", async () => {
    const store = await import("./sceneStore");
    const scene = await store.saveCustomScene({
      name: "Reactive",
      theme: "crt-terminal",
      widgets: [],
    });
    const before = store.getAllScenes();

    await store.saveCustomScene({
      id: scene.id,
      name: scene.name,
      theme: scene.theme,
      widgets: [{ id: "clock", widgetId: "clock", x: 0, y: 0, w: 2, h: 1 }],
    });
    const after = store.getAllScenes();

    expect(after).not.toBe(before);
    expect(after.find((item) => item.id === scene.id)?.widgets).toHaveLength(1);
    expect(before.find((item) => item.id === scene.id)?.widgets).toHaveLength(0);
  });

  it("rolls back a scene rename when persistence fails", async () => {
    const store = await import("./sceneStore");
    const scene = await store.saveCustomScene({
      name: "Original",
      theme: "crt-terminal",
      widgets: [],
    });
    invoke.mockRejectedValueOnce(new Error("disk unavailable"));

    await expect(store.renameCustomScene(scene.id, "Unsaved")).rejects.toThrow("disk unavailable");
    expect(store.getAllScenes().find((item) => item.id === scene.id)?.name).toBe("Original");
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

  it("keeps a scene selected while initialization is still reading older persisted state", async () => {
    const customScene = {
      id: "custom-weather",
      name: "天气站",
      description: "",
      theme: "crt-terminal",
      isCustom: true,
      widgets: [{ id: "weather", widgetId: "com.retroframe.weather", x: 0, y: 0, w: 2, h: 2 }],
    };
    let resolvePersistedScene!: (value: string) => void;
    const persistedScene = new Promise<string>((resolve) => {
      resolvePersistedScene = resolve;
    });
    invoke.mockImplementation((_command: string, args?: { key?: string }) => {
      if (args?.key === "custom_scenes") return Promise.resolve(JSON.stringify([customScene]));
      if (args?.key === "scene_overrides") return Promise.resolve(null);
      if (args?.key === "current_scene" && _command === "get_setting") return persistedScene;
      return Promise.resolve(null);
    });
    const store = await import("./sceneStore");

    const firstInitialization = store.initScene();
    const secondInitialization = store.initScene();
    expect(secondInitialization).toBe(firstInitialization);
    await vi.waitFor(() => {
      expect(invoke).toHaveBeenCalledWith("get_setting", { key: "current_scene" });
    });

    await store.setCurrentScene(customScene.id);
    resolvePersistedScene(JSON.stringify("default"));
    await firstInitialization;

    expect(store.getCurrentScene().id).toBe(customScene.id);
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

    await store.setCurrentScene("stock-ticker");
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    await store.setCurrentScene("default");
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

  it("persists a selected theme with the scene and restores it after reload", async () => {
    const store = await import("./sceneStore");
    await store.updateSceneTheme("default", "minimal-glass");

    expect(store.getCurrentScene().theme).toBe("minimal-glass");
    const write = invoke.mock.calls.find(
      ([command, args]) => command === "set_setting" && args?.key === "scene_overrides",
    );
    expect(write).toBeDefined();
    const persistedOverrides = write?.[1].value as string;
    expect(JSON.parse(persistedOverrides)).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: "default", theme: "minimal-glass" })]),
    );

    vi.resetModules();
    invoke.mockImplementation((_command: string, args?: { key?: string }) => {
      if (args?.key === "scene_overrides") return Promise.resolve(persistedOverrides);
      if (args?.key === "current_scene") return Promise.resolve(JSON.stringify("default"));
      return Promise.resolve(null);
    });
    const reloadedStore = await import("./sceneStore");
    await reloadedStore.initScene();

    expect(reloadedStore.getCurrentScene().theme).toBe("minimal-glass");
  });

  it("rolls back a theme change when persistence fails", async () => {
    const store = await import("./sceneStore");
    invoke.mockRejectedValueOnce(new Error("disk unavailable"));

    await expect(store.updateSceneTheme("default", "minimal-glass")).rejects.toThrow(
      "disk unavailable",
    );
    expect(store.getCurrentScene().theme).toBe("crt-terminal");
  });

  it("rolls back a complete scene save when persistence fails", async () => {
    const store = await import("./sceneStore");
    invoke.mockRejectedValueOnce(new Error("disk unavailable"));

    await expect(
      store.saveCustomScene({
        name: "Unsaved",
        theme: "crt-terminal",
        widgets: [{ id: "clock", widgetId: "clock", x: 0, y: 0, w: 1, h: 1 }],
      }),
    ).rejects.toThrow("disk unavailable");
    expect(store.getAllScenes().some((scene) => scene.name === "Unsaved")).toBe(false);
  });

  it("keeps a custom scene when deletion persistence fails", async () => {
    const store = await import("./sceneStore");
    const scene = await store.saveCustomScene({
      name: "Keep me",
      theme: "crt-terminal",
      widgets: [],
    });
    invoke.mockRejectedValueOnce(new Error("disk unavailable"));

    await expect(store.deleteCustomScene(scene.id)).rejects.toThrow("disk unavailable");
    expect(store.getAllScenes().some((item) => item.id === scene.id)).toBe(true);
  });
});
