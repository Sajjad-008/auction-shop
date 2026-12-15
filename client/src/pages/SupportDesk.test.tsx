import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import SupportDesk from "./SupportDesk";
import { listSupportTickets } from "../api/tickets";
import type { TicketSummary } from "../types";

vi.mock("../api/tickets", () => ({
  listSupportTickets: vi.fn(),
}));

const tickets: TicketSummary[] = [
  {
    id: 1,
    category: "technical",
    title: "Open ticket",
    status: "open",
    updatedAt: "2026-12-15T10:00:00.000Z",
    userName: "Ali",
  },
  {
    id: 2,
    category: "technical",
    title: "Answered ticket",
    status: "answered",
    updatedAt: "2026-12-15T11:00:00.000Z",
    userName: "Sara",
  },
];

const renderDesk = () =>
  render(
    <MemoryRouter>
      <SupportDesk />
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.mocked(listSupportTickets).mockReset().mockResolvedValue(tickets);
});

describe("SupportDesk", () => {
  it("loads and displays all support tickets", async () => {
    renderDesk();

    expect(await screen.findByText("Open ticket")).toBeInTheDocument();
    expect(screen.getByText("Answered ticket")).toBeInTheDocument();

    expect(screen.getByText("Ali")).toBeInTheDocument();
    expect(screen.getByText("Sara")).toBeInTheDocument();

    expect(listSupportTickets).toHaveBeenCalled();
  });

  it("filters tickets by open status", async () => {
    renderDesk();

    await screen.findByText("Open ticket");

    const buttons = screen.getAllByRole("button");
    await userEvent.setup().click(buttons[1]);

    expect(screen.getByText("Open ticket")).toBeInTheDocument();
    expect(screen.queryByText("Answered ticket")).not.toBeInTheDocument();
  });

  it("filters tickets by answered status", async () => {
    renderDesk();

    await screen.findByText("Open ticket");

    const buttons = screen.getAllByRole("button");
    await userEvent.setup().click(buttons[2]);

    expect(screen.getByText("Answered ticket")).toBeInTheDocument();
    expect(screen.queryByText("Open ticket")).not.toBeInTheDocument();
  });

  it("shows an empty state when the selected status has no tickets", async () => {
    renderDesk();

    await screen.findByText("Open ticket");

    const buttons = screen.getAllByRole("button");
    await userEvent.setup().click(buttons[3]);

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("refreshes the ticket list", async () => {
    renderDesk();

    await screen.findByText("Open ticket");

    const buttons = screen.getAllByRole("button");
    const refreshButton = buttons[4];

    await userEvent.setup().click(refreshButton);

    await waitFor(() => {
      expect(listSupportTickets).toHaveBeenCalledTimes(2);
    });
  });

  it("navigates to the selected ticket", async () => {
    renderDesk();

    const ticketLink = await screen.findByRole("link", {
      name: /Open ticket/,
    });

    expect(ticketLink).toHaveAttribute("href", "/support/1");
  });
});
