import { describe, expect, it } from "vitest";
import { isServerImage, planImageChanges } from "./imagePlan";

const server = (n: number) => `/api/v1/auctions/9/images/${n}`;

describe("isServerImage", () => {
  it("tells stored images from freshly chosen ones", () => {
    expect(isServerImage(server(1))).toBe(true);
    expect(isServerImage("data:image/jpeg;base64,AAAA")).toBe(false);
  });
});

describe("planImageChanges", () => {
  const original = [server(1), server(2), server(3)];

  it("plans nothing when nothing changed", () => {
    expect(planImageChanges(original, original)).toEqual({
      remove: [],
      upload: [],
    });
  });

  it("removes the dropped images by position, highest first, so positions stay valid", () => {
    expect(planImageChanges(original, [server(2)])).toEqual({
      remove: [3, 1],
      upload: [],
    });
    expect(planImageChanges(original, [server(1), server(3)])).toEqual({
      remove: [2],
      upload: [],
    });
  });

  it("uploads new images in the chosen order", () => {
    const current = [...original, "data:b", "data:a"];
    expect(planImageChanges(original, current)).toEqual({
      remove: [],
      upload: ["data:b", "data:a"],
    });
  });

  it("removes and uploads in the same edit", () => {
    expect(planImageChanges(original, [server(1), "data:new"])).toEqual({
      remove: [3, 2],
      upload: ["data:new"],
    });
  });

  it("works for a new auction and when every image is replaced", () => {
    expect(planImageChanges([], ["data:a", "data:b"])).toEqual({
      remove: [],
      upload: ["data:a", "data:b"],
    });
    expect(planImageChanges(original, ["data:x"])).toEqual({
      remove: [3, 2, 1],
      upload: ["data:x"],
    });
  });
});
