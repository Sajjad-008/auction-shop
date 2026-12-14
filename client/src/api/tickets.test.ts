import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "./client";
import {
  addTicketMessage,
  createTicket,
  getTicket,
  listMyTickets,
  listSupportTickets,
  setTicketStatus,
  uploadTicketImage,
} from "./tickets";

vi.mock("./client", () => ({ apiFetch: vi.fn() }));

beforeEach(() => {
  vi.mocked(apiFetch).mockReset();
});

const lastPath = () => vi.mocked(apiFetch).mock.calls[0][0];
const lastOptions = () => vi.mocked(apiFetch).mock.calls[0][1];

describe("ticket requests", () => {
  it("lists my tickets and unwraps them", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ items: [{ id: 1 }] });
    await expect(listMyTickets()).resolves.toEqual([{ id: 1 }]);
    expect(lastPath()).toBe("/tickets");
  });

  it("lists the tickets of the support desk, optionally by status", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ items: [] });
    await listSupportTickets();
    expect(lastPath()).toBe("/support/tickets");

    vi.mocked(apiFetch).mockReset();
    vi.mocked(apiFetch).mockResolvedValue({ items: [] });
    await listSupportTickets("open");
    expect(lastPath()).toBe("/support/tickets?status=open");
  });

  it("reads one ticket", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ ticket: { id: 4 } });
    await expect(getTicket(4)).resolves.toEqual({ id: 4 });
    expect(lastPath()).toBe("/tickets/4");
  });

  it("creates a ticket and returns it with the id of the first message", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ ticket: { id: 4 }, messageId: 9 });
    const input = {
      category: "technical" as const,
      title: "مشکل در ثبت پیشنهاد",
      message: "توضیح مشکل به‌صورت کامل",
    };
    await expect(createTicket(input)).resolves.toEqual({
      ticket: { id: 4 },
      messageId: 9,
    });
    expect(lastPath()).toBe("/tickets");
    expect(lastOptions()).toMatchObject({ method: "POST", body: input });
  });

  it("adds a message", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ ticket: { id: 4 }, messageId: 10 });
    await expect(addTicketMessage(4, "سلام")).resolves.toEqual({
      ticket: { id: 4 },
      messageId: 10,
    });
    expect(lastPath()).toBe("/tickets/4/messages");
    expect(lastOptions()).toMatchObject({
      method: "POST",
      body: { text: "سلام" },
    });
  });

  it("changes the status", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ ticket: { id: 4 } });
    await setTicketStatus(4, "closed");
    expect(lastPath()).toBe("/tickets/4/status");
    expect(lastOptions()).toMatchObject({
      method: "POST",
      body: { status: "closed" },
    });
  });

  it("uploads an image as a raw body", async () => {
    vi.mocked(apiFetch).mockResolvedValue(undefined);
    const blob = new Blob(["x"], { type: "image/jpeg" });
    await uploadTicketImage(4, 9, blob);
    expect(lastPath()).toBe("/tickets/4/messages/9/images");
    expect(lastOptions()).toMatchObject({ method: "PUT", rawBody: blob });
  });
});
