import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "./client";
import {
  confirmSettlement,
  getPayment,
  getSettlement,
  listMySettlements,
  listSellerSettlements,
  saveAddress,
  shipSettlement,
  startPayment,
  submitPaymentResult,
} from "./settlements";

vi.mock("./client", () => ({ apiFetch: vi.fn() }));

beforeEach(() => {
  vi.mocked(apiFetch).mockReset();
});

const lastPath = () => vi.mocked(apiFetch).mock.calls[0][0];
const lastOptions = () => vi.mocked(apiFetch).mock.calls[0][1];

const address = {
  recipientName: "علی رضایی",
  phone: "09123456789",
  postalCode: "1234567890",
  address: "تهران، خیابان آزادی، پلاک ۱۲",
};

describe("settlement requests", () => {
  it("lists the settlements of the buyer and the seller", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ items: [{ id: 1 }] });
    await expect(listMySettlements()).resolves.toEqual([{ id: 1 }]);
    expect(lastPath()).toBe("/me/settlements");
    await expect(listSellerSettlements()).resolves.toEqual([{ id: 1 }]);
  });

  it("unwraps one settlement", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ settlement: { id: 4 } });
    await expect(getSettlement(4)).resolves.toEqual({ id: 4 });
    expect(lastPath()).toBe("/settlements/4");
  });

  it("saves the address with PUT", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ settlement: { id: 4 } });
    await saveAddress(4, address);
    expect(lastPath()).toBe("/settlements/4/address");
    expect(lastOptions()).toMatchObject({ method: "PUT", body: address });
  });

  it("starts a payment and returns the reference and address of the gateway page", async () => {
    vi.mocked(apiFetch).mockResolvedValue({
      paymentRef: "ref-12345",
      paymentUrl: "/pay/ref-12345",
    });
    await expect(startPayment(4)).resolves.toEqual({
      paymentRef: "ref-12345",
      paymentUrl: "/pay/ref-12345",
    });
    expect(lastPath()).toBe("/settlements/4/pay");
    expect(lastOptions()).toMatchObject({ method: "POST" });
  });

  it("reads a payment and submits its result", async () => {
    vi.mocked(apiFetch).mockResolvedValue({
      payment: { reference: "ref-12345" },
    });
    await expect(getPayment("ref-12345")).resolves.toEqual({
      reference: "ref-12345",
    });
    expect(lastPath()).toBe("/payments/ref-12345");

    vi.mocked(apiFetch).mockReset();
    vi.mocked(apiFetch).mockResolvedValue({
      status: "succeeded",
      settlementId: 4,
    });
    await submitPaymentResult("ref-12345", "success");
    expect(lastPath()).toBe("/payments/ref-12345/result");
    expect(lastOptions()).toMatchObject({
      method: "POST",
      body: { outcome: "success" },
    });
  });

  it("ships and confirms", async () => {
    vi.mocked(apiFetch).mockResolvedValue({ settlement: { id: 4 } });
    await expect(shipSettlement(4)).resolves.toEqual({ id: 4 });
    expect(lastPath()).toBe("/settlements/4/ship");

    vi.mocked(apiFetch).mockReset();
    vi.mocked(apiFetch).mockResolvedValue({ settlement: { id: 4 } });
    await confirmSettlement(4);
    expect(lastPath()).toBe("/settlements/4/confirm");
  });
});
