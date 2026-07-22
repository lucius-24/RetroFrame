import { describe, expect, it } from "vitest";
import { nextWidgetWindowLayer, restoreWidgetWindowLayer } from "./widgetWindowLayer";

describe("widget window layer", () => {
  it("restores the dedicated desktop layer before legacy flags", () => {
    expect(restoreWidgetWindowLayer({ desktopLayer: true, alwaysOnTop: true })).toBe("desktop");
  });

  it("migrates legacy always-on-top states", () => {
    expect(restoreWidgetWindowLayer({ alwaysOnTop: true })).toBe("top");
    expect(restoreWidgetWindowLayer({ alwaysOnTop: false })).toBe("normal");
    expect(restoreWidgetWindowLayer({})).toBe("top");
  });

  it("cycles through top, desktop, and normal layers", () => {
    expect(nextWidgetWindowLayer("top")).toBe("desktop");
    expect(nextWidgetWindowLayer("desktop")).toBe("normal");
    expect(nextWidgetWindowLayer("normal")).toBe("top");
  });
});
