import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/api-error";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return apiError(401, "UNAUTHORIZED", "Authentication required");
  }

  const organization = await prisma.organization.findFirst({
    where: { ownerId: user.id },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({ user, organization });
}
