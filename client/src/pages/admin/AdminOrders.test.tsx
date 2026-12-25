import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import AdminOrders from "./AdminOrders";
import { listAdminOrders } from "../../api/stats";
import type { AdminOrder } from "../../types";

vi.mock("../../api/stats", () => ({ listAdminOrders: vi.fn() }));

const order = (overrides: Partial<AdminOrder>): AdminOrder => ({
  id: 1,
  auctionId: 5,
  title: "ساعت مچی کلاسیک",
  amount: 1_500_000,
  status: "awaiting_payment",
  dueAt: "2026-12-25T10:00:00.000Z",
  round: 1,
  winnerName: "علی رضایی",
  sellerName: "فروشنده نمونه",
  ...overrides,
});

const page = (items: AdminOrder[], extra: object = {}) => ({
  items,
  page: 1,
  pageSize: 20,
  total: items.length,
  ...extra,
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <AdminOrders />
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.mocked(listAdminOrders)
    .mockReset()
    .mockResolvedValue(
      page([order({}), order({ id: 2, status: "paid", title: "گوشی موبایل" })]),
    );
});

describe("AdminOrders", () => {
  it("lists the orders with both parties, the status and a link to the auction", async () => {
    renderPage();
    expect(await screen.findByText("ساعت مچی کلاسیک")).toBeInTheDocument();
    expect(screen.getAllByText("علی رضایی")).toHaveLength(2);
    expect(
      screen.getByText("در انتظار پرداخت", { selector: "span" }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("link", { name: /مشاهده‌ی مزایده/ })[0],
    ).toHaveAttribute("href", "/auction/5");
  });

  it("filters by status and goes back to the first page", async () => {
    renderPage();
    await userEvent
      .setup()
      .selectOptions(await screen.findByLabelText("وضعیت"), "paid");
    await waitFor(() =>
      expect(listAdminOrders).toHaveBeenLastCalledWith(
        { status: "paid", page: 1 },
        expect.any(AbortSignal),
      ),
    );
  });

  it("pages through the orders", async () => {
    vi.mocked(listAdminOrders).mockResolvedValue(
      page([order({})], { total: 45 }),
    );
    renderPage();
    const user = userEvent.setup();
    expect(await screen.findByText(/صفحه ۱ از ۳/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "صفحه‌ی بعد" }));
    await waitFor(() =>
      expect(listAdminOrders).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 2 }),
        expect.any(AbortSignal),
      ),
    );
  });

  it("says so when there are no orders", async () => {
    vi.mocked(listAdminOrders).mockResolvedValue(page([]));
    renderPage();
    expect(await screen.findByText(/سفارشی پیدا نشد/)).toBeInTheDocument();
  });
});
