"use client";

import { Bell } from "lucide-react";

export interface NotificationHistoryItem {
  id: string;
  milestone: string;
  status: string;
  agencyCode: string;
  licenseName: string;
  sentAt: string;
  organizationName?: string;
}

const MILESTONE_LABELS: Record<string, string> = {
  DAYS_30: "30 Days",
  DAYS_14: "14 Days",
  DAYS_3: "3 Days",
  EXPIRED: "Expired",
};

const STATUS_LABELS: Record<string, string> = {
  QUEUED: "Queued",
  SENT: "Sent",
  FAILED: "Failed",
};

interface NotificationHistoryProps {
  items: NotificationHistoryItem[];
  showOrganization?: boolean;
  heading?: string;
}

export function NotificationHistory({
  items,
  showOrganization = false,
  heading = "WhatsApp Alert History (30d / 14d / 3d)",
}: NotificationHistoryProps) {
  return (
    <section
      aria-label="WhatsApp Alert History"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex items-center gap-2">
        <Bell className="h-5 w-5 text-emerald-700" />
        <h2 className="text-base font-semibold text-slate-900">{heading}</h2>
      </div>
      {items.length === 0 ? (
        <p className="mt-2 text-sm text-slate-500">
          No WhatsApp Alerts Have Been Dispatched Yet. Alerts Trigger Automatically At 30, 14, And 3 Days Before Expiry.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-slate-100">
          {items.map((n) => (
            <li
              key={n.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-slate-900 px-2 py-0.5 text-xs font-bold text-white">
                  {n.agencyCode}
                </span>
                {showOrganization && n.organizationName && (
                  <span className="text-xs font-medium text-slate-500">
                    {n.organizationName}
                  </span>
                )}
                <span className="font-medium text-slate-900">{n.licenseName}</span>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                  {MILESTONE_LABELS[n.milestone] ?? n.milestone}
                </span>
              </div>
              <span className="tabular-nums text-xs text-slate-500">
                {STATUS_LABELS[n.status] ?? n.status} • {n.sentAt.slice(0, 10)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
