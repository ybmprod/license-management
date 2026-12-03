"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BellRing, RefreshCw } from "lucide-react";
import {
  NotificationHistory,
  type NotificationHistoryItem,
} from "@/components/NotificationHistory";

interface AdminLicenseType {
  id: string;
  code: string;
  name: string;
  agency: { code: string; name: string };
  feeRules: Array<{
    id: string;
    statutoryInstrumentRef: string;
    currency: "USD" | "ZIG";
    formulaConfig: unknown;
    latePenaltyConfig: unknown;
  }>;
}

type NotificationLogResult =
  | { ok: true; items: NotificationHistoryItem[] }
  | { ok: false; error: string };

async function fetchNotificationLog(): Promise<NotificationLogResult> {
  const res = await fetch("/api/notifications?pageSize=20");
  const data = await res.json();
  if (!res.ok) {
    return {
      ok: false,
      error: data.error?.message || "Failed to load notification log",
    };
  }
  return { ok: true, items: data.items ?? [] };
}

export default function AdminPage() {
  const [rateInput, setRateInput] = useState("26.5");
  const [licenseTypes, setLicenseTypes] = useState<AdminLicenseType[]>([]);
  const [selectedLicenseId, setSelectedLicenseId] = useState("");
  const [siRef, setSiRef] = useState("");
  const [currency, setCurrency] = useState<"USD" | "ZIG">("USD");
  const [formulaJson, setFormulaJson] = useState('{"type":"flat","base_fee":100}');
  const [penaltyJson, setPenaltyJson] = useState('{"grace_days":7,"mode":"none"}');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sweeping, setSweeping] = useState(false);
  const [notifications, setNotifications] = useState<NotificationHistoryItem[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(true);
  const [notificationsError, setNotificationsError] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    const res = await fetch("/api/admin/rules");
    const data = await res.json();
    if (!res.ok) {
      setError(data.error?.message || "Admin access required");
      return;
    }
    setError(null);
    setRateInput(String(data.usdToZigRate ?? 26.5));
    setLicenseTypes(data.licenseTypes ?? []);
    if (data.licenseTypes?.length > 0 && !selectedLicenseId) {
      const first = data.licenseTypes[0] as AdminLicenseType;
      setSelectedLicenseId(first.id);
      if (first.feeRules[0]) {
        setSiRef(first.feeRules[0].statutoryInstrumentRef);
        setCurrency(first.feeRules[0].currency);
        setFormulaJson(JSON.stringify(first.feeRules[0].formulaConfig, null, 2));
        setPenaltyJson(JSON.stringify(first.feeRules[0].latePenaltyConfig, null, 2));
      }
    }
  }, [selectedLicenseId]);

  const loadNotifications = useCallback(async () => {
    setNotificationsLoading(true);
    try {
      const result = await fetchNotificationLog();
      if (result.ok) {
        setNotificationsError(null);
        setNotifications(result.items);
      } else {
        setNotificationsError(result.error);
      }
    } catch {
      setNotificationsError("Network error while loading notification log");
    } finally {
      setNotificationsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/rules")
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          setError(data.error?.message || "Admin access required");
          return;
        }
        setError(null);
        setRateInput(String(data.usdToZigRate ?? 26.5));
        setLicenseTypes(data.licenseTypes ?? []);
        if (data.licenseTypes?.length > 0) {
          const first = data.licenseTypes[0] as AdminLicenseType;
          setSelectedLicenseId(first.id);
          if (first.feeRules[0]) {
            setSiRef(first.feeRules[0].statutoryInstrumentRef);
            setCurrency(first.feeRules[0].currency);
            setFormulaJson(JSON.stringify(first.feeRules[0].formulaConfig, null, 2));
            setPenaltyJson(JSON.stringify(first.feeRules[0].latePenaltyConfig, null, 2));
          }
        }
      })
      .catch(() => {
        if (active) setError("Failed to load admin console");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchNotificationLog()
      .then((result) => {
        if (!active) return;
        if (result.ok) {
          setNotificationsError(null);
          setNotifications(result.items);
        } else {
          setNotificationsError(result.error);
        }
      })
      .catch(() => {
        if (active) {
          setNotificationsError("Network error while loading notification log");
        }
      })
      .finally(() => {
        if (active) setNotificationsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function handleSelectLicense(id: string) {
    setSelectedLicenseId(id);
    const found = licenseTypes.find((l) => l.id === id);
    if (found?.feeRules[0]) {
      setSiRef(found.feeRules[0].statutoryInstrumentRef);
      setCurrency(found.feeRules[0].currency);
      setFormulaJson(JSON.stringify(found.feeRules[0].formulaConfig, null, 2));
      setPenaltyJson(JSON.stringify(found.feeRules[0].latePenaltyConfig, null, 2));
    }
  }

  async function handleUpdateRate(e: React.FormEvent) {
    e.preventDefault();
    setStatusMessage(null);
    setError(null);
    const res = await fetch("/api/admin/rules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "UPDATE_EXCHANGE_RATE", rate: Number(rateInput) }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error?.message || "Failed to update exchange rate");
      return;
    }
    setStatusMessage(`Updated USD/ZiG rate to ${rateInput}.`);
  }

  async function handlePublishRule(e: React.FormEvent) {
    e.preventDefault();
    setStatusMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/admin/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "PUBLISH_FEE_RULE",
          licenseTypeId: selectedLicenseId,
          statutoryInstrumentRef: siRef,
          currency,
          formulaConfig: JSON.parse(formulaJson),
          latePenaltyConfig: JSON.parse(penaltyJson),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error?.message || "Failed to publish rule");
        return;
      }
      setStatusMessage(`Published new Statutory Instrument rule (${siRef}).`);
      loadAdminData();
    } catch {
      setError("Invalid JSON in formula or penalty configuration.");
    }
  }

  async function handleTriggerWhatsAppSweep() {
    if (sweeping) return;
    setSweeping(true);
    setStatusMessage(null);
    setError(null);
    try {
      const res = await fetch("/api/cron/notifications", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error?.message || "Notification sweep failed");
        return;
      }
      setStatusMessage(
        `WhatsApp sweep complete: evaluated ${data.evaluated}, sent ${data.sentCount}, skipped ${data.skippedCount}, failed ${data.failedCount}.`
      );
      await loadNotifications();
    } catch {
      setError("Network error while running the WhatsApp sweep");
    } finally {
      setSweeping(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-800 hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            Admin Statutory Instrument & Rate Console
          </h1>
        </div>
        <button
          type="button"
          onClick={handleTriggerWhatsAppSweep}
          disabled={sweeping}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <BellRing className={`h-4 w-4 ${sweeping ? "animate-pulse" : ""}`} />
          {sweeping ? "Running Sweep…" : "Run WhatsApp 30d/14d/3d Sweep"}
        </button>
      </div>

      {statusMessage && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-medium text-emerald-900">
          {statusMessage}
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-900">
          {error}
        </div>
      )}

      {/* USD / ZiG Exchange Rate */}
      <form
        onSubmit={handleUpdateRate}
        className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3"
      >
        <h2 className="text-lg font-semibold text-slate-900">USD to ZiG Exchange Rate</h2>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="zig-rate" className="block text-sm font-medium text-slate-700">
              1 USD = ? ZiG
            </label>
            <input
              id="zig-rate"
              type="number"
              step="0.01"
              min="0.01"
              required
              value={rateInput}
              onChange={(e) => setRateInput(e.target.value)}
              className="tabular-nums mt-1 rounded-lg border border-slate-300 px-3 py-2 text-base"
            />
          </div>
          <button
            type="submit"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            <RefreshCw className="h-4 w-4" />
            Update Rate
          </button>
        </div>
      </form>

      {/* JSON Fee Rule Editor */}
      <form
        onSubmit={handlePublishRule}
        className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4"
      >
        <h2 className="text-lg font-semibold text-slate-900">Publish Statutory Fee Rule (JSON)</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="rule-license" className="block text-sm font-medium text-slate-700">
              License Type
            </label>
            <select
              id="rule-license"
              value={selectedLicenseId}
              onChange={(e) => handleSelectLicense(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {licenseTypes.map((lt) => (
                <option key={lt.id} value={lt.id}>
                  [{lt.agency.code}] {lt.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="rule-si" className="block text-sm font-medium text-slate-700">
              Statutory Instrument Ref
            </label>
            <input
              id="rule-si"
              type="text"
              required
              value={siRef}
              onChange={(e) => setSiRef(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="rule-currency" className="block text-sm font-medium text-slate-700">
              Base Currency
            </label>
            <select
              id="rule-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as "USD" | "ZIG")}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="USD">USD</option>
              <option value="ZIG">ZiG</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="rule-formula" className="block text-sm font-medium text-slate-700">
              Formula Config (JSON)
            </label>
            <textarea
              id="rule-formula"
              rows={7}
              value={formulaJson}
              onChange={(e) => setFormulaJson(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 font-mono text-xs p-3"
            />
          </div>
          <div>
            <label htmlFor="rule-penalty" className="block text-sm font-medium text-slate-700">
              Late Penalty Config (JSON)
            </label>
            <textarea
              id="rule-penalty"
              rows={7}
              value={penaltyJson}
              onChange={(e) => setPenaltyJson(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 font-mono text-xs p-3"
            />
          </div>
        </div>

        <button
          type="submit"
          className="min-h-11 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
        >
          Publish Active Fee Rule
        </button>
      </form>

      {/* WhatsApp Notification Log */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">
            Latest reminders dispatched across all SMEs (30d, 14d, 3d, and expired).
          </p>
          <button
            type="button"
            onClick={loadNotifications}
            disabled={notificationsLoading}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${notificationsLoading ? "animate-spin" : ""}`}
            />
            Refresh Log
          </button>
        </div>
        {notificationsError && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-900"
          >
            {notificationsError}
          </div>
        )}
        <div aria-live="polite">
          {notificationsLoading ? (
            <p className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-500">
              Loading notification history…
            </p>
          ) : (
            <NotificationHistory
              items={notifications}
              showOrganization
              heading="WhatsApp Notification Log (All SMEs)"
            />
          )}
        </div>
      </section>
    </main>
  );
}
