import { apiFetch } from "./client";
import type { PaymentInfo, Settlement, ShippingAddress } from "../types";

export const listMySettlements = async (signal?: AbortSignal) =>
  (await apiFetch<{ items: Settlement[] }>("/me/settlements", { signal }))
    .items;

export const listSellerSettlements = async (signal?: AbortSignal) =>
  (await apiFetch<{ items: Settlement[] }>("/seller/settlements", { signal }))
    .items;

export const getSettlement = async (
  id: number | string,
  signal?: AbortSignal,
) =>
  (await apiFetch<{ settlement: Settlement }>(`/settlements/${id}`, { signal }))
    .settlement;

export const saveAddress = async (id: number, address: ShippingAddress) =>
  (
    await apiFetch<{ settlement: Settlement }>(`/settlements/${id}/address`, {
      method: "PUT",
      body: address,
    })
  ).settlement;

export const startPayment = (id: number) =>
  apiFetch<{ paymentRef: string; paymentUrl: string }>(
    `/settlements/${id}/pay`,
    {
      method: "POST",
    },
  );

export const getPayment = async (reference: string, signal?: AbortSignal) =>
  (
    await apiFetch<{ payment: PaymentInfo }>(`/payments/${reference}`, {
      signal,
    })
  ).payment;

export const submitPaymentResult = (
  reference: string,
  outcome: "success" | "failure",
) =>
  apiFetch<{
    status: "succeeded" | "failed";
    settlementId: number | null;
    penaltyId: number | null;
  }>(`/payments/${reference}/result`, { method: "POST", body: { outcome } });

export const shipSettlement = async (id: number) =>
  (
    await apiFetch<{ settlement: Settlement }>(`/settlements/${id}/ship`, {
      method: "POST",
    })
  ).settlement;

export const confirmSettlement = async (id: number) =>
  (
    await apiFetch<{ settlement: Settlement }>(`/settlements/${id}/confirm`, {
      method: "POST",
    })
  ).settlement;
