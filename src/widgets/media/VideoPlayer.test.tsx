import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VideoPlayer } from "./VideoPlayer";

vi.mock("@tauri-apps/api/core", () => ({
  convertFileSrc: (path: string) => path,
  invoke: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));

describe("VideoPlayer controls", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("auto-hides while playing, reveals on pointer activity, and supports seeking", () => {
    const { container } = render(<VideoPlayer src="test.mp4" />);
    const player = container.querySelector(".video-player") as HTMLElement;
    const video = container.querySelector("video") as HTMLVideoElement;
    const progress = screen.getByRole("slider", { name: "视频播放进度" });

    Object.defineProperty(video, "duration", { configurable: true, value: 120 });
    fireEvent.loadedMetadata(video);
    video.currentTime = 30;
    fireEvent.timeUpdate(video);
    expect(progress).toHaveValue("30");

    fireEvent.change(progress, { target: { value: "75" } });
    expect(video.currentTime).toBe(75);

    act(() => vi.advanceTimersByTime(1800));
    expect(player).not.toHaveClass("controls-visible");

    fireEvent.pointerMove(player);
    expect(player).toHaveClass("controls-visible");

    fireEvent.pause(video);
    act(() => vi.advanceTimersByTime(2000));
    expect(player).toHaveClass("controls-visible");
  });
});
