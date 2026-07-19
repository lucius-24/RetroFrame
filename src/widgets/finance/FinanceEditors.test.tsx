import { fireEvent, render, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CryptoPrice } from "./CryptoPrice";
import { ExchangeRate } from "./ExchangeRate";
import { FundPrice } from "./FundPrice";
import { GoldPrice } from "./GoldPrice";

const invoke = vi.hoisted(() => vi.fn());

vi.mock("@tauri-apps/api/core", () => ({ invoke }));

describe("finance widget editors", () => {
  beforeEach(() => {
    invoke.mockReset();
    invoke.mockImplementation((command: string) => {
      if (command === "get_setting") return Promise.reject(new Error("missing"));
      return Promise.resolve(undefined);
    });
  });

  const cases = [
    {
      name: "汇率",
      key: "exchange_rate_watchlist",
      dialog: "汇率项目配置",
      Component: ExchangeRate,
      mode: "widget-render widget-render--scene",
    },
    {
      name: "贵金属",
      key: "gold_price_watchlist",
      dialog: "贵金属项目配置",
      Component: GoldPrice,
      mode: "widget-render widget-render--standalone",
    },
    {
      name: "基金",
      key: "fund_price_watchlist",
      dialog: "基金项目配置",
      Component: FundPrice,
      mode: "widget-render widget-render--scene",
    },
    {
      name: "加密货币",
      key: "crypto_price_watchlist",
      dialog: "加密货币项目配置",
      Component: CryptoPrice,
      mode: "widget-render widget-render--standalone",
    },
  ];

  for (const testCase of cases) {
    it(`edits and persists ${testCase.name} in its rendering mode`, async () => {
      const { container, unmount } = render(<testCase.Component className={testCase.mode} />);
      const card = within(container);

      fireEvent.click(card.getByRole("button", { name: "编辑" }));
      const dialog = card.getByRole("dialog", { name: testCase.dialog });
      fireEvent.change(within(dialog).getByLabelText("第 1 项名称"), {
        target: { value: `${testCase.name}自定义` },
      });
      fireEvent.click(within(dialog).getByRole("button", { name: "保存" }));

      await waitFor(() => {
        expect(invoke).toHaveBeenCalledWith(
          "set_setting",
          expect.objectContaining({ key: testCase.key }),
        );
      });
      expect(container.textContent).toContain(`${testCase.name}自定义`);
      unmount();
      invoke.mockClear();
    });
  }

  it("renders unchanged quotes as neutral and identifies exchange-rate pairs", async () => {
    const { container } = render(<ExchangeRate />);

    await waitFor(() => expect(container.querySelectorAll(".er-item")).toHaveLength(4));
    expect(container).toHaveTextContent("USD/CNY");
    expect(container.querySelector(".er-change")).toHaveAttribute("data-market-movement", "flat");
    expect(container.querySelector(".er-change")).toHaveTextContent("— 0.000%");
  });
});
