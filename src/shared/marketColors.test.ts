import { describe, expect, it } from "vitest";
import {
  getMarketArrow,
  getMarketMovement,
  getPercentageChange,
  parseMarketColorMode,
} from "./marketColors";

describe("market color semantics", () => {
  it("keeps positive, negative, and zero changes as three distinct states", () => {
    expect(getMarketMovement(0.01)).toBe("up");
    expect(getMarketMovement(-0.01)).toBe("down");
    expect(getMarketMovement(0)).toBe("flat");
    expect(getMarketArrow("flat")).toBe("—");
  });

  it("defaults unknown color modes to the mainland convention", () => {
    expect(parseMarketColorMode("international")).toBe("international");
    expect(parseMarketColorMode("unknown")).toBe("mainland");
  });

  it("does not render an invalid percentage when the reference value is zero", () => {
    expect(getPercentageChange(12, 10)).toBeCloseTo(20);
    expect(getPercentageChange(0, 0)).toBe(0);
  });
});
