import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { WidgetRenderer } from "./WidgetRenderer";

describe("WidgetRenderer", () => {
  it("loads a widget module inside its local suspense boundary", async () => {
    render(<WidgetRenderer widgetId="com.retroframe.clock.digital" />);

    expect(screen.getByRole("status")).toHaveTextContent("正在加载组件");
    await waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument(), {
      timeout: 5000,
    });
    expect(document.querySelector(".clock-time")).toHaveTextContent(/^\d{2}:\d{2}:\d{2}$/);
  });

  it("keeps an explicit fallback for unknown widget identifiers", () => {
    render(<WidgetRenderer widgetId="com.retroframe.missing" />);

    expect(screen.getByText("未知组件: com.retroframe.missing")).toBeInTheDocument();
  });

  it("exposes the rendering mode to every widget family", async () => {
    render(
      <>
        <WidgetRenderer widgetId="com.retroframe.stock" mode="standalone" />
        <WidgetRenderer widgetId="com.retroframe.date.calendar.month" mode="preview" />
      </>,
    );

    await waitFor(
      () => {
        expect(document.querySelector(".stock-widget")).toHaveClass(
          "widget-render",
          "widget-render--standalone",
        );
        expect(document.querySelector(".month-calendar")).toHaveClass(
          "widget-render",
          "widget-render--preview",
        );
      },
      { timeout: 5000 },
    );
  });
});
