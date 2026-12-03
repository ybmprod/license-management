import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { prismaMock, authMock, whatsappMock } = vi.hoisted(() => ({
  prismaMock: {
    organizationLicense: { findMany: vi.fn() },
    notificationLog: { findUnique: vi.fn(), upsert: vi.fn() },
  },
  authMock: { getSessionUser: vi.fn() },
  whatsappMock: { sendWhatsAppReminder: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/auth", () => ({ getSessionUser: authMock.getSessionUser }));
vi.mock("@/lib/whatsapp", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/whatsapp")>();
  return { ...actual, sendWhatsAppReminder: whatsappMock.sendWhatsAppReminder };
});

import { POST } from "@/app/api/cron/notifications/route";

const admin = {
  id: "user-admin",
  email: "admin@example.com",
  name: "Admin",
  role: "ADMIN" as const,
};

const now = Date.now();
const expiringLicense = {
  id: "lic-1",
  organizationId: "org-1",
  expiresAt: new Date(now + 10 * 86400000),
  calculatedFeeUsd: null,
  organization: { name: "Harare Hardware", whatsappNumber: "+263771234567" },
  licenseType: { name: "EMA Annual Return", agency: { code: "EMA" } },
};

const farFutureLicense = {
  ...expiringLicense,
  id: "lic-2",
  expiresAt: new Date(now + 60 * 86400000),
};

let logs: Map<string, { status: string; errorMessage?: string }>;

interface CompoundWhere {
  organizationLicenseId_milestone_cycleExpiresAt: {
    organizationLicenseId: string;
    milestone: string;
    cycleExpiresAt: Date;
  };
}

function compoundKey(where: CompoundWhere) {
  return JSON.stringify(where.organizationLicenseId_milestone_cycleExpiresAt);
}

function request(headers: Record<string, string> = {}) {
  return POST(
    new NextRequest("http://localhost/api/cron/notifications", {
      method: "POST",
      headers,
    })
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  logs = new Map();

  process.env.CRON_SECRET = "test-cron-secret";
  authMock.getSessionUser.mockResolvedValue(null);

  prismaMock.organizationLicense.findMany.mockResolvedValue([expiringLicense]);
  prismaMock.notificationLog.findUnique.mockImplementation(
    async ({ where }: { where: CompoundWhere }) => logs.get(compoundKey(where)) ?? null
  );
  prismaMock.notificationLog.upsert.mockImplementation(
    async ({
      where,
      create,
      update,
    }: {
      where: CompoundWhere;
      create: { status: string; errorMessage?: string };
      update: { status: string; errorMessage?: string };
    }) => {
      const key = compoundKey(where);
      const current = logs.get(key) ?? {};
      logs.set(key, { ...current, ...create, ...update });
      return {};
    }
  );
  whatsappMock.sendWhatsAppReminder.mockResolvedValue({
    provider: "mock",
    messageId: "mock-1",
  });
});

afterAll(() => {
  delete process.env.CRON_SECRET;
});

describe("POST /api/cron/notifications", () => {
  it("rejects requests without a cron secret or admin session", async () => {
    const res = await request();

    expect(res.status).toBe(401);
    expect(prismaMock.organizationLicense.findMany).not.toHaveBeenCalled();
  });

  it("accepts the CRON_SECRET bearer token", async () => {
    const res = await request({ authorization: "Bearer test-cron-secret" });

    expect(res.status).toBe(200);
    expect((await res.json()).sentCount).toBe(1);
  });

  it("accepts an ADMIN session", async () => {
    authMock.getSessionUser.mockResolvedValue(admin);

    const res = await request();

    expect(res.status).toBe(200);
  });

  it("is idempotent across repeated sweeps for the same cycle", async () => {
    const first = await request({ authorization: "Bearer test-cron-secret" });
    expect(await first.json()).toMatchObject({
      evaluated: 1,
      sentCount: 1,
      skippedCount: 0,
      failedCount: 0,
    });

    const second = await request({ authorization: "Bearer test-cron-secret" });
    expect(await second.json()).toMatchObject({
      evaluated: 1,
      sentCount: 0,
      skippedCount: 1,
      failedCount: 0,
    });

    expect(whatsappMock.sendWhatsAppReminder).toHaveBeenCalledTimes(1);
  });

  it("skips licenses with no due milestone", async () => {
    prismaMock.organizationLicense.findMany.mockResolvedValue([farFutureLicense]);

    const res = await request({ authorization: "Bearer test-cron-secret" });
    const body = await res.json();

    expect(body.skippedCount).toBe(1);
    expect(whatsappMock.sendWhatsAppReminder).not.toHaveBeenCalled();
  });

  it("records failures and retries them on the next sweep", async () => {
    whatsappMock.sendWhatsAppReminder.mockRejectedValueOnce(new Error("provider down"));

    const first = await request({ authorization: "Bearer test-cron-secret" });
    expect((await first.json()).failedCount).toBe(1);

    const second = await request({ authorization: "Bearer test-cron-secret" });
    expect((await second.json()).sentCount).toBe(1);
    expect(whatsappMock.sendWhatsAppReminder).toHaveBeenCalledTimes(2);
  });
});
