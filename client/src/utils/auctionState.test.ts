import { afterEach, describe, expect, it, vi } from "vitest";
import { ENDING_SOON_MS, getAuctionState } from "./auctionState";
import { NOW, makeAuction, minutesFromNow } from "../test/fixtures";

const endingIn = (minutes: number) =>
  makeAuction({ endAt: minutesFromNow(minutes) });

afterEach(() => {
  vi.useRealTimers();
});

describe("getAuctionState", () => {
  const now = NOW.getTime();

  it('is "ended" after the end time', () => {
    expect(getAuctionState(endingIn(-5), now)).toBe("ended");
  });

  it('is "ended" exactly at the end time', () => {
    expect(getAuctionState(endingIn(0), now)).toBe("ended");
  });

  it('is "ending-soon" with 90 minutes left', () => {
    expect(getAuctionState(endingIn(90), now)).toBe("ending-soon");
  });

  it('is "ending-soon" one minute before the two-hour mark', () => {
    expect(getAuctionState(endingIn(119), now)).toBe("ending-soon");
  });

  it('is "running" exactly at the two-hour mark', () => {
    expect(getAuctionState(endingIn(120), now)).toBe("running");
  });

  it('is "running" with three hours left', () => {
    expect(getAuctionState(endingIn(180), now)).toBe("running");
  });

  it("uses the real clock when no time is given", () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    expect(getAuctionState(endingIn(30))).toBe("ending-soon");
  });

  it('defines "soon" as two hours', () => {
    expect(ENDING_SOON_MS).toBe(2 * 60 * 60 * 1000);
  });
  it("treats an auction without an end time as running", () => {
    expect(
      getAuctionState(
        makeAuction({ endAt: null, status: "pending_review" }),
        now,
      ),
    ).toBe("running");
  });
});
