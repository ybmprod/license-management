"use client";

import { useEffect, useRef, useState } from "react";
import { Save, X } from "lucide-react";

export interface EditableOrgProfile {
  name: string;
  sector: string;
  cityCouncil: string;
  employeeCount: number;
  annualTurnoverUsd: number | string;
  whatsappNumber: string;
}

interface ProfileEditDialogProps {
  open: boolean;
  organization: EditableOrgProfile | null;
  onClose: () => void;
  onSaved: () => void;
}

const SECTORS = [
  { value: "RETAIL", label: "Retail" },
  { value: "MANUFACTURING", label: "Manufacturing" },
  { value: "CONSTRUCTION", label: "Construction" },
  { value: "ICT_SERVICES", label: "ICT Services" },
  { value: "OTHER", label: "Other" },
] as const;

const COUNCILS = [
  "Harare",
  "Bulawayo",
  "Mutare",
  "Gweru",
  "Masvingo",
  "Chitungwiza",
  "Victoria Falls",
];

export function ProfileEditDialog({
  open,
  organization,
  onClose,
  onSaved,
}: ProfileEditDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState("");
  const [sector, setSector] = useState("RETAIL");
  const [cityCouncil, setCityCouncil] = useState("Harare");
  const [employeeCount, setEmployeeCount] = useState("1");
  const [annualTurnoverUsd, setAnnualTurnoverUsd] = useState("0");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && organization && !dialog.open) {
      setName(organization.name);
      setSector(organization.sector);
      setCityCouncil(organization.cityCouncil);
      setEmployeeCount(String(organization.employeeCount));
      setAnnualTurnoverUsd(String(Number(organization.annualTurnoverUsd ?? 0)));
      setWhatsappNumber(organization.whatsappNumber);
      setError(null);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, organization]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/organization", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          sector,
          cityCouncil,
          employeeCount: Number(employeeCount),
          annualTurnoverUsd: Number(annualTurnoverUsd),
          whatsappNumber,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error?.message || "Failed To Update Business Profile");
        return;
      }
      onSaved();
      onClose();
    } catch {
      setError("Network Error While Saving Profile.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      className="m-auto w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-xl"
      aria-labelledby="profile-dialog-title"
    >
      <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h2 id="profile-dialog-title" className="text-lg font-semibold text-slate-900">
            Edit Business Profile
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">
            Updating Sector, Employees, Or Turnover Recalculates Your Checklist &amp; Statutory Fees.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close profile dialog"
          className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div>
          <label htmlFor="edit-org-name" className="block text-sm font-medium text-slate-800">
            Business Name
          </label>
          <input
            id="edit-org-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="edit-org-sector" className="block text-sm font-medium text-slate-800">
              Business Sector
            </label>
            <select
              id="edit-org-sector"
              value={sector}
              onChange={(e) => setSector(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
            >
              {SECTORS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="edit-org-council" className="block text-sm font-medium text-slate-800">
              City / Local Council
            </label>
            <select
              id="edit-org-council"
              value={cityCouncil}
              onChange={(e) => setCityCouncil(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
            >
              {COUNCILS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="edit-org-employees" className="block text-sm font-medium text-slate-800">
              Employees
            </label>
            <input
              id="edit-org-employees"
              type="number"
              inputMode="numeric"
              min={0}
              required
              value={employeeCount}
              onChange={(e) => setEmployeeCount(e.target.value)}
              className="tabular-nums mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
            />
          </div>

          <div>
            <label htmlFor="edit-org-turnover" className="block text-sm font-medium text-slate-800">
              Turnover (USD)
            </label>
            <input
              id="edit-org-turnover"
              type="number"
              inputMode="numeric"
              min={0}
              required
              value={annualTurnoverUsd}
              onChange={(e) => setAnnualTurnoverUsd(e.target.value)}
              className="tabular-nums mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
            />
          </div>

          <div>
            <label htmlFor="edit-org-whatsapp" className="block text-sm font-medium text-slate-800">
              WhatsApp
            </label>
            <input
              id="edit-org-whatsapp"
              type="tel"
              required
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              className="tabular-nums mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
            />
          </div>
        </div>

        {error && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {submitting ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
