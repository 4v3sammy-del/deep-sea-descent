import { forwardRef, useImperativeHandle, useRef } from 'react';
import {
  CHAPTERS,
  depthToProgress,
  MAX_DEPTH_METERS,
  RULER_MILESTONES,
} from '../ocean/telemetry';

export interface BathymetricRulerHandle {
  updateDepth: (depthMeters: number) => void;
}

interface BathymetricRulerProps {
  activeChapterId: string;
  onJumpToFraction: (scrollFraction: number) => void;
}

export const BathymetricRuler = forwardRef<BathymetricRulerHandle, BathymetricRulerProps>(
  function BathymetricRuler({ activeChapterId, onJumpToFraction }, ref) {
    const needleRef = useRef<HTMLDivElement | null>(null);

    useImperativeHandle(ref, () => ({
      updateDepth(depthMeters: number) {
        if (!needleRef.current) return;
        const pct = Math.min(100, Math.max(0, (depthMeters / MAX_DEPTH_METERS) * 100));
        needleRef.current.style.top = `${pct.toFixed(2)}%`;
      },
    }));

    const handleMilestoneClick = (depthMeters: number) => {
      const targetChapter = CHAPTERS.find((c) => Math.abs(c.targetDepth - depthMeters) < 400);
      if (targetChapter) {
        onJumpToFraction(targetChapter.scrollFraction);
      } else {
        onJumpToFraction(depthToProgress(depthMeters));
      }
    };

    return (
      <aside
        aria-label="Bathymetric depth ruler"
        data-testid="bathymetric-ruler"
        className="fixed left-4 lg:left-7 top-24 bottom-12 z-20 hidden md:flex flex-col items-start pointer-events-none select-none"
      >
        <div className="relative h-full w-24">
          {/* Vertical calibrated spine */}
          <div className="absolute left-2 top-0 bottom-0 w-px bg-gradient-to-b from-cyan-300/60 via-sky-400/35 to-cyan-500/50" />

          {/* Minor tick marks */}
          {Array.from({ length: 23 }).map((_, idx) => {
            const pct = (idx / 22) * 100;
            return (
              <span
                key={idx}
                aria-hidden="true"
                style={{ top: `${pct}%` }}
                className="absolute left-2 w-1.5 h-px bg-white/20"
              />
            );
          })}

          {/* Milestone ticks & clickable jump labels */}
          {RULER_MILESTONES.map((m) => {
            const pct = (m.depth / MAX_DEPTH_METERS) * 100;
            const isTitanic = m.highlighted;
            const isNearActive =
              (activeChapterId === 'sunlight' && m.depth === 0) ||
              (activeChapterId === 'twilight' && m.depth === 200) ||
              (activeChapterId === 'midnight' && m.depth === 1000) ||
              (activeChapterId === 'abyss' && m.depth === 6000) ||
              (activeChapterId === 'trench' && m.depth === 11000);

            return (
              <button
                key={m.depth}
                type="button"
                onClick={() => handleMilestoneClick(m.depth)}
                style={{ top: `${pct}%` }}
                className={`pointer-events-auto absolute left-0 -translate-y-1/2 flex items-center gap-2 text-left group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-sm pr-2 ${
                  isTitanic ? 'text-amber-200' : isNearActive ? 'text-cyan-200' : 'text-slate-400/85 hover:text-slate-100'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`block h-px transition-all ${
                    isTitanic
                      ? 'w-4 bg-amber-300/80'
                      : isNearActive
                      ? 'w-3.5 bg-cyan-300'
                      : 'w-2.5 bg-white/40 group-hover:w-3.5 group-hover:bg-cyan-300'
                  }`}
                />
                <span className="font-mono-tabular text-[10px] leading-tight whitespace-nowrap">
                  <span className="block font-semibold">{m.label}</span>
                  {m.sublabel && (
                    <span className="block text-[9px] text-amber-300/80">{m.sublabel}</span>
                  )}
                </span>
              </button>
            );
          })}

          {/* Animated cyan depth marker needle */}
          <div
            ref={needleRef}
            style={{ top: '0%' }}
            aria-hidden="true"
            className="absolute left-0 -translate-y-1/2 flex items-center"
          >
            <span className="h-2.5 w-2.5 rounded-full bg-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.9)] ring-2 ring-cyan-200/40" />
            <span className="h-0.5 w-3 bg-cyan-300" />
          </div>
        </div>
      </aside>
    );
  }
);
