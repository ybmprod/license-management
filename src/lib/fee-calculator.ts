import { z } from "zod";

export const FormulaTierSchema = z.object({
  max_employees: z.number().int().positive().nullable(),
  fee: z.number().nonnegative(),
});

export const FormulaConfigSchema = z.object({
  type: z.enum(["flat", "per_employee", "tiered", "turnover_percentage", "composite"]),
  base_fee: z.number().nonnegative().default(0),
  per_employee_fee: z.number().nonnegative().default(0),
  turnover_percentage: z.number().nonnegative().default(0),
  min_fee: z.number().nonnegative().optional(),
  max_fee: z.number().nonnegative().optional(),
  tiers: z.array(FormulaTierSchema).optional(),
});

export const LatePenaltyConfigSchema = z.object({
  grace_days: z.number().int().nonnegative().default(0),
  mode: z.enum(["none", "flat_late_fee", "monthly_multiplier"]).default("none"),
  flat_fee: z.number().nonnegative().default(0),
  rate_per_month: z.number().nonnegative().default(0),
  max_penalty_cap: z.number().nonnegative().default(1.0),
});

export type FormulaConfig = z.infer<typeof FormulaConfigSchema>;
export type LatePenaltyConfig = z.infer<typeof LatePenaltyConfigSchema>;

export interface FeeCalculationInput {
  employeeCount: number;
  annualTurnoverUsd: number;
  ruleCurrency: "USD" | "ZIG";
  formulaConfig: unknown;
  latePenaltyConfig: unknown;
  usdToZigRate: number;
  statutoryInstrumentRef: string;
  expiresAt?: Date | null;
  asOfDate?: Date;
}

export interface FeeCalculationResult {
  statutoryInstrumentRef: string;
  ruleCurrency: "USD" | "ZIG";
  baseFeeInRuleCurrency: number;
  penaltyFeeInRuleCurrency: number;
  totalInRuleCurrency: number;
  totalUsd: number;
  totalZig: number;
  daysOverdue: number;
  monthsOverdue: number;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function resolveTieredFee(tiers: z.infer<typeof FormulaTierSchema>[], employeeCount: number): number {
  const sorted = [...tiers].sort((a, b) => {
    if (a.max_employees === null) return 1;
    if (b.max_employees === null) return -1;
    return a.max_employees - b.max_employees;
  });
  const matched = sorted.find(
    (tier) => tier.max_employees === null || employeeCount <= tier.max_employees
  );
  return matched ? matched.fee : 0;
}

function computeBaseFee(
  formula: FormulaConfig,
  employeeCount: number,
  annualTurnoverUsd: number
): number {
  let raw = 0;

  switch (formula.type) {
    case "flat":
      raw = formula.base_fee;
      break;
    case "per_employee":
      raw = formula.base_fee + formula.per_employee_fee * employeeCount;
      break;
    case "tiered":
      raw = formula.tiers ? resolveTieredFee(formula.tiers, employeeCount) : formula.base_fee;
      break;
    case "turnover_percentage":
      raw = formula.base_fee + annualTurnoverUsd * (formula.turnover_percentage / 100);
      break;
    case "composite": {
      const tierFee = formula.tiers ? resolveTieredFee(formula.tiers, employeeCount) : 0;
      const turnoverFee = annualTurnoverUsd * (formula.turnover_percentage / 100);
      raw = formula.base_fee + tierFee + formula.per_employee_fee * employeeCount + turnoverFee;
      break;
    }
  }

  if (formula.min_fee !== undefined) {
    raw = Math.max(raw, formula.min_fee);
  }
  if (formula.max_fee !== undefined) {
    raw = Math.min(raw, formula.max_fee);
  }

  return roundMoney(raw);
}

function computeLatePenalty(
  baseFee: number,
  penalty: LatePenaltyConfig,
  expiresAt?: Date | null,
  asOfDate: Date = new Date()
): { penaltyFee: number; daysOverdue: number; monthsOverdue: number } {
  if (!expiresAt || penalty.mode === "none") {
    return { penaltyFee: 0, daysOverdue: 0, monthsOverdue: 0 };
  }

  const msPerDay = 24 * 60 * 60 * 1000;
  const rawDays = Math.floor((asOfDate.getTime() - expiresAt.getTime()) / msPerDay);
  if (rawDays <= penalty.grace_days) {
    return { penaltyFee: 0, daysOverdue: Math.max(0, rawDays), monthsOverdue: 0 };
  }

  const chargeableDays = rawDays - penalty.grace_days;
  const monthsOverdue = Math.max(1, Math.ceil(chargeableDays / 30));

  if (penalty.mode === "flat_late_fee") {
    return {
      penaltyFee: roundMoney(penalty.flat_fee),
      daysOverdue: rawDays,
      monthsOverdue,
    };
  }

  const multiplier = Math.min(monthsOverdue * penalty.rate_per_month, penalty.max_penalty_cap);
  return {
    penaltyFee: roundMoney(baseFee * multiplier),
    daysOverdue: rawDays,
    monthsOverdue,
  };
}

/**
 * Calculates statutory license fees and late penalties from JSON-based rule tables,
 * returning both USD and ZiG totals using the active exchange rate.
 */
export function calculateStatutoryFee(input: FeeCalculationInput): FeeCalculationResult {
  if (input.usdToZigRate <= 0) {
    throw new Error("Exchange rate must be greater than zero");
  }
  if (input.employeeCount < 0 || input.annualTurnoverUsd < 0) {
    throw new Error("Employee count and annual turnover cannot be negative");
  }

  const formula = FormulaConfigSchema.parse(input.formulaConfig);
  const penaltyConfig = LatePenaltyConfigSchema.parse(input.latePenaltyConfig);

  const baseFeeInRuleCurrency = computeBaseFee(
    formula,
    input.employeeCount,
    input.annualTurnoverUsd
  );

  const { penaltyFee, daysOverdue, monthsOverdue } = computeLatePenalty(
    baseFeeInRuleCurrency,
    penaltyConfig,
    input.expiresAt,
    input.asOfDate
  );

  const totalInRuleCurrency = roundMoney(baseFeeInRuleCurrency + penaltyFee);
  const totalUsd =
    input.ruleCurrency === "USD"
      ? totalInRuleCurrency
      : roundMoney(totalInRuleCurrency / input.usdToZigRate);
  const totalZig =
    input.ruleCurrency === "ZIG"
      ? totalInRuleCurrency
      : roundMoney(totalInRuleCurrency * input.usdToZigRate);

  return {
    statutoryInstrumentRef: input.statutoryInstrumentRef,
    ruleCurrency: input.ruleCurrency,
    baseFeeInRuleCurrency,
    penaltyFeeInRuleCurrency: penaltyFee,
    totalInRuleCurrency,
    totalUsd,
    totalZig,
    daysOverdue,
    monthsOverdue,
  };
}
