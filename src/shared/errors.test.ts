import { describe, expect, it } from "vitest";
import { getErrorMessage } from "./errors";

describe("getErrorMessage", () => {
  it("reads structured Tauri command errors", () => {
    expect(
      getErrorMessage({
        code: "NETWORK_TIMEOUT",
        message: "Network timeout: request timed out",
        details: null,
      }),
    ).toBe("Network timeout: request timed out");
  });

  it("never renders an object as [object Object]", () => {
    expect(getErrorMessage({ code: "NETWORK_TIMEOUT" })).toBe("NETWORK_TIMEOUT");
    expect(getErrorMessage({})).toBe("发生未知错误");
  });
});

describe("getErrorMessage", () => {
  it("extracts Error messages", () => {
    expect(getErrorMessage(new Error("failed"))).toBe("failed");
  });

  it("normalizes non-Error failures", () => {
    expect(getErrorMessage("offline")).toBe("offline");
    expect(getErrorMessage(null)).toBe("发生未知错误");
  });
});
