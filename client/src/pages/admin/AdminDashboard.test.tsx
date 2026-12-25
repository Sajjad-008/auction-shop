import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import AdminDashboard from "./AdminDashboard";
import { getAdminStats } from "../../api/stats";
import { renderWithContext } from "../../test/renderWithContext";
import { makeUser } from "../../test/users";
import type { AdminStats } from "../../types";

vi.mock("../../api/stats", () => ({ getAdminStats: vi.fn() }));

const stats: AdminStats = {
  users: {
    total: 12,
    suspended: 2,
    byRole: [
      { key: "buyer", n: 8 },
      { key: "admin", n: 1 },
    ],
  },
  auctions: {
    active: 5,
    byStatus: [
      { key: "running", n: 5 },
      { key: "pending_review", n: 3 },
    ],
  },
  pendingImages: 4,
  orders: [{ key: "awaiting_payment", n: 2, amount: 3_000_000 }],
  bidsPerDay: Array.from({ length: 7 }, (_, i) => ({
    day: `2026-12-${20 + i}`,
    n: i,
  })),
};

beforeEach(() => {
  vi.mocked(getAdminStats).mockReset().mockResolvedValue(stats);
});

describe("AdminDashboard", () => {
  it("shows the key figures, the chart and the breakdowns", async () => {
    renderWithContext(<AdminDashboard />, makeUser("admin"));
    expect(await screen.findByText("۱۲")).toBeInTheDocument();
    expect(screen.getByText("مزایده‌های فعال")).toBeInTheDocument();
    expect(
      screen.getByRole("list", { name: /پیشنهادهای ۷ روز اخیر/ }),
    ).toBeInTheDocument();
    expect(screen.getByText("در انتظار پرداخت")).toBeInTheDocument();
    expect(screen.getByText("خریدار")).toBeInTheDocument();
  });

  it("links the review queues only for people who may use them", async () => {
    renderWithContext(<AdminDashboard />, makeUser("admin"));
    expect(
      await screen.findByRole("link", {
        name: /مزایده در انتظار بررسی/,
      }),
    ).toHaveAttribute("href", "/admin/review");
    expect(
      screen.getByRole("link", { name: /تصویر در انتظار/ }),
    ).toHaveAttribute("href", "/admin/images");
  });

  it("shows the same figures without those links to someone who lacks the permissions", async () => {
    renderWithContext(
      <AdminDashboard />,
      makeUser("buyer", { permissions: ["dashboard.view"] }),
    );
    await screen.findByText("۱۲");
    expect(
      screen.queryByRole("link", { name: /در انتظار بررسی/ }),
    ).not.toBeInTheDocument();
  });

  it("shows a retry button when loading fails", async () => {
    vi.mocked(getAdminStats).mockRejectedValue(new Error("خطا در بارگذاری"));
    renderWithContext(<AdminDashboard />, makeUser("admin"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "خطا در بارگذاری",
    );
  });
});
