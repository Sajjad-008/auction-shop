import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import SupportDesk from "./SupportDesk";
import { listSupportTickets } from "../api/tickets";
import type { TicketSummary } from "../types";

vi.mock("../api/tickets", () => ({ listSupportTickets: vi.fn() }));

const row = (overrides: Partial<TicketSummary>): TicketSummary => ({
  id: 1,
  category: "technical",
  title: "مشکل در ثبت پیشنهاد",
  status: "open",
  createdAt: "2026-12-14T10:00:00.000Z",
  updatedAt: "2026-12-14T10:00:00.000Z",
  userName: "علی رضایی",
  ...overrides,
});

const rows = [
  row({ id: 1, title: "تیکت باز", status: "open" }),
  row({
    id: 2,
    title: "تیکت پاسخ‌داده",
    status: "answered",
    userName: "مریم احمدی",
  }),
  row({ id: 3, title: "تیکت بسته", status: "closed" }),
];

const renderDesk = () =>
  render(
    <MemoryRouter>
      <SupportDesk />
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.mocked(listSupportTickets).mockReset().mockResolvedValue(rows);
});

describe("SupportDesk", () => {
  it("lists every ticket with the user and links to the conversation", async () => {
    renderDesk();
    expect(await screen.findByText("تیکت باز")).toBeInTheDocument();
    expect(screen.getByText("مریم احمدی")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /تیکت باز/ })).toHaveAttribute(
      "href",
      "/support/1",
    );
  });

  it("shows the number of tickets in each tab", async () => {
    renderDesk();
    expect(
      await screen.findByRole("button", { name: /در انتظار پاسخ \(۱\)/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /همه \(۳\)/ }),
    ).toBeInTheDocument();
  });

  it("filters by tab", async () => {
    renderDesk();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: /در انتظار پاسخ/ }),
    );
    expect(screen.getByText("تیکت باز")).toBeInTheDocument();
    expect(screen.queryByText("تیکت بسته")).not.toBeInTheDocument();
  });

  it("says so when there are no tickets", async () => {
    vi.mocked(listSupportTickets).mockResolvedValue([]);
    renderDesk();
    expect(await screen.findByText(/تیکتی وجود ندارد/)).toBeInTheDocument();
  });
});
