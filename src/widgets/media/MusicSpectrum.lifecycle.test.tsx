import { render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MusicSpectrum } from "./MusicSpectrum";

const invoke = vi.hoisted(() => vi.fn());

vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri: () => true }));

describe("MusicSpectrum capture lifecycle", () => {
  beforeEach(() => {
    invoke.mockReset();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  });

  it("waits for the persisted source before starting native capture", async () => {
    let resolveSetting!: (value: string) => void;
    const setting = new Promise<string>((resolve) => {
      resolveSetting = resolve;
    });
    invoke.mockImplementation((command: string) => {
      if (command === "get_setting") return setting;
      if (command === "set_setting" || command === "stop_audio_spectrum") {
        return Promise.resolve(undefined);
      }
      if (command === "start_audio_spectrum") {
        return Promise.resolve({
          bands: new Array(64).fill(0),
          level: 0,
          source: "microphone",
          deviceName: "Test microphone",
          status: "active",
          error: null,
        });
      }
      if (command === "get_audio_spectrum") return Promise.resolve(undefined);
      return Promise.resolve(undefined);
    });

    render(<MusicSpectrum />);
    expect(invoke).not.toHaveBeenCalledWith("start_audio_spectrum", expect.anything());

    resolveSetting('"microphone"');
    await waitFor(() =>
      expect(invoke).toHaveBeenCalledWith("start_audio_spectrum", { source: "microphone" }),
    );
    expect(invoke).not.toHaveBeenCalledWith("start_audio_spectrum", { source: "system" });
  });
});
