import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createSessionToken, setSessionCookie, verifyPassword } from "@/lib/auth";
import { apiError, handleValidationError } from "@/lib/api-error";
import { logEvent } from "@/lib/logger";

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return handleValidationError(parsed.error);
    }

    const email = parsed.data.email.trim().toLowerCase();
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return apiError(401, "UNAUTHORIZED", "Invalid email or password");
    }

    const valid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!valid) {
      return apiError(401, "UNAUTHORIZED", "Invalid email or password");
    }

    const token = await createSessionToken({ userId: user.id, role: user.role });
    await setSessionCookie(token);

    logEvent("info", "user_logged_in", { userId: user.id, role: user.role });
    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    });
  } catch (err) {
    logEvent("error", "login_failed", { error: String(err) });
    return apiError(500, "INTERNAL_ERROR", "Unable to sign in");
  }
}
