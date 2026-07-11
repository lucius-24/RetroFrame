import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { WeatherWidget } from "./WeatherWidget";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri: () => true }));

describe("WeatherWidget automatic location", () => {
  beforeEach(() => {
    localStorage.clear();
    invoke.mockReset();
    invoke.mockResolvedValue({
      temperature: 28,
      feels_like: 30,
      humidity: 65,
      wind_speed: 8,
      weather_code: 0,
      weather_desc: "晴",
      is_day: true,
      city: "上海",
      sunrise: "2026-07-12T05:00",
      sunset: "2026-07-12T19:00",
      uv_index: 5,
      air_quality: "良好",
    });
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: {
        getCurrentPosition: (_success: PositionCallback, failure: PositionErrorCallback) =>
          failure({} as GeolocationPositionError),
      },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({ success: true, city: "上海", latitude: 31.2304, longitude: 121.4737 }),
      }),
    );
  });

  it("falls back to IP coordinates and fetches local weather", async () => {
    render(<WeatherWidget />);

    await waitFor(() =>
      expect(invoke).toHaveBeenCalledWith("fetch_weather", {
        config: {
          url: null,
          timeout_ms: 10000,
          extra: { lat: 31.2304, lon: 121.4737, city: "上海" },
        },
      }),
    );
    expect(await screen.findByRole("button", { name: "上海 ▾" })).toBeInTheDocument();
  });

  it("keeps city selection and retry controls available after weather failures", async () => {
    invoke.mockRejectedValue(new Error("network unavailable"));

    render(<WeatherWidget />);

    expect(await screen.findByRole("alert")).toHaveTextContent("network unavailable");
    expect(screen.getByRole("button", { name: "上海 ▾" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "重新加载" })).toBeInTheDocument();
  });
});
