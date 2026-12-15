import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import LandingProcess from "./LandingProcess";
import LandingRules from "./LandingRules";

describe("LandingProcess", () => {
  it("explains the six steps from the first bid to the confirmation of receipt", () => {
    render(<LandingProcess />);

    expect(screen.getByRole("heading", { level: 2 })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(6);
    expect(screen.getByText(/۴۸ ساعت/)).toBeInTheDocument();
  });

  it("keeps the anchor used by the navigation bar", () => {
    const { container } = render(<LandingProcess />);

    expect(container.querySelector("#how")).not.toBeNull();
  });
});

describe("LandingRules", () => {
  it("explains the penalty, the re-opening, the content review and the privacy rules", () => {
    render(
      <MemoryRouter>
        <LandingRules />
      </MemoryRouter>,
    );

    expect(screen.getByText(/جریمه‌ی عدم پرداخت/)).toBeInTheDocument();
    expect(screen.getByText(/۱۰٪/)).toBeInTheDocument();
    expect(screen.getByText(/بررسی محتوا/)).toBeInTheDocument();
    expect(screen.getByText(/باز شدن دوباره/)).toBeInTheDocument();

    expect(
      screen.getByRole("heading", { name: "درگاه نمایشی" }),
    ).toBeInTheDocument();
  });

  it("links to the tree view of the auctions", () => {
    render(
      <MemoryRouter>
        <LandingRules />
      </MemoryRouter>,
    );

    expect(screen.getByRole("link", { name: /نمای درختی/ })).toHaveAttribute(
      "href",
      "/auctions?view=tree",
    );
  });
});
