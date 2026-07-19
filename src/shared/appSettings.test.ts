import { afterEach, describe, expect, it } from "vitest";
import {
  applyAppearanceSettings,
  parseStoredBoolean,
  parseStoredString,
  readAppearanceSettings,
} from "./appSettings";

describe("appSettings", () => {
  afterEach(() => {
    delete document.documentElement.dataset.animationLevel;
    delete document.documentElement.dataset.transparency;
    delete document.documentElement.dataset.lowPower;
    delete document.documentElement.dataset.marketColorMode;
  });

  it("parses JSON and legacy scalar values safely", () => {
    expect(parseStoredBoolean("true", false)).toBe(true);
    expect(parseStoredBoolean('"false"', true)).toBe(false);
    expect(parseStoredBoolean("invalid", true)).toBe(true);
    expect(parseStoredString('"24h"', "12h")).toBe("24h");
    expect(parseStoredString("legacy", "12h")).toBe("legacy");
  });

  it("normalizes and applies appearance settings", () => {
    const settings = readAppearanceSettings({
      animation_level: '"reduced"',
      transparency: '"false"',
      low_power: '"true"',
      market_color_mode: '"international"',
    });

    expect(settings).toEqual({
      animationLevel: "reduced",
      transparency: false,
      lowPower: true,
      marketColorMode: "international",
    });
    applyAppearanceSettings(settings);
    expect(document.documentElement.dataset.animationLevel).toBe("reduced");
    expect(document.documentElement.dataset.transparency).toBe("disabled");
    expect(document.documentElement.dataset.lowPower).toBe("enabled");
    expect(document.documentElement.dataset.marketColorMode).toBe("international");
  });
});
