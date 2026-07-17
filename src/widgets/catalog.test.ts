import { describe, expect, it } from "vitest";
import {
  RETIRED_WIDGET_TYPES,
  WIDGET_BY_ID,
  WIDGET_BY_TYPE,
  WIDGET_CATALOG,
  WIDGET_CATEGORIES,
} from "./catalog";

describe("widget catalog", () => {
  it("has unique stable ids and widget types", () => {
    expect(WIDGET_BY_ID.size).toBe(WIDGET_CATALOG.length);
    expect(WIDGET_BY_TYPE.size).toBe(WIDGET_CATALOG.length);
  });

  it("contains complete display metadata", () => {
    for (const widget of WIDGET_CATALOG) {
      expect(widget.id).not.toBe("");
      expect(widget.type).toMatch(/^com\.retroframe\./);
      expect(widget.name).not.toBe("");
      expect(widget.icon).not.toBe("");
      expect(WIDGET_CATEGORIES).toContain(widget.category);
    }
  });

  it("does not expose retired widgets", () => {
    for (const type of RETIRED_WIDGET_TYPES) {
      expect(WIDGET_BY_TYPE.has(type)).toBe(false);
    }
    expect(RETIRED_WIDGET_TYPES.has("com.retroframe.rss")).toBe(true);
    expect(WIDGET_BY_ID.has("rss")).toBe(false);
  });
});
