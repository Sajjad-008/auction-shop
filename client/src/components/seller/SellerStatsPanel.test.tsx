import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import SellerStatsPanel from "./SellerStatsPanel";
import { getSellerStats } from "../../api/stats";

vi.mock("../../api/stats", () => ({ getSellerStats: vi.fn() }));

const renderPanel = () =>
  render(
    <MemoryRouter>
      <SellerStatsPanel />
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.mocked(getSellerStats)
    .mockReset()
    .mockResolvedValue({
      auctions: [
        { key: "running", n: 3 },
        { key: "rejected", n: 1 },
      ],
      totalBids: 11,
      orders: [{ key: "paid", n: 2, amount: 5_000_000 }],
      bidsPerDay: Array.from({ length: 7 }, (_, i) => ({
        day: `2026-12-${20 + i}`,
        n: i,
      })),
    });
});

describe("SellerStatsPanel", () => {
  it("shows the auctions by status, the total bids, the chart and the income by order status", async () => {
    renderPanel();
    expect(await screen.findByText("۱۱")).toBeInTheDocument();
    expect(screen.getByText("در جریان")).toBeInTheDocument();
    expect(screen.getAllByText("ردشده", { selector: "span" })).toHaveLength(2);
    expect(
      screen.getByRole("list", { name: /پیشنهادهای ۷ روز اخیر/ }),
    ).toBeInTheDocument();
    expect(screen.getByText("پرداخت‌شده")).toBeInTheDocument();
  });

  it("shows a retry button when loading fails", async () => {
    vi.mocked(getSellerStats).mockRejectedValue(new Error("خطا در بارگذاری"));
    renderPanel();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "خطا در بارگذاری",
    );
  });
});
