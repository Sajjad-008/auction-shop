import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiFetch } from "./client";

interface FakeResponse {
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
}

const reply = (status: number, body?: unknown): FakeResponse => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => {
    if (body === undefined) throw new Error("no body");
    return body;
  },
});

const mockFetch = (outcome: FakeResponse | Error) => {
  const fn = vi.fn(async (_url: string, _init?: RequestInit) => {
    if (outcome instanceof Error) throw outcome;
    return outcome;
  });
  vi.stubGlobal("fetch", fn);
  return fn;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("apiFetch", () => {
  it("returns the parsed JSON of a successful response", async () => {
    mockFetch(reply(200, { ok: true }));
    await expect(apiFetch("/x")).resolves.toEqual({ ok: true });
  });

  it("calls the versioned path with credentials", async () => {
    const fn = mockFetch(reply(200, {}));
    await apiFetch("/auctions");
    const [url, init] = fn.mock.calls[0];
    expect(url).toBe("/api/v1/auctions");
    expect(init?.method).toBe("GET");
    expect(init?.credentials).toBe("include");
  });

  it("sends a JSON body with the matching content type", async () => {
    const fn = mockFetch(reply(201, {}));
    await apiFetch("/x", { method: "POST", body: { a: 1 } });
    const init = fn.mock.calls[0][1];
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe('{"a":1}');
    expect(init?.headers).toMatchObject({ "Content-Type": "application/json" });
  });

  it("sends no content type when there is no body", async () => {
    const fn = mockFetch(reply(200, {}));
    await apiFetch("/x");
    expect(fn.mock.calls[0][1]?.headers).not.toHaveProperty("Content-Type");
  });

  it("adds custom headers", async () => {
    const fn = mockFetch(reply(201, {}));
    await apiFetch("/x", {
      method: "POST",
      body: {},
      headers: { "Idempotency-Key": "abc-12345" },
    });
    expect(fn.mock.calls[0][1]?.headers).toMatchObject({
      "Idempotency-Key": "abc-12345",
    });
  });

  it("returns undefined for 204 responses", async () => {
    mockFetch(reply(204));
    await expect(apiFetch("/x", { method: "POST" })).resolves.toBeUndefined();
  });

  it("turns an error envelope into an ApiError", async () => {
    mockFetch(
      reply(409, {
        code: "BID_TOO_LOW",
        message: "مبلغ کم است.",
        details: { minNextBid: 5 },
      }),
    );
    const error = await apiFetch("/x").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 409,
      code: "BID_TOO_LOW",
      message: "مبلغ کم است.",
      details: { minNextBid: 5 },
    });
  });

  it("keeps field errors of validation failures", async () => {
    mockFetch(
      reply(422, {
        code: "VALIDATION_ERROR",
        message: "نامعتبر",
        fields: { email: "ایمیل معتبر نیست." },
      }),
    );
    const error = await apiFetch("/x").catch((e: unknown) => e);
    expect(error).toMatchObject({
      status: 422,
      fields: { email: "ایمیل معتبر نیست." },
    });
  });

  it("uses a generic error when the body is not JSON", async () => {
    mockFetch(reply(502));
    const error = await apiFetch("/x").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 502, code: "UNKNOWN_ERROR" });
  });

  it("reports an unreachable server as NETWORK_ERROR", async () => {
    mockFetch(new TypeError("Failed to fetch"));
    const error = await apiFetch("/x").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 0, code: "NETWORK_ERROR" });
  });
  it("sends a raw blob with its own content type", async () => {
    const fn = mockFetch(reply(204));
    const blob = new Blob(["x"], { type: "image/png" });
    await apiFetch("/x", { method: "PUT", rawBody: blob });
    const init = fn.mock.calls[0][1];
    expect(init?.body).toBe(blob);
    expect(init?.headers).toMatchObject({ "Content-Type": "image/png" });
  });
});
