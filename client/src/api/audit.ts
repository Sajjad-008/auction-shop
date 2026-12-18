import { apiFetch } from "./client";
import type { AuditEntry } from "../types";

export const listAudit = async (signal?: AbortSignal) =>
  (await apiFetch<{ items: AuditEntry[] }>("/admin/audit", { signal })).items;
