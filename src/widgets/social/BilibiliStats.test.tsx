import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BilibiliStats } from "./BilibiliStats";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri: () => true }));

describe("BilibiliStats public metrics", () => {
  beforeEach(() => {
    invoke.mockReset();
    invoke.mockImplementation((command: string) => {
      if (command === "get_setting") return Promise.resolve("");
      if (command === "fetch_bilibili_stats") {
        return Promise.resolve({
          name: "测试UP主",
          face: "",
          level: 6,
          followers: 123456,
          following: 321,
          archives: 42,
          uid: "2",
        });
      }
      return Promise.resolve(null);
    });
  });

  it("shows only stable public follower, following, and archive metrics", async () => {
    render(<BilibiliStats uid="2" />);

    expect(await screen.findByText("测试UP主")).toBeInTheDocument();
    expect(screen.getByText("粉丝")).toBeInTheDocument();
    expect(screen.getByText("关注")).toBeInTheDocument();
    expect(screen.getByText("投稿")).toBeInTheDocument();
    expect(screen.queryByText("获赞")).not.toBeInTheDocument();
    expect(screen.queryByText("播放")).not.toBeInTheDocument();
  });
});
