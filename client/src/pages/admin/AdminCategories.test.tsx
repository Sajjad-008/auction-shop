import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import AdminCategories from "./AdminCategories";
import {
  adminListCategories,
  createCategory,
  deleteCategory,
  updateCategory,
} from "../../api/categories";
import type { AdminCategory } from "../../types";

vi.mock("../../api/categories", () => ({
  adminListCategories: vi.fn(),
  createCategory: vi.fn(),
  updateCategory: vi.fn(),
  moveCategory: vi.fn(),
  deleteCategory: vi.fn(),
}));

const item = (overrides: Partial<AdminCategory>): AdminCategory => ({
  slug: "art",
  name: "هنر",
  parentSlug: null,
  depth: 1,
  isActive: true,
  position: 2,
  childCount: 0,
  auctionCount: 0,
  ...overrides,
});

const list: AdminCategory[] = [
  item({ slug: "electronics", name: "الکترونیک", position: 1, childCount: 1 }),
  item({
    slug: "mobile",
    name: "موبایل",
    parentSlug: "electronics",
    depth: 2,
    position: 1,
    auctionCount: 4,
  }),
  item({ slug: "art", name: "هنر", position: 2, isActive: false }),
];

const renderPage = () =>
  render(
    <MemoryRouter>
      <AdminCategories />
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.mocked(adminListCategories).mockReset().mockResolvedValue(list);
  vi.mocked(createCategory).mockReset();
  vi.mocked(updateCategory).mockReset().mockResolvedValue(item({}));
  vi.mocked(deleteCategory).mockReset();
});

describe("AdminCategories", () => {
  it("shows the root categories collapsed and opens a branch", async () => {
    renderPage();
    const user = userEvent.setup();
    expect(await screen.findByText("الکترونیک")).toBeInTheDocument();
    expect(screen.queryByText("موبایل")).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "باز کردن الکترونیک" }),
    );
    expect(screen.getByText("موبایل")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "بستن الکترونیک" }),
    ).toHaveAttribute("aria-expanded", "true");
  });

  it("opens and closes the whole tree at once", async () => {
    renderPage();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: /باز کردن همه/ }),
    );
    expect(screen.getByText("موبایل")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /بستن همه/ }));
    expect(screen.queryByText("موبایل")).not.toBeInTheDocument();
  });

  it("marks inactive categories with a badge", async () => {
    renderPage();
    expect(await screen.findByText(/غیرفعال$/)).toBeInTheDocument();
  });

  it("filters by name and keeps the parents of every match visible", async () => {
    renderPage();
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("جستجوی دسته‌بندی"), "موبایل");
    expect(screen.getByText("الکترونیک")).toBeInTheDocument();
    expect(screen.getByText("موبایل")).toBeInTheDocument();
    expect(screen.queryByText("هنر")).not.toBeInTheDocument();
  });

  it("adds a root category", async () => {
    vi.mocked(createCategory).mockResolvedValue(
      item({ slug: "new", name: "کتاب‌های درسی" }),
    );
    renderPage();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: /افزودن دسته‌ی اصلی/ }),
    );
    await user.type(screen.getByLabelText(/نام دسته/), "کتاب‌های درسی");
    await user.click(screen.getByRole("button", { name: /^ثبت$/ }));

    await waitFor(() =>
      expect(createCategory).toHaveBeenCalledWith({
        name: "کتاب‌های درسی",
        parentSlug: null,
      }),
    );
  });

  it("adds a subcategory under the chosen category", async () => {
    vi.mocked(createCategory).mockResolvedValue(
      item({ slug: "new", name: "لپ‌تاپ" }),
    );
    renderPage();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", {
        name: "افزودن زیرشاخه به الکترونیک",
      }),
    );
    await user.type(screen.getByLabelText(/نام دسته/), "لپ‌تاپ");
    await user.click(screen.getByRole("button", { name: /^ثبت$/ }));

    await waitFor(() =>
      expect(createCategory).toHaveBeenCalledWith({
        name: "لپ‌تاپ",
        parentSlug: "electronics",
      }),
    );
  });

  it("does not call the server for a name that is too short", async () => {
    renderPage();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: /افزودن دسته‌ی اصلی/ }),
    );
    await user.type(screen.getByLabelText(/نام دسته/), "a");
    await user.click(screen.getByRole("button", { name: /^ثبت$/ }));

    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(createCategory).not.toHaveBeenCalled();
  });

  it("deactivates and reactivates a category", async () => {
    renderPage();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: "غیرفعال کردن الکترونیک" }),
    );
    await waitFor(() =>
      expect(updateCategory).toHaveBeenCalledWith("electronics", {
        isActive: false,
      }),
    );

    await user.click(
      await screen.findByRole("button", { name: "فعال کردن هنر" }),
    );
    await waitFor(() =>
      expect(updateCategory).toHaveBeenCalledWith("art", { isActive: true }),
    );
  });

  it("cannot delete a category that has children or auctions", async () => {
    renderPage();
    const user = userEvent.setup();
    expect(
      await screen.findByRole("button", { name: "حذف الکترونیک" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "حذف هنر" })).toBeEnabled();

    await user.click(
      screen.getByRole("button", { name: "باز کردن الکترونیک" }),
    );
    expect(screen.getByRole("button", { name: "حذف موبایل" })).toBeDisabled();
  });

  it("deletes an empty category after confirmation", async () => {
    vi.mocked(deleteCategory).mockResolvedValue(undefined);
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "حذف هنر" }));
    await user.click(screen.getByRole("button", { name: /بله، حذف شود/ }));
    await waitFor(() => expect(deleteCategory).toHaveBeenCalledWith("art"));
  });

  it("moves a category down among its siblings by renumbering them", async () => {
    renderPage();
    const user = userEvent.setup();
    expect(
      await screen.findByRole("button", { name: "بالاتر بردن الکترونیک" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: /پایین.تر بردن هنر/ }),
    ).toBeDisabled();

    await user.click(
      screen.getByRole("button", { name: /پایین.تر بردن الکترونیک/ }),
    );
    await waitFor(() => {
      expect(updateCategory).toHaveBeenCalledWith("art", { position: 1 });
      expect(updateCategory).toHaveBeenCalledWith("electronics", {
        position: 2,
      });
    });
  });
});
