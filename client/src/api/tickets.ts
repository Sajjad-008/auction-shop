import { apiFetch } from "./client";
import type {
  NewTicketInput,
  TicketDetail,
  TicketStatus,
  TicketSummary,
} from "../types";

export const listMyTickets = async (signal?: AbortSignal) =>
  (await apiFetch<{ items: TicketSummary[] }>("/tickets", { signal })).items;

export const listSupportTickets = async (
  status?: TicketStatus,
  signal?: AbortSignal,
) =>
  (
    await apiFetch<{ items: TicketSummary[] }>(
      `/support/tickets${status ? `?status=${status}` : ""}`,
      { signal },
    )
  ).items;

export const getTicket = async (id: number | string, signal?: AbortSignal) =>
  (await apiFetch<{ ticket: TicketDetail }>(`/tickets/${id}`, { signal }))
    .ticket;

export const createTicket = (input: NewTicketInput) =>
  apiFetch<{ ticket: TicketDetail; messageId: number }>("/tickets", {
    method: "POST",
    body: input,
  });

export const addTicketMessage = (id: number, text: string) =>
  apiFetch<{ ticket: TicketDetail; messageId: number }>(
    `/tickets/${id}/messages`,
    {
      method: "POST",
      body: { text },
    },
  );

export const setTicketStatus = async (id: number, status: "open" | "closed") =>
  (
    await apiFetch<{ ticket: TicketDetail }>(`/tickets/${id}/status`, {
      method: "POST",
      body: { status },
    })
  ).ticket;

export const uploadTicketImage = (
  ticketId: number,
  messageId: number,
  image: Blob,
) =>
  apiFetch<void>(`/tickets/${ticketId}/messages/${messageId}/images`, {
    method: "PUT",
    rawBody: image,
  });
