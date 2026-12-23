import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ImageGalleryUpload from "./ImageGalleryUpload";
import { resizeImageFile } from "../../utils/image";

vi.mock("../../utils/image", () => ({ resizeImageFile: vi.fn() }));

const file = (name: string) => new File(["x"], name, { type: "image/png" });

beforeEach(() => {
  vi.mocked(resizeImageFile)
    .mockReset()
    .mockImplementation(async (f: File) => `data:${f.name}`);
});

const renderUpload = (
  images: string[] = [],
  onChange = vi.fn(),
  max?: number,
) => {
  render(
    <ImageGalleryUpload
      id="images"
      images={images}
      onChange={onChange}
      max={max}
    />,
  );
  return onChange;
};

describe("ImageGalleryUpload", () => {
  it("shows a drop zone and a counter", () => {
    renderUpload();
    expect(screen.getByText(/برای انتخاب تصویر کلیک کنید/)).toBeInTheDocument();
    expect(screen.getByText(/۰ از ۶/)).toBeInTheDocument();
    expect(screen.getByLabelText("تصاویر کالا")).toHaveAttribute("multiple");
  });

  it("adds several resized images at once, in the order they were chosen", async () => {
    const onChange = renderUpload(["data:old"]);
    await userEvent
      .setup()
      .upload(screen.getByLabelText("تصاویر کالا"), [
        file("a.png"),
        file("b.png"),
      ]);
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith([
        "data:old",
        "data:a.png",
        "data:b.png",
      ]),
    );
  });

  it("takes only as many files as there is room for and says so", async () => {
    const onChange = renderUpload(["d1", "d2", "d3", "d4", "d5"]);
    await userEvent
      .setup()
      .upload(screen.getByLabelText("تصاویر کالا"), [
        file("a.png"),
        file("b.png"),
        file("c.png"),
      ]);
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith([
        "d1",
        "d2",
        "d3",
        "d4",
        "d5",
        "data:a.png",
      ]),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /حداکثر ۶ تصویر/,
    );
  });

  it("shows a spinner with a waiting message while the images are prepared", async () => {
    let finish: (value: string) => void = () => {};
    vi.mocked(resizeImageFile).mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    renderUpload();
    await userEvent
      .setup()
      .upload(screen.getByLabelText("تصاویر کالا"), file("a.png"));

    expect(await screen.findByRole("status")).toHaveTextContent(
      /در حال آماده‌سازی/,
    );
    expect(screen.getByLabelText("تصاویر کالا")).toBeDisabled();
    finish("data:a.png");
    await waitFor(() =>
      expect(screen.queryByRole("status")).not.toBeInTheDocument(),
    );
  });

  it("keeps the images that worked and reports the one that failed", async () => {
    vi.mocked(resizeImageFile).mockImplementation(async (f: File) => {
      if (f.name === "bad.png") throw new Error("حجم تصویر زیاد است.");
      return `data:${f.name}`;
    });
    const onChange = renderUpload();
    await userEvent
      .setup()
      .upload(screen.getByLabelText("تصاویر کالا"), [
        file("bad.png"),
        file("good.png"),
      ]);

    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith(["data:good.png"]),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "حجم تصویر زیاد است.",
    );
  });

  it("marks the first image as the main one and lets the seller remove an image", async () => {
    const onChange = renderUpload(["d1", "d2", "d3"]);
    expect(screen.getByText("تصویر اصلی")).toBeInTheDocument();
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "حذف تصویر ۲" }));
    expect(onChange).toHaveBeenCalledWith(["d1", "d3"]);
  });

  it("makes another image the main one by moving it to the front", async () => {
    const onChange = renderUpload(["d1", "d2", "d3"]);
    await userEvent.setup().click(
      screen.getByRole("button", {
        name: "انتخاب تصویر ۳ به‌عنوان تصویر اصلی",
      }),
    );
    expect(onChange).toHaveBeenCalledWith(["d3", "d1", "d2"]);
    expect(
      screen.queryByRole("button", {
        name: "انتخاب تصویر ۱ به‌عنوان تصویر اصلی",
      }),
    ).not.toBeInTheDocument();
  });

  it("stops offering the drop zone at the limit", () => {
    renderUpload(["d1", "d2"], vi.fn(), 2);
    expect(screen.queryByLabelText("تصاویر کالا")).not.toBeInTheDocument();
    expect(screen.getByText(/۲ از ۲/)).toBeInTheDocument();
  });
  it("hides the main-image star when the order is fixed", () => {
    render(
      <ImageGalleryUpload
        id="images"
        images={["d1", "d2"]}
        onChange={vi.fn()}
        allowCover={false}
      />,
    );
    expect(
      screen.queryByRole("button", { name: /به‌عنوان تصویر اصلی/ }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("تصویر اصلی")).toBeInTheDocument();
  });
  it("marks images that are waiting for review or were rejected", () => {
    render(
      <ImageGalleryUpload
        id="images"
        images={["d1", "d2"]}
        onChange={vi.fn()}
        badges={{ d2: "در انتظار بررسی" }}
      />,
    );
    expect(screen.getByText("در انتظار بررسی")).toBeInTheDocument();
  });
});
