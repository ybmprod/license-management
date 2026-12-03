import { describe, expect, it } from "vitest";
import { detectSafeMimeType } from "../vault";

describe("detectSafeMimeType", () => {
  it("detects valid PDF magic bytes", () => {
    const buf = Buffer.from("%PDF-1.7\n1 0 obj\n", "ascii");
    expect(detectSafeMimeType(buf)).toBe("application/pdf");
  });

  it("detects valid JPEG magic bytes", () => {
    const buf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(detectSafeMimeType(buf)).toBe("image/jpeg");
  });

  it("detects valid PNG magic bytes", () => {
    const buf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    expect(detectSafeMimeType(buf)).toBe("image/png");
  });

  it("rejects spoofed HTML or executable payloads", () => {
    const html = Buffer.from("<html><script>alert(1)</script></html>", "ascii");
    expect(detectSafeMimeType(html)).toBeNull();
  });
});
