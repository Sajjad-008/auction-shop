import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "./client";
import {
  listAdminPenalties,
  listMyPenalties,
  listSuspendedUsers,
  reactivateUser,
  startPenaltyPayment,
  waivePenalty,
} from "./penalties";

vi.mock("./client", () => ({ apiFetch: vi.fn() }));

beforeEach(() => {
  vi.mocked(apiFetch).mockReset();
});

const lastPath = () => vi.mocked(apiFetch).mock.calls[0][0];
const lastOptions = () => vi.mocked(apiFetch).mock.calls[0][1];

describe("penalty requests", () => {
  it("lists my penalties", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ items: [{ id: 1 }] });
    await expect(listMyPenalties()).resolves.toEqual([{ id: 1 }]);
    expect(lastPath()).toBe("/me/penalties");
  });

  it("starts a penalty payment", async () => {
    vi.mocked(apiFetch).mockResolvedValue({
      paymentRef: "ref-12345",
      paymentUrl: "/pay/ref-12345",
    });
    await expect(startPenaltyPayment(4)).resolves.toEqual({
      paymentRef: "ref-12345",
      paymentUrl: "/pay/ref-12345",
    });
    expect(lastPath()).toBe("/penalties/4/pay");
    expect(lastOptions()).toMatchObject({ method: "POST" });
  });

  it("lists penalties and suspended users for administrators", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ items: [{ id: 1 }] });
    await expect(listAdminPenalties()).resolves.toEqual([{ id: 1 }]);
    expect(lastPath()).toBe("/admin/penalties");

    vi.mocked(apiFetch).mockReset();
    vi.mocked(apiFetch).mockResolvedValue({ items: [{ id: 9 }] });
    await expect(listSuspendedUsers()).resolves.toEqual([{ id: 9 }]);
    expect(lastPath()).toBe("/admin/users/suspended");
  });

  it("waives a penalty with a reason and unwraps the result", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ penalty: { id: 4 } });
    await expect(waivePenalty(4, "اشتباه سیستمی")).resolves.toEqual({ id: 4 });
    expect(lastPath()).toBe("/admin/penalties/4/waive");
    expect(lastOptions()).toMatchObject({
      method: "POST",
      body: { reason: "اشتباه سیستمی" },
    });
  });

  it("reactivates a user", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ ok: true });
    await reactivateUser(5);
    expect(lastPath()).toBe("/admin/users/5/reactivate");
    expect(lastOptions()).toMatchObject({ method: "POST" });
  });
});
