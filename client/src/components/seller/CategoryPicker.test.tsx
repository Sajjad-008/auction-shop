import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CategoryPicker from "./CategoryPicker";
import { CategoriesProvider } from "../../hooks/useCategories";
import { sampleCategories } from "../../test/categories";

const renderPicker = (value = "", onChange = vi.fn()) => {
  render(
    <CategoriesProvider
      value={{ categories: sampleCategories, reload: vi.fn() }}
    >
      <CategoryPicker id="category" value={value} onChange={onChange} />
    </CategoriesProvider>,
  );
  return onChange;
};

describe("CategoryPicker", () => {
  it("offers a placeholder and only the leaf categories, with their full path", () => {
    renderPicker();
    const labels = screen.getAllByRole("option").map((o) => o.textContent);
    expect(labels).toEqual([
      "انتخاب دسته‌بندی",
      "الکترونیک › موبایل و تبلت › گوشی موبایل",
      "الکترونیک › موبایل و تبلت › تبلت",
      "الکترونیک › دوربین",
      "هنر",
    ]);
  });

  it("reports the chosen slug", async () => {
    const onChange = renderPicker();
    await userEvent
      .setup()
      .selectOptions(screen.getByRole("combobox"), "phones");
    expect(onChange).toHaveBeenCalledWith("phones");
  });

  it("shows the current value", () => {
    renderPicker("cameras");
    expect(screen.getByRole("combobox")).toHaveValue("cameras");
  });
});
