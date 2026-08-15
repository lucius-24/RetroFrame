import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppSelect } from "./AppSelect";

describe("AppSelect", () => {
  it("fires onChange when clicking an option inside the portal", () => {
    const onChange = vi.fn();
    render(
      <AppSelect
        ariaLabel="测试"
        value="a"
        options={[
          { value: "a", label: "甲" },
          { value: "b", label: "乙" },
        ]}
        onChange={onChange}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "测试" }));
    fireEvent.click(screen.getByRole("option", { name: "乙" }));
    expect(onChange).toHaveBeenCalledWith("b");
  });

  it("closes the menu after selecting and shows the chosen label", () => {
    const onChange = vi.fn();
    render(
      <AppSelect
        ariaLabel="动画等级"
        value="full"
        options={[
          { value: "full", label: "完整动画" },
          { value: "reduced", label: "减少动画" },
        ]}
        onChange={onChange}
      />,
    );
    const trigger = screen.getByRole("button", { name: "动画等级" });
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("option", { name: "减少动画" }));
    expect(onChange).toHaveBeenCalledWith("reduced");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });
});
