import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { TodoList } from "./TodoList";

describe("TodoList compose interaction", () => {
  beforeEach(() => localStorage.clear());

  it("opens and focuses the compose field from the compact trigger", () => {
    const { container } = render(<TodoList className="widget-render" />);
    const root = container.querySelector(".todo-list");
    const input = screen.getByRole("textbox", { name: "新增待办" });

    expect(root).not.toHaveClass("is-composing");
    fireEvent.click(screen.getByRole("button", { name: "新增待办" }));

    expect(root).toHaveClass("is-composing");
    expect(input).toHaveFocus();
  });
});
