import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { WidgetRenderer } from "./WidgetRenderer";

describe("WidgetRenderer", () => {
  it("loads a widget module inside its local suspense boundary", async () => {
    render(<WidgetRenderer widgetId="com.retroframe.clock.digital" />);

    expect(screen.getByRole("status")).toHaveTextContent("正在加载组件");
    await waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument());
    expect(document.querySelector(".clock-time")).toHaveTextContent(/^\d{2}:\d{2}:\d{2}$/);
  });

  it("keeps an explicit fallback for unknown widget identifiers", () => {
    render(<WidgetRenderer widgetId="com.retroframe.missing" />);

    expect(screen.getByText("未知组件: com.retroframe.missing")).toBeInTheDocument();
  });

  it("exposes the rendering mode to adaptive information widgets", async () => {
    render(<WidgetRenderer widgetId="com.retroframe.stock" mode="standalone" />);

    await waitFor(
      () =>
        expect(document.querySelector(".stock-widget")).toHaveClass(
          "widget-render",
          "widget-render--standalone",
        ),
      { timeout: 5000 },
    );
  });
});
