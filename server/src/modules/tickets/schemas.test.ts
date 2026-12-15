import { describe, expect, it } from "vitest";
import {
  createTicketSchema,
  replySchema,
  statusFilterSchema,
  statusSchema,
} from "./schemas.js";

const valid = {
  category: "technical",
  title: "مشکل در ثبت پیشنهاد",
  message: "هنگام ثبت پیشنهاد خطا دریافت می‌کنم و نتیجه نمی‌گیرم.",
};

const failed = (input: unknown): string[] => {
  const result = createTicketSchema.safeParse(input);
  return result.success
    ? []
    : result.error.issues.map((issue) => String(issue.path[0]));
};

describe("createTicketSchema", () => {
  it("accepts valid input and trims the text", () => {
    const result = createTicketSchema.parse({
      ...valid,
      title: "  مشکل در ثبت پیشنهاد  ",
    });
    expect(result.title).toBe("مشکل در ثبت پیشنهاد");
  });

  it("rejects an unknown category, a short title and a short message", () => {
    expect(
      failed({ category: "nope", title: "abc", message: "کوتاه" }).sort(),
    ).toEqual(["category", "message", "title"]);
  });

  it("reports every missing field", () => {
    expect(failed({}).sort()).toEqual(["category", "message", "title"]);
  });
});

describe("replySchema", () => {
  it("accepts a reply and rejects an empty or huge one", () => {
    expect(replySchema.parse({ text: "  سلام  " }).text).toBe("سلام");
    expect(replySchema.safeParse({ text: " " }).success).toBe(false);
    expect(replySchema.safeParse({ text: "ا".repeat(2001) }).success).toBe(
      false,
    );
  });
});

describe("statusSchema and statusFilterSchema", () => {
  it("lets a user only open or close a ticket", () => {
    expect(statusSchema.safeParse({ status: "closed" }).success).toBe(true);
    expect(statusSchema.safeParse({ status: "open" }).success).toBe(true);
    expect(statusSchema.safeParse({ status: "answered" }).success).toBe(false);
  });

  it("accepts an optional known status filter", () => {
    expect(statusFilterSchema.safeParse({}).success).toBe(true);
    expect(statusFilterSchema.safeParse({ status: "answered" }).success).toBe(
      true,
    );
    expect(statusFilterSchema.safeParse({ status: "bogus" }).success).toBe(
      false,
    );
  });
});
