import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AdminModeration from "./AdminModeration";
import { addTerm, deleteTerm, listTerms } from "../../api/moderationTerms";
import { ApiError } from "../../api/client";
import type { ModerationTerm } from "../../types";

vi.mock("../../api/moderationTerms", () => ({
  listTerms: vi.fn(),
  addTerm: vi.fn(),
  deleteTerm: vi.fn(),
}));

const terms: ModerationTerm[] = [
  { id: 1, kind: "weapons", term: "اسلحه" },
  { id: 2, kind: "weak", term: "شمشیر" },
];

beforeEach(() => {
  vi.mocked(listTerms).mockReset().mockResolvedValue(terms);
  vi.mocked(addTerm)
    .mockReset()
    .mockResolvedValue({ id: 3, kind: "illegal", term: "نمونه" });
  vi.mocked(deleteTerm).mockReset().mockResolvedValue(undefined);
});

describe("AdminModeration", () => {
  it("groups the terms by kind", async () => {
    render(<AdminModeration />);
    expect(await screen.findByText("اسلحه")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /سلاح و مهمات/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /نیازمند بررسی مدیر/ }),
    ).toBeInTheDocument();
    expect(screen.getByText("شمشیر")).toBeInTheDocument();
  });

  it("adds a term of the chosen kind and clears the field", async () => {
    render(<AdminModeration />);
    const user = userEvent.setup();
    await user.selectOptions(await screen.findByLabelText("نوع"), "illegal");
    await user.type(screen.getByLabelText("عبارت جدید"), "نمونه");
    await user.click(screen.getByRole("button", { name: "افزودن" }));

    await waitFor(() =>
      expect(addTerm).toHaveBeenCalledWith("illegal", "نمونه"),
    );
    await waitFor(() =>
      expect(screen.getByLabelText("عبارت جدید")).toHaveValue(""),
    );
    expect(listTerms).toHaveBeenCalledTimes(2);
  });

  it("does not call the server for a term that is too short", async () => {
    render(<AdminModeration />);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("عبارت جدید"), "ا");
    await user.click(screen.getByRole("button", { name: "افزودن" }));
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(addTerm).not.toHaveBeenCalled();
  });

  it("shows the server message for a duplicate", async () => {
    vi.mocked(addTerm).mockRejectedValue(
      new ApiError(409, "TERM_EXISTS", "این عبارت قبلاً ثبت شده است."),
    );
    render(<AdminModeration />);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("عبارت جدید"), "اسلحه");
    await user.click(screen.getByRole("button", { name: "افزودن" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/قبلاً ثبت شده/);
  });

  it("deletes a term after confirmation", async () => {
    render(<AdminModeration />);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: "حذف عبارت اسلحه" }),
    );
    expect(deleteTerm).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "بله، حذف شود" }));
    await waitFor(() => expect(deleteTerm).toHaveBeenCalledWith(1));
  });
});
