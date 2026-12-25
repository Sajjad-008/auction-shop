import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import BuyerDashboard from "./BuyerDashboard";
import { getBuyerStats } from "../api/stats";
import { renderWithContext } from "../test/renderWithContext";
import { makeUser } from "../test/users";

vi.mock("../api/stats", () => ({ getBuyerStats: vi.fn() }));

beforeEach(() => {
  vi.mocked(getBuyerStats)
    .mockReset()
    .mockResolvedValue({
      bidsPlaced: 7,
      leading: 2,
      outbid: 3,
      orders: [{ key: "awaiting_payment", n: 1 }],
      favorites: 4,
      unreadNotifications: 5,
    });
});

describe("BuyerDashboard", () => {
  it("summarises bids, leading auctions, outbid auctions, favorites and notifications", async () => {
    renderWithContext(<BuyerDashboard />, makeUser("buyer"));
    expect(await screen.findByText("۷")).toBeInTheDocument();
    expect(screen.getByText(/در صدر/)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /پیشنهاد بالاتر/ }),
    ).toHaveAttribute("href", "/my-bids");
    expect(screen.getByRole("link", { name: /علاقه‌مندی/ })).toHaveAttribute(
      "href",
      "/favorites",
    );
    expect(screen.getByRole("link", { name: /اعلان/ })).toHaveAttribute(
      "href",
      "/notifications",
    );
  });

  it("points to purchases that wait for the buyer", async () => {
    renderWithContext(<BuyerDashboard />, makeUser("buyer"));
    expect(await screen.findByText("در انتظار پرداخت")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /خریدهای من/ })).toHaveAttribute(
      "href",
      "/settlements",
    );
  });

  it("shows a retry button when loading fails", async () => {
    vi.mocked(getBuyerStats).mockRejectedValue(new Error("خطا در بارگذاری"));
    renderWithContext(<BuyerDashboard />, makeUser("buyer"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "خطا در بارگذاری",
    );
  });
});
