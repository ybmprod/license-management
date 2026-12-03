import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { prismaMock, authMock, vaultMock } = vi.hoisted(() => ({
  prismaMock: {
    document: { findUnique: vi.fn() },
  },
  authMock: { getSessionUser: vi.fn() },
  vaultMock: { readVaultFile: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/auth", () => ({ getSessionUser: authMock.getSessionUser }));
vi.mock("@/lib/vault", () => ({ readVaultFile: vaultMock.readVaultFile }));

import { GET } from "@/app/api/vault/[documentId]/route";

const owner = {
  id: "user-owner",
  email: "owner@example.com",
  name: "Owner",
  role: "SME_OWNER" as const,
};
const intruder = {
  id: "user-intruder",
  email: "intruder@example.com",
  name: "Intruder",
  role: "SME_OWNER" as const,
};
const admin = {
  id: "user-admin",
  email: "admin@example.com",
  name: "Admin",
  role: "ADMIN" as const,
};

function makeDoc(ownerId: string) {
  return {
    id: "doc-1",
    organizationLicenseId: "lic-1",
    storageKey: "stored-key.pdf",
    originalFilename: "certificate.pdf",
    mimeType: "application/pdf",
    sizeBytes: 12,
    expiresAt: new Date("2027-01-01T00:00:00Z"),
    uploadedById: ownerId,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    organizationLicense: { organization: { ownerId } },
  };
}

function request(documentId = "doc-1") {
  return GET(new NextRequest(`http://localhost/api/vault/${documentId}`), {
    params: Promise.resolve({ documentId }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vaultMock.readVaultFile.mockResolvedValue(Buffer.from("%PDF-1.7 test"));
});

describe("GET /api/vault/[documentId]", () => {
  it("rejects unauthenticated requests", async () => {
    authMock.getSessionUser.mockResolvedValue(null);

    const res = await request();

    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe("UNAUTHORIZED");
    expect(prismaMock.document.findUnique).not.toHaveBeenCalled();
  });

  it("streams a document to its owner with hardened headers", async () => {
    authMock.getSessionUser.mockResolvedValue(owner);
    prismaMock.document.findUnique.mockResolvedValue(makeDoc(owner.id));

    const res = await request();

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("content-disposition")).toContain("certificate.pdf");
    expect(vaultMock.readVaultFile).toHaveBeenCalledWith("stored-key.pdf");
  });

  it("blocks IDOR access from a different SME owner", async () => {
    authMock.getSessionUser.mockResolvedValue(intruder);
    prismaMock.document.findUnique.mockResolvedValue(makeDoc(owner.id));

    const res = await request();

    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe("FORBIDDEN");
    expect(vaultMock.readVaultFile).not.toHaveBeenCalled();
  });

  it("allows administrators to access any document", async () => {
    authMock.getSessionUser.mockResolvedValue(admin);
    prismaMock.document.findUnique.mockResolvedValue(makeDoc(owner.id));

    const res = await request();

    expect(res.status).toBe(200);
  });

  it("returns 404 for unknown documents", async () => {
    authMock.getSessionUser.mockResolvedValue(owner);
    prismaMock.document.findUnique.mockResolvedValue(null);

    const res = await request("missing");

    expect(res.status).toBe(404);
  });

  it("returns 404 when the stored file is unavailable", async () => {
    authMock.getSessionUser.mockResolvedValue(owner);
    prismaMock.document.findUnique.mockResolvedValue(makeDoc(owner.id));
    vaultMock.readVaultFile.mockRejectedValue(new Error("ENOENT"));

    const res = await request();

    expect(res.status).toBe(404);
    expect((await res.json()).error.message).toMatch(/unavailable/i);
  });
});
