import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ImageUpload from "./ImageUpload";

const file = new File(["x"], "photo.png", { type: "image/png" });

const renderUpload = (
  props: Partial<React.ComponentProps<typeof ImageUpload>> = {},
) => {
  const onFile = vi.fn();
  const onRemove = vi.fn();
  render(
    <ImageUpload
      id="image"
      value={null}
      onFile={onFile}
      onRemove={onRemove}
      {...props}
    />,
  );
  return { onFile, onRemove };
};

describe("ImageUpload", () => {
  it("shows a drop zone with instructions and an input limited to images", () => {
    renderUpload();
    expect(screen.getByText(/برای انتخاب تصویر کلیک کنید/)).toBeInTheDocument();
    expect(screen.getByLabelText("تصویر کالا")).toHaveAttribute(
      "accept",
      "image/jpeg,image/png,image/webp",
    );
  });

  it("reports the chosen file", async () => {
    const { onFile } = renderUpload();
    await userEvent.setup().upload(screen.getByLabelText("تصویر کالا"), file);
    expect(onFile).toHaveBeenCalledWith(file);
  });

  it("reports a file dropped on the zone", () => {
    const { onFile } = renderUpload();
    fireEvent.drop(screen.getByTestId("dropzone"), {
      dataTransfer: { files: [file] },
    });
    expect(onFile).toHaveBeenCalledWith(file);
  });

  it("shows a preview with change and remove actions when there is an image", async () => {
    const { onRemove } = renderUpload({ value: "data:image/jpeg;base64,AAAA" });
    expect(screen.getByAltText(/پیش‌نمایش/)).toHaveAttribute(
      "src",
      "data:image/jpeg;base64,AAAA",
    );
    expect(screen.getByText("تغییر تصویر")).toBeInTheDocument();
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /حذف تصویر/ }));
    expect(onRemove).toHaveBeenCalled();
  });

  it("shows a spinner with a waiting message and disables the input while processing", () => {
    const { onFile } = renderUpload({ busy: true });
    expect(screen.getByRole("status")).toHaveTextContent(/در حال آماده‌سازی/);
    expect(screen.getByLabelText("تصویر کالا")).toBeDisabled();
    fireEvent.drop(screen.getByTestId("dropzone"), {
      dataTransfer: { files: [file] },
    });
    expect(onFile).not.toHaveBeenCalled();
  });

  it("shows an error message", () => {
    renderUpload({ error: "حجم تصویر زیاد است." });
    expect(screen.getByRole("alert")).toHaveTextContent("حجم تصویر زیاد است.");
  });
});
