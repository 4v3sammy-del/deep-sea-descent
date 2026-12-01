import { forwardRef, useImperativeHandle, useRef } from 'react';
import { SPECIMENS, type SpecimenId } from '../ocean/specimens';

export interface ScanTargetScreenPos {
  id: SpecimenId;
  x: number;
  y: number;
  visible: boolean;
}

export interface ScanOverlayHandle {
  updateTargets: (targets: ScanTargetScreenPos[]) => void;
}

interface ScanOverlayProps {
  lockedSpecimenId: SpecimenId | null;
  loggedSpecimens: ReadonlySet<SpecimenId>;
  onScanSpecimen: (id: SpecimenId) => void;
}

const SHORT_LABELS: Record<SpecimenId, string> = {
  dolphin: 'DOLPHIN',
  turtle: 'SEA TURTLE',
  manta: 'MANTA RAY',
  whale: 'SPERM WHALE',
  jellyfish: 'ATOLLA JELLY',
  squid: 'GIANT SQUID',
  anglerfish: 'ANGLERFISH',
  titanic: 'RMS TITANIC',
  vent: 'HYDRO VENT',
  dumbo: 'DUMBO OCTO',
  snailfish: 'SNAILFISH',
  trieste: '1960 TRIESTE',
};

export const ScanOverlay = forwardRef<ScanOverlayHandle, ScanOverlayProps>(
  function ScanOverlay({ lockedSpecimenId, loggedSpecimens, onScanSpecimen }, ref) {
    const buttonRefs = useRef<Partial<Record<SpecimenId, HTMLButtonElement | null>>>({});

    useImperativeHandle(ref, () => ({
      updateTargets(targets: ScanTargetScreenPos[]) {
        for (const t of targets) {
          const el = buttonRefs.current[t.id];
          if (!el) continue;
          if (!t.visible) {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
          } else {
            el.style.opacity = '1';
            el.style.pointerEvents = 'auto';
            el.style.transform = `translate3d(${Math.round(t.x)}px, ${Math.round(t.y)}px, 0) translate(-50%, -50%)`;
          }
        }
      },
    }));

    return (
      <div
        aria-label="Ocean specimen scanners"
        className="fixed inset-0 z-15 pointer-events-none overflow-hidden"
      >
        {SPECIMENS.map((spec) => {
          const isLocked = lockedSpecimenId === spec.id;
          const isLogged = loggedSpecimens.has(spec.id);
          return (
            <button
              key={spec.id}
              ref={(el) => {
                buttonRefs.current[spec.id] = el;
              }}
              type="button"
              onClick={() => onScanSpecimen(spec.id)}
              aria-label={`Scan ${spec.name}`}
              aria-pressed={isLocked}
              data-testid={`scan-target-${spec.id}`}
              style={{ opacity: 0, pointerEvents: 'none', left: 0, top: 0 }}
              className={`group fixed flex flex-col items-center justify-center min-w-[44px] min-h-[44px] px-2 py-1.5 cursor-pointer transition-opacity duration-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 rounded-md ${
                isLocked ? 'text-amber-200' : 'text-cyan-200 hover:text-white'
              }`}
            >
              {/* Reticle bracket box */}
              <span
                className={`relative inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10px] tracking-[0.14em] uppercase whitespace-nowrap border transition-colors ${
                  isLocked
                    ? 'border-amber-300/80 bg-amber-500/22 text-amber-100 shadow-[0_0_14px_rgba(251,191,36,0.35)]'
                    : isLogged
                    ? 'border-emerald-300/60 bg-slate-950/78 text-emerald-100 group-hover:border-emerald-200 group-hover:bg-emerald-500/20'
                    : 'border-cyan-300/55 bg-slate-950/72 text-cyan-100 group-hover:border-cyan-200 group-hover:bg-cyan-500/20'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={
                    isLocked
                      ? 'text-amber-300 font-semibold'
                      : isLogged
                      ? 'text-emerald-300 font-semibold'
                      : 'text-cyan-300/90 font-semibold'
                  }
                >
                  {isLocked ? '◉' : isLogged ? '✓' : '⌖'}
                </span>
                <span>{isLocked ? 'LOCKED' : isLogged ? 'LOGGED' : 'SCAN'}</span>
                <span aria-hidden="true" className="opacity-50">
                  ·
                </span>
                <span>{SHORT_LABELS[spec.id]}</span>
              </span>
            </button>
          );
        })}
      </div>
    );
  }
);
