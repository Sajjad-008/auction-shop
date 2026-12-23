import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig, loadDatabaseConfig } from "./config.js";

const valid = {
  CLIENT_ORIGIN: "http://localhost:5173",
  DATABASE_URL: "postgres://user:topsecret@localhost:5432/ojbaha",
};

describe("loadConfig", () => {
  it("applies defaults for optional values", () => {
    const config = loadConfig(valid);
    expect(config.PORT).toBe(3000);
    expect(config.NODE_ENV).toBe("development");
    expect(config.LOG_LEVEL).toBe("info");
  });

  it("reads a numeric PORT from text", () => {
    expect(loadConfig({ ...valid, PORT: "4000" }).PORT).toBe(4000);
  });

  it("names every invalid or missing variable", () => {
    const attempt = () => loadConfig({ PORT: "abc" });
    expect(attempt).toThrowError(/PORT/);
    expect(attempt).toThrowError(/DATABASE_URL/);
    expect(attempt).toThrowError(/CLIENT_ORIGIN/);
  });

  it("rejects a port outside the valid range", () => {
    expect(() => loadConfig({ ...valid, PORT: "70000" })).toThrowError(
      ConfigError,
    );
  });

  it("rejects an origin that is not a URL", () => {
    expect(() =>
      loadConfig({ ...valid, CLIENT_ORIGIN: "not a url" }),
    ).toThrowError(/CLIENT_ORIGIN/);
  });

  it("never prints variable values", () => {
    let message = "";
    try {
      loadConfig({ ...valid, PORT: "abc-secret-value" });
    } catch (error) {
      message = error instanceof Error ? error.message : "";
    }
    expect(message).toContain("PORT");
    expect(message).not.toContain("abc-secret-value");
    expect(message).not.toContain("topsecret");
  });

  it("defaults the payment deadline to 48 hours and allows an override", () => {
    expect(loadConfig(valid).PAYMENT_DEADLINE_HOURS).toBe(48);
    expect(
      loadConfig({ ...valid, PAYMENT_DEADLINE_HOURS: "1" })
        .PAYMENT_DEADLINE_HOURS,
    ).toBe(1);
  });

  it("rejects an invalid payment deadline", () => {
    expect(() =>
      loadConfig({ ...valid, PAYMENT_DEADLINE_HOURS: "0" }),
    ).toThrowError(/PAYMENT_DEADLINE_HOURS/);
  });
});

describe("loadDatabaseConfig", () => {
  it("needs only DATABASE_URL", () => {
    expect(
      loadDatabaseConfig({ DATABASE_URL: valid.DATABASE_URL }).DATABASE_URL,
    ).toBe(valid.DATABASE_URL);
  });

  it("rejects a missing DATABASE_URL", () => {
    expect(() => loadDatabaseConfig({})).toThrowError(/DATABASE_URL/);
  });
  it("has defaults for the penalty, re-opening and retention policy", () => {
    expect(loadConfig(valid)).toMatchObject({
      FINE_MIN_TOMAN: 100_000,
      FINE_MAX_TOMAN: 10_000_000,
      REOPEN_MINUTES: 1440,
      MAX_REOPENS: 2,
      RETENTION_HOURS: 72,
    });
  });

  it("rejects a fine range whose minimum is above the maximum", () => {
    expect(() =>
      loadConfig({ ...valid, FINE_MIN_TOMAN: "500", FINE_MAX_TOMAN: "100" }),
    ).toThrowError(/FINE_MIN_TOMAN/);
  });
  it("leaves the optional AI moderation disabled by default", () => {
    const config = loadConfig(valid);
    expect(config.AI_MODERATION_URL).toBeUndefined();
    expect(config.AI_MODERATION_MODEL).toBeUndefined();
    expect(config.AI_MODERATION_TIMEOUT_MS).toBe(5000);
  });

  it("rejects an invalid AI moderation URL or timeout", () => {
    expect(() =>
      loadConfig({ ...valid, AI_MODERATION_URL: "not a url" }),
    ).toThrowError(/AI_MODERATION_URL/);
    expect(() =>
      loadConfig({ ...valid, AI_MODERATION_TIMEOUT_MS: "10" }),
    ).toThrowError(/AI_MODERATION_TIMEOUT_MS/);
  });
  it("uses secure cookies only in production unless COOKIE_SECURE says otherwise", () => {
    expect(loadConfig(valid).COOKIE_SECURE).toBeUndefined();
    expect(loadConfig({ ...valid, COOKIE_SECURE: "false" }).COOKIE_SECURE).toBe(
      "false",
    );
    expect(() => loadConfig({ ...valid, COOKIE_SECURE: "maybe" })).toThrowError(
      /COOKIE_SECURE/,
    );
  });
  it("reviews images by hand unless told otherwise, and reads the optional vision model", () => {
    const config = loadConfig(valid);
    expect(config.IMAGE_FALLBACK).toBe("review");
    expect(config.AI_VISION_MODEL).toBeUndefined();
    expect(
      loadConfig({ ...valid, IMAGE_FALLBACK: "approve" }).IMAGE_FALLBACK,
    ).toBe("approve");
    expect(() =>
      loadConfig({ ...valid, IMAGE_FALLBACK: "maybe" }),
    ).toThrowError(/IMAGE_FALLBACK/);
  });
});
