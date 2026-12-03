import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { apiError } from "@/lib/api-error";
import { resolveMilestoneForDate, sendWhatsAppReminder } from "@/lib/whatsapp";
import { logEvent } from "@/lib/logger";

export async function POST(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization");
  const hasCronAuth = Boolean(cronSecret && authHeader === `Bearer ${cronSecret}`);

  if (!hasCronAuth) {
    const user = await getSessionUser();
    if (!user || user.role !== "ADMIN") {
      return apiError(401, "UNAUTHORIZED", "Valid CRON_SECRET or ADMIN session required");
    }
  }

  const now = new Date();
  const in31Days = new Date(now.getTime() + 31 * 86400000);

  const candidates = await prisma.organizationLicense.findMany({
    where: {
      expiresAt: {
        not: null,
        lte: in31Days,
      },
    },
    include: {
      organization: true,
      licenseType: {
        include: { agency: true },
      },
    },
  });

  let sentCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  for (const item of candidates) {
    if (!item.expiresAt) continue;

    const milestone = resolveMilestoneForDate(item.expiresAt, now);
    if (!milestone) {
      skippedCount++;
      continue;
    }

    const existing = await prisma.notificationLog.findUnique({
      where: {
        organizationLicenseId_milestone_cycleExpiresAt: {
          organizationLicenseId: item.id,
          milestone,
          cycleExpiresAt: item.expiresAt,
        },
      },
    });

    if (existing && existing.status === "SENT") {
      skippedCount++;
      continue;
    }

    try {
      const dispatch = await sendWhatsAppReminder({
        to: item.organization.whatsappNumber,
        organizationName: item.organization.name,
        licenseName: item.licenseType.name,
        agencyCode: item.licenseType.agency.code,
        milestone,
        expiresAt: item.expiresAt,
        estimatedFeeUsd: item.calculatedFeeUsd ? Number(item.calculatedFeeUsd) : null,
      });

      await prisma.notificationLog.upsert({
        where: {
          organizationLicenseId_milestone_cycleExpiresAt: {
            organizationLicenseId: item.id,
            milestone,
            cycleExpiresAt: item.expiresAt,
          },
        },
        update: {
          status: "SENT",
          providerMessageId: dispatch.messageId,
          sentAt: new Date(),
        },
        create: {
          organizationLicenseId: item.id,
          milestone,
          cycleExpiresAt: item.expiresAt,
          status: "SENT",
          providerMessageId: dispatch.messageId,
        },
      });
      sentCount++;
    } catch (err) {
      await prisma.notificationLog.upsert({
        where: {
          organizationLicenseId_milestone_cycleExpiresAt: {
            organizationLicenseId: item.id,
            milestone,
            cycleExpiresAt: item.expiresAt,
          },
        },
        update: {
          status: "FAILED",
          errorMessage: String(err),
        },
        create: {
          organizationLicenseId: item.id,
          milestone,
          cycleExpiresAt: item.expiresAt,
          status: "FAILED",
          errorMessage: String(err),
        },
      });
      failedCount++;
    }
  }

  logEvent("info", "cron_notifications_completed", {
    evaluated: candidates.length,
    sentCount,
    skippedCount,
    failedCount,
  });

  return NextResponse.json({
    evaluated: candidates.length,
    sentCount,
    skippedCount,
    failedCount,
  });
}
