import { logEvent } from "@/lib/logger";

export type NotificationMilestoneType = "DAYS_30" | "DAYS_14" | "DAYS_3" | "EXPIRED";

export interface WhatsAppMessageInput {
  to: string;
  organizationName: string;
  licenseName: string;
  agencyCode: string;
  milestone: NotificationMilestoneType;
  expiresAt: Date;
  estimatedFeeUsd?: number | null;
}

export interface WhatsAppSendResult {
  provider: "mock" | "meta" | "twilio";
  messageId: string;
}

/**
 * Determines which notification milestone (30d, 14d, 3d, or expired) applies
 * for a given expiration date.
 */
export function resolveMilestoneForDate(
  expiresAt: Date,
  asOfDate: Date = new Date()
): NotificationMilestoneType | null {
  const msPerDay = 24 * 60 * 60 * 1000;
  const daysRemaining = Math.ceil((expiresAt.getTime() - asOfDate.getTime()) / msPerDay);

  if (daysRemaining <= 0) return "EXPIRED";
  if (daysRemaining <= 3) return "DAYS_3";
  if (daysRemaining <= 14) return "DAYS_14";
  if (daysRemaining <= 30) return "DAYS_30";
  return null;
}

function buildReminderText(input: WhatsAppMessageInput): string {
  const dateStr = input.expiresAt.toISOString().slice(0, 10);
  const feeNote =
    input.estimatedFeeUsd != null
      ? ` Estimated fee: USD ${input.estimatedFeeUsd.toFixed(2)}.`
      : "";

  if (input.milestone === "EXPIRED") {
    return `[Compliance Alert] ${input.organizationName}: Your ${input.agencyCode} - ${input.licenseName} expired on ${dateStr}.${feeNote} Renew immediately to avoid statutory penalties.`;
  }

  const daysLabel =
    input.milestone === "DAYS_30" ? "30 days" : input.milestone === "DAYS_14" ? "14 days" : "3 days";

  return `[Compliance Reminder] ${input.organizationName}: Your ${input.agencyCode} - ${input.licenseName} expires within ${daysLabel} (${dateStr}).${feeNote} Upload your renewed certificate in the Compliance Vault.`;
}

/**
 * Sends a WhatsApp compliance reminder using the configured provider
 * (Meta WhatsApp Cloud API, Twilio API, or local mock logger).
 */
export async function sendWhatsAppReminder(
  input: WhatsAppMessageInput
): Promise<WhatsAppSendResult> {
  const provider = (process.env.WHATSAPP_PROVIDER || "mock") as "mock" | "meta" | "twilio";
  const body = buildReminderText(input);

  if (provider === "meta") {
    const token = process.env.META_WHATSAPP_TOKEN;
    const phoneId = process.env.META_WHATSAPP_PHONE_NUMBER_ID;
    if (!token || !phoneId) {
      throw new Error("META_WHATSAPP_TOKEN and META_WHATSAPP_PHONE_NUMBER_ID are required");
    }

    const res = await fetch(`https://graph.facebook.com/v20.0/${phoneId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: input.to.replace(/[^\d]/g, ""),
        type: "text",
        text: { body },
      }),
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      throw new Error(`Meta WhatsApp API error: ${res.status}`);
    }

    const data = (await res.json()) as { messages?: Array<{ id?: string }> };
    return {
      provider: "meta",
      messageId: data.messages?.[0]?.id ?? `meta_${Date.now()}`,
    };
  }

  if (provider === "twilio") {
    const sid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    const from = process.env.TWILIO_WHATSAPP_FROM;
    if (!sid || !authToken || !from) {
      throw new Error("TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_WHATSAPP_FROM are required");
    }

    const params = new URLSearchParams({
      From: `whatsapp:${from}`,
      To: `whatsapp:${input.to}`,
      Body: body,
    });

    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${sid}:${authToken}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
        signal: AbortSignal.timeout(10000),
      }
    );

    if (!res.ok) {
      throw new Error(`Twilio WhatsApp API error: ${res.status}`);
    }

    const data = (await res.json()) as { sid?: string };
    return {
      provider: "twilio",
      messageId: data.sid ?? `twilio_${Date.now()}`,
    };
  }

  logEvent("info", "whatsapp_mock_dispatched", {
    milestone: input.milestone,
    agencyCode: input.agencyCode,
    licenseName: input.licenseName,
    messagePreview: body,
  });

  return {
    provider: "mock",
    messageId: `mock_${Date.now()}`,
  };
}
