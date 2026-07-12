import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DiagnosticsPage } from "./DiagnosticsPage";

const invoke = vi.hoisted(() => vi.fn());

vi.mock("@tauri-apps/api/core", () => ({ invoke }));

describe("DiagnosticsPage", () => {
  beforeEach(() => {
    invoke.mockReset();
    invoke.mockResolvedValue({
      app_version: "0.1.0",
      platform: "windows",
      arch: "x86_64",
      schema_version: 3,
      db_path: "[USER_HOME]\\RetroFrame\\retroframe.db",
      recent_errors: [
        {
          time: "2026-07-12T10:02:00Z",
          message: "database: write failed",
        },
      ],
      plugin_status: {
        third_party_enabled: false,
        installed: [],
        message: "仅启用内置插件协议；第三方代码执行保持禁用",
      },
      data_source_status: {
        adapters: [{ name: "weather", status: "active" }],
        message: "数据源中心已启用",
      },
    });
  });

  it("renders redacted paths, live adapter status, and recent errors", async () => {
    render(<DiagnosticsPage onBack={vi.fn()} />);

    expect(await screen.findByText("database: write failed")).toBeInTheDocument();
    expect(screen.getByText("[USER_HOME]\\RetroFrame\\retroframe.db")).toBeInTheDocument();
    expect(screen.getByText("数据源中心已启用")).toBeInTheDocument();
    expect(screen.getByText("● 正常")).toBeInTheDocument();
    expect(screen.queryByText("暂无错误记录")).not.toBeInTheDocument();
  });
});
