import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { apiError, handleValidationError } from "@/lib/api-error";
import { generateApplicableChecklist } from "@/lib/checklist-generator";
import { calculateStatutoryFee } from "@/lib/fee-calculator";
import { logEvent } from "@/lib/logger";

const OnboardingSchema = z.object({
  name: z.string().min(2).max(160),
  sector: z.enum(["RETAIL", "MANUFACTURING", "CONSTRUCTION", "ICT_SERVICES", "OTHER"]),
  cityCouncil: z.string().min(2).max(100),
  employeeCount: z.number().int().min(0).max(100000),
  annualTurnoverUsd: z.number().min(0).max(1000000000),
  whatsappNumber: z
    .string()
    .regex(/^\+?[0-9]{9,15}$/, "Enter a valid WhatsApp phone number (e.g. +263771234567)"),
});

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return apiError(401, "UNAUTHORIZED", "Authentication required");
  }

  try {
    const body = await req.json();
    const parsed = OnboardingSchema.safeParse(body);
    if (!parsed.success) {
      return handleValidationError(parsed.error);
    }

    const input = parsed.data;
    const allLicenseTypes = await prisma.licenseType.findMany({
      include: {
        feeRules: {
          where: { isActive: true },
          orderBy: { effectiveFrom: "desc" },
          take: 1,
        },
      },
    });

    const latestRate = await prisma.exchangeRate.findFirst({
      orderBy: { effectiveAt: "desc" },
    });
    const usdToZigRate = latestRate ? Number(latestRate.rate) : 26.5;

    const applicable = generateApplicableChecklist(
      {
        sector: input.sector,
        cityCouncil: input.cityCouncil,
        employeeCount: input.employeeCount,
        annualTurnoverUsd: input.annualTurnoverUsd,
      },
      allLicenseTypes
    );

    const organization = await prisma.$transaction(async (tx) => {
      const existing = await tx.organization.findFirst({
        where: { ownerId: user.id },
      });

      const org = existing
        ? await tx.organization.update({
            where: { id: existing.id },
            data: {
              name: input.name.trim(),
              sector: input.sector,
              cityCouncil: input.cityCouncil.trim(),
              employeeCount: input.employeeCount,
              annualTurnoverUsd: input.annualTurnoverUsd,
              whatsappNumber: input.whatsappNumber.trim(),
              onboardingCompleted: true,
            },
          })
        : await tx.organization.create({
            data: {
              ownerId: user.id,
              name: input.name.trim(),
              sector: input.sector,
              cityCouncil: input.cityCouncil.trim(),
              employeeCount: input.employeeCount,
              annualTurnoverUsd: input.annualTurnoverUsd,
              whatsappNumber: input.whatsappNumber.trim(),
              onboardingCompleted: true,
            },
          });

      for (const license of applicable) {
        const activeRule = license.feeRules[0];
        let feeUsd = 0;
        let feeZig = 0;

        if (activeRule) {
          const calc = calculateStatutoryFee({
            employeeCount: input.employeeCount,
            annualTurnoverUsd: input.annualTurnoverUsd,
            ruleCurrency: activeRule.currency,
            formulaConfig: activeRule.formulaConfig,
            latePenaltyConfig: activeRule.latePenaltyConfig,
            usdToZigRate,
            statutoryInstrumentRef: activeRule.statutoryInstrumentRef,
          });
          feeUsd = calc.totalUsd;
          feeZig = calc.totalZig;
        }

        await tx.organizationLicense.upsert({
          where: {
            organizationId_licenseTypeId: {
              organizationId: org.id,
              licenseTypeId: license.id,
            },
          },
          update: {
            calculatedFeeUsd: feeUsd,
            calculatedFeeZig: feeZig,
          },
          create: {
            organizationId: org.id,
            licenseTypeId: license.id,
            status: "PENDING_SETUP",
            calculatedFeeUsd: feeUsd,
            calculatedFeeZig: feeZig,
          },
        });
      }

      return org;
    });

    logEvent("info", "onboarding_completed", {
      userId: user.id,
      organizationId: organization.id,
      checklistCount: applicable.length,
    });

    return NextResponse.json(
      {
        organization,
        generatedLicensesCount: applicable.length,
      },
      { status: 201 }
    );
  } catch (err) {
    logEvent("error", "onboarding_failed", { error: String(err) });
    return apiError(500, "INTERNAL_ERROR", "Failed to complete onboarding");
  }
}
