import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Loading } from "./StatusBlocks";
import Spinner from "./Spinner";

describe("Loading", () => {
  it("announces the waiting state and shows a spinner", () => {
    const { container } = render(<Loading />);
    expect(screen.getByRole("status")).toHaveTextContent(/در حال بارگذاری/);
    expect(container.querySelector(".animate-spin")).not.toBeNull();
  });

  it("accepts a custom label", () => {
    render(<Loading label="در حال دریافت تیکت‌ها..." />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "در حال دریافت تیکت‌ها...",
    );
  });
});

describe("Spinner", () => {
  it("is hidden from assistive technology and has the requested size", () => {
    const { container } = render(<Spinner size={32} />);
    const spinner = container.firstElementChild as HTMLElement;
    expect(spinner).toHaveAttribute("aria-hidden", "true");
    expect(spinner.style.width).toBe("32px");
  });
});
