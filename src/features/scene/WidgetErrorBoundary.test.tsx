import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WidgetErrorBoundary } from "./WidgetErrorBoundary";

function BrokenWidget(): never {
  throw new Error("render failed");
}

describe("WidgetErrorBoundary", () => {
  it("isolates a failing widget and renders its fallback", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    render(
      <WidgetErrorBoundary widgetId="broken" fallback={<div>safe fallback</div>}>
        <BrokenWidget />
      </WidgetErrorBoundary>,
    );

    expect(screen.getByText("safe fallback")).toBeInTheDocument();
    vi.restoreAllMocks();
  });
});
