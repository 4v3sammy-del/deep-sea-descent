import { Crosshair, X } from 'lucide-react';
import type { SpecimenInfo } from '../ocean/specimens';

interface SpecimenCardProps {
  specimen: SpecimenInfo | null;
  onClose: () => void;
}

export function SpecimenCard({ specimen, onClose }: SpecimenCardProps) {
  if (!specimen) return null;

  return (
    <aside
      aria-label={`Scanned specimen: ${specimen.name}`}
      data-testid="specimen-card"
      className="fixed bottom-14 left-3 right-3 z-25 md:bottom-7 md:left-48 md:right-auto md:w-88 rounded-xl border border-cyan-300/40 bg-slate-950/88 p-4 shadow-2xl"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] tracking-[0.14em] uppercase text-cyan-300">
            <Crosshair className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>Target Locked</span>
            <span aria-hidden="true">·</span>
            <span>{specimen.code}</span>
          </div>
          <h3 className="mt-1 font-display text-2xl font-semibold text-white leading-tight">
            {specimen.name}
          </h3>
          <p className="text-xs italic text-slate-300/80">{specimen.scientificName}</p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label={`Unlock ${specimen.name}`}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <p className="mt-2.5 text-xs sm:text-sm leading-relaxed text-slate-200/90">
        {specimen.fact}
      </p>

      <div className="mt-3 pt-2.5 border-t border-white/10 flex flex-wrap items-center gap-2 font-mono-tabular text-[11px] text-slate-300">
        <span className="text-cyan-200">{specimen.depthRange}</span>
        <span aria-hidden="true" className="text-slate-500">
          ·
        </span>
        <span>{specimen.pressureTolerance}</span>
      </div>
    </aside>
  );
}
