import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import Penalties from "./Penalties";
import { listMyPenalties, startPenaltyPayment } from "../api/penalties";
import { ApiError } from "../api/client";
import type { Penalty } from "../types";

vi.mock("../api/penalties", () => ({
  listMyPenalties: vi.fn(),
  startPenaltyPayment: vi.fn(),
}));

const penalty = (overrides: Partial<Penalty> = {}): Penalty => ({
  id: 1,
  auctionId: 5,
  auctionTitle: "ساعت مچی کلاسیک",
  amount: 200_000,
  ratePercent: 10,
  status: "unpaid",
  createdAt: "2026-12-20T10:00:00.000Z",
  paidAt: null,
  waiveReason: null,
  ...overrides,
});

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/penalties"]}>
      <Routes>
        <Route path="/penalties" element={<Penalties />} />
        <Route path="/pay/:ref" element={<p>درگاه نمایشی</p>} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.mocked(listMyPenalties).mockReset();
  vi.mocked(startPenaltyPayment).mockReset();
});

describe("Penalties", () => {
  it("says so when there are no fines", async () => {
    vi.mocked(listMyPenalties).mockResolvedValue([]);
    renderPage();
    expect(await screen.findByText(/جریمه‌ای ندارید/)).toBeInTheDocument();
  });

  it("shows an unpaid fine with its amount and a pay button", async () => {
    vi.mocked(listMyPenalties).mockResolvedValue([penalty()]);
    renderPage();
    expect(await screen.findByText("ساعت مچی کلاسیک")).toBeInTheDocument();
    expect(screen.getByText(/تومان/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /پرداخت جریمه/ }),
    ).toBeInTheDocument();
  });

  it("starts the payment and goes to the gateway page", async () => {
    vi.mocked(listMyPenalties).mockResolvedValue([penalty({ id: 4 })]);
    vi.mocked(startPenaltyPayment).mockResolvedValue({
      paymentRef: "ref-12345",
      paymentUrl: "/pay/ref-12345",
    });
    renderPage();

    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: /پرداخت جریمه/ }),
    );

    await waitFor(() => expect(startPenaltyPayment).toHaveBeenCalledWith(4));
    expect(await screen.findByText("درگاه نمایشی")).toBeInTheDocument();
  });

  it("shows the server message when the payment cannot start", async () => {
    vi.mocked(listMyPenalties).mockResolvedValue([penalty()]);
    vi.mocked(startPenaltyPayment).mockRejectedValue(
      new ApiError(409, "ALREADY_PAID", "این سفارش پیش‌تر پرداخت شده است."),
    );
    renderPage();

    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: /پرداخت جریمه/ }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(/پیش‌تر پرداخت/);
  });

  it("offers no pay button for paid and waived fines and shows the waiver reason", async () => {
    vi.mocked(listMyPenalties).mockResolvedValue([
      penalty({ id: 1, status: "paid", paidAt: "2026-12-21T10:00:00.000Z" }),
      penalty({ id: 2, status: "waived", waiveReason: "اختلال در درگاه" }),
    ]);
    renderPage();
    expect(await screen.findByText(/اختلال در درگاه/)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /پرداخت جریمه/ }),
    ).not.toBeInTheDocument();
  });
});
