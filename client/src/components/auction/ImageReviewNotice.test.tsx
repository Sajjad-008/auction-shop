import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import ImageReviewNotice from "./ImageReviewNotice";

describe("ImageReviewNotice", () => {
  it("renders nothing when all images are approved", () => {
    const { container } = render(<ImageReviewNotice statuses={["approved"]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("explains images that wait for review or were rejected", () => {
    render(<ImageReviewNotice statuses={["pending", "rejected"]} />);
    expect(screen.getByRole("status")).toHaveTextContent(/در انتظار بررسی/);
    expect(screen.getByRole("status")).toHaveTextContent(/رد شده/);
  });
});
