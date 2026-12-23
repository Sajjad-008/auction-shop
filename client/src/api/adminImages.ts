import { apiFetch } from "./client";
import type { AdminImage } from "../types";

export const listAdminImages = async (
  status: "pending" | "rejected",
  signal?: AbortSignal,
) =>
  (
    await apiFetch<{ items: AdminImage[] }>(`/admin/images?status=${status}`, {
      signal,
    })
  ).items;

export const decideImage = async (
  id: number,
  decision: { decision: "approve" | "reject"; reason?: string },
) =>
  (
    await apiFetch<{ image: AdminImage }>(`/admin/images/${id}/decision`, {
      method: "POST",
      body: decision,
    })
  ).image;

export const removeAuction = (id: number, reason: string) =>
  apiFetch<unknown>(`/admin/auctions/${id}/remove`, {
    method: "POST",
    body: { reason },
  }).then(() => undefined);
