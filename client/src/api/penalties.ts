import { apiFetch } from "./client";
import type { AdminPenalty, Penalty, SuspendedUser } from "../types";

export const listMyPenalties = async (signal?: AbortSignal) =>
  (await apiFetch<{ items: Penalty[] }>("/me/penalties", { signal })).items;

export const startPenaltyPayment = (id: number) =>
  apiFetch<{ paymentRef: string; paymentUrl: string }>(`/penalties/${id}/pay`, {
    method: "POST",
  });

export const listAdminPenalties = async (signal?: AbortSignal) =>
  (await apiFetch<{ items: AdminPenalty[] }>("/admin/penalties", { signal }))
    .items;

export const waivePenalty = async (id: number, reason: string) =>
  (
    await apiFetch<{ penalty: AdminPenalty }>(`/admin/penalties/${id}/waive`, {
      method: "POST",
      body: { reason },
    })
  ).penalty;

export const listSuspendedUsers = async (signal?: AbortSignal) =>
  (
    await apiFetch<{ items: SuspendedUser[] }>("/admin/users/suspended", {
      signal,
    })
  ).items;

export const reactivateUser = (id: number) =>
  apiFetch<{ ok: boolean }>(`/admin/users/${id}/reactivate`, {
    method: "POST",
  }).then(() => undefined);
