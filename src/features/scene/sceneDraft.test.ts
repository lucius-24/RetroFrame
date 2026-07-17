import { describe, expect, it } from "vitest";
import {
  addDraftWidget,
  cloneDraftWidgets,
  getDraftUsage,
  moveDraftWidget,
  repackDraftWidgets,
  resizeDraftWidget,
} from "./sceneDraft";

describe("sceneDraft", () => {
  it("builds a mixed-size scene without persisting partial changes", () => {
    let widgets = addDraftWidget([], "weather", "large")!;
    widgets = addDraftWidget(widgets, "clock", "medium")!;
    widgets = addDraftWidget(widgets, "status", "wide")!;
    widgets = addDraftWidget(widgets, "cpu", "small")!;
    widgets = addDraftWidget(widgets, "memory", "small")!;

    expect(getDraftUsage(widgets)).toBe(12);
    expect(addDraftWidget(widgets, "overflow", "small")).toBeNull();
  });

  it("moves, resizes, and repacks draft widgets safely", () => {
    let widgets = addDraftWidget([], "clock", "small")!;
    widgets = addDraftWidget(widgets, "weather", "large")!;
    const clockId = widgets[0].id;

    expect(moveDraftWidget(widgets, clockId, 3, 2)?.[0]).toMatchObject({ x: 3, y: 2 });
    widgets = resizeDraftWidget(widgets, clockId, "wide")!;
    expect(widgets[0]).toMatchObject({ x: 0, y: 2, w: 4, h: 1 });
    expect(repackDraftWidgets(widgets)).not.toBeNull();
  });

  it("clones template slots with independent draft identifiers", () => {
    const source = [{ id: "source", widgetId: "clock", x: 0, y: 0, w: 2, h: 1 }];
    const clone = cloneDraftWidgets(source);

    expect(clone).toEqual([expect.objectContaining({ widgetId: "clock", w: 2, h: 1 })]);
    expect(clone[0].id).not.toBe(source[0].id);
    expect(clone).not.toBe(source);
  });
});
