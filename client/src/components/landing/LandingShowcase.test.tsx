import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import LandingShowcase from "./LandingShowcase";
import { auctionStateMeta } from "./auctionStateMeta";
import { NOW, makeAuction, minutesFromNow } from "../../test/fixtures";
import type { Auction } from "../../types";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

const auction = (id: number, minutes: number): Auction =>
  makeAuction({ id, title: `Auction ${id}`, endAt: minutesFromNow(minutes) });

const renderSection = (auctions: Auction[]) =>
  render(
    <MemoryRouter>
      <LandingShowcase auctions={auctions} />
    </MemoryRouter>,
  );

const cardLinks = () =>
  screen
    .getAllByRole("link")
    .filter((a) => a.getAttribute("href")?.startsWith("/auction/"));

describe("LandingShowcase", () => {
  it("renders nothing when there are no auctions", () => {
    const { container } = renderSection([]);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows at most six cards", () => {
    renderSection(
      Array.from({ length: 9 }, (_, i) => auction(i + 1, 200 + i * 10)),
    );
    expect(cardLinks()).toHaveLength(6);
  });

  it("links every card to its auction page", () => {
    renderSection([auction(1, 300), auction(2, 400)]);
    const hrefs = cardLinks()
      .map((a) => a.getAttribute("href"))
      .sort();
    expect(hrefs).toEqual(["/auction/1", "/auction/2"]);
  });

  it("explains the three states in a legend", () => {
    renderSection([auction(1, 300)]);
    const legend = screen.getByRole("list", { name: /راهنمای/ });
    for (const state of ["running", "ending-soon", "ended"] as const) {
      expect(
        within(legend).getByText(auctionStateMeta[state].label),
      ).toBeInTheDocument();
    }
  });

  it("labels each card with its state", () => {
    renderSection([auction(5, 90), auction(6, 300), auction(7, -10)]);
    const card = (id: number) =>
      cardLinks().find((a) => a.getAttribute("href") === `/auction/${id}`)!;

    expect(
      within(card(5)).getByText(auctionStateMeta["ending-soon"].label),
    ).toBeInTheDocument();
    expect(
      within(card(6)).getByText(auctionStateMeta.running.label),
    ).toBeInTheDocument();
    expect(
      within(card(7)).getByText(auctionStateMeta.ended.label),
    ).toBeInTheDocument();
  });

  it("links to the full auction list", () => {
    renderSection([auction(1, 300)]);
    expect(screen.getByRole("link", { name: /همه/ })).toHaveAttribute(
      "href",
      "/auctions",
    );
  });

  it("slides when there are more cards than columns, with decorative copies that cannot be focused", () => {
    const { container } = renderSection(
      Array.from({ length: 6 }, (_, i) => auction(i + 1, 200 + i * 10)),
    );
    expect(container.querySelector(".showcase-track")).not.toBeNull();

    const clones = container.querySelectorAll(".showcase-clone");
    expect(clones).toHaveLength(6);
    clones.forEach((clone) => {
      expect(clone).toHaveAttribute("aria-hidden", "true");
      clone
        .querySelectorAll("a")
        .forEach((link) => expect(link).toHaveAttribute("tabindex", "-1"));
    });
  });

  it("does not slide with three cards or fewer", () => {
    const { container } = renderSection([
      auction(1, 300),
      auction(2, 400),
      auction(3, 500),
    ]);
    expect(container.querySelector(".showcase-track")).toBeNull();
    expect(container.querySelectorAll(".showcase-clone")).toHaveLength(0);
  });

  it("sets the speed from the number of cards", () => {
    const { container } = renderSection(
      Array.from({ length: 6 }, (_, i) => auction(i + 1, 200 + i * 10)),
    );
    expect(
      (container.querySelector(".showcase-track") as HTMLElement).style
        .animationDuration,
    ).toBe("30s");
  });
});
