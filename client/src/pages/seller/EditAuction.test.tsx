import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import EditAuction from "./EditAuction";
import { getAuction } from "../../api/auctions";
import { ApiError } from "../../api/client";
import { CategoriesProvider } from "../../hooks/useCategories";
import { makeAuction, minutesFromNow, NOW } from "../../test/fixtures";
import { sampleCategories } from "../../test/categories";
import type { AuctionDetail } from "../../types";

vi.mock("../../api/auctions", () => ({
  getAuction: vi.fn(),
  createAuction: vi.fn(),
  updateAuction: vi.fn(),
  addAuctionImage: vi.fn(),
  deleteAuctionImage: vi.fn(),
}));

vi.mock("../../components/auction/FavoriteButton", () => ({
  default: () => null,
}));

const detail = (overrides: Partial<AuctionDetail> = {}): AuctionDetail => ({
  ...makeAuction({
    id: 9,
    status: "rejected",
    endAt: null,
    category: "phones",
    title: "ساعت ردشده",
  }),
  description: "توضیحات کامل درباره‌ی این کالا که به اندازه‌ی کافی بلند است.",
  minNextBid: 1_000_000,
  isOwner: true,
  reviewReason: "مغایر با قوانین",
  myStatus: null,
  durationMinutes: 360,
  images: ["/api/v1/auctions/9/images/1"],
  imageStatuses: ["approved"],
  editedAt: null,
  bids: [],
  ...overrides,
});

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/seller/edit/9"]}>
      <CategoriesProvider
        value={{ categories: sampleCategories, reload: vi.fn() }}
      >
        <Routes>
          <Route path="/seller/edit/:id" element={<EditAuction />} />
        </Routes>
      </CategoriesProvider>
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.spyOn(Date, "now").mockReturnValue(NOW.getTime());

  vi.mocked(getAuction).mockReset().mockResolvedValue(detail());
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("EditAuction", () => {
  it("shows the earlier reason and the prefilled form of a rejected auction", async () => {
    renderPage();

    expect(await screen.findByLabelText("عنوان مزایده")).toHaveValue(
      "ساعت ردشده",
    );

    expect(screen.getByText(/مغایر با قوانین/)).toBeInTheDocument();

    expect(screen.getByLabelText("مدت مزایده")).toHaveValue("360");
  });

  it("clears a category that can no longer be chosen (not a leaf)", async () => {
    vi.mocked(getAuction).mockResolvedValue(
      detail({ category: "electronics" }),
    );

    renderPage();

    expect(await screen.findByLabelText("دسته‌بندی")).toHaveValue("");
  });

  it("refuses an auction that waits for review", async () => {
    vi.mocked(getAuction).mockResolvedValue(
      detail({ status: "pending_review" }),
    );

    renderPage();

    expect(await screen.findByText(/قابل ویرایش نیست/)).toBeInTheDocument();

    expect(screen.queryByLabelText("عنوان مزایده")).not.toBeInTheDocument();
  });

  it("refuses an auction that has ended", async () => {
    vi.mocked(getAuction).mockResolvedValue(
      detail({
        status: "running",
        endAt: minutesFromNow(-5),
      }),
    );

    renderPage();

    expect(
      await screen.findByText(/پایان‌یافته قابل ویرایش نیست/),
    ).toBeInTheDocument();
  });

  it("opens a running auction for editing with the schedule locked", async () => {
    vi.mocked(getAuction).mockResolvedValue(
      detail({
        status: "running",
        endAt: minutesFromNow(60),
        reviewReason: null,
        category: "phones",
      }),
    );

    renderPage();

    expect(await screen.findByLabelText("عنوان مزایده")).toHaveValue(
      "ساعت ردشده",
    );

    expect(screen.getByLabelText("مدت مزایده")).toBeDisabled();

    expect(screen.queryByText(/دلیل رد قبلی/)).not.toBeInTheDocument();
  });

  it("treats someone else's auction and missing auctions as not found", async () => {
    vi.mocked(getAuction).mockResolvedValue(detail({ isOwner: false }));

    renderPage();

    expect(await screen.findByText(/یافت نشد/)).toBeInTheDocument();
  });

  it("shows a not-found message for an unknown id", async () => {
    vi.mocked(getAuction).mockRejectedValue(
      new ApiError(
        404,
        "AUCTION_NOT_FOUND",
        "مزایده‌ای با این شناسه یافت نشد.",
      ),
    );

    renderPage();

    expect(await screen.findByText(/یافت نشد/)).toBeInTheDocument();
  });
});
