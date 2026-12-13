import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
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
  position: 1,
  childCount: 0,
  auctionCount: 0,
  ...overrides,
});

const list: AdminCategory[] = [
  item({ slug: "electronics", name: "الکترونیک", childCount: 1 }),
  item({
    slug: "mobile",
    name: "موبایل",
    parentSlug: "electronics",
    depth: 2,
    auctionCount: 4,
  }),
  item({ slug: "art", name: "هنر", isActive: false }),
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
  vi.mocked(updateCategory).mockReset();
  vi.mocked(deleteCategory).mockReset();
});

describe("AdminCategories", () => {
  it("shows every category and marks the inactive ones", async () => {
    renderPage();

    expect(await screen.findByText("الکترونیک")).toBeInTheDocument();
    expect(screen.getByText("موبایل")).toBeInTheDocument();

    expect(
      within(screen.getByText("هنر").parentElement!).getByText("غیرفعال"),
    ).toBeInTheDocument();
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
        name: /افزودن زیرشاخه به الکترونیک/,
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
    vi.mocked(updateCategory).mockResolvedValue(item({}));

    renderPage();
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole("button", {
        name: /غیرفعال کردن الکترونیک/,
      }),
    );

    await waitFor(() =>
      expect(updateCategory).toHaveBeenCalledWith("electronics", {
        isActive: false,
      }),
    );

    await user.click(
      await screen.findByRole("button", { name: /فعال کردن هنر/ }),
    );

    await waitFor(() =>
      expect(updateCategory).toHaveBeenCalledWith("art", {
        isActive: true,
      }),
    );
  });

  it("cannot delete a category that has children or auctions", async () => {
    renderPage();

    expect(
      await screen.findByRole("button", { name: /حذف الکترونیک/ }),
    ).toBeDisabled();

    expect(screen.getByRole("button", { name: /حذف موبایل/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /حذف هنر/ })).toBeEnabled();
  });

  it("deletes an empty category after confirmation", async () => {
    vi.mocked(deleteCategory).mockResolvedValue(undefined);

    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: /حذف هنر/ }));
    await user.click(screen.getByRole("button", { name: /بله، حذف شود/ }));

    await waitFor(() => expect(deleteCategory).toHaveBeenCalledWith("art"));
  });
});
