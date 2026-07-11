import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WidgetCenter } from "./WidgetCenter";

describe("WidgetCenter", () => {
  it("filters widgets and exposes unambiguous add actions", () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();
    render(<WidgetCenter onSelect={onSelect} onClose={onClose} />);

    fireEvent.change(screen.getByLabelText("搜索组件"), { target: { value: "数字时钟" } });

    expect(screen.getByText("数字时钟")).toBeInTheDocument();
    expect(screen.queryByText("翻页时钟")).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("添加数字时钟到桌面"));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog", { name: "组件中心" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "← 返回" })).toBeInTheDocument();
  });

  it("closes with Escape", () => {
    const onClose = vi.fn();
    render(<WidgetCenter onSelect={vi.fn()} onClose={onClose} />);

    fireEvent.keyDown(window, { key: "Escape" });

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
