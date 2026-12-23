import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "./client";
import { decideImage, listAdminImages, removeAuction } from "./adminImages";

vi.mock("./client", () => ({ apiFetch: vi.fn() }));

beforeEach(() => {
  vi.mocked(apiFetch).mockReset();
});

const lastPath = () => vi.mocked(apiFetch).mock.calls[0][0];
const lastOptions = () => vi.mocked(apiFetch).mock.calls[0][1];

describe("image review requests", () => {
  it("lists the images of a status", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ items: [{ id: 1 }] });
    await expect(listAdminImages("rejected")).resolves.toEqual([{ id: 1 }]);
    expect(lastPath()).toBe("/admin/images?status=rejected");
  });

  it("sends a decision and unwraps the image", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ image: { id: 4 } });
    await expect(
      decideImage(4, { decision: "reject", reason: "نمایش سلاح" }),
    ).resolves.toEqual({ id: 4 });
    expect(lastPath()).toBe("/admin/images/4/decision");
    expect(lastOptions()).toMatchObject({
      method: "POST",
      body: { decision: "reject", reason: "نمایش سلاح" },
    });
  });

  it("removes an auction with a reason", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ auction: { id: 9 } });
    await removeAuction(9, "نقض قوانین");
    expect(lastPath()).toBe("/admin/auctions/9/remove");
    expect(lastOptions()).toMatchObject({
      method: "POST",
      body: { reason: "نقض قوانین" },
    });
  });
});
