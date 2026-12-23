import { apiFetch } from "./client";
import type {
  Auction,
  AuctionDetail,
  ImageReviewStatus,
  MyBidItem,
  NewAuctionInput,
  PendingAuction,
  SellerAuction,
} from "../types";

export interface ListParams {
  category?: string;
  q?: string;
  status?: "running" | "ended";
  sort?: "end" | "newest" | "priceAsc" | "priceDesc" | "bids";
  page?: number;
  pageSize?: number;
}

export interface AuctionPage {
  items: Auction[];
  page: number;
  pageSize: number;
  total: number;
}

export interface BidReceipt {
  bid: { id: number; amount: number; at: string };
  auction: {
    id: number;
    currentPrice: number;
    minNextBid: number;
    bidCount: number;
    endAt: string;
  };
}

const buildQuery = (params: ListParams): string => {
  const entries: [string, string | number | undefined][] = [
    ["category", params.category],
    ["q", params.q],
    ["status", params.status],
    ["sort", params.sort],
    ["page", params.page],
    ["pageSize", params.pageSize],
  ];

  const search = new URLSearchParams();

  for (const [key, value] of entries) {
    if (value !== undefined && value !== "") {
      search.set(key, String(value));
    }
  }

  const text = search.toString();
  return text ? `?${text}` : "";
};

export const listAuctions = (params: ListParams = {}, signal?: AbortSignal) =>
  apiFetch<AuctionPage>(`/auctions${buildQuery(params)}`, { signal });

export const getAuction = async (id: number | string, signal?: AbortSignal) =>
  (
    await apiFetch<{ auction: AuctionDetail }>(`/auctions/${id}`, {
      signal,
    })
  ).auction;

export const placeBid = (
  auctionId: number,
  amount: number,
  idempotencyKey: string,
) =>
  apiFetch<BidReceipt>(`/auctions/${auctionId}/bids`, {
    method: "POST",
    body: { amount },
    headers: { "Idempotency-Key": idempotencyKey },
  });

export const createAuction = async (input: NewAuctionInput) =>
  (
    await apiFetch<{ auction: Auction }>("/auctions", {
      method: "POST",
      body: input,
    })
  ).auction;

export const updateAuction = async (id: number, input: NewAuctionInput) =>
  (
    await apiFetch<{ auction: Auction }>(`/auctions/${id}`, {
      method: "PUT",
      body: input,
    })
  ).auction;

export const deleteAuction = (id: number) =>
  apiFetch<void>(`/auctions/${id}`, { method: "DELETE" });

export const addAuctionImage = (id: number, image: Blob) =>
  apiFetch<{ position: number; status: ImageReviewStatus }>(
    `/auctions/${id}/images`,
    {
      method: "POST",
      rawBody: image,
    },
  );

export const deleteAuctionImage = (id: number, position: number) =>
  apiFetch<void>(`/auctions/${id}/images/${position}`, {
    method: "DELETE",
  });

export const listMyAuctions = async (signal?: AbortSignal) =>
  (
    await apiFetch<{ items: SellerAuction[] }>("/seller/auctions", {
      signal,
    })
  ).items;

export const listMyBids = async (signal?: AbortSignal) =>
  (await apiFetch<{ items: MyBidItem[] }>("/me/bids", { signal })).items;

export const listPending = async (signal?: AbortSignal) =>
  (
    await apiFetch<{ items: PendingAuction[] }>("/admin/auctions/pending", {
      signal,
    })
  ).items;

export const decide = async (
  id: number,
  decision: { decision: "approve" | "reject"; reason?: string },
) =>
  (
    await apiFetch<{ auction: Auction }>(`/admin/auctions/${id}/decision`, {
      method: "POST",
      body: decision,
    })
  ).auction;
