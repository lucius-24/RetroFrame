import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EditorWidget } from "./editorStore";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

const widget: EditorWidget = {
  id: "widget-1",
  widget_type: "com.retroframe.clock.digital",
  name: "Clock",
  x: 10,
  y: 20,
  width: 240,
  height: 160,
  z_index: 0,
  rotation: 0,
  style_config: "{}",
  data_config: "{}",
  enabled: true,
};

describe("editorStore", () => {
  beforeEach(async () => {
    invoke.mockReset();
    const { useEditorStore } = await import("./editorStore");
    useEditorStore.getState().setScene("scene-1", "Scene", [widget]);
  });

  it("saves scene widgets through the atomic scene command", async () => {
    invoke.mockResolvedValue([{ ...widget, x: 30 }]);
    const { useEditorStore } = await import("./editorStore");
    useEditorStore.getState().updateWidget(widget.id, { x: 30 });

    await useEditorStore.getState().saveScene();

    expect(invoke).toHaveBeenCalledWith("save_scene_widgets", {
      sceneId: "scene-1",
      widgets: [expect.objectContaining({ id: widget.id, x: 30 })],
    });
    expect(useEditorStore.getState()).toMatchObject({
      isDirty: false,
      isSaving: false,
      saveError: null,
    });
  });

  it("keeps the scene dirty and exposes save failures", async () => {
    invoke.mockRejectedValue(new Error("database unavailable"));
    const { useEditorStore } = await import("./editorStore");
    useEditorStore.getState().updateWidget(widget.id, { x: 40 });

    await expect(useEditorStore.getState().saveScene()).rejects.toThrow("database unavailable");

    expect(useEditorStore.getState()).toMatchObject({
      isDirty: true,
      isSaving: false,
      saveError: "database unavailable",
    });
  });

  it("records property changes and layer reordering in undo history", async () => {
    const { useEditorStore } = await import("./editorStore");

    useEditorStore.getState().updateWidget(widget.id, { name: "Updated clock" });
    useEditorStore.getState().pushHistory();
    useEditorStore.getState().reorderWidget(widget.id, 4);

    expect(useEditorStore.getState().widgets[0]).toMatchObject({
      name: "Updated clock",
      z_index: 4,
    });
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().widgets[0]).toMatchObject({
      name: "Updated clock",
      z_index: 0,
    });
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().widgets[0]).toMatchObject({ name: "Clock", z_index: 0 });
  });
});
