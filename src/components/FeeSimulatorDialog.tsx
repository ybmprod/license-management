"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Calculator, X } from "lucide-react";
import { calculateStatutoryFee } from "@/lib/fee-calculator";

export interface SimulatableLicense {
  id: string;
  licenseType: {
    name: string;
    agency: { code: string };
  };
  activeRule: {
    statutoryInstrumentRef: string;
    currency: "USD" | "ZIG";
    formulaConfig: unknown;
    latePenaltyConfig: unknown;
  } | null;
}

interface FeeSimulatorDialogProps {
  open: boolean;
  licenses: SimulatableLicense[];
  defaultEmployees: number;
  defaultTurnoverUsd: number;
  usdToZigRate: number;
  onClose: () => void;
}

export function FeeSimulatorDialog({
  open,
  licenses,
  defaultEmployees,
  defaultTurnoverUsd,
  usdToZigRate,
  onClose,
}: FeeSimulatorDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [selectedId, setSelectedId] = useState("");
  const [employees, setEmployees] = useState(String(defaultEmployees));
  const [turnover, setTurnover] = useState(String(defaultTurnoverUsd));
  const [daysLate, setDaysLate] = useState("0");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const selectedLicense =
    licenses.find((l) => l.id === selectedId) ?? licenses[0] ?? null;

  const simulation = useMemo(() => {
    if (!selectedLicense?.activeRule) return null;
    const emp = Math.max(0, Number(employees) || 0);
    const turn = Math.max(0, Number(turnover) || 0);
    const late = Math.max(0, Number(daysLate) || 0);

    const now = new Date();
    const expiresAt =
      late > 0 ? new Date(now.getTime() - late * 86400000) : null;

    try {
      return calculateStatutoryFee({
        employeeCount: emp,
        annualTurnoverUsd: turn,
        ruleCurrency: selectedLicense.activeRule.currency,
        formulaConfig: selectedLicense.activeRule.formulaConfig,
        latePenaltyConfig: selectedLicense.activeRule.latePenaltyConfig,
        usdToZigRate,
        statutoryInstrumentRef: selectedLicense.activeRule.statutoryInstrumentRef,
        expiresAt,
        asOfDate: now,
      });
    } catch {
      return null;
    }
  }, [selectedLicense, employees, turnover, daysLate, usdToZigRate]);

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      className="m-auto w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-xl"
      aria-labelledby="sim-dialog-title"
    >
      <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
            <Calculator className="h-5 w-5" />
          </div>
          <div>
            <h2 id="sim-dialog-title" className="text-lg font-semibold text-slate-900">
              What-If Statutory Fee Simulator
            </h2>
            <p className="text-sm text-slate-600">
              Estimate Fees &amp; Late Penalties In USD And ZiG Before Renewing.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close fee simulator"
          className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="mt-4 space-y-4">
        <div>
          <label htmlFor="sim-license" className="block text-sm font-medium text-slate-800">
            Select License
          </label>
          <select
            id="sim-license"
            value={selectedLicense?.id ?? ""}
            onChange={(e) => setSelectedId(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {licenses.map((l) => (
              <option key={l.id} value={l.id}>
                [{l.licenseType.agency.code}] {l.licenseType.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="sim-emp" className="block text-sm font-medium text-slate-800">
              Employees
            </label>
            <input
              id="sim-emp"
              type="number"
              min={0}
              value={employees}
              onChange={(e) => setEmployees(e.target.value)}
              className="tabular-nums mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
            />
          </div>
          <div>
            <label htmlFor="sim-turn" className="block text-sm font-medium text-slate-800">
              Turnover (USD)
            </label>
            <input
              id="sim-turn"
              type="number"
              min={0}
              value={turnover}
              onChange={(e) => setTurnover(e.target.value)}
              className="tabular-nums mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
            />
          </div>
          <div>
            <label htmlFor="sim-late" className="block text-sm font-medium text-slate-800">
              Days Overdue
            </label>
            <input
              id="sim-late"
              type="number"
              min={0}
              value={daysLate}
              onChange={(e) => setDaysLate(e.target.value)}
              className="tabular-nums mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
            />
          </div>
        </div>

        {simulation ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2">
            <div className="flex justify-between text-xs font-medium text-slate-600">
              <span>Statutory Instrument</span>
              <span className="font-semibold text-slate-900">
                {simulation.statutoryInstrumentRef}
              </span>
            </div>
            <div className="flex justify-between text-sm text-slate-700">
              <span>Base Statutory Fee</span>
              <span className="tabular-nums font-medium">
                {simulation.ruleCurrency} {simulation.baseFeeInRuleCurrency.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between text-sm text-slate-700">
              <span>Late Penalty ({simulation.monthsOverdue} mo)</span>
              <span className="tabular-nums font-medium text-red-700">
                {simulation.ruleCurrency} {simulation.penaltyFeeInRuleCurrency.toFixed(2)}
              </span>
            </div>
            <div className="border-t border-emerald-200 pt-2 flex justify-between items-baseline">
              <span className="text-sm font-semibold text-slate-900">Estimated Total</span>
              <div className="text-right">
                <p className="tabular-nums text-lg font-bold text-slate-900">
                  USD {simulation.totalUsd.toFixed(2)}
                </p>
                <p className="tabular-nums text-sm font-semibold text-emerald-900">
                  ZiG {simulation.totalZig.toFixed(2)}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <p className="text-sm text-slate-500">No Active Fee Rule Available For This License.</p>
        )}
      </div>
    </dialog>
  );
}
