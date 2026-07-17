import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HourlyWeatherWidget } from "./HourlyWeatherWidget";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri: () => true }));

describe("HourlyWeatherWidget", () => {
  beforeEach(() => {
    invoke.mockReset();
    invoke.mockResolvedValue({
      city: "上海",
      temperature: 28,
      weather_code: 0,
      weather_desc: "晴",
      updated_at: "2026-07-17T12:00:00Z",
      hourly: Array.from({ length: 12 }, (_, index) => ({
        time: `2026-07-17T${String(12 + index).padStart(2, "0")}:00`,
        temperature: 28 + index / 10,
        feels_like: 30,
        weather_code: index > 6 ? 2 : 0,
        precipitation_probability: index * 2,
        wind_speed: 8,
        is_day: index < 7,
      })),
    });
  });

  it("renders a complete forecast track from configured coordinates", async () => {
    render(<HourlyWeatherWidget city="上海" lat={31.23} lon={121.47} />);

    await waitFor(() => expect(invoke).toHaveBeenCalledWith("fetch_weather", expect.any(Object)));
    expect(await screen.findByText("上海")).toBeInTheDocument();
    expect(screen.getByLabelText("未来逐小时天气").children).toHaveLength(12);
    expect(screen.getByText("现在")).toBeInTheDocument();
  });
});
