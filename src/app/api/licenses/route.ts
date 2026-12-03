import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { apiError } from "@/lib/api-error";
import { calculateStatutoryFee } from "@/lib/fee-calculator";
import { generateApplicableChecklist } from "@/lib/checklist-generator";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return apiError(401, "UNAUTHORIZED", "Authentication required");
  }

  const organization = await prisma.organization.findFirst({
    where: { ownerId: user.id },
  });

  if (!organization) {
    return NextResponse.json({
      organization: null,
      items: [],
      pagination: { page: 1, pageSize: 20, total: 0 },
    });
  }

  // Sync any newly added statutory licenses (e.g., POTRAZ / CIPZ) for existing organizations
  if (organization.onboardingCompleted) {
    const [allTypes, existingOrgLicenses] = await Promise.all([
      prisma.licenseType.findMany({
        select: { id: true, code: true, name: true, applicabilityRules: true },
      }),
      prisma.organizationLicense.findMany({
        where: { organizationId: organization.id },
        select: { licenseTypeId: true },
      }),
    ]);

    const existingIds = new Set(existingOrgLicenses.map((e) => e.licenseTypeId));
    const applicable = generateApplicableChecklist(
      {
        sector: organization.sector,
        cityCouncil: organization.cityCouncil,
        employeeCount: organization.employeeCount,
        annualTurnoverUsd: Number(organization.annualTurnoverUsd),
      },
      allTypes
    );

    const missing = applicable.filter((lt) => !existingIds.has(lt.id));
    if (missing.length > 0) {
      await prisma.organizationLicense.createMany({
        data: missing.map((lt) => ({
          organizationId: organization.id,
          licenseTypeId: lt.id,
          status: "PENDING_SETUP",
        })),
        skipDuplicates: true,
      });
    }
  }

  const { searchParams } = new URL(req.url);
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const pageSize = Math.min(50, Math.max(1, Number(searchParams.get("pageSize") || 20)));
  const statusFilter = searchParams.get("status");

  const where = {
    organizationId: organization.id,
    ...(statusFilter && statusFilter !== "ALL"
      ? { status: statusFilter as "PENDING_SETUP" | "COMPLIANT" | "EXPIRING_SOON" | "EXPIRED" }
      : {}),
  };

  const [total, orgLicenses, latestRate] = await Promise.all([
    prisma.organizationLicense.count({ where }),
    prisma.organizationLicense.findMany({
      where,
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: [{ expiresAt: "asc" }, { createdAt: "asc" }],
      include: {
        licenseType: {
          include: {
            agency: true,
            feeRules: {
              where: { isActive: true },
              orderBy: { effectiveFrom: "desc" },
              take: 1,
            },
          },
        },
        documents: {
          orderBy: { createdAt: "desc" },
          take: 5,
          select: {
            id: true,
            originalFilename: true,
            mimeType: true,
            sizeBytes: true,
            expiresAt: true,
            createdAt: true,
          },
        },
      },
    }),
    prisma.exchangeRate.findFirst({ orderBy: { effectiveAt: "desc" } }),
  ]);

  const usdToZigRate = latestRate ? Number(latestRate.rate) : 26.5;
  const now = new Date();

  const items = orgLicenses.map((ol) => {
    const activeRule = ol.licenseType.feeRules[0];
    const feeBreakdown = activeRule
      ? calculateStatutoryFee({
          employeeCount: organization.employeeCount,
          annualTurnoverUsd: Number(organization.annualTurnoverUsd),
          ruleCurrency: activeRule.currency,
          formulaConfig: activeRule.formulaConfig,
          latePenaltyConfig: activeRule.latePenaltyConfig,
          usdToZigRate,
          statutoryInstrumentRef: activeRule.statutoryInstrumentRef,
          expiresAt: ol.expiresAt,
          asOfDate: now,
        })
      : null;

    let computedStatus = ol.status;
    if (ol.expiresAt) {
      const daysLeft = Math.ceil((ol.expiresAt.getTime() - now.getTime()) / 86400000);
      if (daysLeft <= 0) computedStatus = "EXPIRED";
      else if (daysLeft <= 30) computedStatus = "EXPIRING_SOON";
      else computedStatus = "COMPLIANT";
    }

    return {
      id: ol.id,
      status: computedStatus,
      expiresAt: ol.expiresAt,
      lastRenewedAt: ol.lastRenewedAt,
      licenseType: {
        id: ol.licenseType.id,
        code: ol.licenseType.code,
        name: ol.licenseType.name,
        description: ol.licenseType.description,
        renewalFrequencyDays: ol.licenseType.renewalFrequencyDays,
        requiredDocuments: ol.licenseType.requiredDocuments,
        agency: ol.licenseType.agency,
      },
      feeBreakdown,
      activeRule: activeRule
        ? {
            statutoryInstrumentRef: activeRule.statutoryInstrumentRef,
            currency: activeRule.currency,
            formulaConfig: activeRule.formulaConfig,
            latePenaltyConfig: activeRule.latePenaltyConfig,
          }
        : null,
      documents: ol.documents,
    };
  });

  return NextResponse.json({
    organization,
    usdToZigRate,
    items,
    pagination: { page, pageSize, total },
  });
}
