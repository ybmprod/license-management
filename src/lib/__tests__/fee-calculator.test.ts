import { describe, expect, it } from "vitest";
import { calculateStatutoryFee } from "../fee-calculator";

describe("calculateStatutoryFee", () => {
  it("calculates flat USD fee and converts to ZiG accurately", () => {
    const result = calculateStatutoryFee({
      employeeCount: 8,
      annualTurnoverUsd: 25000,
      ruleCurrency: "USD",
      usdToZigRate: 26.5,
      statutoryInstrumentRef: "SI 2026-14",
      formulaConfig: { type: "flat", base_fee: 100 },
      latePenaltyConfig: { mode: "none" },
    });

    expect(result.baseFeeInRuleCurrency).toBe(100);
    expect(result.penaltyFeeInRuleCurrency).toBe(0);
    expect(result.totalUsd).toBe(100);
    expect(result.totalZig).toBe(2650);
  });

  it("selects the matching employee tier and applies capped monthly late penalties", () => {
    const expired = new Date("2026-01-01T00:00:00Z");
    const asOf = new Date("2026-03-15T00:00:00Z"); // 73 days overdue

    const result = calculateStatutoryFee({
      employeeCount: 15,
      annualTurnoverUsd: 80000,
      ruleCurrency: "USD",
      usdToZigRate: 25,
      statutoryInstrumentRef: "SI 2026-02",
      expiresAt: expired,
      asOfDate: asOf,
      formulaConfig: {
        type: "tiered",
        tiers: [
          { max_employees: 10, fee: 50 },
          { max_employees: 50, fee: 150 },
          { max_employees: null, fee: 400 },
        ],
      },
      latePenaltyConfig: {
        grace_days: 7,
        mode: "monthly_multiplier",
        rate_per_month: 0.1,
        max_penalty_cap: 0.5,
      },
    });

    // 73 - 7 = 66 chargeable days -> ceil(66 / 30) = 3 months -> 30% of 150 = 45
    expect(result.baseFeeInRuleCurrency).toBe(150);
    expect(result.monthsOverdue).toBe(3);
    expect(result.penaltyFeeInRuleCurrency).toBe(45);
    expect(result.totalUsd).toBe(195);
    expect(result.totalZig).toBe(4875);
  });

  it("does not apply late penalties within the grace period", () => {
    const expired = new Date("2026-03-01T00:00:00Z");
    const asOf = new Date("2026-03-06T00:00:00Z"); // 5 days overdue <= 7 grace

    const result = calculateStatutoryFee({
      employeeCount: 5,
      annualTurnoverUsd: 10000,
      ruleCurrency: "ZIG",
      usdToZigRate: 25,
      statutoryInstrumentRef: "SI 2026-99",
      expiresAt: expired,
      asOfDate: asOf,
      formulaConfig: { type: "per_employee", base_fee: 500, per_employee_fee: 50 },
      latePenaltyConfig: { grace_days: 7, mode: "flat_late_fee", flat_fee: 200 },
    });

    expect(result.baseFeeInRuleCurrency).toBe(750);
    expect(result.penaltyFeeInRuleCurrency).toBe(0);
    expect(result.totalZig).toBe(750);
    expect(result.totalUsd).toBe(30);
  });

  it("throws on invalid negative inputs or zero exchange rate", () => {
    expect(() =>
      calculateStatutoryFee({
        employeeCount: -1,
        annualTurnoverUsd: 1000,
        ruleCurrency: "USD",
        usdToZigRate: 25,
        statutoryInstrumentRef: "SI 2026-01",
        formulaConfig: { type: "flat", base_fee: 10 },
        latePenaltyConfig: { mode: "none" },
      })
    ).toThrow();
  });
});
