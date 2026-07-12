import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getActiveSchedulerStats, useScheduler } from "./useScheduler";

function SchedulerConsumers() {
  useScheduler(() => {}, 1000);
  useScheduler(() => {}, 1000);
  useScheduler(() => {}, 60000);
  return null;
}

function SingleConsumer({ callback }: { callback: () => void | Promise<void> }) {
  useScheduler(callback, 1000, { immediate: true });
  return null;
}

describe("useScheduler", () => {
  afterEach(() => {
    delete document.documentElement.dataset.lowPower;
    vi.useRealTimers();
  });

  it("shares one timer for all subscribers with the same interval and cleans up", () => {
    vi.useFakeTimers();
    const setIntervalSpy = vi.spyOn(globalThis, "setInterval");

    const view = render(<SchedulerConsumers />);

    expect(setIntervalSpy).toHaveBeenCalledTimes(2);
    expect(getActiveSchedulerStats()).toEqual({ bucketCount: 2, subscriberCount: 3 });

    view.unmount();
    expect(getActiveSchedulerStats()).toEqual({ bucketCount: 0, subscriberCount: 0 });
  });

  it("pauses while hidden and refreshes immediately when visible again", () => {
    vi.useFakeTimers();
    const callback = vi.fn();
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    const view = render(<SingleConsumer callback={callback} />);
    expect(callback).toHaveBeenCalledTimes(1);

    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    act(() => vi.advanceTimersByTime(3000));
    expect(callback).toHaveBeenCalledTimes(1);

    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(callback).toHaveBeenCalledTimes(2);
    view.unmount();
  });

  it("does not overlap an async callback with itself", async () => {
    vi.useFakeTimers();
    let resolve!: () => void;
    const callback = vi.fn(
      () =>
        new Promise<void>((done) => {
          resolve = done;
        }),
    );
    const view = render(<SingleConsumer callback={callback} />);
    expect(callback).toHaveBeenCalledTimes(1);

    act(() => vi.advanceTimersByTime(3000));
    expect(callback).toHaveBeenCalledTimes(1);

    await act(async () => resolve());
    act(() => vi.advanceTimersByTime(1000));
    expect(callback).toHaveBeenCalledTimes(2);
    view.unmount();
  });

  it("reduces polling frequency while low-power mode is enabled", () => {
    vi.useFakeTimers();
    document.documentElement.dataset.lowPower = "enabled";
    const callback = vi.fn();
    const view = render(<SingleConsumer callback={callback} />);
    expect(callback).toHaveBeenCalledTimes(1);

    act(() => vi.advanceTimersByTime(2000));
    expect(callback).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(1000));
    expect(callback).toHaveBeenCalledTimes(2);
    view.unmount();
  });
});
