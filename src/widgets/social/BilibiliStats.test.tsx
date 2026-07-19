import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BilibiliStats } from "./BilibiliStats";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri: () => true }));
vi.mock("@tauri-apps/api/event", () => ({
  emit: vi.fn().mockResolvedValue(undefined),
  listen: vi.fn().mockResolvedValue(() => undefined),
}));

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

  it("waits for the saved UID before fetching instead of racing the default account", async () => {
    invoke.mockImplementation((command: string, args?: { uid?: string }) => {
      if (command === "get_setting") return Promise.resolve(JSON.stringify("10086"));
      if (command === "fetch_bilibili_stats") {
        return Promise.resolve({
          name: "Lucius",
          face: "",
          level: 6,
          followers: 100,
          following: 10,
          archives: 5,
          uid: args?.uid,
        });
      }
      return Promise.resolve(null);
    });

    render(<BilibiliStats uid="2" />);

    expect(await screen.findByText("Lucius")).toBeInTheDocument();
    const fetchCalls = invoke.mock.calls.filter(([command]) => command === "fetch_bilibili_stats");
    expect(fetchCalls).toEqual([["fetch_bilibili_stats", { uid: "10086" }]]);
  });

  it("synchronizes an edited UID across mounted scene and preview instances", async () => {
    invoke.mockImplementation((command: string, args?: { uid?: string }) => {
      if (command === "get_setting") return Promise.resolve(JSON.stringify("2"));
      if (command === "set_setting") return Promise.resolve(null);
      if (command === "fetch_bilibili_stats") {
        return Promise.resolve({
          name: args?.uid === "10086" ? "Lucius" : "诗碧",
          face: "",
          level: 6,
          followers: 100,
          following: 10,
          archives: 5,
          uid: args?.uid,
        });
      }
      return Promise.resolve(null);
    });

    render(
      <>
        <BilibiliStats />
        <BilibiliStats />
      </>,
    );
    expect(await screen.findAllByText("诗碧")).toHaveLength(2);

    fireEvent.click(screen.getAllByRole("button", { name: "修改B站 UID" })[0]);
    fireEvent.change(screen.getByPlaceholderText("B站 UID"), { target: { value: "10086" } });
    fireEvent.click(screen.getByText("✓"));

    await waitFor(() => expect(screen.getAllByText("Lucius")).toHaveLength(2));
  });
});
