import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { prismaMock, authMock } = vi.hoisted(() => ({
  prismaMock: {
    organization: { findFirst: vi.fn() },
    notificationLog: { count: vi.fn(), findMany: vi.fn() },
  },
  authMock: { getSessionUser: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/auth", () => ({ getSessionUser: authMock.getSessionUser }));

import { GET } from "@/app/api/notifications/route";

const owner = {
  id: "user-owner",
  email: "owner@example.com",
  name: "Owner",
  role: "SME_OWNER" as const,
};
const admin = {
  id: "user-admin",
  email: "admin@example.com",
  name: "Admin",
  role: "ADMIN" as const,
};

function makeLog(id: string) {
  return {
    id,
    milestone: "DAYS_14",
    status: "SENT",
    channel: "WHATSAPP",
    cycleExpiresAt: new Date("2026-12-15T00:00:00Z"),
    sentAt: new Date("2026-12-01T00:00:00Z"),
    organizationLicense: {
      organization: { name: "Harare Hardware" },
      licenseType: { name: "EMA Annual Return", agency: { code: "EMA" } },
    },
  };
}

function request(query = "") {
  return GET(new NextRequest(`http://localhost/api/notifications${query}`));
}

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.notificationLog.count.mockResolvedValue(0);
  prismaMock.notificationLog.findMany.mockResolvedValue([]);
});

describe("GET /api/notifications", () => {
  it("rejects unauthenticated requests", async () => {
    authMock.getSessionUser.mockResolvedValue(null);

    const res = await request();

    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe("UNAUTHORIZED");
    expect(prismaMock.notificationLog.findMany).not.toHaveBeenCalled();
  });

  it("scopes an SME owner to their own organization", async () => {
    authMock.getSessionUser.mockResolvedValue(owner);
    prismaMock.organization.findFirst.mockResolvedValue({ id: "org-1" });
    prismaMock.notificationLog.count.mockResolvedValue(1);
    prismaMock.notificationLog.findMany.mockResolvedValue([makeLog("log-1")]);

    const res = await request();
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(prismaMock.organization.findFirst).toHaveBeenCalledWith({
      where: { ownerId: owner.id },
    });
    expect(prismaMock.notificationLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationLicense: { organizationId: "org-1" } },
      })
    );
    expect(body.items[0]).toMatchObject({
      id: "log-1",
      agencyCode: "EMA",
      licenseName: "EMA Annual Return",
      organizationName: "Harare Hardware",
    });
    expect(body.pagination).toEqual({ page: 1, pageSize: 15, total: 1 });
  });

  it("returns an empty page when the owner has no organization yet", async () => {
    authMock.getSessionUser.mockResolvedValue(owner);
    prismaMock.organization.findFirst.mockResolvedValue(null);

    const res = await request();
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.items).toEqual([]);
    expect(body.pagination.total).toBe(0);
    expect(prismaMock.notificationLog.findMany).not.toHaveBeenCalled();
  });

  it("lets administrators read logs across all organizations", async () => {
    authMock.getSessionUser.mockResolvedValue(admin);
    prismaMock.notificationLog.count.mockResolvedValue(1);
    prismaMock.notificationLog.findMany.mockResolvedValue([makeLog("log-1")]);

    const res = await request();
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(prismaMock.organization.findFirst).not.toHaveBeenCalled();
    expect(prismaMock.notificationLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: {} })
    );
    expect(body.items[0].organizationName).toBe("Harare Hardware");
  });

  it("clamps out-of-range pagination parameters", async () => {
    authMock.getSessionUser.mockResolvedValue(admin);

    const res = await request("?page=0&pageSize=999");
    const body = await res.json();

    expect(prismaMock.notificationLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 0, take: 50 })
    );
    expect(body.pagination).toEqual({ page: 1, pageSize: 50, total: 0 });
  });
});
