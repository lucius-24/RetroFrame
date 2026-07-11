import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DataSourcePage } from "./DataSourcePage";

const invoke = vi.hoisted(() => vi.fn());

vi.mock("@tauri-apps/api/core", () => ({ invoke }));

describe("DataSourcePage", () => {
  beforeEach(() => {
    invoke.mockReset();
    invoke.mockImplementation((command: string) =>
      Promise.resolve(command === "list_data_sources" ? [] : undefined),
    );
  });

  it("exposes labelled fields and never suggests plaintext credentials", async () => {
    render(<DataSourcePage onBack={vi.fn()} />);
    await waitFor(() => expect(screen.getByText(/已配置数据源/)).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "➕ 新建" }));

    expect(screen.getByLabelText("名称")).toBeInTheDocument();
    expect(screen.getByLabelText("类型")).toBeInTheDocument();
    expect(screen.getByLabelText("刷新间隔 (秒)")).toBeInTheDocument();
    expect(screen.getByLabelText("启用")).toBeChecked();
    expect(screen.getByLabelText("配置 (JSON)")).not.toHaveValue(
      expect.stringMatching(/api_key|token|password/i),
    );
  });
});
