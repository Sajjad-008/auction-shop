import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import AdminAudit from "./AdminAudit";
import { listAudit } from "../../api/audit";
import type { AuditEntry } from "../../types";

vi.mock("../../api/audit", () => ({ listAudit: vi.fn() }));

const entry = (overrides: Partial<AuditEntry>): AuditEntry => ({
  id: 1,
  actorName: "مدیر سامانه",
  action: "user.suspend",
  targetType: "user",
  targetId: 7,
  detail: "رفتار مشکوک در مزایده‌ها",
  at: "2026-12-20T10:00:00.000Z",
  ...overrides,
});

beforeEach(() => {
  vi.mocked(listAudit).mockReset();
});

describe("AdminAudit", () => {
  it("shows who did what, to whom and why, in plain Persian", async () => {
    vi.mocked(listAudit).mockResolvedValue([
      entry({
        id: 2,
        action: "auction.reject",
        targetType: "auction",
        targetId: 5,
        detail: "مغایر با قوانین",
      }),
      entry({ id: 1 }),
    ]);
    render(<AdminAudit />);
    expect(await screen.findByText("رد مزایده")).toBeInTheDocument();
    expect(screen.getByText("مسدود کردن کاربر")).toBeInTheDocument();
    expect(screen.getAllByText(/مدیر سامانه/).length).toBe(2);
    expect(screen.getByText(/مغایر با قوانین/)).toBeInTheDocument();
  });

  it("falls back to the raw action name for an unknown action", async () => {
    vi.mocked(listAudit).mockResolvedValue([
      entry({ action: "something.new", detail: null }),
    ]);
    render(<AdminAudit />);
    expect(await screen.findByText("something.new")).toBeInTheDocument();
  });

  it("says so when nothing was recorded", async () => {
    vi.mocked(listAudit).mockResolvedValue([]);
    render(<AdminAudit />);
    expect(await screen.findByText(/موردی ثبت نشده/)).toBeInTheDocument();
  });
});
