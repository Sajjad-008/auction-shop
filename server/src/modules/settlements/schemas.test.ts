import { describe, expect, it } from "vitest";
import { addressSchema, paymentResultSchema } from "./schemas.js";

const valid = {
  recipientName: "علی رضایی",
  phone: "09123456789",
  postalCode: "1234567890",
  address: "تهران، خیابان آزادی، پلاک ۱۲، واحد ۳",
};

const failedFields = (input: unknown): string[] => {
  const result = addressSchema.safeParse(input);
  return result.success
    ? []
    : result.error.issues.map((issue) => String(issue.path[0]));
};

describe("addressSchema", () => {
  it("accepts a valid address and trims the text", () => {
    const result = addressSchema.parse({
      ...valid,
      recipientName: "  علی رضایی  ",
    });
    expect(result.recipientName).toBe("علی رضایی");
  });

  it("accepts only Iranian mobile numbers written with Latin digits", () => {
    for (const phone of [
      "0912345678",
      "08123456789",
      "+989123456789",
      "۰۹۱۲۳۴۵۶۷۸۹",
      "abc",
    ]) {
      expect(failedFields({ ...valid, phone })).toContain("phone");
    }
  });

  it("requires a ten-digit postal code", () => {
    for (const postalCode of ["123456789", "12345678901", "12345abcde"]) {
      expect(failedFields({ ...valid, postalCode })).toContain("postalCode");
    }
  });

  it("limits the length of the address and the name", () => {
    expect(failedFields({ ...valid, address: "کوتاه" })).toContain("address");
    expect(failedFields({ ...valid, address: "ا".repeat(301) })).toContain(
      "address",
    );
    expect(failedFields({ ...valid, recipientName: "ab" })).toContain(
      "recipientName",
    );
  });

  it("reports every missing field", () => {
    expect(failedFields({}).sort()).toEqual([
      "address",
      "phone",
      "postalCode",
      "recipientName",
    ]);
  });
});

describe("paymentResultSchema", () => {
  it("accepts only success and failure", () => {
    expect(paymentResultSchema.safeParse({ outcome: "success" }).success).toBe(
      true,
    );
    expect(paymentResultSchema.safeParse({ outcome: "failure" }).success).toBe(
      true,
    );
    expect(paymentResultSchema.safeParse({ outcome: "maybe" }).success).toBe(
      false,
    );
    expect(paymentResultSchema.safeParse({}).success).toBe(false);
  });
});
