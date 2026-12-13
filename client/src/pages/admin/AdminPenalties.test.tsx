import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import AdminPenalties from "./AdminPenalties";
import {
  listAdminPenalties,
  listSuspendedUsers,
  reactivateUser,
  waivePenalty,
} from "../../api/penalties";
import type { AdminPenalty } from "../../types";

vi.mock("../../api/penalties", () => ({
  listAdminPenalties: vi.fn(),
  listSuspendedUsers: vi.fn(),
  waivePenalty: vi.fn(),
  reactivateUser: vi.fn(),
}));

const fine: AdminPenalty = {
  id: 3,
  auctionId: 5,
  auctionTitle: "ساعت مچی کلاسیک",
  amount: 200_000,
  ratePercent: 10,
  status: "unpaid",
  createdAt: "2026-12-20T10:00:00.000Z",
  paidAt: null,
  waiveReason: null,
  userId: 9,
  userName: "علی رضایی",
  userEmail: "ali@example.com",
};

const renderPage = () =>
  render(
    <MemoryRouter>
      <AdminPenalties />
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.mocked(listAdminPenalties).mockReset().mockResolvedValue([fine]);
  vi.mocked(listSuspendedUsers).mockReset().mockResolvedValue([]);
  vi.mocked(waivePenalty).mockReset();
  vi.mocked(reactivateUser).mockReset();
});

describe("AdminPenalties", () => {
  it("lists the fines with the user and the auction", async () => {
    renderPage();
    expect(await screen.findByText(/علی رضایی/)).toBeInTheDocument();
    expect(screen.getByText("ساعت مچی کلاسیک")).toBeInTheDocument();
  });

  it("needs a reason before waiving", async () => {
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /بخشودن/ }));
    await user.click(screen.getByRole("button", { name: /ثبت بخشودگی/ }));

    expect(screen.getByRole("alert")).toHaveTextContent(/دلیل/);
    expect(waivePenalty).not.toHaveBeenCalled();
  });

  it("waives a fine with a reason", async () => {
    vi.mocked(waivePenalty).mockResolvedValue({
      ...fine,
      status: "waived",
      waiveReason: "اشتباه سیستمی",
    });
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /بخشودن/ }));
    await user.type(screen.getByRole("textbox"), "اشتباه سیستمی");
    await user.click(screen.getByRole("button", { name: /ثبت بخشودگی/ }));

    await waitFor(() =>
      expect(waivePenalty).toHaveBeenCalledWith(3, "اشتباه سیستمی"),
    );
  });

  it("reactivates a suspended account", async () => {
    vi.mocked(listSuspendedUsers).mockResolvedValue([
      { id: 9, name: "علی رضایی", email: "ali@example.com" },
    ]);
    vi.mocked(reactivateUser).mockResolvedValue(undefined);
    renderPage();

    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /فعال‌سازی/ }));
    await waitFor(() => expect(reactivateUser).toHaveBeenCalledWith(9));
  });
});
