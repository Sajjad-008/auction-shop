import { describe, expect, it } from "vitest";
import { templates } from "./templates.js";

const ALLOWED = ["bid", "outbid", "ending", "won", "support", "system"];

const samples = [
  templates.bidPlaced({ auctionId: 5, title: "ساعت مچی", amount: 1_500_000 }),
  templates.outbid({ auctionId: 5, title: "ساعت مچی", amount: 1_600_000 }),
  templates.won({ settlementId: 7, title: "ساعت مچی", amount: 2_000_000 }),
  templates.soldToWinner({ title: "ساعت مچی", amount: 2_000_000 }),
  templates.paid({ title: "ساعت مچی" }),
  templates.shipped({ settlementId: 7, title: "ساعت مچی" }),
  templates.defaultedWinner({ title: "ساعت مچی", fine: 200_000 }),
  templates.defaultedSeller({ title: "ساعت مچی", reopened: true }),
  templates.penaltyWaived({ title: "ساعت مچی" }),
  templates.reviewApproved({ auctionId: 5, title: "ساعت مچی" }),
  templates.reviewPending({ title: "ساعت مچی" }),
  templates.reviewRejected({ title: "ساعت مچی", reason: "مغایر با قوانین" }),
  templates.supportReply({ ticketId: 3, title: "مشکل ورود" }),
  templates.endingSoon({ auctionId: 5, title: "ساعت مچی" }),
  templates.imageRejected({
    auctionId: 5,
    title: "ساعت مچی",
    reason: "محتوای نامناسب",
  }),
  templates.auctionRemoved({ title: "ساعت مچی", reason: "نقض قوانین سایت" }),
  templates.auctionCancelled({ title: "ساعت مچی" }),
];

describe("notification templates", () => {
  it("only use types the interface knows, always have a title, a text and a local link", () => {
    for (const n of samples) {
      expect(ALLOWED).toContain(n.type);
      expect(n.title.length).toBeGreaterThan(3);
      expect(n.text.length).toBeGreaterThan(10);
      expect(n.link).toMatch(/^\//);
    }
  });

  it("write amounts with Persian digits only", () => {
    for (const n of samples) expect(n.text).not.toMatch(/\d/);
    expect(
      templates.bidPlaced({ auctionId: 1, title: "x", amount: 1_500_000 }).text,
    ).toMatch(/[۰-۹]/);
  });

  it("link every kind of event to the right page", () => {
    expect(
      templates.bidPlaced({ auctionId: 5, title: "x", amount: 1 }),
    ).toMatchObject({ type: "bid", link: "/auction/5" });
    expect(
      templates.outbid({ auctionId: 5, title: "x", amount: 1 }),
    ).toMatchObject({ type: "outbid", link: "/auction/5" });
    expect(
      templates.won({ settlementId: 7, title: "x", amount: 1 }),
    ).toMatchObject({ type: "won", link: "/settlements/7" });
    expect(templates.paid({ title: "x" }).link).toBe("/seller/orders");
    expect(templates.shipped({ settlementId: 7, title: "x" }).link).toBe(
      "/settlements/7",
    );
    expect(templates.defaultedWinner({ title: "x", fine: 1 }).link).toBe(
      "/penalties",
    );
    expect(templates.supportReply({ ticketId: 3, title: "x" })).toMatchObject({
      type: "support",
      link: "/support/3",
    });
    expect(templates.endingSoon({ auctionId: 5, title: "x" })).toMatchObject({
      type: "ending",
      link: "/auction/5",
    });
    expect(
      templates.imageRejected({ auctionId: 5, title: "x", reason: null }).link,
    ).toBe("/seller/edit/5");
    expect(templates.auctionCancelled({ title: "x" }).link).toBe("/my-bids");
  });

  it("show the reason of a rejection and mention the re-opening only when it happened", () => {
    expect(
      templates.reviewRejected({ title: "x", reason: "مغایر با قوانین" }).text,
    ).toContain("مغایر با قوانین");
    expect(
      templates.defaultedSeller({ title: "x", reopened: true }).text,
    ).toContain("دوباره باز شد");
    expect(
      templates.defaultedSeller({ title: "x", reopened: false }).text,
    ).not.toContain("دوباره باز شد");
  });
});
