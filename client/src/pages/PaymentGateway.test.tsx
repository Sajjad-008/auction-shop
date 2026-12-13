import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import PaymentGateway from "./PaymentGateway";
import { getPayment, submitPaymentResult } from "../api/settlements";
import { ApiError } from "../api/client";

vi.mock("../api/settlements", () => ({
  getPayment: vi.fn(),
  submitPaymentResult: vi.fn(),
}));

const payment = {
  reference: "abc-12345",
  amount: 2_000_000,
  status: "pending" as const,
  auctionTitle: "ساعت مچی کلاسیک",
  kind: "settlement" as const,
  settlementId: 7 as number | null,
  penaltyId: null as number | null,
};

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/pay/abc-12345"]}>
      <Routes>
        <Route path="/pay/:ref" element={<PaymentGateway />} />
        <Route path="/settlements/:id" element={<p>صفحه‌ی خرید</p>} />
        <Route path="/penalties" element={<p>صفحه‌ی جریمه‌ها</p>} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.mocked(getPayment).mockReset();
  vi.mocked(submitPaymentResult).mockReset();
  vi.mocked(getPayment).mockResolvedValue(payment);
});

describe("PaymentGateway", () => {
  it("shows the amount and the auction, and says it is a simulation", async () => {
    renderPage();
    expect(await screen.findByText("ساعت مچی کلاسیک")).toBeInTheDocument();
    expect(screen.getByText(/نمایشی/)).toBeInTheDocument();
    expect(screen.getByText(/تومان/)).toBeInTheDocument();
  });

  it("reports a successful payment and returns to the purchase page", async () => {
    vi.mocked(submitPaymentResult).mockResolvedValue({
      status: "succeeded",
      settlementId: 7,
      penaltyId: null,
    });
    renderPage();

    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: /پرداخت موفق/ }),
    );

    await waitFor(() =>
      expect(submitPaymentResult).toHaveBeenCalledWith("abc-12345", "success"),
    );
    expect(await screen.findByText("صفحه‌ی خرید")).toBeInTheDocument();
  });

  it("reports a failed payment", async () => {
    vi.mocked(submitPaymentResult).mockResolvedValue({
      status: "failed",
      settlementId: 7,
      penaltyId: null,
    });
    renderPage();

    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: /پرداخت ناموفق/ }),
    );

    await waitFor(() =>
      expect(submitPaymentResult).toHaveBeenCalledWith("abc-12345", "failure"),
    );
    expect(await screen.findByText("صفحه‌ی خرید")).toBeInTheDocument();
  });

  it("returns to the fines page after paying a fine", async () => {
    vi.mocked(getPayment).mockResolvedValue({
      ...payment,
      kind: "penalty",
      settlementId: null,
      penaltyId: 3,
    });
    vi.mocked(submitPaymentResult).mockResolvedValue({
      status: "succeeded",
      settlementId: null,
      penaltyId: 3,
    });
    renderPage();

    expect(await screen.findByText(/جریمه/)).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: /پرداخت موفق/ }),
    );

    expect(await screen.findByText("صفحه‌ی جریمه‌ها")).toBeInTheDocument();
  });

  it("shows the server message and stays on the page when the result is rejected", async () => {
    vi.mocked(submitPaymentResult).mockRejectedValue(
      new ApiError(
        409,
        "DEADLINE_PASSED",
        "مهلت پرداخت این سفارش به پایان رسیده است.",
      ),
    );
    renderPage();

    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: /پرداخت موفق/ }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(/مهلت پرداخت/);
    expect(screen.queryByText("صفحه‌ی خرید")).not.toBeInTheDocument();
  });

  it("does not offer the buttons for a payment that is already closed", async () => {
    vi.mocked(getPayment).mockResolvedValue({
      ...payment,
      status: "succeeded",
    });
    renderPage();
    expect(await screen.findByText("ساعت مچی کلاسیک")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /پرداخت موفق/ }),
    ).not.toBeInTheDocument();
  });
});
