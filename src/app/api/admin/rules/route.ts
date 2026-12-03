import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { apiError, handleValidationError } from "@/lib/api-error";
import { FormulaConfigSchema, LatePenaltyConfigSchema } from "@/lib/fee-calculator";
import { logEvent } from "@/lib/logger";

const UpdateExchangeRateSchema = z.object({
  action: z.literal("UPDATE_EXCHANGE_RATE"),
  rate: z.number().positive().max(1000000),
});

const PublishFeeRuleSchema = z.object({
  action: z.literal("PUBLISH_FEE_RULE"),
  licenseTypeId: z.string().min(1),
  statutoryInstrumentRef: z.string().min(2).max(120),
  currency: z.enum(["USD", "ZIG"]),
  formulaConfig: FormulaConfigSchema,
  latePenaltyConfig: LatePenaltyConfigSchema,
});

const AdminActionSchema = z.discriminatedUnion("action", [
  UpdateExchangeRateSchema,
  PublishFeeRuleSchema,
]);

export async function GET() {
  const user = await getSessionUser();
  if (!user) return apiError(401, "UNAUTHORIZED", "Authentication required");
  if (user.role !== "ADMIN") return apiError(403, "FORBIDDEN", "Admin access required");

  const [latestRate, licenseTypes] = await Promise.all([
    prisma.exchangeRate.findFirst({ orderBy: { effectiveAt: "desc" } }),
    prisma.licenseType.findMany({
      orderBy: { code: "asc" },
      include: {
        agency: true,
        feeRules: {
          where: { isActive: true },
          orderBy: { effectiveFrom: "desc" },
          take: 1,
        },
      },
    }),
  ]);

  return NextResponse.json({
    usdToZigRate: latestRate ? Number(latestRate.rate) : 26.5,
    rateEffectiveAt: latestRate?.effectiveAt ?? null,
    licenseTypes,
  });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return apiError(401, "UNAUTHORIZED", "Authentication required");
  if (user.role !== "ADMIN") return apiError(403, "FORBIDDEN", "Admin access required");

  try {
    const body = await req.json();
    const parsed = AdminActionSchema.safeParse(body);
    if (!parsed.success) {
      return handleValidationError(parsed.error);
    }

    if (parsed.data.action === "UPDATE_EXCHANGE_RATE") {
      const created = await prisma.exchangeRate.create({
        data: {
          fromCurrency: "USD",
          toCurrency: "ZIG",
          rate: parsed.data.rate,
        },
      });
      logEvent("info", "exchange_rate_updated", { userId: user.id, rate: parsed.data.rate });
      return NextResponse.json({ exchangeRate: created }, { status: 201 });
    }

    const { licenseTypeId, statutoryInstrumentRef, currency, formulaConfig, latePenaltyConfig } =
      parsed.data;

    const newRule = await prisma.$transaction(async (tx) => {
      await tx.feeRule.updateMany({
        where: { licenseTypeId, isActive: true },
        data: { isActive: false, effectiveTo: new Date() },
      });

      return tx.feeRule.create({
        data: {
          licenseTypeId,
          statutoryInstrumentRef: statutoryInstrumentRef.trim(),
          effectiveFrom: new Date(),
          currency,
          formulaConfig,
          latePenaltyConfig,
          isActive: true,
        },
      });
    });

    logEvent("info", "fee_rule_published", {
      userId: user.id,
      licenseTypeId,
      statutoryInstrumentRef,
    });

    return NextResponse.json({ feeRule: newRule }, { status: 201 });
  } catch (err) {
    logEvent("error", "admin_rule_update_failed", { error: String(err) });
    return apiError(500, "INTERNAL_ERROR", "Failed to apply regulatory update");
  }
}
