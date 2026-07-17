import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SceneBuilder } from "./SceneBuilder";

describe("SceneBuilder", () => {
  it("guides a blank scene through setup, composition, and review", () => {
    render(<SceneBuilder onCancel={vi.fn()} onSaved={vi.fn()} />);

    fireEvent.change(screen.getByRole("textbox", { name: "场景名称" }), {
      target: { value: "Focus" },
    });
    fireEvent.click(screen.getByRole("button", { name: "开始编排 →" }));
    expect(screen.getByText("0/12 格 · 0 个组件")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "大 2×2" }));
    fireEvent.click(screen.getByRole("button", { name: "🌤 天气 ＋ 2×2" }));
    expect(screen.getByText("4/12 格 · 1 个组件")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "检查并保存 →" }));
    expect(screen.getByRole("heading", { name: "Focus" })).toBeInTheDocument();
    expect(screen.getByText("保存并启用")).toBeInTheDocument();
  });

  it("cancels without creating a scene", () => {
    const onCancel = vi.fn();
    const onSaved = vi.fn();
    render(<SceneBuilder onCancel={onCancel} onSaved={onSaved} />);

    fireEvent.click(screen.getByRole("button", { name: "取消" }));

    expect(onCancel).toHaveBeenCalledOnce();
    expect(onSaved).not.toHaveBeenCalled();
  });
});
