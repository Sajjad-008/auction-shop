import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import BarChart from "./BarChart";
import StatCard from "./StatCard";

describe("BarChart", () => {
  const data = [
    { label: "شنبه", value: 0 },
    { label: "یکشنبه", value: 4 },
    { label: "دوشنبه", value: 2 },
  ];

  it("shows one labelled bar per value with Persian digits", () => {
    render(<BarChart title="پیشنهادها در هفته" data={data} />);
    expect(
      screen.getByRole("list", { name: "پیشنهادها در هفته" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByText("۴")).toBeInTheDocument();
    expect(screen.getByText("یکشنبه")).toBeInTheDocument();
  });

  it("scales the bars against the largest value and survives all zeros", () => {
    const { container } = render(<BarChart title="t" data={data} />);
    const heights = Array.from(
      container.querySelectorAll<HTMLElement>("[data-bar]"),
    ).map((b) => b.style.height);
    expect(heights).toEqual(["0%", "100%", "50%"]);

    const zeros = render(
      <BarChart title="خالی" data={[{ label: "الف", value: 0 }]} />,
    );
    expect(
      zeros.container.querySelector<HTMLElement>("[data-bar]")?.style.height,
    ).toBe("0%");
  });

  it("says so when there is no data", () => {
    render(<BarChart title="t" data={[]} />);
    expect(screen.getByText(/داده‌ای برای نمایش نیست/)).toBeInTheDocument();
  });
});

describe("StatCard", () => {
  it("shows the label and a number in Persian digits", () => {
    render(<StatCard label="مزایده‌های فعال" value={1234} />);
    expect(screen.getByText("مزایده‌های فعال")).toBeInTheDocument();
    expect(screen.getByText("۱٬۲۳۴")).toBeInTheDocument();
  });

  it("becomes a link when given a destination", () => {
    render(
      <MemoryRouter>
        <StatCard label="در انتظار بررسی" value={3} to="/admin/review" />
      </MemoryRouter>,
    );
    expect(
      screen.getByRole("link", { name: /در انتظار بررسی/ }),
    ).toHaveAttribute("href", "/admin/review");
  });
});
