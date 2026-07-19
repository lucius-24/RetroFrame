import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FitScaler } from "./FitScaler";

let resizeCallback: ResizeObserverCallback;
const resizeDisconnect = vi.fn();
const mutationDisconnect = vi.fn();

beforeEach(() => {
  resizeDisconnect.mockClear();
  mutationDisconnect.mockClear();

  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: ResizeObserverCallback) {
        resizeCallback = callback;
      }
      observe() {}
      disconnect() {
        resizeDisconnect();
      }
    },
  );
  vi.stubGlobal(
    "MutationObserver",
    class {
      constructor(_callback: MutationCallback) {}
      observe() {}
      disconnect() {
        mutationDisconnect();
      }
    },
  );
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    callback(0);
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => vi.unstubAllGlobals());

describe("FitScaler", () => {
  it("scales oversized content to fit both container dimensions", () => {
    const { container } = render(
      <FitScaler className="custom">
        <span>content</span>
      </FitScaler>,
    );
    const frame = container.querySelector(".fit-scaler") as HTMLDivElement;
    const content = container.querySelector(".fit-scaler-content") as HTMLDivElement;

    Object.defineProperties(frame, {
      clientWidth: { configurable: true, value: 100 },
      clientHeight: { configurable: true, value: 50 },
    });
    content.getBoundingClientRect = () =>
      ({ left: 0, top: 0, right: 200, bottom: 100, width: 200, height: 100 }) as DOMRect;

    act(() => resizeCallback([], {} as ResizeObserver));

    expect(frame).toHaveClass("custom");
    expect(content).toHaveStyle({ transform: "scale(0.5)" });
  });

  it("never enlarges smaller content and disconnects observers on unmount", () => {
    const { container, unmount } = render(<FitScaler>content</FitScaler>);
    const frame = container.querySelector(".fit-scaler") as HTMLDivElement;
    const content = container.querySelector(".fit-scaler-content") as HTMLDivElement;

    Object.defineProperties(frame, {
      clientWidth: { configurable: true, value: 200 },
      clientHeight: { configurable: true, value: 200 },
    });
    content.getBoundingClientRect = () =>
      ({ left: 0, top: 0, right: 50, bottom: 40, width: 50, height: 40 }) as DOMRect;

    act(() => resizeCallback([], {} as ResizeObserver));
    expect(content).toHaveStyle({ transform: "scale(1)" });

    unmount();
    expect(resizeDisconnect).toHaveBeenCalledOnce();
    expect(mutationDisconnect).toHaveBeenCalled();
  });

  it("subtracts window chrome padding from the available scaling area", () => {
    const { container } = render(<FitScaler>content</FitScaler>);
    const frame = container.querySelector(".fit-scaler") as HTMLDivElement;
    const content = container.querySelector(".fit-scaler-content") as HTMLDivElement;
    frame.style.paddingTop = "20px";
    Object.defineProperties(frame, {
      clientWidth: { configurable: true, value: 100 },
      clientHeight: { configurable: true, value: 100 },
    });
    content.getBoundingClientRect = () =>
      ({ left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100 }) as DOMRect;

    act(() => resizeCallback([], {} as ResizeObserver));

    expect(content).toHaveStyle({ transform: "scale(0.8)" });
  });
});
