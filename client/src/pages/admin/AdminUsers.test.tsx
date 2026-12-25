import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AdminUsers from "./AdminUsers";
import { listUsers, reactivateUser, suspendUser } from "../../api/adminUsers";
import { ApiError } from "../../api/client";
import { listRoles } from "../../api/roles";
import type { AdminUser } from "../../types";
import { renderWithContext } from "../../test/renderWithContext";
import { makeUser } from "../../test/users";

vi.mock("../../api/adminUsers", () => ({
  listUsers: vi.fn(),
  suspendUser: vi.fn(),
  reactivateUser: vi.fn(),
}));

vi.mock("../../api/roles", () => ({
  listRoles: vi.fn(),
}));

const user = (overrides: Partial<AdminUser>): AdminUser => ({
  id: 1,
  name: "علی رضایی",
  email: "ali@example.com",
  role: "buyer",
  roles: [],
  status: "active",
  createdAt: "2026-12-10T10:00:00.000Z",
  ...overrides,
});

const rows = [
  user({
    id: 1,
    roles: [{ id: 1, key: "buyer", name: "خریدار", active: true }],
  }),
  user({
    id: 2,
    name: "مریم احمدی",
    email: "maryam@example.com",
    role: "seller",
    roles: [{ id: 2, key: "seller", name: "فروشنده", active: true }],
    status: "suspended",
  }),
  user({
    id: 3,
    name: "مدیر سامانه",
    email: "admin@example.com",
    role: "admin",
    roles: [{ id: 3, key: "admin", name: "مدیر", active: true }],
  }),
];

const roles = [
  {
    id: 1,
    key: "buyer",
    name: "خریدار",
    description: "",
    isSystem: true,
    isActive: true,
    permissions: [],
    userCount: 1,
  },
  {
    id: 2,
    key: "seller",
    name: "فروشنده",
    description: "",
    isSystem: true,
    isActive: true,
    permissions: [],
    userCount: 1,
  },
  {
    id: 3,
    key: "admin",
    name: "مدیر",
    description: "",
    isSystem: true,
    isActive: true,
    permissions: [],
    userCount: 1,
  },
];

const page = (items: AdminUser[], extra: object = {}) => ({
  items,
  page: 1,
  pageSize: 20,
  total: items.length,
  ...extra,
});

const rowOf = (name: string) =>
  screen.getByText(name).closest("article") as HTMLElement;

const renderPage = () => renderWithContext(<AdminUsers />, makeUser("admin"));

beforeEach(() => {
  vi.mocked(listUsers).mockReset().mockResolvedValue(page(rows));
  vi.mocked(listRoles).mockReset().mockResolvedValue(roles);
  vi.mocked(suspendUser).mockReset().mockResolvedValue(rows[0]);
  vi.mocked(reactivateUser).mockReset().mockResolvedValue(rows[1]);
});

describe("AdminUsers", () => {
  it("lists users with their role and status", async () => {
    renderPage();

    expect(await screen.findByText("علی رضایی")).toBeInTheDocument();

    expect(within(rowOf("علی رضایی")).getByText("فعال")).toBeInTheDocument();
    expect(within(rowOf("مریم احمدی")).getByText("مسدود")).toBeInTheDocument();
    expect(
      within(rowOf("مریم احمدی")).getByText("فروشنده"),
    ).toBeInTheDocument();
  });

  it("searches after a short pause and goes back to the first page", async () => {
    renderPage();

    await userEvent
      .setup()
      .type(await screen.findByLabelText("جستجوی کاربر"), "ali");

    await waitFor(() =>
      expect(listUsers).toHaveBeenLastCalledWith(
        { q: "ali", role: undefined, status: undefined, page: 1 },
        expect.any(AbortSignal),
      ),
    );
  });

  it("filters by role and status", async () => {
    renderPage();

    const user_ = userEvent.setup();

    await user_.selectOptions(await screen.findByLabelText("نقش"), "seller");

    await waitFor(() =>
      expect(listUsers).toHaveBeenLastCalledWith(
        expect.objectContaining({ role: "seller" }),
        expect.any(AbortSignal),
      ),
    );

    await user_.selectOptions(screen.getByLabelText("وضعیت"), "suspended");

    await waitFor(() =>
      expect(listUsers).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: "suspended" }),
        expect.any(AbortSignal),
      ),
    );
  });

  it("needs a reason before suspending", async () => {
    renderPage();

    const u = userEvent.setup();

    await u.click(
      await screen.findByRole("button", {
        name: "مسدود کردن علی رضایی",
      }),
    );

    await u.click(screen.getByRole("button", { name: "ثبت مسدودسازی" }));

    expect(screen.getByRole("alert")).toHaveTextContent(/دلیل/);
    expect(suspendUser).not.toHaveBeenCalled();
  });

  it("suspends with a reason and reloads the list", async () => {
    renderPage();

    const u = userEvent.setup();

    await u.click(
      await screen.findByRole("button", {
        name: "مسدود کردن علی رضایی",
      }),
    );

    await u.type(
      screen.getByLabelText("دلیل مسدودسازی"),
      "رفتار مشکوک در مزایده‌ها",
    );

    await u.click(screen.getByRole("button", { name: "ثبت مسدودسازی" }));

    await waitFor(() =>
      expect(suspendUser).toHaveBeenCalledWith(1, "رفتار مشکوک در مزایده‌ها"),
    );

    await waitFor(() => expect(listUsers).toHaveBeenCalledTimes(2));
  });

  it("reactivates a suspended user and offers no suspension for administrators", async () => {
    renderPage();

    await userEvent.setup().click(
      await screen.findByRole("button", {
        name: "فعال‌سازی مریم احمدی",
      }),
    );

    await waitFor(() => expect(reactivateUser).toHaveBeenCalledWith(2));

    expect(
      screen.getByRole("button", {
        name: "مسدود کردن مدیر سامانه",
      }),
    ).toBeDisabled();
  });

  it("shows the server message when an action is refused", async () => {
    vi.mocked(suspendUser).mockRejectedValue(
      new ApiError(
        409,
        "CANNOT_SUSPEND_ADMIN",
        "حساب مدیر سامانه قابل مسدود شدن نیست.",
      ),
    );

    renderPage();

    const u = userEvent.setup();

    await u.click(
      await screen.findByRole("button", {
        name: "مسدود کردن علی رضایی",
      }),
    );

    await u.type(screen.getByLabelText("دلیل مسدودسازی"), "دلیل کافی");

    await u.click(screen.getByRole("button", { name: "ثبت مسدودسازی" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /قابل مسدود شدن نیست/,
    );
  });

  it("pages through the users", async () => {
    vi.mocked(listUsers).mockResolvedValue(page(rows, { total: 45 }));

    renderPage();

    const u = userEvent.setup();

    expect(await screen.findByText(/صفحه ۱ از ۳/)).toBeInTheDocument();

    expect(screen.getByRole("button", { name: "صفحه‌ی قبل" })).toBeDisabled();

    await u.click(screen.getByRole("button", { name: "صفحه‌ی بعد" }));

    await waitFor(() =>
      expect(listUsers).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 2 }),
        expect.any(AbortSignal),
      ),
    );
  });
});
