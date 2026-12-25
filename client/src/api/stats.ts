import { apiFetch } from "./client";
import type { AdminOrder, AdminStats, BuyerStats, SellerStats } from "../types";

export const getAdminStats = (signal?: AbortSignal) =>
  apiFetch<AdminStats>("/admin/stats", { signal });
export const getSellerStats = (signal?: AbortSignal) =>
  apiFetch<SellerStats>("/seller/stats", { signal });
export const getBuyerStats = (signal?: AbortSignal) =>
  apiFetch<BuyerStats>("/me/stats", { signal });

export interface OrderQuery {
  status?: string;
  page?: number;
}

export const listAdminOrders = (
  params: OrderQuery = {},
  signal?: AbortSignal,
) => {
  const search = new URLSearchParams();
  if (params.status) search.set("status", params.status);
  if (params.page) search.set("page", String(params.page));
  const text = search.toString();
  return apiFetch<{
    items: AdminOrder[];
    page: number;
    pageSize: number;
    total: number;
  }>(`/admin/orders${text ? `?${text}` : ""}`, { signal });
};
