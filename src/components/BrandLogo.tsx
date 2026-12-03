export function BrandLogo() {
  return (
    <div className="flex items-center gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/sme-comply-logo.png"
        alt="SME Comply Logo"
        width={40}
        height={40}
        fetchPriority="high"
        className="h-10 w-10 shrink-0 object-contain"
      />
      <div className="flex flex-col leading-tight">
        <span className="text-lg font-extrabold tracking-tight text-slate-900">
          SME <span className="text-emerald-700">Comply</span>
        </span>
        <span className="hidden text-[11px] font-medium tracking-wide text-slate-500 sm:inline">
          Business Compliance Simplified
        </span>
      </div>
    </div>
  );
}
