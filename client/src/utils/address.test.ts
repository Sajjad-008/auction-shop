import { describe, expect, it } from "vitest";
import { validateAddress } from "./address";

const valid = {
  recipientName: "علی رضایی",
  phone: "09123456789",
  postalCode: "1234567890",
  address: "تهران، خیابان آزادی، پلاک ۱۲، واحد ۳",
};

describe("validateAddress", () => {
  it("returns no errors for a valid address", () => {
    expect(validateAddress(valid)).toEqual({});
  });

  it("accepts digits typed with Persian numerals", () => {
    expect(
      validateAddress({
        ...valid,
        phone: "۰۹۱۲۳۴۵۶۷۸۹",
        postalCode: "۱۲۳۴۵۶۷۸۹۰",
      }),
    ).toEqual({});
  });

  it("rejects an invalid mobile number", () => {
    expect(validateAddress({ ...valid, phone: "0912" })).toHaveProperty(
      "phone",
    );
    expect(validateAddress({ ...valid, phone: "08123456789" })).toHaveProperty(
      "phone",
    );
  });

  it("rejects an invalid postal code", () => {
    expect(validateAddress({ ...valid, postalCode: "123" })).toHaveProperty(
      "postalCode",
    );
  });

  it("rejects a short name and a short address", () => {
    const errors = validateAddress({
      ...valid,
      recipientName: "ab",
      address: "کوتاه",
    });
    expect(errors).toHaveProperty("recipientName");
    expect(errors).toHaveProperty("address");
  });

  it("reports every empty field", () => {
    const errors = validateAddress({
      recipientName: "",
      phone: "",
      postalCode: "",
      address: "",
    });
    expect(Object.keys(errors).sort()).toEqual([
      "address",
      "phone",
      "postalCode",
      "recipientName",
    ]);
  });
});
