import { describe, expect, it } from "vitest";
import { getDiskLayoutClass } from "./DiskSpace";

describe("DiskSpace layout", () => {
  it("switches three or more drives to the non-scrolling grid", () => {
    expect(getDiskLayoutClass(1)).toBe("");
    expect(getDiskLayoutClass(2)).toBe("");
    expect(getDiskLayoutClass(3)).toBe("disk-space--grid");
    expect(getDiskLayoutClass(4)).toBe("disk-space--grid");
  });
});
