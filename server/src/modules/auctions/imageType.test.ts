import { describe, expect, it } from "vitest";
import { detectImageType } from "./imageType.js";

const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(8),
]);
const jpeg = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
  Buffer.alloc(8),
]);
const webp = Buffer.concat([
  Buffer.from("RIFF"),
  Buffer.alloc(4),
  Buffer.from("WEBP"),
  Buffer.alloc(4),
]);

describe("detectImageType", () => {
  it("recognizes PNG, JPEG and WebP by their first bytes", () => {
    expect(detectImageType(png)).toBe("image/png");
    expect(detectImageType(jpeg)).toBe("image/jpeg");
    expect(detectImageType(webp)).toBe("image/webp");
  });

  it("rejects other formats and plain text", () => {
    expect(detectImageType(Buffer.from("GIF89a......"))).toBeUndefined();
    expect(detectImageType(Buffer.from("not an image"))).toBeUndefined();
  });

  it("rejects empty and too-short data", () => {
    expect(detectImageType(Buffer.alloc(0))).toBeUndefined();
    expect(detectImageType(Buffer.from([0xff, 0xd8]))).toBeUndefined();
  });
});
