import { NextResponse } from "next/server";
import { ZodError } from "zod";

export type ApiErrorCode =
  | "BAD_REQUEST"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "VALIDATION_ERROR"
  | "RATE_LIMITED"
  | "INTERNAL_ERROR";

/**
 * Uniform JSON error response helper matching API & Database Engineering standards.
 */
export function apiError(
  status: number,
  code: ApiErrorCode,
  message: string,
  details?: unknown
) {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
      },
    },
    { status }
  );
}

/**
 * Converts Zod validation errors into a 422 response with field-level details.
 */
export function handleValidationError(err: ZodError) {
  return apiError(422, "VALIDATION_ERROR", "Invalid request payload", err.flatten().fieldErrors);
}
