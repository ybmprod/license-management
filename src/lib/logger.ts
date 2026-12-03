type LogLevel = "info" | "warn" | "error";

const REDACTED_KEYS = new Set([
  "password",
  "passwordHash",
  "token",
  "secret",
  "authorization",
  "whatsappNumber",
  "phone",
]);

function redactContext(context?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!context) return undefined;
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(context)) {
    sanitized[key] = REDACTED_KEYS.has(key) ? "[REDACTED]" : value;
  }
  return sanitized;
}

/**
 * Structured JSON logger that strips sensitive fields (passwords, tokens, PII).
 */
export function logEvent(
  level: LogLevel,
  event: string,
  context?: Record<string, unknown>
): void {
  const payload = {
    timestamp: new Date().toISOString(),
    level,
    event,
    ...(context ? { context: redactContext(context) } : {}),
  };
  const line = JSON.stringify(payload);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.info(line);
  }
}
