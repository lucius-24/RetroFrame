import { describe, expect, it } from "vitest";
import { evaluateExpression } from "./Calculator";

describe("evaluateExpression", () => {
  it("respects operator precedence", () => {
    expect(evaluateExpression("2 + 3 * 4")).toBe(14);
  });

  it("supports parentheses, decimals, and unary signs", () => {
    expect(evaluateExpression("-(2.5 + 1.5) * 2")).toBe(-8);
  });

  it.each(["2+alert(1)", "2++", "1/0", "(1+2"])("rejects invalid input %s", (input) => {
    expect(() => evaluateExpression(input)).toThrow();
  });
});
