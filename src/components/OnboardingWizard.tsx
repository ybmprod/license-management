"use client";

import { useState } from "react";
import { Building2, CheckCircle2 } from "lucide-react";

interface OnboardingWizardProps {
  onComplete: () => void;
}

const SECTORS = [
  { value: "RETAIL", label: "Retail (Hardware, Grocery, Pharmacy, Butchery)" },
  { value: "MANUFACTURING", label: "Manufacturing & Food Processing" },
  { value: "CONSTRUCTION", label: "Construction & Civil Engineering (Tender-Driven)" },
  { value: "ICT_SERVICES", label: "ICT Services (Software, Consulting, Supply & Telecoms)" },
  { value: "OTHER", label: "Other Formalizing SME" },
] as const;

const COUNCILS = ["Harare", "Bulawayo", "Mutare", "Gweru", "Masvingo", "Chitungwiza", "Victoria Falls"];

export function OnboardingWizard({ onComplete }: OnboardingWizardProps) {
  const [name, setName] = useState("");
  const [sector, setSector] = useState<string>("RETAIL");
  const [cityCouncil, setCityCouncil] = useState("Harare");
  const [employeeCount, setEmployeeCount] = useState("5");
  const [annualTurnoverUsd, setAnnualTurnoverUsd] = useState("25000");
  const [whatsappNumber, setWhatsappNumber] = useState("+26377");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/onboarding", {
        method: "POST",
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
        setError(data.error?.message || "Could not complete onboarding");
        return;
      }

      onComplete();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="mx-auto w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
          <Building2 className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-slate-900">Business Onboarding Wizard</h1>
          <p className="text-sm text-slate-600">
            Answer 5 Quick Questions To Auto-Generate Your Exact Zimbabwean License Checklist.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div>
          <label htmlFor="org-name" className="block text-sm font-medium text-slate-800">
            Registered Business Name
          </label>
          <input
            id="org-name"
            type="text"
            required
            placeholder="e.g. Moyo Hardware & General Dealers (Pvt) Ltd"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-700"
          />
        </div>

        <div>
          <label htmlFor="org-sector" className="block text-sm font-medium text-slate-800">
            1. Business Sector
          </label>
          <select
            id="org-sector"
            value={sector}
            onChange={(e) => setSector(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-700"
          >
            {SECTORS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="org-council" className="block text-sm font-medium text-slate-800">
              2. City / Local Council
            </label>
            <select
              id="org-council"
              value={cityCouncil}
              onChange={(e) => setCityCouncil(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-700"
            >
              {COUNCILS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="org-employees" className="block text-sm font-medium text-slate-800">
              3. Number of Employees
            </label>
            <input
              id="org-employees"
              type="number"
              inputMode="numeric"
              min={0}
              required
              value={employeeCount}
              onChange={(e) => setEmployeeCount(e.target.value)}
              className="tabular-nums mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-700"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="org-turnover" className="block text-sm font-medium text-slate-800">
              4. Annual Turnover (USD)
            </label>
            <input
              id="org-turnover"
              type="number"
              inputMode="numeric"
              min={0}
              required
              value={annualTurnoverUsd}
              onChange={(e) => setAnnualTurnoverUsd(e.target.value)}
              className="tabular-nums mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-700"
            />
          </div>

          <div>
            <label htmlFor="org-whatsapp" className="block text-sm font-medium text-slate-800">
              5. WhatsApp Alert Number
            </label>
            <input
              id="org-whatsapp"
              type="tel"
              required
              placeholder="+263771234567"
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              className="tabular-nums mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-700"
            />
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
          >
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-base font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <CheckCircle2 className="h-5 w-5" />
          {submitting ? "Generating Checklist..." : "Generate My Compliance Checklist"}
        </button>
      </form>
    </section>
  );
}
