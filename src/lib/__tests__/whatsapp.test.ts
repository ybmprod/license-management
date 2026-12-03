import { describe, expect, it } from "vitest";
import { resolveMilestoneForDate } from "../whatsapp";

describe("resolveMilestoneForDate", () => {
  const base = new Date("2026-06-01T00:00:00Z");

  it("returns null when expiration is more than 30 days away", () => {
    const expires = new Date("2026-07-15T00:00:00Z");
    expect(resolveMilestoneForDate(expires, base)).toBeNull();
  });

  it("returns DAYS_30 when 15 to 30 days remain", () => {
    const expires = new Date("2026-06-25T00:00:00Z");
    expect(resolveMilestoneForDate(expires, base)).toBe("DAYS_30");
  });

  it("returns DAYS_14 when 4 to 14 days remain", () => {
    const expires = new Date("2026-06-10T00:00:00Z");
    expect(resolveMilestoneForDate(expires, base)).toBe("DAYS_14");
  });

  it("returns DAYS_3 when 1 to 3 days remain", () => {
    const expires = new Date("2026-06-03T00:00:00Z");
    expect(resolveMilestoneForDate(expires, base)).toBe("DAYS_3");
  });

  it("returns EXPIRED when on or past expiration date", () => {
    const expires = new Date("2026-05-30T00:00:00Z");
    expect(resolveMilestoneForDate(expires, base)).toBe("EXPIRED");
  });
});
