import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AttachmentPicker from "./AttachmentPicker";
import { resizeImageFile } from "../../utils/image";

vi.mock("../../utils/image", () => ({ resizeImageFile: vi.fn() }));

const file = new File(["x"], "a.png", { type: "image/png" });

beforeEach(() => {
  vi.mocked(resizeImageFile)
    .mockReset()
    .mockResolvedValue("data:image/jpeg;base64,AAAA");
});

describe("AttachmentPicker", () => {
  it("adds a resized image", async () => {
    const onChange = vi.fn();
    render(<AttachmentPicker images={[]} onChange={onChange} />);
    await userEvent.setup().upload(screen.getByLabelText("افزودن تصویر"), file);
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith(["data:image/jpeg;base64,AAAA"]),
    );
  });

  it("removes an attachment", async () => {
    const onChange = vi.fn();
    render(
      <AttachmentPicker images={["data:a", "data:b"]} onChange={onChange} />,
    );
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "حذف پیوست ۱" }));
    expect(onChange).toHaveBeenCalledWith(["data:b"]);
  });

  it("stops offering new files at the limit", () => {
    render(
      <AttachmentPicker images={["data:a", "data:b"]} onChange={vi.fn()} />,
    );
    expect(screen.queryByLabelText("افزودن تصویر")).not.toBeInTheDocument();
  });

  it("shows the error when an image cannot be used", async () => {
    vi.mocked(resizeImageFile).mockRejectedValue(
      new Error("حجم تصویر زیاد است."),
    );
    render(<AttachmentPicker images={[]} onChange={vi.fn()} />);
    await userEvent.setup().upload(screen.getByLabelText("افزودن تصویر"), file);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "حجم تصویر زیاد است.",
    );
  });
});
