import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Forbidden from "./Forbidden";
import { roleLabels } from "../../utils/paths";
import type { Role } from "../../types";

const renderPage = (
  currentRole: Role,
  requiredRole?: Role | Role[],
  path = "/",
) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Forbidden currentRole={currentRole} requiredRole={requiredRole} />
    </MemoryRouter>,
  );

describe("Forbidden", () => {
  it("has exactly one main heading", () => {
    renderPage("buyer", "admin");
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("names the required account type", () => {
    renderPage("buyer", "admin");
    expect(screen.getByText(new RegExp(roleLabels.admin))).toBeInTheDocument();
  });

  it("names every role when several are allowed", () => {
    renderPage("admin", ["buyer", "seller"]);
    expect(
      screen.getByText(
        new RegExp(`${roleLabels.buyer} یا ${roleLabels.seller}`),
      ),
    ).toBeInTheDocument();
  });

  it("shows a general message when no required role is provided", () => {
    renderPage("buyer");
    expect(
      screen.getByText(/مجوز دسترسی به این بخش را ندارد/),
    ).toBeInTheDocument();
  });

  it("links a buyer back to the auction list", () => {
    renderPage("buyer", "seller");
    expect(screen.getByRole("link", { name: /پنل کاربری/ })).toHaveAttribute(
      "href",
      "/auctions",
    );
  });

  it("links a seller back to the seller panel", () => {
    renderPage("seller", "admin");
    expect(screen.getByRole("link", { name: /پنل کاربری/ })).toHaveAttribute(
      "href",
      "/seller",
    );
  });

  it("lets the user report an access problem to support", () => {
    renderPage("buyer", "admin");
    expect(screen.getByRole("link", { name: /مشکل دسترسی/ })).toHaveAttribute(
      "href",
      "/support/new",
    );
  });

  it("does not show the requested address", () => {
    renderPage("buyer", "admin", "/admin/secret-page");
    expect(screen.queryByText(/secret-page/)).not.toBeInTheDocument();
  });

  it("hides the back button when there is no history", () => {
    renderPage("buyer", "admin");
    expect(
      screen.queryByRole("button", { name: /صفحه‌ی قبل/ }),
    ).not.toBeInTheDocument();
  });

  it("shows the back button when there is history", () => {
    vi.spyOn(window.history, "length", "get").mockReturnValue(3);
    renderPage("buyer", "admin");
    expect(screen.getByRole("button", { name: /قبل/ })).toBeInTheDocument();
  });
});
