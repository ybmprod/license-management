"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Clock,
  FileText,
  Pencil,
  Upload,
} from "lucide-react";
import { VaultUploadDialog } from "@/components/VaultUploadDialog";
import { ProfileEditDialog } from "@/components/ProfileEditDialog";
import { FeeSimulatorDialog } from "@/components/FeeSimulatorDialog";
import {
  NotificationHistory,
  type NotificationHistoryItem,
} from "@/components/NotificationHistory";
import { formatSector } from "@/lib/formatters";

interface LicenseItem {
  id: string;
  status: "PENDING_SETUP" | "COMPLIANT" | "EXPIRING_SOON" | "EXPIRED";
  expiresAt: string | null;
  licenseType: {
    id: string;
    code: string;
    name: string;
    description: string | null;
    requiredDocuments: string[];
    agency: {
      code: string;
      name: string;
    };
  };
  feeBreakdown: {
    statutoryInstrumentRef: string;
    baseFeeInRuleCurrency: number;
    penaltyFeeInRuleCurrency: number;
    totalUsd: number;
    totalZig: number;
    daysOverdue: number;
  } | null;
  activeRule: {
    statutoryInstrumentRef: string;
    currency: "USD" | "ZIG";
    formulaConfig: unknown;
    latePenaltyConfig: unknown;
  } | null;
  documents: Array<{
    id: string;
    originalFilename: string;
    expiresAt: string;
    createdAt: string;
  }>;
}

interface OrganizationInfo {
  name: string;
  sector: string;
  cityCouncil: string;
  employeeCount: number;
  annualTurnoverUsd: number | string;
  whatsappNumber: string;
}

const STATUS_BADGES: Record<
  LicenseItem["status"],
  { label: string; classes: string }
> = {
  COMPLIANT: {
    label: "Compliant",
    classes: "bg-emerald-100 text-emerald-900 border-emerald-200",
  },
  EXPIRING_SOON: {
    label: "Expiring Soon",
    classes: "bg-amber-100 text-amber-900 border-amber-200",
  },
  EXPIRED: {
    label: "Expired",
    classes: "bg-red-100 text-red-900 border-red-200",
  },
  PENDING_SETUP: {
    label: "Setup Needed",
    classes: "bg-slate-100 text-slate-800 border-slate-200",
  },
};

export function ComplianceDashboard() {
  const [organization, setOrganization] = useState<OrganizationInfo | null>(null);
  const [usdToZigRate, setUsdToZigRate] = useState<number>(26.5);
  const [items, setItems] = useState<LicenseItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationHistoryItem[]>([]);
  const [filter, setFilter] = useState<string>("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploadTarget, setUploadTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [simulatorOpen, setSimulatorOpen] = useState(false);

  const loadLicenses = useCallback(async () => {
    try {
      const [licRes, notifRes] = await Promise.all([
        fetch("/api/licenses"),
        fetch("/api/notifications"),
      ]);
      const data = await licRes.json();
      if (!licRes.ok) {
        setError(data.error?.message || "Failed To Load Compliance Checklist");
        return;
      }
      setError(null);
      setOrganization(data.organization);
      setUsdToZigRate(data.usdToZigRate ?? 26.5);
      setItems(data.items ?? []);

      if (notifRes.ok) {
        const notifData = await notifRes.json();
        setNotifications(notifData.items ?? []);
      }
    } catch {
      setError("Network Error While Loading Compliance Data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/licenses"), fetch("/api/notifications")])
      .then(async ([licRes, notifRes]) => {
        const data = await licRes.json();
        if (!active) return;
        if (!licRes.ok) {
          setError(data.error?.message || "Failed To Load Compliance Checklist");
          return;
        }
        setError(null);
        setOrganization(data.organization);
        setUsdToZigRate(data.usdToZigRate ?? 26.5);
        setItems(data.items ?? []);

        if (notifRes.ok) {
          const notifData = await notifRes.json();
          if (active) setNotifications(notifData.items ?? []);
        }
      })
      .catch(() => {
        if (active) setError("Network Error While Loading Compliance Data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const counts = items.reduce(
    (acc, item) => {
      acc[item.status] += 1;
      return acc;
    },
    { COMPLIANT: 0, EXPIRING_SOON: 0, EXPIRED: 0, PENDING_SETUP: 0 }
  );

  const visibleItems =
    filter === "ALL" ? items : items.filter((item) => item.status === filter);

  if (loading) {
    return (
      <div className="space-y-4" aria-live="polite">
        <div className="h-24 animate-pulse rounded-2xl bg-slate-200" />
        <div className="h-44 animate-pulse rounded-2xl bg-slate-200" />
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-900">
        <p className="font-medium">{error}</p>
        <button
          type="button"
          onClick={loadLicenses}
          className="mt-2 rounded-lg bg-red-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-800"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {organization && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900">{organization.name}</h1>
              <p className="mt-1 text-sm text-slate-600">
                {organization.cityCouncil} Council • {formatSector(organization.sector)} •{" "}
                <span className="tabular-nums">{organization.employeeCount}</span> Employees •
                WhatsApp Alerts: <span className="tabular-nums">{organization.whatsappNumber}</span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setSimulatorOpen(true)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Calculator className="h-4 w-4" />
                Fee Simulator
              </button>
              <button
                type="button"
                onClick={() => setProfileOpen(true)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Pencil className="h-4 w-4" />
                Edit Profile
              </button>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-right">
                <p className="text-xs font-medium text-emerald-800">Active Statutory Rate</p>
                <p className="tabular-nums text-sm font-bold text-emerald-950">
                  1 USD = {usdToZigRate.toFixed(2)} ZiG
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Summary KPI Cards */}
      <section aria-label="Compliance summary" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-emerald-200 bg-white p-4">
          <div className="flex items-center gap-2 text-emerald-800">
            <CheckCircle2 className="h-4 w-4" />
            <span className="text-xs font-semibold uppercase tracking-wide">Compliant</span>
          </div>
          <p className="tabular-nums mt-2 text-2xl font-bold text-slate-900">{counts.COMPLIANT}</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-white p-4">
          <div className="flex items-center gap-2 text-amber-800">
            <Clock className="h-4 w-4" />
            <span className="text-xs font-semibold uppercase tracking-wide">Expiring ≤30d</span>
          </div>
          <p className="tabular-nums mt-2 text-2xl font-bold text-slate-900">
            {counts.EXPIRING_SOON}
          </p>
        </div>
        <div className="rounded-xl border border-red-200 bg-white p-4">
          <div className="flex items-center gap-2 text-red-800">
            <AlertTriangle className="h-4 w-4" />
            <span className="text-xs font-semibold uppercase tracking-wide">Expired</span>
          </div>
          <p className="tabular-nums mt-2 text-2xl font-bold text-slate-900">{counts.EXPIRED}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-slate-700">
            <FileText className="h-4 w-4" />
            <span className="text-xs font-semibold uppercase tracking-wide">Setup Needed</span>
          </div>
          <p className="tabular-nums mt-2 text-2xl font-bold text-slate-900">
            {counts.PENDING_SETUP}
          </p>
        </div>
      </section>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter licenses">
        {[
          { key: "ALL", label: `All (${items.length})` },
          { key: "EXPIRED", label: `Expired (${counts.EXPIRED})` },
          { key: "EXPIRING_SOON", label: `Expiring Soon (${counts.EXPIRING_SOON})` },
          { key: "PENDING_SETUP", label: `Setup Needed (${counts.PENDING_SETUP})` },
          { key: "COMPLIANT", label: `Compliant (${counts.COMPLIANT})` },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={filter === tab.key}
            onClick={() => setFilter(tab.key)}
            className={`min-h-10 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${
              filter === tab.key
                ? "bg-emerald-800 text-white"
                : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* License Checklist Cards */}
      {visibleItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-600">
          No licenses match the selected filter.
        </div>
      ) : (
        <div className="space-y-4">
          {visibleItems.map((item) => {
            const badge = STATUS_BADGES[item.status];
            return (
              <article
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs font-bold tracking-wide text-white">
                        {item.licenseType.agency.code}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.classes}`}
                      >
                        {badge.label}
                      </span>
                      {item.expiresAt && (
                        <span className="tabular-nums text-xs text-slate-600">
                          Expires: {item.expiresAt.slice(0, 10)}
                        </span>
                      )}
                    </div>
                    <h2 className="mt-2 text-lg font-semibold text-slate-900">
                      {item.licenseType.name}
                    </h2>
                    {item.licenseType.description && (
                      <p className="mt-1 text-sm text-slate-600">{item.licenseType.description}</p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setUploadTarget({ id: item.id, name: item.licenseType.name })
                    }
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
                  >
                    <Upload className="h-4 w-4" />
                    Upload Certificate
                  </button>
                </div>

                {/* Fee & Penalty Breakdown */}
                {item.feeBreakdown && (
                  <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-3">
                    <div>
                      <p className="text-xs font-medium text-slate-500">Statutory Instrument</p>
                      <p className="text-sm font-semibold text-slate-900">
                        {item.feeBreakdown.statutoryInstrumentRef}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-slate-500">Estimated Total (USD)</p>
                      <p className="tabular-nums text-base font-bold text-slate-900">
                        USD {item.feeBreakdown.totalUsd.toFixed(2)}
                        {item.feeBreakdown.penaltyFeeInRuleCurrency > 0 && (
                          <span className="ml-1.5 text-xs font-semibold text-red-700">
                            (incl. {item.feeBreakdown.daysOverdue}d penalty)
                          </span>
                        )}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-slate-500">Estimated Total (ZiG)</p>
                      <p className="tabular-nums text-base font-bold text-emerald-900">
                        ZiG {item.feeBreakdown.totalZig.toFixed(2)}
                      </p>
                    </div>
                  </div>
                )}

                {/* Document Checklist & Vault Files */}
                <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Required Document Checklist
                    </h3>
                    <ul className="mt-2 space-y-1 text-sm text-slate-700">
                      {Array.isArray(item.licenseType.requiredDocuments) &&
                        item.licenseType.requiredDocuments.map((docName) => (
                          <li key={docName} className="flex items-start gap-2">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" />
                            <span>{docName}</span>
                          </li>
                        ))}
                    </ul>
                  </div>

                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Stored Vault Certificates
                    </h3>
                    {item.documents.length === 0 ? (
                      <p className="mt-2 text-sm text-slate-500">
                        No certificates uploaded yet.
                      </p>
                    ) : (
                      <ul className="mt-2 space-y-1.5">
                        {item.documents.map((doc) => (
                          <li key={doc.id}>
                            <a
                              href={`/api/vault/${doc.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-800 underline hover:text-emerald-950"
                            >
                              <FileText className="h-4 w-4" />
                              {doc.originalFilename}
                              <span className="tabular-nums text-xs text-slate-500">
                                (exp {doc.expiresAt.slice(0, 10)})
                              </span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* WhatsApp Alert History */}
      <NotificationHistory items={notifications} />

      <VaultUploadDialog
        open={uploadTarget !== null}
        licenseId={uploadTarget?.id ?? null}
        licenseName={uploadTarget?.name ?? ""}
        onClose={() => setUploadTarget(null)}
        onUploaded={loadLicenses}
      />

      <ProfileEditDialog
        open={profileOpen}
        organization={organization}
        onClose={() => setProfileOpen(false)}
        onSaved={loadLicenses}
      />

      <FeeSimulatorDialog
        open={simulatorOpen}
        licenses={items}
        defaultEmployees={organization?.employeeCount ?? 5}
        defaultTurnoverUsd={Number(organization?.annualTurnoverUsd ?? 25000)}
        usdToZigRate={usdToZigRate}
        onClose={() => setSimulatorOpen(false)}
      />
    </div>
  );
}
