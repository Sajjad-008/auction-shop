import { describe, expect, it } from "vitest";
import { pickShowcase } from "./showcase";
import { NOW, makeAuction, makeBid, minutesFromNow } from "../test/fixtures";
import type { Auction } from "../types";

const now = NOW.getTime();

const auction = (id: number, minutes: number, bidCount = 0): Auction =>
  makeAuction({
    id,
    endAt: minutesFromNow(minutes),
    bids: Array.from({ length: bidCount }, (_, i) =>
      makeBid("ک***ی", 1_100_000 + i * 100_000, i + 1),
    ),
  });

const ids = (list: Auction[]) => list.map((a) => a.id);
const isEnded = (a: Auction) => new Date(a.endAt).getTime() <= now;

describe("pickShowcase", () => {
  it("returns an empty list when there are no auctions", () => {
    expect(pickShowcase([], now)).toEqual([]);
  });

  it("returns at most six auctions", () => {
    const list = Array.from({ length: 10 }, (_, i) =>
      auction(i + 1, 200 + i * 10),
    );
    expect(pickShowcase(list, now)).toHaveLength(6);
  });

  it("includes exactly one ended auction when there are enough running ones", () => {
    const list = [
      ...Array.from({ length: 8 }, (_, i) => auction(i + 1, 200 + i * 10)),
      auction(20, -30),
      auction(21, -60),
    ];
    const picked = pickShowcase(list, now);
    expect(picked).toHaveLength(6);
    expect(picked.filter(isEnded)).toHaveLength(1);
  });

  it("starts with the two running auctions that end soonest", () => {
    const list = [
      auction(1, 500),
      auction(2, 30),
      auction(3, 400),
      auction(4, 20),
      auction(5, 600),
      auction(6, 700),
      auction(7, 800),
    ];
    expect(ids(pickShowcase(list, now)).slice(0, 2)).toEqual([4, 2]);
  });

  it("then adds the two auctions with the most bids from the rest", () => {
    const list = [
      auction(1, 500, 9),
      auction(2, 30),
      auction(3, 400, 7),
      auction(4, 20),
      auction(5, 600, 1),
      auction(6, 700, 2),
      auction(7, 800),
    ];
    expect(ids(pickShowcase(list, now)).slice(2, 4)).toEqual([1, 3]);
  });

  it("then adds the newest remaining running auction", () => {
    const list = [
      auction(1, 500, 9),
      auction(2, 30),
      auction(3, 400, 7),
      auction(4, 20),
      auction(5, 600, 1),
      auction(6, 700, 2),
      auction(7, 800),
    ];
    expect(pickShowcase(list, now)[4].id).toBe(7);
  });

  it("never lists an auction twice", () => {
    const list = [
      auction(1, 10, 9),
      auction(2, 20),
      auction(3, 30),
      auction(4, 40),
      auction(5, 50),
    ];
    const picked = ids(pickShowcase(list, now));
    expect(new Set(picked).size).toBe(picked.length);
  });

  it("returns every auction when there are fewer than six", () => {
    expect(
      pickShowcase([auction(1, 100), auction(2, 200), auction(3, -10)], now),
    ).toHaveLength(3);
  });

  it("fills the remaining slots with ended auctions when few are running", () => {
    const list = [
      auction(1, 100),
      auction(2, 200),
      auction(3, -10),
      auction(4, -20),
      auction(5, -30),
    ];
    const picked = pickShowcase(list, now);
    expect(picked).toHaveLength(5);
    expect(picked.filter(isEnded)).toHaveLength(3);
  });

  it("shows ended auctions when nothing is running", () => {
    expect(pickShowcase([auction(1, -10), auction(2, -20)], now)).toHaveLength(
      2,
    );
  });

  it("breaks ties by id so the result is deterministic", () => {
    expect(ids(pickShowcase([auction(2, 100), auction(1, 100)], now))).toEqual([
      1, 2,
    ]);
  });

  it("respects a custom size", () => {
    const list = Array.from({ length: 10 }, (_, i) =>
      auction(i + 1, 200 + i * 10),
    );
    expect(pickShowcase(list, now, 3)).toHaveLength(3);
  });
});
