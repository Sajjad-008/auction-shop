import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Outlet, Route, Routes } from "react-router-dom";
import BidForm from "./BidForm";
import { placeBid } from "../../api/auctions";
import { ApiError } from "../../api/client";
import { makeAuction } from "../../test/fixtures";
import type { AppContext, AuctionDetail, Role, User } from "../../types";

vi.mock("../../api/auctions", () => ({ placeBid: vi.fn() }));

const KEY_PATTERN = /^[A-Za-z0-9._:-]{8,100}$/;
const inAnHour = () => new Date(Date.now() + 60 * 60_000).toISOString();
const anHourAgo = () => new Date(Date.now() - 60 * 60_000).toISOString();

const detail = (overrides: Partial<AuctionDetail> = {}): AuctionDetail => ({
  ...makeAuction({
    id: 5,
    title: "ساعت مچی کلاسیک",
    endAt: inAnHour(),
  }),
  description: "توضیحات",
  durationMinutes: 60,
  minNextBid: 1_000_000,
  isOwner: false,
  reviewReason: null,
  myStatus: null,
  bids: [],
  images: [],
  imageStatuses: [],
  editedAt: null,
  ...overrides,
});

const userWith = (role: Role): User => ({
  name: "کاربر",
  email: `${role}@example.com`,
  role,
});

const receipt = {
  bid: { id: 1, amount: 1_000_000, at: "2026-12-14T12:00:00.000Z" },
  auction: {
    id: 5,
    currentPrice: 1_000_000,
    minNextBid: 1_100_000,
    bidCount: 1,
    endAt: "",
  },
};

const renderForm = (user: User | null, auction: AuctionDetail = detail()) => {
  const onPlaced = vi.fn();
  const context = { user } as unknown as AppContext;

  render(
    <MemoryRouter initialEntries={["/auction/5"]}>
      <Routes>
        <Route element={<Outlet context={context} />}>
          <Route
            path="/auction/:id"
            element={<BidForm auction={auction} onPlaced={onPlaced} />}
          />
        </Route>
      </Routes>
    </MemoryRouter>,
  );

  return { onPlaced };
};

const typeAmount = async (value: string) => {
  const user = userEvent.setup();
  await user.type(screen.getByRole("textbox"), value);
  return user;
};

beforeEach(() => {
  vi.mocked(placeBid).mockReset();
});

describe("BidForm for other visitors", () => {
  it("asks a guest to log in instead of showing the form", () => {
    renderForm(null);

    expect(screen.getByRole("link", { name: /ورود/ })).toHaveAttribute(
      "href",
      "/login",
    );

    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("explains that only buyers can bid", () => {
    renderForm(userWith("seller"));

    expect(screen.getByText(/تنها حساب خریدار/)).toBeInTheDocument();

    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("disables the form for an ended auction", () => {
    renderForm(userWith("buyer"), detail({ endAt: anHourAgo() }));

    expect(
      screen.getByRole("button", { name: /مزایده پایان یافته/ }),
    ).toBeDisabled();
  });
});

describe("BidForm for a buyer", () => {
  it("places a bid after confirmation and asks the page to refresh", async () => {
    vi.mocked(placeBid).mockResolvedValue(receipt);
    const { onPlaced } = renderForm(userWith("buyer"));

    const user = await typeAmount("1000000");

    await user.click(screen.getByRole("button", { name: /ثبت پیشنهاد/ }));
    await user.click(screen.getByRole("button", { name: /تأیید/ }));

    await waitFor(() => expect(onPlaced).toHaveBeenCalled());

    expect(placeBid).toHaveBeenCalledWith(
      5,
      1_000_000,
      expect.stringMatching(KEY_PATTERN),
    );

    expect(screen.getByRole("status")).toHaveTextContent(/ثبت شد/);
  });

  it("points to the fines page when an unpaid fine blocks bidding", async () => {
    vi.mocked(placeBid).mockRejectedValue(
      new ApiError(
        403,
        "FINE_UNPAID",
        "تا پرداخت جریمه‌ی عدم پرداخت، امکان ثبت پیشنهاد وجود ندارد.",
      ),
    );

    renderForm(userWith("buyer"));

    const user = await typeAmount("1000000");

    await user.click(screen.getByRole("button", { name: /ثبت پیشنهاد/ }));
    await user.click(screen.getByRole("button", { name: /تأیید/ }));

    expect(await screen.findByRole("link", { name: /جریمه/ })).toHaveAttribute(
      "href",
      "/penalties",
    );
  });

  it("does not call the server for an amount below the minimum", async () => {
    renderForm(userWith("buyer"));

    const user = await typeAmount("500000");

    await user.click(screen.getByRole("button", { name: /ثبت پیشنهاد/ }));

    expect(screen.getByRole("alert")).toHaveTextContent(/حداقل/);
    expect(placeBid).not.toHaveBeenCalled();
  });

  it("shows the server message when the bid is too low and refreshes the page data", async () => {
    vi.mocked(placeBid).mockRejectedValue(
      new ApiError(
        409,
        "BID_TOO_LOW",
        "حداقل مبلغ پیشنهاد ۱٬۱۰۰٬۰۰۰ تومان است.",
        undefined,
        {
          minNextBid: 1_100_000,
        },
      ),
    );

    const { onPlaced } = renderForm(userWith("buyer"));

    const user = await typeAmount("1000000");

    await user.click(screen.getByRole("button", { name: /ثبت پیشنهاد/ }));
    await user.click(screen.getByRole("button", { name: /تأیید/ }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(/حداقل مبلغ پیشنهاد/),
    );

    expect(onPlaced).toHaveBeenCalled();

    expect(
      screen.queryByRole("button", { name: /تأیید/ }),
    ).not.toBeInTheDocument();
  });

  it("retries after a network error with the same idempotency key", async () => {
    vi.mocked(placeBid)
      .mockRejectedValueOnce(
        new ApiError(0, "NETWORK_ERROR", "ارتباط با سرور برقرار نشد."),
      )
      .mockResolvedValueOnce(receipt);

    renderForm(userWith("buyer"));

    const user = await typeAmount("1000000");

    await user.click(screen.getByRole("button", { name: /ثبت پیشنهاد/ }));
    await user.click(screen.getByRole("button", { name: /تأیید/ }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(/ارتباط/),
    );

    await user.click(screen.getByRole("button", { name: /تأیید/ }));

    await waitFor(() => expect(placeBid).toHaveBeenCalledTimes(2));

    const calls = vi.mocked(placeBid).mock.calls;

    expect(calls[0][2]).toBe(calls[1][2]);
  });
});
