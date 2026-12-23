import { apiFetch } from "./client";
import type { ModerationTerm, TermKind } from "../types";

export const listTerms = async (signal?: AbortSignal) =>
  (
    await apiFetch<{ items: ModerationTerm[] }>("/admin/moderation/terms", {
      signal,
    })
  ).items;

export const addTerm = async (kind: TermKind, term: string) =>
  (
    await apiFetch<{ term: ModerationTerm }>("/admin/moderation/terms", {
      method: "POST",
      body: { kind, term },
    })
  ).term;

export const deleteTerm = (id: number) =>
  apiFetch<void>(`/admin/moderation/terms/${id}`, { method: "DELETE" });
