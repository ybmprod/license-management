import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { apiError } from "@/lib/api-error";
import { readVaultFile } from "@/lib/vault";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ documentId: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return apiError(401, "UNAUTHORIZED", "Authentication required");
  }

  const { documentId } = await context.params;
  const doc = await prisma.document.findUnique({
    where: { id: documentId },
    include: {
      organizationLicense: {
        include: { organization: { select: { ownerId: true } } },
      },
    },
  });

  if (!doc) {
    return apiError(404, "NOT_FOUND", "Document not found");
  }

  if (doc.organizationLicense.organization.ownerId !== user.id && user.role !== "ADMIN") {
    return apiError(403, "FORBIDDEN", "Access denied");
  }

  try {
    const fileBuffer = await readVaultFile(doc.storageKey);
    const safeFilename = doc.originalFilename.replace(/[^a-zA-Z0-9._-]/g, "_");

    return new NextResponse(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        "Content-Type": doc.mimeType,
        "Content-Disposition": `inline; filename="${safeFilename}"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return apiError(404, "NOT_FOUND", "Stored document file is unavailable");
  }
}
