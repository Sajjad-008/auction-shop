import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "./client";
import {
  getAdminStats,
  getBuyerStats,
  getSellerStats,
  listAdminOrders,
} from "./stats";

vi.mock("./client", () => ({ apiFetch: vi.fn() }));

beforeEach(() => {
  vi.mocked(apiFetch).mockReset().mockResolvedValue({});
});

const path = () => vi.mocked(apiFetch).mock.calls[0][0];

describe("statistics requests", () => {
  it("reads the three kinds of statistics", async () => {
    await getAdminStats();
    expect(path()).toBe("/admin/stats");
    vi.mocked(apiFetch).mockClear();
    await getSellerStats();
    expect(path()).toBe("/seller/stats");
    vi.mocked(apiFetch).mockClear();
    await getBuyerStats();
    expect(path()).toBe("/me/stats");
  });

  it("lists orders with only the filters that are set", async () => {
    await listAdminOrders({});
    expect(path()).toBe("/admin/orders");
    vi.mocked(apiFetch).mockClear();
    await listAdminOrders({ status: "paid", page: 2 });
    expect(path()).toBe("/admin/orders?status=paid&page=2");
  });
});
