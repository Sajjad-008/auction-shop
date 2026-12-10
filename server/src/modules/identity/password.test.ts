import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password.js";

const cheap = { N: 1024, r: 8, p: 1 };

describe("hashPassword", () => {
  it("produces a self-describing scrypt hash that does not contain the password", async () => {
    const hash = await hashPassword("correct horse battery", cheap);
    expect(hash.startsWith("scrypt$1024$8$1$")).toBe(true);
    expect(hash).not.toContain("correct horse battery");
  });

  it("uses a different salt every time", async () => {
    const [a, b] = await Promise.all([
      hashPassword("same-password", cheap),
      hashPassword("same-password", cheap),
    ]);
    expect(a).not.toBe(b);
  });
});

describe("verifyPassword", () => {
  it("accepts the right password", async () => {
    const hash = await hashPassword("password-123", cheap);
    expect(await verifyPassword("password-123", hash)).toBe(true);
  });

  it("rejects a wrong password", async () => {
    const hash = await hashPassword("password-123", cheap);
    expect(await verifyPassword("password-124", hash)).toBe(false);
  });

  it("reads the cost parameters from the stored hash", async () => {
    const hash = await hashPassword("password-123", { N: 2048, r: 8, p: 1 });
    expect(await verifyPassword("password-123", hash)).toBe(true);
  });

  it("rejects malformed hashes without throwing", async () => {
    const malformed = [
      "",
      "plain",
      "scrypt$1$2$3",
      "bcrypt$1024$8$1$abc$def",
      "scrypt$x$8$1$abc$def",
    ];
    for (const bad of malformed) {
      expect(await verifyPassword("password-123", bad)).toBe(false);
    }
  });
});
