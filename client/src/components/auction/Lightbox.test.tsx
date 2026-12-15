import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Lightbox from "./Lightbox";

const images = ["/a.jpg", "/b.jpg", "/c.jpg"];

function Harness({
  start = 0,
  list = images,
  onClose = () => {},
}: {
  start?: number;
  list?: string[];
  onClose?: () => void;
}) {
  const [index, setIndex] = useState(start);
  return (
    <Lightbox
      images={list}
      index={index}
      title="ساعت مچی"
      onIndexChange={setIndex}
      onClose={onClose}
    />
  );
}

const shown = () =>
  within(screen.getByRole("dialog")).getByRole("img").getAttribute("src");

describe("Lightbox", () => {
  it("shows the chosen image over the page with a counter", () => {
    render(<Harness start={1} />);
    expect(screen.getByRole("dialog")).toHaveAttribute("aria-modal", "true");
    expect(shown()).toBe("/b.jpg");
    expect(screen.getByText(/۲ از ۳/)).toBeInTheDocument();
  });

  it("moves with the buttons and wraps around at both ends", async () => {
    render(<Harness />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "تصویر بعدی" }));
    expect(shown()).toBe("/b.jpg");
    await user.click(screen.getByRole("button", { name: "تصویر قبلی" }));
    await user.click(screen.getByRole("button", { name: "تصویر قبلی" }));
    expect(shown()).toBe("/c.jpg");
    await user.click(screen.getByRole("button", { name: "تصویر بعدی" }));
    expect(shown()).toBe("/a.jpg");
  });

  it("moves with the arrow keys: left goes forward and right goes back (right-to-left layout)", async () => {
    render(<Harness />);
    const user = userEvent.setup();
    await user.keyboard("{ArrowLeft}");
    expect(shown()).toBe("/b.jpg");
    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(shown()).toBe("/c.jpg");
  });

  it("closes with Escape, the close button or a click on the dark background, but not on the image", async () => {
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    const user = userEvent.setup();

    await user.click(within(screen.getByRole("dialog")).getByRole("img"));
    expect(onClose).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "بستن" }));
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("dialog"));
    expect(onClose).toHaveBeenCalledTimes(2);

    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("has no navigation and no counter for a single image", () => {
    render(<Harness list={["/only.jpg"]} />);
    expect(
      screen.queryByRole("button", { name: "تصویر بعدی" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "تصویر قبلی" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/از ۱/)).not.toBeInTheDocument();
  });

  it("locks the scrolling of the page while open and restores it afterwards", () => {
    const { unmount } = render(<Harness />);
    expect(document.body.style.overflow).toBe("hidden");
    unmount();
    expect(document.body.style.overflow).toBe("");
  });

  it("focuses the close button on open and gives the focus back to the page when closed", async () => {
    function Page() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>باز کن</button>
          {open && (
            <Lightbox
              images={images}
              index={0}
              title="x"
              onIndexChange={() => {}}
              onClose={() => setOpen(false)}
            />
          )}
        </>
      );
    }
    render(<Page />);
    const user = userEvent.setup();
    const opener = screen.getByRole("button", { name: "باز کن" });
    await user.click(opener);
    expect(screen.getByRole("button", { name: "بستن" })).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("keeps the keyboard focus inside while open", async () => {
    render(<Harness />);
    const user = userEvent.setup();
    expect(screen.getByRole("button", { name: "بستن" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "تصویر بعدی" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "تصویر قبلی" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "بستن" })).toHaveFocus();
  });
});
