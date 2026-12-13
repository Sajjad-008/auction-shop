import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import CategoryTree from "./CategoryTree";
import { sampleCategories } from "../../test/categories";

const renderTree = (activeSlug?: string) =>
  render(
    <MemoryRouter>
      <CategoryTree categories={sampleCategories} activeSlug={activeSlug} />
    </MemoryRouter>,
  );

describe("CategoryTree", () => {
  it("shows only the root categories at first", () => {
    renderTree();
    expect(screen.getByRole("link", { name: /الکترونیک/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /هنر/ })).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /موبایل و تبلت/ }),
    ).not.toBeInTheDocument();
  });

  it("links every category to its page", () => {
    renderTree();
    expect(screen.getByRole("link", { name: /الکترونیک/ })).toHaveAttribute(
      "href",
      "/category/electronics",
    );
  });

  it("shows the number of auctions next to the name", () => {
    renderTree();
    expect(
      within(screen.getByRole("link", { name: /الکترونیک/ })).getByText("۱۲"),
    ).toBeInTheDocument();
  });

  it("expands and collapses a branch with its button", async () => {
    renderTree();
    const user = userEvent.setup();
    const open = screen.getByRole("button", { name: /باز کردن الکترونیک/ });
    await user.click(open);

    expect(
      screen.getByRole("link", { name: /موبایل و تبلت/ }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("treeitem")[0]).toHaveAttribute(
      "aria-expanded",
      "true",
    );

    await user.click(screen.getByRole("button", { name: /بستن الکترونیک/ }));
    expect(
      screen.queryByRole("link", { name: /موبایل و تبلت/ }),
    ).not.toBeInTheDocument();
  });

  it("opens the branches that lead to the active category", () => {
    renderTree("phones");
    expect(
      screen.getByRole("link", { name: /گوشی موبایل/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /گوشی موبایل/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("has no toggle button for a category without children", () => {
    renderTree();
    expect(
      screen.queryByRole("button", { name: /هنر/ }),
    ).not.toBeInTheDocument();
  });

  it("expands with the left arrow and collapses with the right arrow (right-to-left layout)", async () => {
    renderTree();
    const user = userEvent.setup();
    const link = screen.getByRole("link", { name: /الکترونیک/ });

    link.focus();
    await user.keyboard("{ArrowLeft}");
    expect(
      screen.getByRole("link", { name: /موبایل و تبلت/ }),
    ).toBeInTheDocument();

    await user.keyboard("{ArrowRight}");
    expect(
      screen.queryByRole("link", { name: /موبایل و تبلت/ }),
    ).not.toBeInTheDocument();
  });

  it("renders nothing when there are no categories", () => {
    const { container } = render(
      <MemoryRouter>
        <CategoryTree categories={[]} />
      </MemoryRouter>,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
