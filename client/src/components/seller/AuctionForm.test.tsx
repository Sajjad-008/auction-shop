import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AuctionForm from "./AuctionForm";
import type { AuctionFormValues } from "./AuctionForm";
import {
  addAuctionImage,
  createAuction,
  deleteAuctionImage,
  updateAuction,
} from "../../api/auctions";
import { ApiError } from "../../api/client";
import { CategoriesProvider } from "../../hooks/useCategories";
import { resizeImageFile } from "../../utils/image";
import { makeAuction } from "../../test/fixtures";
import { sampleCategories } from "../../test/categories";

vi.mock("../../api/auctions", () => ({
  createAuction: vi.fn(),
  updateAuction: vi.fn(),
  addAuctionImage: vi.fn(),
  deleteAuctionImage: vi.fn(),
}));

vi.mock("../../utils/image", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../utils/image")>()),
  resizeImageFile: vi.fn(),
}));

vi.mock("../auction/FavoriteButton", () => ({
  default: () => null,
}));

const values: AuctionFormValues = {
  title: "ساعت مچی کلاسیک",
  category: "phones",
  description: "توضیحات کامل درباره‌ی این کالا که به اندازه‌ی کافی بلند است.",
  startPrice: "1000000",
  bidStep: "100000",
  duration: 60,
};

const stored = [1, 2, 3].map((n) => `/api/v1/auctions/9/images/${n}`);

const renderForm = (props: React.ComponentProps<typeof AuctionForm>) =>
  render(
    <MemoryRouter initialEntries={["/form"]}>
      <CategoriesProvider
        value={{ categories: sampleCategories, reload: vi.fn() }}
      >
        <Routes>
          <Route path="/form" element={<AuctionForm {...props} />} />
          <Route path="/seller/auctions" element={<p>فهرست مزایده‌ها</p>} />
        </Routes>
      </CategoriesProvider>
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.mocked(createAuction)
    .mockReset()
    .mockResolvedValue(makeAuction({ id: 5, status: "running" }));

  vi.mocked(updateAuction)
    .mockReset()
    .mockResolvedValue(makeAuction({ id: 9, status: "running" }));

  vi.mocked(addAuctionImage)
    .mockReset()
    .mockResolvedValue({ position: 1, status: "approved" });

  vi.mocked(deleteAuctionImage).mockReset().mockResolvedValue(undefined);

  vi.mocked(resizeImageFile)
    .mockReset()
    .mockResolvedValue("data:image/jpeg;base64,AAAA");
});

describe("AuctionForm in create mode", () => {
  it("creates the auction and goes back to the list", async () => {
    renderForm({ mode: "create" });

    const user = userEvent.setup();

    await user.type(screen.getByLabelText("عنوان مزایده"), "ساعت مچی کلاسیک");

    await user.selectOptions(screen.getByLabelText("دسته‌بندی"), "phones");

    await user.type(screen.getByLabelText("توضیحات"), values.description);

    await user.type(screen.getByLabelText(/قیمت پایه/), "1000000");
    await user.type(screen.getByLabelText(/گام پیشنهاد/), "100000");

    await user.click(screen.getByRole("button", { name: "ثبت مزایده" }));

    await waitFor(() =>
      expect(createAuction).toHaveBeenCalledWith({
        title: "ساعت مچی کلاسیک",
        category: "phones",
        description: values.description,
        startPrice: 1_000_000,
        bidStep: 100_000,
        durationMinutes: 1440,
      }),
    );

    expect(await screen.findByText("فهرست مزایده‌ها")).toBeInTheDocument();
  });

  it("does not call the server while fields are invalid", async () => {
    renderForm({ mode: "create" });

    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "ثبت مزایده" }));

    expect(screen.getAllByRole("alert").length).toBeGreaterThan(0);
    expect(createAuction).not.toHaveBeenCalled();
  });
});

describe("AuctionForm in edit mode", () => {
  const edit = () =>
    renderForm({
      mode: "edit",
      auctionId: 9,
      initialValues: values,
      initialImages: stored,
    });

  it("is prefilled and offers to resubmit", () => {
    edit();

    expect(screen.getByLabelText("عنوان مزایده")).toHaveValue(
      "ساعت مچی کلاسیک",
    );

    expect(screen.getByLabelText("دسته‌بندی")).toHaveValue("phones");

    expect(
      screen.getByRole("button", { name: /ارسال دوباره/ }),
    ).toBeInTheDocument();

    expect(screen.getAllByAltText(/پیش‌نمایش تصویر/)).toHaveLength(3);
  });

  it("does not offer a new main image while stored images remain", () => {
    edit();

    expect(
      screen.queryByRole("button", { name: /به‌عنوان تصویر اصلی/ }),
    ).not.toBeInTheDocument();
  });

  it("updates the auction, deletes the removed images from the highest position, then uploads new ones", async () => {
    edit();

    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "حذف تصویر ۳" }));
    await user.click(screen.getByRole("button", { name: "حذف تصویر ۱" }));

    await user.upload(
      screen.getByLabelText("تصاویر کالا"),
      new File(["x"], "new.png", { type: "image/png" }),
    );

    await screen.findAllByAltText(/پیش‌نمایش تصویر/);

    await user.click(screen.getByRole("button", { name: /ارسال دوباره/ }));

    await waitFor(() => expect(updateAuction).toHaveBeenCalledTimes(1));

    expect(vi.mocked(updateAuction).mock.calls[0][0]).toBe(9);

    await waitFor(() => expect(addAuctionImage).toHaveBeenCalledTimes(1));

    expect(vi.mocked(deleteAuctionImage).mock.calls).toEqual([
      [9, 3],
      [9, 1],
    ]);

    expect(vi.mocked(addAuctionImage).mock.calls[0][0]).toBe(9);

    expect(await screen.findByText("فهرست مزایده‌ها")).toBeInTheDocument();
  });

  it("shows the server message and stays on the form when the update is refused", async () => {
    vi.mocked(updateAuction).mockRejectedValue(
      new ApiError(
        409,
        "INVALID_STATE",
        "وضعیت فعلی مزایده اجازه‌ی این کار را نمی‌دهد.",
      ),
    );

    edit();

    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /ارسال دوباره/ }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /اجازه‌ی این کار/,
    );

    expect(deleteAuctionImage).not.toHaveBeenCalled();

    expect(screen.queryByText("فهرست مزایده‌ها")).not.toBeInTheDocument();
  });
});

describe("AuctionForm editing a running auction", () => {
  const live = (bidCount: number) =>
    renderForm({
      mode: "edit",
      kind: "live",
      auctionId: 9,
      bidCount,
      initialValues: values,
      initialImages: stored,
      initialImageStatuses: ["approved", "pending", "approved"],
    });

  it("always locks the duration and offers to save the changes", () => {
    live(0);

    expect(screen.getByLabelText("مدت مزایده")).toBeDisabled();

    expect(
      screen.getByRole("button", { name: "ذخیره‌ی تغییرات" }),
    ).toBeInTheDocument();
  });

  it("keeps every other field editable before the first bid", () => {
    live(0);

    expect(screen.getByLabelText("عنوان مزایده")).toBeEnabled();
    expect(screen.getByLabelText("دسته‌بندی")).toBeEnabled();
    expect(screen.getByLabelText(/قیمت پایه/)).toBeEnabled();
    expect(screen.getByLabelText(/گام پیشنهاد/)).toBeEnabled();
  });

  it("locks title, category and prices after the first bid but not the description", () => {
    live(2);

    expect(screen.getByLabelText("عنوان مزایده")).toBeDisabled();
    expect(screen.getByLabelText("دسته‌بندی")).toBeDisabled();
    expect(screen.getByLabelText(/قیمت پایه/)).toBeDisabled();
    expect(screen.getByLabelText(/گام پیشنهاد/)).toBeDisabled();

    expect(screen.getByLabelText("توضیحات")).toBeEnabled();

    expect(screen.getByText(/فقط توضیحات قابل ویرایش است/)).toBeInTheDocument();
  });

  it("saves with the existing duration and goes back to the list", async () => {
    live(0);

    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "ذخیره‌ی تغییرات" }));

    await waitFor(() => expect(updateAuction).toHaveBeenCalledTimes(1));

    expect(vi.mocked(updateAuction).mock.calls[0][1]).toMatchObject({
      durationMinutes: 60,
    });

    expect(createAuction).not.toHaveBeenCalled();

    expect(await screen.findByText("فهرست مزایده‌ها")).toBeInTheDocument();
  });

  it("marks the images that wait for review", () => {
    live(0);

    expect(screen.getByText("در انتظار بررسی")).toBeInTheDocument();
  });
});
