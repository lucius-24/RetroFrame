import { describe, expect, it } from "vitest";
import {
  CODEX_USAGE_WIDGET,
  LIQUID_GLASS_WIDGETS,
  defaultWidgetAppearance,
  nextWidgetAppearance,
  normalizeWidgetAppearance,
  supportsLiquidGlass,
} from "./widgetAppearance";

describe("widget appearance", () => {
  it("enables liquid glass for the complete information-widget batches", () => {
    const supportedWidgets = [
      CODEX_USAGE_WIDGET,
      "com.retroframe.weather",
      "com.retroframe.weather.hourly",
      "com.retroframe.system.cpu",
      "com.retroframe.system.memory",
      "com.retroframe.system.disk",
      "com.retroframe.system.network",
      "com.retroframe.system.uptime",
      "com.retroframe.clock.digital",
      "com.retroframe.date",
      "com.retroframe.clock.world",
      "com.retroframe.time.countdown",
      "com.retroframe.time.anniversary",
      "com.retroframe.time.pomodoro",
      "com.retroframe.stock",
      "com.retroframe.finance.exchange",
      "com.retroframe.finance.crypto",
      "com.retroframe.finance.fund",
      "com.retroframe.finance.gold",
      "com.retroframe.subscription",
      "com.retroframe.http_monitor",
      "com.retroframe.github",
      "com.retroframe.social.bilibili",
      "com.retroframe.social.youtube",
      "com.retroframe.productivity.todo",
      "com.retroframe.date.calendar.month",
      "com.retroframe.clock.lunar",
      "com.retroframe.time.stopwatch",
      "com.retroframe.clock.analog",
      "com.retroframe.clock.flip",
      "com.retroframe.music.spectrum",
    ];

    expect([...LIQUID_GLASS_WIDGETS]).toEqual(supportedWidgets);
    supportedWidgets.forEach((widgetType) => {
      expect(supportsLiquidGlass(widgetType)).toBe(true);
      expect(defaultWidgetAppearance(widgetType)).toBe("liquid");
    });
    expect(supportsLiquidGlass("com.retroframe.rss")).toBe(false);
    expect(defaultWidgetAppearance("com.retroframe.rss")).toBe("frosted");
  });

  it("cycles through three appearances for supported widgets", () => {
    for (const widgetType of LIQUID_GLASS_WIDGETS) {
      expect(nextWidgetAppearance("liquid", widgetType)).toBe("frosted");
      expect(nextWidgetAppearance("frosted", widgetType)).toBe("solid");
      expect(nextWidgetAppearance("solid", widgetType)).toBe("liquid");
    }
  });

  it("keeps other widgets on the existing two-mode behavior", () => {
    expect(nextWidgetAppearance("frosted", "com.retroframe.rss")).toBe("solid");
    expect(nextWidgetAppearance("solid", "com.retroframe.rss")).toBe("frosted");
    expect(normalizeWidgetAppearance("liquid", "com.retroframe.rss")).toBe("frosted");
  });

  it("restores valid persisted appearances and rejects unknown values", () => {
    expect(normalizeWidgetAppearance("solid", CODEX_USAGE_WIDGET)).toBe("solid");
    expect(normalizeWidgetAppearance("liquid", CODEX_USAGE_WIDGET)).toBe("liquid");
    expect(normalizeWidgetAppearance("unknown", CODEX_USAGE_WIDGET)).toBe("liquid");
  });
});
