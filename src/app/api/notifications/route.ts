import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { apiError } from "@/lib/api-error";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) return apiError(401, "UNAUTHORIZED", "Authentication required");

  const { searchParams } = new URL(req.url);
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const pageSize = Math.min(50, Math.max(1, Number(searchParams.get("pageSize") || 15)));

  const org =
    user.role === "ADMIN"
      ? null
      : await prisma.organization.findFirst({ where: { ownerId: user.id } });

  if (user.role !== "ADMIN" && !org) {
    return NextResponse.json({ items: [], pagination: { page, pageSize, total: 0 } });
  }

  const where = org
    ? { organizationLicense: { organizationId: org.id } }
    : {};

  const [total, logs] = await Promise.all([
    prisma.notificationLog.count({ where }),
    prisma.notificationLog.findMany({
      where,
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: { sentAt: "desc" },
      include: {
        organizationLicense: {
          include: {
            organization: { select: { name: true } },
            licenseType: {
              select: {
                name: true,
                agency: { select: { code: true } },
              },
            },
          },
        },
      },
    }),
  ]);

  const items = logs.map((log) => ({
    id: log.id,
    milestone: log.milestone,
    status: log.status,
    channel: log.channel,
    cycleExpiresAt: log.cycleExpiresAt,
    sentAt: log.sentAt,
    organizationName: log.organizationLicense.organization.name,
    agencyCode: log.organizationLicense.licenseType.agency.code,
    licenseName: log.organizationLicense.licenseType.name,
  }));

  return NextResponse.json({
    items,
    pagination: { page, pageSize, total },
  });
}
