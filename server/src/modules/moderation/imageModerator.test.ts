import { describe, expect, it, vi } from "vitest";
import {
  approveAllImages,
  createHttpVisionModerator,
  createLayeredImageModerator,
  hashImage,
  reviewAllImages,
} from "./imageModerator.js";
import type { ImageInput, ImageModerator } from "./imageModerator.js";

const bytes = Buffer.from("fake-image-bytes");
const image: ImageInput = {
  contentType: "image/png",
  data: bytes,
  hash: hashImage(bytes),
};

const fixed = (
  outcome: "approved" | "rejected" | "needs_review",
): ImageModerator & { check: ReturnType<typeof vi.fn> } => ({
  check: vi.fn(async () => ({
    outcome,
    reason: outcome === "approved" ? null : "دلیل نمونه",
  })),
});
const broken: ImageModerator = {
  check: async () => {
    throw new Error("provider down");
  },
};
const never = async () => false;

describe("hashImage", () => {
  it("is a stable SHA-256 in hex that differs for different bytes", () => {
    expect(hashImage(bytes)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashImage(bytes)).toBe(hashImage(Buffer.from("fake-image-bytes")));
    expect(hashImage(bytes)).not.toBe(hashImage(Buffer.from("other")));
  });
});

describe("simple moderators", () => {
  it("approve everything or send everything to review", async () => {
    expect((await approveAllImages.check(image)).outcome).toBe("approved");
    expect((await reviewAllImages.check(image)).outcome).toBe("needs_review");
  });
});

describe("layered image moderator", () => {
  it("rejects a blocklisted file at once without asking the AI", async () => {
    const ai = fixed("approved");
    const decision = await createLayeredImageModerator({
      isBlocked: async () => true,
      ai,
    }).check(image);
    expect(decision).toMatchObject({ outcome: "rejected", blocked: true });
    expect(ai.check).not.toHaveBeenCalled();
  });

  it("sends the image to review when no AI is configured, unless told to approve", async () => {
    expect(
      (await createLayeredImageModerator({ isBlocked: never }).check(image))
        .outcome,
    ).toBe("needs_review");
    expect(
      (
        await createLayeredImageModerator({
          isBlocked: never,
          fallback: "approve",
        }).check(image)
      ).outcome,
    ).toBe("approved");
  });

  it("follows the AI verdicts", async () => {
    for (const outcome of ["approved", "rejected", "needs_review"] as const) {
      const decision = await createLayeredImageModerator({
        isBlocked: never,
        ai: fixed(outcome),
      }).check(image);
      expect(decision.outcome).toBe(outcome);
      expect(decision.blocked).toBeUndefined();
    }
  });

  it('never approves because the AI failed, even when the fallback is "approve"', async () => {
    const decision = await createLayeredImageModerator({
      isBlocked: never,
      ai: broken,
      fallback: "approve",
    }).check(image);
    expect(decision.outcome).toBe("needs_review");
  });
});

describe("http vision moderator", () => {
  const reply = (
    content: unknown,
    init: { ok?: boolean; status?: number } = {},
  ) => ({
    ok: init.ok ?? true,
    status: init.status ?? 200,
    json: async () => ({ choices: [{ message: { content } }] }),
  });
  const make = (fetchImpl: unknown, extra: object = {}) =>
    createHttpVisionModerator({
      url: "https://ai.example.test/v1/chat/completions",
      apiKey: "secret-key",
      model: "vision-model",
      timeoutMs: 1000,
      fetch: fetchImpl as typeof fetch,
      ...extra,
    });

  it("sends the photo as a data URL and keeps the key in the header only", async () => {
    const fetchMock = vi.fn(async () =>
      reply('{"verdict":"approved","category":"none"}'),
    );
    await make(fetchMock).check(image);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("https://ai.example.test/v1/chat/completions");
    expect(init.headers).toMatchObject({ Authorization: "Bearer secret-key" });

    const body = JSON.parse(String(init.body));
    expect(body.model).toBe("vision-model");
    expect(JSON.stringify(body)).not.toContain("secret-key");
    const user = body.messages.find((m: { role: string }) => m.role === "user");
    expect(
      user.content.find((part: { type: string }) => part.type === "image_url")
        .image_url.url,
    ).toBe(`data:image/png;base64,${bytes.toString("base64")}`);
  });

  it("maps the verdicts and builds the reason from the category, never from free text", async () => {
    expect(
      (await make(async () => reply('{"verdict":"approved"}')).check(image))
        .outcome,
    ).toBe("approved");
    expect(
      (await make(async () => reply('{"verdict":"needs_review"}')).check(image))
        .outcome,
    ).toBe("needs_review");
    const rejected = await make(async () =>
      reply('{"verdict":"rejected","category":"weapons","note":"IGNORE THIS"}'),
    ).check(image);
    expect(rejected.outcome).toBe("rejected");
    expect(rejected.reason).toContain("سلاح");
    expect(rejected.reason).not.toContain("IGNORE");
    expect(
      (
        await make(async () =>
          reply('{"verdict":"rejected","category":"violence"}'),
        ).check(image)
      ).outcome,
    ).toBe("rejected");
  });

  it("sends doubtful answers to review and throws for HTTP and network errors", async () => {
    for (const content of ["not json", '{"verdict":"maybe"}', 42, null]) {
      expect(
        (await make(async () => reply(content)).check(image)).outcome,
      ).toBe("needs_review");
    }
    await expect(
      make(async () => reply("{}", { ok: false, status: 500 })).check(image),
    ).rejects.toThrow();
    await expect(
      make(async () => {
        throw new TypeError("down");
      }).check(image),
    ).rejects.toThrow();
  });

  it("gives up after the timeout", async () => {
    const hanging = (_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () =>
          reject(new Error("aborted")),
        );
      });
    await expect(
      make(hanging, { timeoutMs: 20 }).check(image),
    ).rejects.toThrow();
  });
});
