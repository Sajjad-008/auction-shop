import { afterEach, describe, expect, it, vi } from "vitest";
import { newIdempotencyKey } from "./idempotency";

const SERVER_PATTERN = /^[A-Za-z0-9._:-]{8,100}$/;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("newIdempotencyKey", () => {
  it("produces keys the server accepts", () => {
    expect(newIdempotencyKey()).toMatch(SERVER_PATTERN);
  });

  it("produces a different key every time", () => {
    expect(newIdempotencyKey()).not.toBe(newIdempotencyKey());
  });

  it("still works when randomUUID is not available (insecure page)", () => {
    vi.stubGlobal("crypto", {
      getRandomValues: (bytes: Uint8Array) => {
        bytes.fill(171);
        return bytes;
      },
    });
    expect(newIdempotencyKey()).toMatch(/^[0-9a-f]{32}$/);
  });

  it("still works without any crypto object", () => {
    vi.stubGlobal("crypto", undefined);
    expect(newIdempotencyKey()).toMatch(SERVER_PATTERN);
  });
});
