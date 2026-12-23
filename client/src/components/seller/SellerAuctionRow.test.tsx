import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import SellerAuctionRow from "./SellerAuctionRow";
import { makeAuction, minutesFromNow, NOW } from "../../test/fixtures";
import type { SellerAuction } from "../../types";

const renderRow = (overrides: Partial<SellerAuction>) =>
  render(
    <MemoryRouter>
      <SellerAuctionRow
        auction={{
          ...makeAuction({ id: 9 }),
          reviewReason: null,
          ...overrides,
        }}
      />
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.spyOn(Date, "now").mockReturnValue(NOW.getTime());
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("SellerAuctionRow", () => {
  it("shows the reason and a link to edit and resubmit a rejected auction", () => {
    renderRow({
      status: "rejected",
      endAt: null,
      reviewReason: "مغایر با قوانین",
    });

    expect(screen.getByText(/مغایر با قوانین/)).toBeInTheDocument();

    expect(
      screen.getByRole("link", { name: /ویرایش و ارسال دوباره/ }),
    ).toHaveAttribute("href", "/seller/edit/9");
  });

  it("still offers the link when no reason was recorded", () => {
    renderRow({ status: "rejected", endAt: null });

    expect(
      screen.getByRole("link", { name: /ویرایش و ارسال دوباره/ }),
    ).toBeInTheDocument();
  });

  it("offers an edit link for a running auction that has not ended", () => {
    renderRow({ status: "running" });

    expect(screen.getByRole("link", { name: "ویرایش مزایده" })).toHaveAttribute(
      "href",
      "/seller/edit/9",
    );

    expect(
      screen.queryByRole("link", { name: /ارسال دوباره/ }),
    ).not.toBeInTheDocument();
  });

  it("offers no edit link once the auction has ended", () => {
    renderRow({ status: "running", endAt: minutesFromNow(-5) });

    expect(
      screen.queryByRole("link", { name: "ویرایش مزایده" }),
    ).not.toBeInTheDocument();
  });

  it("offers no edit link while the administrator is reviewing", () => {
    renderRow({ status: "pending_review", endAt: null });

    expect(
      screen.queryByRole("link", { name: /ویرایش/ }),
    ).not.toBeInTheDocument();
  });
});
