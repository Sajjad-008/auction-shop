import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Outlet, Route, Routes } from "react-router-dom";
import PermissionGuard from "./PermissionGuard";
import { makeUser } from "../../test/users";
import type { AppContext, User } from "../../types";

const renderGuard = (
  user: User | null,
  permission: string | string[],
  guestOk = false,
) => {
  const context = { user } as unknown as AppContext;
  render(
    <MemoryRouter initialEntries={["/secret"]}>
      <Routes>
        <Route element={<Outlet context={context} />}>
          <Route
            path="/secret"
            element={
              <PermissionGuard permission={permission} guestOk={guestOk}>
                <p>محتوای محافظت‌شده</p>
              </PermissionGuard>
            }
          />
          <Route path="/login" element={<p>صفحه‌ی ورود</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
};

describe("PermissionGuard", () => {
  it("sends a guest to the login page, unless guests are allowed", () => {
    renderGuard(null, "bids.place");
    expect(screen.getByText("صفحه‌ی ورود")).toBeInTheDocument();
  });

  it("shows the content to a guest when guests are allowed", () => {
    renderGuard(null, "bids.place", true);
    expect(screen.getByText("محتوای محافظت‌شده")).toBeInTheDocument();
  });

  it("shows the content to a user who has the permission", () => {
    renderGuard(makeUser("buyer"), "bids.place");
    expect(screen.getByText("محتوای محافظت‌شده")).toBeInTheDocument();
  });

  it("accepts any of several permissions", () => {
    renderGuard(makeUser("support"), ["tickets.view_own", "tickets.answer"]);
    expect(screen.getByText("محتوای محافظت‌شده")).toBeInTheDocument();
  });

  it("shows the 403 page to a user without the permission, even an administrator", () => {
    renderGuard(makeUser("admin"), "bids.place");
    expect(screen.queryByText("محتوای محافظت‌شده")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(
      screen.getByText(/مجوز دسترسی به این بخش را ندارد/),
    ).toBeInTheDocument();
  });
});
