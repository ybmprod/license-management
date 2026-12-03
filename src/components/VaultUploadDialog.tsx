"use client";

import { useEffect, useRef, useState } from "react";
import { Upload, X } from "lucide-react";

interface VaultUploadDialogProps {
  open: boolean;
  licenseId: string | null;
  licenseName: string;
  onClose: () => void;
  onUploaded: () => void;
}

export function VaultUploadDialog({
  open,
  licenseId,
  licenseName,
  onClose,
  onUploaded,
}: VaultUploadDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [expiresAt, setExpiresAt] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      setError(null);
      setFile(null);
      setExpiresAt("");
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!licenseId || !file || !expiresAt || submitting) return;

    setSubmitting(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("organizationLicenseId", licenseId);
      formData.append("expiresAt", expiresAt);
      formData.append("file", file);

      const res = await fetch("/api/vault/upload", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error?.message || "Upload failed");
        return;
      }

      onUploaded();
      onClose();
    } catch {
      setError("Network error while uploading document. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      className="m-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-xl"
      aria-labelledby="vault-dialog-title"
    >
      <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h2 id="vault-dialog-title" className="text-lg font-semibold text-slate-900">
            Upload Compliance Certificate
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">{licenseName}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close upload dialog"
          className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-700"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div>
          <label htmlFor="vault-expiry" className="block text-sm font-medium text-slate-800">
            Certificate Expiration Date
          </label>
          <input
            id="vault-expiry"
            type="date"
            required
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-700"
          />
          <p className="mt-1 text-xs text-slate-500">
            Sets your 30-day, 14-day, and 3-day WhatsApp reminder cycle.
          </p>
        </div>

        <div>
          <label htmlFor="vault-file" className="block text-sm font-medium text-slate-800">
            PDF or Camera Photo (Max 10 MB)
          </label>
          <input
            id="vault-file"
            type="file"
            required
            accept="application/pdf,image/jpeg,image/png,image/webp"
            capture="environment"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-emerald-700 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-white hover:file:bg-emerald-800"
          />
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
          >
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || !file || !expiresAt}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Upload className="h-4 w-4" />
            {submitting ? "Uploading..." : "Save to Vault"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
