import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { apiError } from "@/lib/api-error";
import { saveVaultFile } from "@/lib/vault";
import { logEvent } from "@/lib/logger";

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return apiError(401, "UNAUTHORIZED", "Authentication required");
  }

  try {
    const formData = await req.formData();
    const organizationLicenseId = String(formData.get("organizationLicenseId") || "");
    const expiresAtRaw = String(formData.get("expiresAt") || "");
    const file = formData.get("file");

    if (!organizationLicenseId || !expiresAtRaw || !(file instanceof File)) {
      return apiError(400, "BAD_REQUEST", "organizationLicenseId, expiresAt, and file are required");
    }

    const expiresAt = new Date(expiresAtRaw);
    if (Number.isNaN(expiresAt.getTime())) {
      return apiError(422, "VALIDATION_ERROR", "Invalid expiration date");
    }

    const orgLicense = await prisma.organizationLicense.findUnique({
      where: { id: organizationLicenseId },
      include: { organization: { select: { ownerId: true } } },
    });

    if (!orgLicense) {
      return apiError(404, "NOT_FOUND", "Organization license not found");
    }

    if (orgLicense.organization.ownerId !== user.id && user.role !== "ADMIN") {
      return apiError(403, "FORBIDDEN", "You do not have access to this license");
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    let saved: { storageKey: string; verifiedMime: string };
    try {
      saved = await saveVaultFile(buffer, file.type);
    } catch (uploadErr) {
      return apiError(422, "VALIDATION_ERROR", (uploadErr as Error).message);
    }

    const now = new Date();
    const daysLeft = Math.ceil((expiresAt.getTime() - now.getTime()) / 86400000);
    const nextStatus =
      daysLeft <= 0 ? "EXPIRED" : daysLeft <= 30 ? "EXPIRING_SOON" : "COMPLIANT";

    const result = await prisma.$transaction(async (tx) => {
      const doc = await tx.document.create({
        data: {
          organizationLicenseId: orgLicense.id,
          storageKey: saved.storageKey,
          originalFilename: file.name.slice(0, 200),
          mimeType: saved.verifiedMime,
          sizeBytes: buffer.byteLength,
          expiresAt,
          uploadedById: user.id,
        },
        select: {
          id: true,
          originalFilename: true,
          mimeType: true,
          sizeBytes: true,
          expiresAt: true,
          createdAt: true,
        },
      });

      const updatedLicense = await tx.organizationLicense.update({
        where: { id: orgLicense.id },
        data: {
          expiresAt,
          lastRenewedAt: now,
          status: nextStatus,
        },
      });

      return { doc, updatedLicense };
    });

    logEvent("info", "vault_document_uploaded", {
      userId: user.id,
      organizationLicenseId: orgLicense.id,
      documentId: result.doc.id,
      mimeType: saved.verifiedMime,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    logEvent("error", "vault_upload_failed", { error: String(err) });
    return apiError(500, "INTERNAL_ERROR", "Failed to upload compliance document");
  }
}
