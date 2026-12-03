import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createSessionToken, hashPassword, setSessionCookie } from "@/lib/auth";
import { apiError, handleValidationError } from "@/lib/api-error";
import { logEvent } from "@/lib/logger";

const RegisterSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(128),
  name: z.string().min(2).max(120),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = RegisterSchema.safeParse(body);
    if (!parsed.success) {
      return handleValidationError(parsed.error);
    }

    const email = parsed.data.email.trim().toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return apiError(409, "CONFLICT", "An account with this email already exists");
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const user = await prisma.user.create({
      data: {
        email,
        name: parsed.data.name.trim(),
        passwordHash,
        role: "SME_OWNER",
      },
      select: { id: true, email: true, name: true, role: true },
    });

    const token = await createSessionToken({ userId: user.id, role: user.role });
    await setSessionCookie(token);

    logEvent("info", "user_registered", { userId: user.id, role: user.role });
    return NextResponse.json({ user }, { status: 201 });
  } catch (err) {
    logEvent("error", "register_failed", { error: String(err) });
    return apiError(500, "INTERNAL_ERROR", "Unable to register account");
  }
}
