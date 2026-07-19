import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { TodoList } from "./TodoList";

describe("TodoList compose interaction", () => {
  beforeEach(() => localStorage.clear());

  it("keeps a single add action in the hover composer", () => {
    render(<TodoList className="widget-render" />);

    expect(screen.getByRole("textbox", { name: "新增待办" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "添加待办" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "新增待办" })).not.toBeInTheDocument();
  });
});
