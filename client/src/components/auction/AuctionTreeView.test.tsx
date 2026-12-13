import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import AuctionTreeView from "./AuctionTreeView";
import { listAuctions } from "../../api/auctions";
import { makeAuction } from "../../test/fixtures";
import { sampleCategories } from "../../test/categories";

vi.mock("../../api/auctions", () => ({ listAuctions: vi.fn() }));

const page = (titles: string[]) => ({
  items: titles.map((title, i) => makeAuction({ id: i + 1, title })),
  page: 1,
  pageSize: 6,
  total: titles.length,
});

const renderView = () =>
  render(
    <MemoryRouter>
      <AuctionTreeView categories={sampleCategories} />
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.mocked(listAuctions).mockReset();
});

describe("AuctionTreeView", () => {
  it("lists the root categories collapsed and loads nothing yet", () => {
    renderView();
    expect(
      screen.getByRole("button", { name: /باز کردن الکترونیک/ }),
    ).toBeInTheDocument();
    expect(screen.queryByText("موبایل و تبلت")).not.toBeInTheDocument();
    expect(listAuctions).not.toHaveBeenCalled();
  });

  it("opens a branch to show its subcategories and a link to all its auctions", async () => {
    renderView();
    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: /باز کردن الکترونیک/ }),
    );

    expect(
      screen.getByRole("button", { name: /باز کردن موبایل و تبلت/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /مشاهده‌ی همه/ })).toHaveAttribute(
      "href",
      "/category/electronics",
    );
    expect(listAuctions).not.toHaveBeenCalled();
  });

  it("loads the first six auctions when a leaf is opened", async () => {
    vi.mocked(listAuctions).mockResolvedValue(page(["ساعت مچی کلاسیک"]));
    renderView();
    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: /باز کردن الکترونیک/ }),
    );
    await user.click(
      screen.getByRole("button", { name: /باز کردن موبایل و تبلت/ }),
    );
    await user.click(
      screen.getByRole("button", { name: /باز کردن گوشی موبایل/ }),
    );

    expect(await screen.findByText("ساعت مچی کلاسیک")).toBeInTheDocument();
    expect(listAuctions).toHaveBeenCalledWith(
      { category: "phones", sort: "newest", pageSize: 6 },
      expect.any(AbortSignal),
    );
  });

  it("says so when a leaf has no auctions", async () => {
    vi.mocked(listAuctions).mockResolvedValue(page([]));
    renderView();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /باز کردن هنر/ }));
    expect(
      await screen.findByText(/مزایده‌ای در این دسته نیست/),
    ).toBeInTheDocument();
  });

  it("shows a retry button when loading fails", async () => {
    vi.mocked(listAuctions).mockRejectedValue(new Error("خطا در بارگذاری"));
    renderView();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /باز کردن هنر/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "خطا در بارگذاری",
    );
    expect(
      screen.getByRole("button", { name: /تلاش دوباره/ }),
    ).toBeInTheDocument();
  });

  it("says so when there are no categories", () => {
    render(
      <MemoryRouter>
        <AuctionTreeView categories={[]} />
      </MemoryRouter>,
    );
    expect(screen.getByText(/دسته‌بندی‌ای وجود ندارد/)).toBeInTheDocument();
  });
});
