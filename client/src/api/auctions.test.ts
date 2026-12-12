import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "./client";
import {
  createAuction,
  decide,
  deleteAuction,
  getAuction,
  listAuctions,
  listMyAuctions,
  listMyBids,
  listPending,
  placeBid,
  uploadAuctionImage,
} from "./auctions";

vi.mock("./client", () => ({ apiFetch: vi.fn() }));

beforeEach(() => {
  vi.mocked(apiFetch).mockReset();
});

const lastPath = () => vi.mocked(apiFetch).mock.calls[0][0];
const lastOptions = () => vi.mocked(apiFetch).mock.calls[0][1];

describe("listAuctions", () => {
  it("calls the plain path without parameters", async () => {
    vi.mocked(apiFetch).mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 12,
      total: 0,
    });
    await listAuctions();
    expect(lastPath()).toBe("/auctions");
  });

  it("skips empty parameters and keeps the order stable", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ items: [] });
    await listAuctions({ category: "art", q: "", status: undefined, page: 2 });
    expect(lastPath()).toBe("/auctions?category=art&page=2");
  });

  it("encodes Persian search text", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ items: [] });
    await listAuctions({ q: "ساعت" });
    expect(lastPath()).toBe(`/auctions?q=${encodeURIComponent("ساعت")}`);
  });

  it("returns the page returned by the server", async () => {
    const page = { items: [], page: 1, pageSize: 12, total: 0 };
    vi.mocked(apiFetch).mockResolvedValue(page);
    await expect(listAuctions()).resolves.toBe(page);
  });
});

describe("getAuction", () => {
  it("unwraps the auction", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ auction: { id: 5 } });
    await expect(getAuction(5)).resolves.toEqual({ id: 5 });
    expect(lastPath()).toBe("/auctions/5");
  });
});

describe("placeBid", () => {
  it("posts the amount with the idempotency key", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ bid: { id: 1 } });
    await placeBid(5, 1_500_000, "key-12345");
    expect(lastPath()).toBe("/auctions/5/bids");
    expect(lastOptions()).toMatchObject({
      method: "POST",
      body: { amount: 1_500_000 },
      headers: { "Idempotency-Key": "key-12345" },
    });
  });
});

describe("seller and administrator requests", () => {
  it("creates an auction and returns it", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ auction: { id: 9 } });
    const input = {
      title: "ساعت مچی کلاسیک",
      category: "art",
      description: "توضیحات بلند برای این کالا",
      startPrice: 1_000_000,
      bidStep: 100_000,
      durationMinutes: 60,
    };
    await expect(createAuction(input)).resolves.toEqual({ id: 9 });
    expect(lastPath()).toBe("/auctions");
    expect(lastOptions()).toMatchObject({ method: "POST", body: input });
  });

  it("deletes an auction", async () => {
    vi.mocked(apiFetch).mockResolvedValue(undefined);
    await deleteAuction(4);
    expect(lastPath()).toBe("/auctions/4");
    expect(lastOptions()).toMatchObject({ method: "DELETE" });
  });

  it("uploads an image as a raw body", async () => {
    vi.mocked(apiFetch).mockResolvedValue(undefined);
    const blob = new Blob(["x"], { type: "image/jpeg" });
    await uploadAuctionImage(3, blob);
    expect(lastPath()).toBe("/auctions/3/image");
    expect(lastOptions()).toMatchObject({ method: "PUT", rawBody: blob });
  });

  it("returns the items of the list endpoints", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ items: [{ id: 1 }] });
    await expect(listMyAuctions()).resolves.toEqual([{ id: 1 }]);
    expect(lastPath()).toBe("/seller/auctions");
    await expect(listMyBids()).resolves.toEqual([{ id: 1 }]);
    await expect(listPending()).resolves.toEqual([{ id: 1 }]);
  });

  it("sends an administrator decision", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ auction: { id: 2 } });
    await decide(2, { decision: "reject", reason: "مغایر با قوانین" });
    expect(lastPath()).toBe("/admin/auctions/2/decision");
    expect(lastOptions()).toMatchObject({
      method: "POST",
      body: { decision: "reject", reason: "مغایر با قوانین" },
    });
  });
});
