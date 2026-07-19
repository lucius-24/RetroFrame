import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PixelArtWidget } from "./PixelArtWidget";

vi.mock("@tauri-apps/api/core", () => ({
  convertFileSrc: (path: string) => path,
  invoke: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));

describe("PixelArtWidget", () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      fillStyle: "",
      globalAlpha: 1,
      font: "",
      imageSmoothingEnabled: false,
      fillRect: vi.fn(),
      fillText: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      fill: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
  });

  afterEach(() => vi.restoreAllMocks());

  it("starts with the built-in gallery and exposes manual carousel controls", () => {
    const { container } = render(<PixelArtWidget />);

    expect(container.querySelector(".pixel-art-widget")).toHaveAttribute(
      "data-pixel-mode",
      "gallery",
    );
    expect(screen.getByText("星夜露营")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "下一幅像素画" }));
    expect(screen.getByText("霓虹雨巷")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "暂停轮播" }));
    expect(screen.getByRole("button", { name: "继续轮播" })).toBeInTheDocument();
  });

  it("offers the expanded animation library and local image mode", () => {
    render(<PixelArtWidget />);

    fireEvent.click(screen.getByRole("button", { name: "🎨 像素画廊" }));

    expect(screen.getByRole("button", { name: "🌊 月下海浪" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "❄ 雪夜小镇" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "🌆 霓虹都市" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "🖼 本地图片" })).toBeInTheDocument();
  });
});
