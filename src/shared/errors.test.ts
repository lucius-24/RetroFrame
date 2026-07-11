import { describe, expect, it } from "vitest";
import { getErrorMessage } from "./errors";

describe("getErrorMessage", () => {
  it("extracts Error messages", () => {
    expect(getErrorMessage(new Error("failed"))).toBe("failed");
  });

  it("normalizes non-Error failures", () => {
    expect(getErrorMessage("offline")).toBe("offline");
    expect(getErrorMessage(null)).toBe("null");
  });
});
