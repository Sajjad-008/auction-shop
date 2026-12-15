import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AuctionGallery from "./AuctionGallery";

const images = ["/1.jpg", "/2.jpg", "/3.jpg"];

const renderGallery = (list = images) =>
  render(<AuctionGallery images={list} title="ساعت مچی" />);

describe("AuctionGallery", () => {
  it("shows nothing clickable when there are no images", () => {
    renderGallery([]);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("shows the first image large and the others as small buttons beside it", () => {
    renderGallery();
    const main = screen.getByRole("button", { name: /تصویر ۱ از ۳/ });
    expect(within(main).getByRole("img")).toHaveAttribute("src", "/1.jpg");

    const strip = screen.getByRole("list", { name: /تصاویر دیگر/ });
    expect(within(strip).getAllByRole("listitem")).toHaveLength(2);
    expect(
      screen.getByRole("button", { name: /تصویر ۲ از ۳/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /تصویر ۳ از ۳/ }),
    ).toBeInTheDocument();
  });

  it("opens the viewer on the clicked thumbnail while the page keeps the first image large", async () => {
    renderGallery();
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /تصویر ۳ از ۳/ }));

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("img")).toHaveAttribute("src", "/3.jpg");
    expect(within(dialog).getByText(/۳ از ۳/)).toBeInTheDocument();
    expect(document.querySelector('img[src="/1.jpg"]')).not.toBeNull();
  });

  it("opens the viewer on the first image when the large image is clicked", async () => {
    renderGallery();
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /تصویر ۱ از ۳/ }));
    expect(within(screen.getByRole("dialog")).getByRole("img")).toHaveAttribute(
      "src",
      "/1.jpg",
    );
  });

  it("goes through the images inside the viewer and closes it", async () => {
    renderGallery();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /تصویر ۲ از ۳/ }));
    await user.click(screen.getByRole("button", { name: "تصویر بعدی" }));
    expect(within(screen.getByRole("dialog")).getByRole("img")).toHaveAttribute(
      "src",
      "/3.jpg",
    );

    await user.click(screen.getByRole("button", { name: "بستن" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("has no thumbnail strip for a single image but can still open the viewer", async () => {
    renderGallery(["/only.jpg"]);
    expect(
      screen.queryByRole("list", { name: /تصاویر دیگر/ }),
    ).not.toBeInTheDocument();
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /تصویر ۱ از ۱/ }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});
