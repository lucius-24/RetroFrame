import { describe, expect, it } from "vitest";
import { amplifySpectrumBand } from "./MusicSpectrum";

describe("music spectrum visual gain", () => {
  it("lifts normal audio levels without exceeding the canvas range", () => {
    expect(amplifySpectrumBand(0)).toBe(0);
    expect(amplifySpectrumBand(0.25)).toBeGreaterThan(0.45);
    expect(amplifySpectrumBand(0.5)).toBeGreaterThan(0.75);
    expect(amplifySpectrumBand(0.75)).toBeGreaterThan(amplifySpectrumBand(0.5));
    expect(amplifySpectrumBand(1)).toBe(1);
    expect(amplifySpectrumBand(2)).toBe(1);
  });
});
