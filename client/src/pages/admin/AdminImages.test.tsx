import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import AdminImages from "./AdminImages";
import {
  decideImage,
  listAdminImages,
  removeAuction,
} from "../../api/adminImages";
import { ApiError } from "../../api/client";
import type { AdminImage } from "../../types";

vi.mock("../../api/adminImages", () => ({
  listAdminImages: vi.fn(),
  decideImage: vi.fn(),
  removeAuction: vi.fn(),
}));

const image: AdminImage = {
  id: 7,
  auctionId: 5,
  auctionTitle: "ساعت مچی کلاسیک",
  sellerName: "فروشنده نمونه",
  position: 2,
  status: "pending",
  reason: null,
  url: "/api/v1/auctions/5/images/2",
};

const renderPage = () =>
  render(
    <MemoryRouter>
      <AdminImages />
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.mocked(listAdminImages).mockReset().mockResolvedValue([image]);
  vi.mocked(decideImage)
    .mockReset()
    .mockResolvedValue({ ...image, status: "approved" });
  vi.mocked(removeAuction).mockReset().mockResolvedValue(undefined);
});

describe("AdminImages", () => {
  it("shows each waiting image with its auction and seller", async () => {
    renderPage();
    expect(await screen.findByText("ساعت مچی کلاسیک")).toBeInTheDocument();
    expect(screen.getByText(/فروشنده نمونه/)).toBeInTheDocument();
    expect(screen.getByRole("img")).toHaveAttribute(
      "src",
      "/api/v1/auctions/5/images/2",
    );
    expect(listAdminImages).toHaveBeenCalledWith(
      "pending",
      expect.any(AbortSignal),
    );
  });

  it("switches to the automatically rejected images", async () => {
    renderPage();
    await userEvent
      .setup()
      .click(await screen.findByRole("button", { name: /رد‌شده/ }));
    await waitFor(() =>
      expect(listAdminImages).toHaveBeenLastCalledWith(
        "rejected",
        expect.any(AbortSignal),
      ),
    );
  });

  it("approves an image and reloads", async () => {
    renderPage();
    await userEvent
      .setup()
      .click(await screen.findByRole("button", { name: "تأیید تصویر" }));
    await waitFor(() =>
      expect(decideImage).toHaveBeenCalledWith(7, { decision: "approve" }),
    );
    await waitFor(() => expect(listAdminImages).toHaveBeenCalledTimes(2));
  });

  it("needs a reason before rejecting and then rejects", async () => {
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "رد تصویر" }));
    await user.click(screen.getByRole("button", { name: "ثبت رد" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/دلیل/);
    expect(decideImage).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText("دلیل"), "نمایش سلاح در تصویر");
    await user.click(screen.getByRole("button", { name: "ثبت رد" }));
    await waitFor(() =>
      expect(decideImage).toHaveBeenCalledWith(7, {
        decision: "reject",
        reason: "نمایش سلاح در تصویر",
      }),
    );
  });

  it("removes the whole auction with a reason", async () => {
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "حذف مزایده" }));
    await user.type(screen.getByLabelText("دلیل"), "نقض قوانین سایت");
    await user.click(screen.getByRole("button", { name: "ثبت حذف" }));
    await waitFor(() =>
      expect(removeAuction).toHaveBeenCalledWith(5, "نقض قوانین سایت"),
    );
  });

  it("shows the server message when a decision is refused", async () => {
    vi.mocked(decideImage).mockRejectedValue(
      new ApiError(
        409,
        "INVALID_STATE",
        "وضعیت فعلی مزایده اجازه‌ی این کار را نمی‌دهد.",
      ),
    );
    renderPage();
    await userEvent
      .setup()
      .click(await screen.findByRole("button", { name: "تأیید تصویر" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /اجازه‌ی این کار/,
    );
  });

  it("says so when the queue is empty", async () => {
    vi.mocked(listAdminImages).mockResolvedValue([]);
    renderPage();
    expect(
      await screen.findByText(/تصویری برای بررسی نیست/),
    ).toBeInTheDocument();
  });
});
