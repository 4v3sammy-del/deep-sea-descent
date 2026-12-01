import { useState } from 'react';
import {
  EVEREST_HEIGHT_METERS,
  MAX_DEPTH_METERS,
  WATER_ABOVE_EVEREST_METERS,
} from '../ocean/telemetry';

type FocusView = 'overhead' | 'everest' | 'trench';

export function EverestScaleDiagram() {
  const [focus, setFocus] = useState<FocusView>('everest');

  return (
    <div className="mt-4 rounded-xl border border-white/12 bg-white/[0.03] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-cyan-300">
          Interactive Scale Comparison
        </p>
        <div
          role="group"
          aria-label="Scale focus selector"
          className="inline-flex items-center gap-1 rounded-lg bg-slate-900/90 p-1 border border-white/10"
        >
          {(
            [
              { id: 'overhead', label: '2,151m Overhead' },
              { id: 'everest', label: '8,849m Everest' },
              { id: 'trench', label: '11,000m Floor' },
            ] as const
          ).map((item) => {
            const active = focus === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setFocus(item.id)}
                className={`px-2.5 py-1 rounded-md font-mono-tabular text-[10px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-cyan-500/25 text-cyan-100 border border-cyan-300/40'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
        {/* SVG Inverted Trench & Mountain Diagram */}
        <div className="sm:col-span-7">
          <svg
            viewBox="0 0 320 175"
            role="img"
            aria-label="Scale diagram comparing 8,849m Mount Everest submerged inside 11,000m Challenger Deep with 2,151m of water overhead"
            className="w-full h-auto rounded-lg bg-slate-950/80 border border-white/10"
          >
            {/* Sea surface line */}
            <line
              x1="12"
              y1="20"
              x2="308"
              y2="20"
              stroke="rgba(103, 232, 249, 0.55)"
              strokeWidth="1.2"
              strokeDasharray="4 3"
            />
            <text x="16" y="14" fill="#67e8f9" fontSize="8" fontFamily="monospace">
              0m SEA LEVEL
            </text>

            {/* Trench canyon walls */}
            <polygon
              points="12,20 96,20 124,158 196,158 224,20 308,20 308,168 12,168"
              fill="rgba(15, 23, 42, 0.9)"
              stroke="rgba(56, 189, 248, 0.35)"
              strokeWidth="1"
            />

            {/* 2,151m overhead water gap band */}
            <rect
              x="96"
              y="20"
              width="128"
              height="30"
              fill={
                focus === 'overhead'
                  ? 'rgba(34, 211, 238, 0.24)'
                  : 'rgba(14, 116, 144, 0.14)'
              }
            />

            {/* Overhead dimension callout */}
            <line
              x1="160"
              y1="20"
              x2="160"
              y2="50"
              stroke={focus === 'overhead' ? '#67e8f9' : 'rgba(148, 163, 184, 0.65)'}
              strokeWidth="1.4"
            />
            <text
              x="166"
              y="38"
              fill={focus === 'overhead' ? '#cffafe' : '#cbd5e1'}
              fontSize="8.5"
              fontFamily="monospace"
            >
              2,151m water above peak
            </text>

            {/* Submerged Mount Everest silhouette */}
            <polygon
              points="160,50 126,158 194,158"
              fill={
                focus === 'everest'
                  ? 'rgba(56, 189, 248, 0.38)'
                  : 'rgba(51, 65, 85, 0.55)'
              }
              stroke={focus === 'everest' ? '#38bdf8' : '#94a3b8'}
              strokeWidth="1.5"
            />
            {/* Summit ice cap */}
            <polygon points="160,50 151,78 169,78" fill="rgba(224, 242, 254, 0.85)" />
            <text
              x="160"
              y="132"
              textAnchor="middle"
              fill="#e2e8f0"
              fontSize="8.5"
              fontFamily="monospace"
            >
              EVEREST 8,849m
            </text>

            {/* Trench floor line */}
            <line
              x1="120"
              y1="158"
              x2="200"
              y2="158"
              stroke={focus === 'trench' ? '#22d3ee' : 'rgba(148, 163, 184, 0.5)'}
              strokeWidth="2"
            />
            <text
              x="160"
              y="169"
              textAnchor="middle"
              fill={focus === 'trench' ? '#67e8f9' : '#94a3b8'}
              fontSize="8"
              fontFamily="monospace"
            >
              11,000m CHALLENGER DEEP FLOOR
            </text>
          </svg>
        </div>

        {/* Quantitative explanation */}
        <div className="sm:col-span-5 space-y-2">
          {focus === 'overhead' && (
            <>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-cyan-300">
                Overhead Abyssal Gap
              </p>
              <p className="font-mono-tabular text-2xl font-semibold text-white">
                {WATER_ABOVE_EVEREST_METERS.toLocaleString('en-US')}{' '}
                <span className="text-xs font-normal text-slate-400">m</span>
              </p>
              <p className="text-xs leading-relaxed text-slate-300">
                More than 2.1 kilometers of freezing, sunlit-free ocean still separate Everest&rsquo;s summit from the Pacific waves above.
              </p>
            </>
          )}
          {focus === 'everest' && (
            <>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-cyan-300">
                Mount Everest Submerged
              </p>
              <p className="font-mono-tabular text-2xl font-semibold text-white">
                {EVEREST_HEIGHT_METERS.toLocaleString('en-US')}{' '}
                <span className="text-xs font-normal text-slate-400">m</span>
              </p>
              <p className="text-xs leading-relaxed text-slate-300">
                Earth&rsquo;s highest mountain fits completely inside the Mariana Trench with room to spare for six Eiffel Towers stacked above its peak.
              </p>
            </>
          )}
          {focus === 'trench' && (
            <>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-cyan-300">
                Challenger Deep Bedrock
              </p>
              <p className="font-mono-tabular text-2xl font-semibold text-white">
                {MAX_DEPTH_METERS.toLocaleString('en-US')}{' '}
                <span className="text-xs font-normal text-slate-400">m</span>
              </p>
              <p className="text-xs leading-relaxed text-slate-300">
                At 1,100 atmospheres, water compresses nearly 5% denser—yet specialized hadal amphipods and snailfish survive along this subduction floor.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
