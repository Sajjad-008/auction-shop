import { describe, expect, it } from "vitest";
import { AppError } from "../../errors.js";
import { loginSchema, parseWith, registerSchema } from "./schemas.js";

const valid = {
  name: "علی رضایی",
  email: "ali@example.com",
  password: "password-123",
  role: "buyer",
};

const failedFields = (input: unknown): string[] => {
  const result = registerSchema.safeParse(input);
  return result.success
    ? []
    : result.error.issues.map((issue) => String(issue.path[0]));
};

describe("registerSchema", () => {
  it("accepts valid input", () => {
    expect(registerSchema.safeParse(valid).success).toBe(true);
  });

  it("trims the name and normalizes the e-mail", () => {
    const result = registerSchema.parse({
      ...valid,
      name: "  علی رضایی  ",
      email: " Ali@Example.COM ",
    });
    expect(result.name).toBe("علی رضایی");
    expect(result.email).toBe("ali@example.com");
  });

  it("rejects the admin role", () => {
    expect(failedFields({ ...valid, role: "admin" })).toContain("role");
  });

  it("rejects a short password and an invalid e-mail", () => {
    const failed = failedFields({
      ...valid,
      password: "1234567",
      email: "abc",
    });
    expect(failed).toContain("password");
    expect(failed).toContain("email");
  });

  it("rejects a short name", () => {
    expect(failedFields({ ...valid, name: "ab" })).toContain("name");
  });

  it("reports every missing field", () => {
    expect(failedFields({}).sort()).toEqual([
      "email",
      "name",
      "password",
      "role",
    ]);
  });

  it("drops unknown keys such as a status flag", () => {
    const result = registerSchema.parse({ ...valid, status: "suspended" });
    expect("status" in result).toBe(false);
  });
});

describe("loginSchema", () => {
  it("normalizes the e-mail and keeps the password untouched", () => {
    const result = loginSchema.parse({
      email: " Ali@Example.COM ",
      password: " pass ",
    });
    expect(result.email).toBe("ali@example.com");
    expect(result.password).toBe(" pass ");
  });

  it("rejects empty values", () => {
    expect(loginSchema.safeParse({ email: "", password: "" }).success).toBe(
      false,
    );
  });
});

describe("parseWith", () => {
  it("returns the parsed data", () => {
    expect(parseWith(registerSchema, valid).email).toBe("ali@example.com");
  });

  it("throws a 422 AppError with one message per field", () => {
    try {
      parseWith(registerSchema, { ...valid, role: "admin", password: "1" });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      const appError = error as AppError;
      expect(appError.status).toBe(422);
      expect(appError.code).toBe("VALIDATION_ERROR");
      expect(Object.keys(appError.fields ?? {}).sort()).toEqual([
        "password",
        "role",
      ]);
    }
  });

  it("handles a missing body", () => {
    expect(() => parseWith(registerSchema, undefined)).toThrowError(AppError);
  });
});
