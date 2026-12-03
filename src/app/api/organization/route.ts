import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { apiError, handleValidationError } from "@/lib/api-error";
import { generateApplicableChecklist } from "@/lib/checklist-generator";
import { calculateStatutoryFee } from "@/lib/fee-calculator";
import { logEvent } from "@/lib/logger";

const UpdateOrganizationSchema = z.object({
  name: z.string().min(2).max(160),
  sector: z.enum(["RETAIL", "MANUFACTURING", "CONSTRUCTION", "ICT_SERVICES", "OTHER"]),
  cityCouncil: z.string().min(2).max(100),
  employeeCount: z.number().int().min(0).max(100000),
  annualTurnoverUsd: z.number().min(0).max(1000000000),
  whatsappNumber: z
    .string()
    .regex(/^\+?[0-9]{9,15}$/, "Enter A Valid WhatsApp Phone Number (e.g. +263771234567)"),
});

export async function GET() {
  const user = await getSessionUser();
  if (!user) return apiError(401, "UNAUTHORIZED", "Authentication required");

  const organization = await prisma.organization.findFirst({
    where: { ownerId: user.id },
  });
  if (!organization) {
    return apiError(404, "NOT_FOUND", "Organization not found");
  }

  return NextResponse.json({ organization });
}

export async function PATCH(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return apiError(401, "UNAUTHORIZED", "Authentication required");

  try {
    const body = await req.json();
    const parsed = UpdateOrganizationSchema.safeParse(body);
    if (!parsed.success) {
      return handleValidationError(parsed.error);
    }

    const existing = await prisma.organization.findFirst({
      where: { ownerId: user.id },
    });
    if (!existing) {
      return apiError(404, "NOT_FOUND", "Organization not found");
    }

    const input = parsed.data;
    const [allLicenseTypes, latestRate] = await Promise.all([
      prisma.licenseType.findMany({
        include: {
          feeRules: {
            where: { isActive: true },
            orderBy: { effectiveFrom: "desc" },
            take: 1,
          },
        },
      }),
      prisma.exchangeRate.findFirst({ orderBy: { effectiveAt: "desc" } }),
    ]);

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

    const updated = await prisma.$transaction(async (tx) => {
      const org = await tx.organization.update({
        where: { id: existing.id },
        data: {
          name: input.name.trim(),
          sector: input.sector,
          cityCouncil: input.cityCouncil.trim(),
          employeeCount: input.employeeCount,
          annualTurnoverUsd: input.annualTurnoverUsd,
          whatsappNumber: input.whatsappNumber.trim(),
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

    logEvent("info", "organization_profile_updated", {
      userId: user.id,
      organizationId: updated.id,
      applicableCount: applicable.length,
    });

    return NextResponse.json({ organization: updated });
  } catch (err) {
    logEvent("error", "organization_update_failed", { error: String(err) });
    return apiError(500, "INTERNAL_ERROR", "Failed to update business profile");
  }
}
