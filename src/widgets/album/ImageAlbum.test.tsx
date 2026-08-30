import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ImageAlbum } from "./ImageAlbum";

const invoke = vi.hoisted(() => vi.fn());
const open = vi.hoisted(() => vi.fn());
const convertFileSrc = vi.hoisted(() =>
  vi.fn((path: string) => `http://asset.localhost/${encodeURIComponent(path)}`),
);

vi.mock("@tauri-apps/api/core", () => ({
  invoke,
  convertFileSrc,
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({ open }));

describe("ImageAlbum controls", () => {
  beforeEach(() => {
    invoke.mockReset();
    open.mockReset();
    convertFileSrc.mockClear();
    invoke.mockImplementation((command: string) => {
      if (command === "list_images_in_dir") {
        return Promise.resolve(["C:\\photos\\one.jpg", "C:\\photos\\two.jpg"]);
      }
      return Promise.resolve(undefined);
    });
  });

  it("keeps playback and effect controls clickable inside a scene cell", async () => {
    render(
      <div className="scene-widget">
        <ImageAlbum sourceDirs={["C:\\photos"]} intervalSec={60} />
      </div>,
    );

    await screen.findByAltText("one.jpg");
    expect(convertFileSrc).toHaveBeenCalledWith("C:\\photos\\one.jpg");

    fireEvent.click(screen.getByRole("button", { name: "下一张" }));
    expect(screen.getByAltText("two.jpg")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "暂停播放" }));
    expect(screen.getByRole("button", { name: "继续播放" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "选择显示效果" }));
    fireEvent.click(screen.getByRole("button", { name: "胶片" }));

    await waitFor(() => {
      expect(screen.getByAltText("two.jpg").closest(".image-album")).toHaveAttribute(
        "data-effect",
        "film",
      );
    });
  });

  it("shows portrait photos in full over a softened edge-to-edge backdrop", async () => {
    render(<ImageAlbum sourceDirs={["C:\\photos"]} intervalSec={60} />);

    const image = await screen.findByAltText("one.jpg");
    Object.defineProperties(image, {
      naturalWidth: { configurable: true, value: 800 },
      naturalHeight: { configurable: true, value: 1200 },
    });
    fireEvent.load(image);

    const wrapper = image.closest(".album-image-wrapper");
    expect(wrapper).toHaveAttribute("data-orientation", "portrait");
    expect(wrapper?.querySelector(".album-image-backdrop")).toBeInTheDocument();
    expect(image).toHaveClass("album-image-foreground");
  });
});
