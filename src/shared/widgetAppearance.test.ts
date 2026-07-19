import { describe, expect, it } from "vitest";
import {
  CODEX_USAGE_WIDGET,
  defaultWidgetAppearance,
  nextWidgetAppearance,
  normalizeWidgetAppearance,
  supportsLiquidGlass,
} from "./widgetAppearance";

describe("widget appearance", () => {
  it("enables liquid glass only for the Codex pilot", () => {
    expect(supportsLiquidGlass(CODEX_USAGE_WIDGET)).toBe(true);
    expect(supportsLiquidGlass("com.retroframe.weather")).toBe(false);
    expect(defaultWidgetAppearance(CODEX_USAGE_WIDGET)).toBe("liquid");
    expect(defaultWidgetAppearance("com.retroframe.weather")).toBe("frosted");
  });

  it("cycles through three Codex appearances", () => {
    expect(nextWidgetAppearance("liquid", CODEX_USAGE_WIDGET)).toBe("frosted");
    expect(nextWidgetAppearance("frosted", CODEX_USAGE_WIDGET)).toBe("solid");
    expect(nextWidgetAppearance("solid", CODEX_USAGE_WIDGET)).toBe("liquid");
  });

  it("keeps other widgets on the existing two-mode behavior", () => {
    expect(nextWidgetAppearance("frosted", "weather")).toBe("solid");
    expect(nextWidgetAppearance("solid", "weather")).toBe("frosted");
    expect(normalizeWidgetAppearance("liquid", "weather")).toBe("frosted");
  });

  it("restores valid persisted appearances and rejects unknown values", () => {
    expect(normalizeWidgetAppearance("solid", CODEX_USAGE_WIDGET)).toBe("solid");
    expect(normalizeWidgetAppearance("liquid", CODEX_USAGE_WIDGET)).toBe("liquid");
    expect(normalizeWidgetAppearance("unknown", CODEX_USAGE_WIDGET)).toBe("liquid");
  });
});
