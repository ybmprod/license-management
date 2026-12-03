import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, readdir, rm } from "fs/promises";
import os from "os";
import path from "path";
import { NextRequest } from "next/server";

const { prismaMock, authMock } = vi.hoisted(() => ({
  prismaMock: {
    organizationLicense: { findUnique: vi.fn(), update: vi.fn() },
    document: { create: vi.fn() },
    $transaction: vi.fn(),
  },
  authMock: { getSessionUser: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/auth", () => ({ getSessionUser: authMock.getSessionUser }));

import { POST } from "@/app/api/vault/upload/route";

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

const pdfBytes = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n", "ascii");
const htmlPayload = Buffer.from("<html><script>alert(1)</script></html>", "ascii");

let vaultDir: string;

function buildForm(
  options: {
    fileContent?: Buffer;
    fileType?: string;
    fileName?: string;
    expiresAt?: string;
    licenseId?: string;
  } = {}
) {
  const form = new FormData();
  form.set("organizationLicenseId", options.licenseId ?? "lic-1");
  form.set(
    "expiresAt",
    options.expiresAt ?? new Date(Date.now() + 60 * 86400000).toISOString()
  );
  form.set(
    "file",
    new File([new Uint8Array(options.fileContent ?? pdfBytes)], options.fileName ?? "certificate.pdf", {
      type: options.fileType ?? "application/pdf",
    })
  );
  return form;
}

function upload(form: FormData) {
  return POST(
    new NextRequest("http://localhost/api/vault/upload", { method: "POST", body: form })
  );
}

beforeEach(async () => {
  vi.clearAllMocks();
  vaultDir = await mkdtemp(path.join(os.tmpdir(), "sme-vault-"));
  process.env.VAULT_STORAGE_DIR = vaultDir;

  authMock.getSessionUser.mockResolvedValue(owner);
  prismaMock.organizationLicense.findUnique.mockResolvedValue({
    id: "lic-1",
    organizationId: "org-1",
    organization: { ownerId: owner.id },
  });
  prismaMock.$transaction.mockImplementation(
    async (cb: (tx: typeof prismaMock) => unknown) => cb(prismaMock)
  );
  prismaMock.document.create.mockResolvedValue({
    id: "doc-1",
    originalFilename: "certificate.pdf",
    mimeType: "application/pdf",
    sizeBytes: pdfBytes.byteLength,
    expiresAt: new Date(),
    createdAt: new Date(),
  });
  prismaMock.organizationLicense.update.mockResolvedValue({ id: "lic-1" });
});

afterAll(async () => {
  delete process.env.VAULT_STORAGE_DIR;
  if (vaultDir) await rm(vaultDir, { recursive: true, force: true });
});

describe("POST /api/vault/upload", () => {
  it("rejects unauthenticated uploads", async () => {
    authMock.getSessionUser.mockResolvedValue(null);

    const res = await upload(buildForm());

    expect(res.status).toBe(401);
    expect(prismaMock.organizationLicense.findUnique).not.toHaveBeenCalled();
  });

  it("rejects a spoofed HTML payload declared as PDF using magic bytes", async () => {
    const res = await upload(
      buildForm({
        fileContent: htmlPayload,
        fileType: "application/pdf",
        fileName: "evil.pdf",
      })
    );

    expect(res.status).toBe(422);
    expect((await res.json()).error.code).toBe("VALIDATION_ERROR");
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    expect(await readdir(vaultDir)).toHaveLength(0);
  });

  it("rejects a file whose content does not match its declared MIME type", async () => {
    const res = await upload(
      buildForm({ fileContent: pdfBytes, fileType: "image/png", fileName: "disguised.png" })
    );

    expect(res.status).toBe(422);
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("blocks uploads to another owner's license", async () => {
    authMock.getSessionUser.mockResolvedValue(intruder);

    const res = await upload(buildForm());

    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe("FORBIDDEN");
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("rejects missing multipart fields", async () => {
    const form = new FormData();
    form.set("organizationLicenseId", "lic-1");

    const res = await upload(form);

    expect(res.status).toBe(400);
  });

  it("rejects invalid expiration dates", async () => {
    const res = await upload(buildForm({ expiresAt: "not-a-date" }));

    expect(res.status).toBe(422);
  });

  it("stores a valid PDF and activates the renewed license", async () => {
    const res = await upload(buildForm());

    expect(res.status).toBe(201);
    expect((await res.json()).doc.id).toBe("doc-1");
    expect(prismaMock.document.create).toHaveBeenCalledTimes(1);
    expect(prismaMock.organizationLicense.update).toHaveBeenCalledTimes(1);

    const files = await readdir(vaultDir);
    expect(files).toHaveLength(1);
    expect(files[0]).toMatch(/\.pdf$/);
  });
});
