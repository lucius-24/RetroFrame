import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { YoutubeStats } from "./YoutubeStats";

const invoke = vi.hoisted(() => vi.fn());

vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri: () => true }));

describe("YoutubeStats editor", () => {
  beforeEach(() => {
    invoke.mockReset();
    invoke.mockImplementation((command: string) => {
      if (command === "get_setting") return Promise.resolve('"@luciusliu1560"');
      if (command === "fetch_youtube_stats") {
        return Promise.resolve({
          title: "@luciusliu1560",
          subscribers: "0",
          subscriber_count: 0,
          view_count: 0,
          video_count: 0,
          channel_id: "channel-1",
        });
      }
      return Promise.resolve(undefined);
    });
  });

  it("exposes an unobscured confirmation action and supports keyboard submission", async () => {
    const { container } = render(
      <YoutubeStats className="widget-render widget-render--standalone" />,
    );

    await screen.findByText("@luciusliu1560");
    fireEvent.click(screen.getByText("@luciusliu1560"));

    const editor = container.querySelector(".social-header:has(.social-edit)");
    expect(editor).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "确认频道修改" })).toBeInTheDocument();

    const input = screen.getByRole("textbox", { name: "YouTube 频道" });
    fireEvent.change(input, { target: { value: "@updated-channel" } });
    fireEvent.keyDown(input, { key: "Enter" });

    await waitFor(() => {
      expect(invoke).toHaveBeenCalledWith("set_setting", {
        key: "youtube_channel_id",
        value: '"@updated-channel"',
      });
    });
  });

  it("renders a readable Tauri error instead of [object Object]", async () => {
    invoke.mockImplementation((command: string) => {
      if (command === "get_setting") return Promise.resolve('"@luciusliu1560"');
      if (command === "fetch_youtube_stats") {
        return Promise.reject({
          code: "NETWORK_TIMEOUT",
          message: "Network timeout: request timed out",
          details: null,
        });
      }
      return Promise.resolve(undefined);
    });

    render(<YoutubeStats className="widget-render widget-render--standalone" />);

    expect(await screen.findByText("连接 YouTube 超时，请稍后重试")).toBeInTheDocument();
    expect(screen.queryByText("[object Object]")).not.toBeInTheDocument();
  });
});
