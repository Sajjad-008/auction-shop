import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Outlet, Route, Routes } from "react-router-dom";
import TicketChat from "./TicketChat";
import { addTicketMessage, getTicket, setTicketStatus } from "../api/tickets";
import { ApiError } from "../api/client";
import type { AppContext, Role, TicketDetail } from "../types";

vi.mock("../api/tickets", () => ({
  getTicket: vi.fn(),
  addTicketMessage: vi.fn(),
  uploadTicketImage: vi.fn(),
  setTicketStatus: vi.fn(),
}));

const ticket = (overrides: Partial<TicketDetail> = {}): TicketDetail => ({
  id: 7,
  category: "technical",
  title: "مشکل در ثبت پیشنهاد",
  status: "open",
  createdAt: "2026-12-14T10:00:00.000Z",
  updatedAt: "2026-12-14T10:05:00.000Z",
  userName: "علی رضایی",
  messages: [
    {
      id: 1,
      fromSupport: false,
      authorName: "علی رضایی",
      text: "پیام اول کاربر",
      images: [],
      at: "2026-12-14T10:00:00.000Z",
    },
    {
      id: 2,
      fromSupport: true,
      authorName: "پشتیبان نمونه",
      text: "پاسخ پشتیبان",
      images: [],
      at: "2026-12-14T10:05:00.000Z",
    },
  ],
  ...overrides,
});

const renderChat = (role: Role) => {
  const context = {
    user: {
      name: role === "support" ? "پشتیبان نمونه" : "علی رضایی",
      email: "x@example.com",
      role,
    },
    notify: vi.fn(),
  } as unknown as AppContext;
  render(
    <MemoryRouter initialEntries={["/support/7"]}>
      <Routes>
        <Route element={<Outlet context={context} />}>
          <Route path="/support/:id" element={<TicketChat />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
};

beforeEach(() => {
  vi.mocked(getTicket).mockReset().mockResolvedValue(ticket());
  vi.mocked(addTicketMessage)
    .mockReset()
    .mockResolvedValue({ ticket: ticket(), messageId: 3 });
  vi.mocked(setTicketStatus).mockReset().mockResolvedValue(ticket());
});

describe("TicketChat for the ticket owner", () => {
  it("shows the title, the status and both sides of the conversation", async () => {
    renderChat("buyer");
    expect(await screen.findByText("مشکل در ثبت پیشنهاد")).toBeInTheDocument();
    expect(screen.getByText("پیام اول کاربر")).toBeInTheDocument();
    expect(screen.getByText("پاسخ پشتیبان")).toBeInTheDocument();
    expect(screen.getByText("شما")).toBeInTheDocument();
    expect(screen.getByText("پشتیبان")).toBeInTheDocument();
  });

  it("sends a reply and reloads the conversation", async () => {
    renderChat("buyer");
    const user = userEvent.setup();
    await user.type(
      await screen.findByRole("textbox", { name: /پیام/ }),
      "متن پاسخ من",
    );
    await user.click(screen.getByRole("button", { name: /ارسال/ }));

    await waitFor(() =>
      expect(addTicketMessage).toHaveBeenCalledWith(7, "متن پاسخ من"),
    );
    await waitFor(() => expect(getTicket).toHaveBeenCalledTimes(2));
  });

  it("does not call the server for a message that is too short", async () => {
    renderChat("buyer");
    const user = userEvent.setup();
    await user.type(await screen.findByRole("textbox", { name: /پیام/ }), "a");
    await user.click(screen.getByRole("button", { name: /ارسال/ }));
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(addTicketMessage).not.toHaveBeenCalled();
  });

  it("closes a ticket", async () => {
    renderChat("buyer");
    await userEvent
      .setup()
      .click(await screen.findByRole("button", { name: /بستن تیکت/ }));
    await waitFor(() =>
      expect(setTicketStatus).toHaveBeenCalledWith(7, "closed"),
    );
  });

  it("offers to reopen a closed ticket instead of the reply form", async () => {
    vi.mocked(getTicket).mockResolvedValue(ticket({ status: "closed" }));
    renderChat("buyer");
    const user = userEvent.setup();
    expect(await screen.findByText("مشکل در ثبت پیشنهاد")).toBeInTheDocument();
    expect(
      screen.queryByRole("textbox", { name: /پیام/ }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /باز کردن دوباره/ }));
    await waitFor(() =>
      expect(setTicketStatus).toHaveBeenCalledWith(7, "open"),
    );
  });

  it("says so when the ticket does not exist", async () => {
    vi.mocked(getTicket).mockRejectedValue(
      new ApiError(404, "TICKET_NOT_FOUND", "تیکت مورد نظر یافت نشد."),
    );
    renderChat("buyer");
    expect(await screen.findByText(/تیکت.*یافت نشد/)).toBeInTheDocument();
  });
});

describe("TicketChat for a support agent", () => {
  it("shows the user as the other side and lets support close but not reopen", async () => {
    renderChat("support");
    expect(await screen.findByText("پیام اول کاربر")).toBeInTheDocument();
    expect(screen.getAllByText("علی رضایی").length).toBeGreaterThan(0);
    expect(
      screen.getByRole("button", { name: /بستن تیکت/ }),
    ).toBeInTheDocument();
  });

  it("does not offer to reopen a closed ticket", async () => {
    vi.mocked(getTicket).mockResolvedValue(ticket({ status: "closed" }));
    renderChat("support");
    expect(await screen.findByText("مشکل در ثبت پیشنهاد")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /باز کردن دوباره/ }),
    ).not.toBeInTheDocument();
  });
});
