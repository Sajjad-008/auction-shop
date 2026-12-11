import { describe, expect, it } from "vitest";
import {
  createAuctionSchema,
  decisionSchema,
  listQuerySchema,
} from "./schemas.js";

const valid = {
  title: "ساعت مچی کلاسیک رترو",
  category: "collectibles",
  description: "ساعت مچی کلاسیک با بدنه‌ی استیل و مکانیزم اتوماتیک.",
  startPrice: 1_000_000,
  bidStep: 100_000,
  durationMinutes: 60,
};

const failed = (input: unknown): string[] => {
  const result = createAuctionSchema.safeParse(input);
  return result.success
    ? []
    : result.error.issues.map((issue) => String(issue.path[0]));
};

describe("createAuctionSchema", () => {
  it("accepts valid input and trims text", () => {
    const result = createAuctionSchema.parse({
      ...valid,
      title: "  ساعت مچی کلاسیک رترو  ",
    });
    expect(result.title).toBe("ساعت مچی کلاسیک رترو");
  });

  it("rejects a short title and a short description", () => {
    const fields = failed({ ...valid, title: "ab", description: "کوتاه" });
    expect(fields).toContain("title");
    expect(fields).toContain("description");
  });

  it("rejects prices below the minimums", () => {
    expect(failed({ ...valid, startPrice: 99_999 })).toContain("startPrice");
    expect(failed({ ...valid, bidStep: 9_999 })).toContain("bidStep");
  });

  it("rejects a bid step larger than the start price", () => {
    expect(
      failed({ ...valid, startPrice: 200_000, bidStep: 300_000 }),
    ).toContain("bidStep");
  });

  it("rejects durations that are not presets", () => {
    expect(failed({ ...valid, durationMinutes: 45 })).toContain(
      "durationMinutes",
    );
    for (const minutes of [10, 60, 360, 1440, 4320, 10080]) {
      expect(
        createAuctionSchema.safeParse({ ...valid, durationMinutes: minutes })
          .success,
      ).toBe(true);
    }
  });

  it("rejects fractional numbers and numbers sent as text", () => {
    expect(failed({ ...valid, startPrice: 1_000_000.5 })).toContain(
      "startPrice",
    );
    expect(failed({ ...valid, startPrice: "1000000" })).toContain("startPrice");
  });

  it("rejects amounts above twelve digits", () => {
    expect(failed({ ...valid, startPrice: 10 ** 12 })).toContain("startPrice");
  });

  it("reports every missing field", () => {
    expect(failed({}).sort()).toEqual(
      [
        "bidStep",
        "category",
        "description",
        "durationMinutes",
        "startPrice",
        "title",
      ].sort(),
    );
  });
});

describe("listQuerySchema", () => {
  it("applies defaults", () => {
    expect(listQuerySchema.parse({})).toMatchObject({
      sort: "end",
      page: 1,
      pageSize: 12,
    });
  });

  it("reads numbers from text", () => {
    expect(listQuerySchema.parse({ page: "2", pageSize: "5" })).toMatchObject({
      page: 2,
      pageSize: 5,
    });
  });

  it("rejects unknown sorts and statuses", () => {
    expect(listQuerySchema.safeParse({ sort: "random" }).success).toBe(false);
    expect(listQuerySchema.safeParse({ status: "deleted" }).success).toBe(
      false,
    );
  });

  it("rejects page sizes above fifty and pages below one", () => {
    expect(listQuerySchema.safeParse({ pageSize: "51" }).success).toBe(false);
    expect(listQuerySchema.safeParse({ page: "0" }).success).toBe(false);
  });
});

describe("decisionSchema", () => {
  it("accepts an approval without a reason", () => {
    expect(decisionSchema.safeParse({ decision: "approve" }).success).toBe(
      true,
    );
  });

  it("requires a reason to reject", () => {
    expect(decisionSchema.safeParse({ decision: "reject" }).success).toBe(
      false,
    );
    expect(
      decisionSchema.safeParse({
        decision: "reject",
        reason: "مغایر با قوانین",
      }).success,
    ).toBe(true);
  });

  it("rejects unknown decisions", () => {
    expect(decisionSchema.safeParse({ decision: "maybe" }).success).toBe(false);
  });
});
