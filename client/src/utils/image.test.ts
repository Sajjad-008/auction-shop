import { describe, expect, it } from "vitest";
import { dataUrlToBlob } from "./image";

describe("dataUrlToBlob", () => {
  it("keeps the declared type and decodes the data", () => {
    const blob = dataUrlToBlob("data:image/jpeg;base64,aGVsbG8=");
    expect(blob.type).toBe("image/jpeg");
    expect(blob.size).toBe(5);
  });

  it("handles other types", () => {
    expect(dataUrlToBlob("data:image/png;base64,AAAA").type).toBe("image/png");
  });

  it("falls back to a generic type for a malformed header", () => {
    expect(dataUrlToBlob("garbage,AAAA").type).toBe("application/octet-stream");
  });
});
