import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AdminRoles from "./AdminRoles";
import {
  createRole,
  deleteRole,
  listPermissions,
  listRoles,
  updateRole,
} from "../../api/roles";
import { renderWithContext } from "../../test/renderWithContext";
import { makeUser } from "../../test/users";
import type { PermissionInfo, RoleInfo } from "../../types";

vi.mock("../../api/roles", () => ({
  listRoles: vi.fn(),
  listPermissions: vi.fn(),
  createRole: vi.fn(),
  updateRole: vi.fn(),
  deleteRole: vi.fn(),
}));

const permissions: PermissionInfo[] = [
  {
    key: "categories.manage",
    group: "admin",
    description: "مدیریت دسته‌بندی‌ها",
  },
  { key: "audit.view", group: "admin", description: "مشاهده‌ی گزارش ممیزی" },
  {
    key: "bids.place",
    group: "buyer",
    description: "ثبت پیشنهاد در مزایده‌ها",
  },
];

const role = (overrides: Partial<RoleInfo>): RoleInfo => ({
  id: 1,
  key: "buyer",
  name: "خریدار",
  description: "",
  isSystem: true,
  isActive: true,
  permissions: ["bids.place"],
  userCount: 3,
  ...overrides,
});

const roles = [
  role({}),
  role({
    id: 2,
    key: "admin",
    name: "مدیر سامانه",
    permissions: ["categories.manage", "audit.view"],
    userCount: 1,
  }),
  role({
    id: 3,
    key: "catalog",
    name: "مدیر کاتالوگ",
    isSystem: false,
    permissions: ["categories.manage"],
    userCount: 0,
  }),
];

const admin = makeUser("admin");

beforeEach(() => {
  vi.mocked(listRoles).mockReset().mockResolvedValue(roles);
  vi.mocked(listPermissions).mockReset().mockResolvedValue(permissions);
  vi.mocked(createRole).mockReset().mockResolvedValue(roles[2]);
  vi.mocked(updateRole).mockReset().mockResolvedValue(roles[2]);
  vi.mocked(deleteRole).mockReset().mockResolvedValue(undefined);
});

describe("AdminRoles", () => {
  it("lists the roles with their kind, user count and permission count", async () => {
    renderWithContext(<AdminRoles />, admin);
    expect(await screen.findByText("مدیر کاتالوگ")).toBeInTheDocument();
    expect(screen.getAllByText("نقش سامانه")).toHaveLength(2);
    expect(screen.getByText("نقش سفارشی")).toBeInTheDocument();
    expect(screen.getByText("۳ کاربر")).toBeInTheDocument();
  });

  it("hides the creation and editing controls from someone who may only view", async () => {
    renderWithContext(
      <AdminRoles />,
      makeUser("buyer", { permissions: ["roles.view"] }),
    );
    await screen.findByText("مدیر کاتالوگ");
    expect(
      screen.queryByRole("button", { name: "ساخت نقش جدید" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /ویرایش/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /حذف/ }),
    ).not.toBeInTheDocument();
  });

  it("validates the key and the name before calling the server", async () => {
    renderWithContext(<AdminRoles />, admin);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: "ساخت نقش جدید" }),
    );
    await user.click(screen.getByRole("button", { name: "ذخیره‌ی نقش" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/نام نقش/);

    await user.type(screen.getByLabelText("نام نقش"), "مدیر کاتالوگ");
    await user.type(screen.getByLabelText("شناسه‌ی نقش"), "Bad Key");
    await user.click(screen.getByRole("button", { name: "ذخیره‌ی نقش" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/شناسه/);
    expect(createRole).not.toHaveBeenCalled();
  });

  it("creates a role with the chosen permissions", async () => {
    renderWithContext(<AdminRoles />, admin);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: "ساخت نقش جدید" }),
    );
    await user.type(screen.getByLabelText("شناسه‌ی نقش"), "catalog_2");
    await user.type(screen.getByLabelText("نام نقش"), "مدیر کاتالوگ دو");
    await user.click(screen.getByLabelText("مدیریت دسته‌بندی‌ها"));
    await user.click(screen.getByRole("button", { name: "ذخیره‌ی نقش" }));

    await waitFor(() =>
      expect(createRole).toHaveBeenCalledWith({
        key: "catalog_2",
        name: "مدیر کاتالوگ دو",
        description: "",
        permissions: ["categories.manage"],
      }),
    );
  });

  it("selects or clears a whole group at once", async () => {
    renderWithContext(<AdminRoles />, admin);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: "ساخت نقش جدید" }),
    );
    await user.click(
      screen.getByRole("button", { name: "انتخاب همه‌ی مدیریت سامانه" }),
    );
    expect(screen.getByLabelText("مدیریت دسته‌بندی‌ها")).toBeChecked();
    expect(screen.getByLabelText("مشاهده‌ی گزارش ممیزی")).toBeChecked();
    expect(screen.getByLabelText("ثبت پیشنهاد در مزایده‌ها")).not.toBeChecked();
  });

  it("edits a role: the form is prefilled and only the changes are saved", async () => {
    renderWithContext(<AdminRoles />, admin);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: "ویرایش مدیر کاتالوگ" }),
    );
    expect(screen.getByLabelText("نام نقش")).toHaveValue("مدیر کاتالوگ");
    expect(screen.getByLabelText("مدیریت دسته‌بندی‌ها")).toBeChecked();

    await user.click(screen.getByLabelText("مشاهده‌ی گزارش ممیزی"));
    await user.click(screen.getByRole("button", { name: "ذخیره‌ی نقش" }));
    await waitFor(() =>
      expect(updateRole).toHaveBeenCalledWith(3, {
        name: "مدیر کاتالوگ",
        description: "",
        permissions: ["categories.manage", "audit.view"],
      }),
    );
  });

  it("locks the permissions of the administrator role", async () => {
    renderWithContext(<AdminRoles />, admin);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: "ویرایش مدیر سامانه" }),
    );
    expect(screen.getByText(/قفل است/)).toBeInTheDocument();
    expect(screen.getByLabelText("مدیریت دسته‌بندی‌ها")).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "غیرفعال کردن مدیر سامانه" }),
    ).toBeDisabled();
  });

  it("deactivates a role", async () => {
    renderWithContext(<AdminRoles />, admin);
    await userEvent
      .setup()
      .click(
        await screen.findByRole("button", {
          name: "غیرفعال کردن مدیر کاتالوگ",
        }),
      );
    await waitFor(() =>
      expect(updateRole).toHaveBeenCalledWith(3, { isActive: false }),
    );
  });

  it("cannot delete system roles or roles that are in use, but deletes a free custom role after confirmation", async () => {
    renderWithContext(<AdminRoles />, admin);
    const user = userEvent.setup();
    expect(
      await screen.findByRole("button", { name: "حذف خریدار" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "حذف مدیر کاتالوگ" }),
    ).toBeEnabled();

    await user.click(screen.getByRole("button", { name: "حذف مدیر کاتالوگ" }));
    await user.click(screen.getByRole("button", { name: "بله، حذف شود" }));
    await waitFor(() => expect(deleteRole).toHaveBeenCalledWith(3));
  });

  it("has no page-level leak: inactive roles are shown as such", async () => {
    vi.mocked(listRoles).mockResolvedValue([
      role({
        id: 9,
        key: "x_role",
        name: "نقش خاموش",
        isActive: false,
        isSystem: false,
        userCount: 0,
      }),
    ]);
    renderWithContext(<AdminRoles />, admin);
    const card = (await screen.findByText("نقش خاموش")).closest(
      "article",
    ) as HTMLElement;
    expect(within(card).getByText("غیرفعال")).toBeInTheDocument();
  });
});
