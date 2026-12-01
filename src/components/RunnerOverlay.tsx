import { ArrowDown, ArrowUp, Pause, Play, Radar, RotateCcw, Shield, Zap } from 'lucide-react';
import type { RunnerHudSnapshot } from '../canvas/RunnerRenderer';

interface RunnerOverlayProps {
  hud: RunnerHudSnapshot;
  onStartRun: () => void;
  onTogglePause: () => void;
  onMoveLane: (delta: -1 | 1) => void;
  onTriggerSonarBoost: () => void;
  onSwitchToExpedition: () => void;
}

export function RunnerOverlay({
  hud,
  onStartRun,
  onTogglePause,
  onMoveLane,
  onTriggerSonarBoost,
  onSwitchToExpedition,
}: RunnerOverlayProps) {
  const {
    phase,
    score,
    bestScore,
    isNewRecord,
    depthMeters,
    zoneLabel,
    pearlsCollected,
    shields,
    turboRatio,
    sonarChargeRatio,
    sonarReady,
  } = hud;

  return (
    <div
      aria-label="Abyssal Runner HUD"
      data-testid="runner-overlay"
      className="fixed inset-0 z-20 pointer-events-none select-none"
    >
      {/* TITLE SCREEN */}
      {phase === 'title' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center px-4 pt-20 pb-10">
          <div className="pointer-events-auto w-full max-w-md rounded-2xl border border-cyan-300/35 bg-slate-950/88 p-6 sm:p-8 text-center shadow-2xl">
            <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-cyan-300">
              Mode 02 · Endless Submarine Arcade
            </p>
            <h1 className="mt-2 font-display text-4xl sm:text-5xl font-semibold tracking-tight text-white leading-none">
              ABYSSAL RUNNER
            </h1>
            <p className="mt-3 text-sm text-slate-300">
              Dodge mines, whales &amp; trench plumes from 0m into the hadal abyss.
            </p>

            {bestScore > 0 && (
              <div className="mt-4 inline-flex items-center gap-2 rounded-lg border border-amber-300/30 bg-amber-500/10 px-3 py-1 font-mono-tabular text-xs text-amber-200">
                <span className="uppercase tracking-[0.14em] text-amber-300/80">Best</span>
                <span className="font-semibold">{bestScore.toLocaleString('en-US')}</span>
              </div>
            )}

            <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                data-start="true"
                data-testid="runner-start-btn"
                onClick={onStartRun}
                className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-cyan-300/60 bg-cyan-400/25 px-7 py-3 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-cyan-50 hover:bg-cyan-400/35 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
              >
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                <span>Launch Dive</span>
              </button>
            </div>
          </div>

          <p className="mt-6 rounded-full border border-white/10 bg-slate-950/80 px-4 py-1.5 font-mono text-[11px] tracking-[0.1em] text-slate-300">
            W / S or ↑ / ↓ dodge · Space sonar boost · P pause
          </p>
        </div>
      )}

      {/* LIVE PLAYING HUD (Compact Corners Only) */}
      {(phase === 'playing' || phase === 'paused') && (
        <>
          {/* Top-Left Score & Hull Shield Bar */}
          <div className="absolute top-[94px] md:top-18 left-3 sm:left-6 flex flex-col gap-2">
            <div className="rounded-xl border border-white/12 bg-slate-950/85 px-3 py-2 sm:px-3.5 sm:py-2.5 shadow-lg">
              <div className="flex items-baseline gap-3 sm:gap-4">
                <div>
                  <span className="block font-mono text-[9px] uppercase tracking-[0.16em] text-cyan-300/80">
                    Score
                  </span>
                  <span
                    data-testid="runner-score"
                    className="font-mono-tabular text-xl sm:text-3xl font-semibold text-white leading-none"
                  >
                    {score.toLocaleString('en-US')}
                  </span>
                </div>
                <div className="border-l border-white/10 pl-2.5 sm:pl-3">
                  <span className="block font-mono text-[9px] uppercase tracking-[0.16em] text-slate-400">
                    Best
                  </span>
                  <span
                    data-testid="runner-best"
                    className="font-mono-tabular text-xs sm:text-sm font-semibold text-amber-200"
                  >
                    {bestScore.toLocaleString('en-US')}
                  </span>
                </div>
              </div>

              <div className="mt-1.5 pt-1.5 border-t border-white/10 flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-1" aria-label={`Shields: ${shields} of 2`}>
                  <Shield className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-cyan-300" aria-hidden="true" />
                  <div className="flex items-center gap-1">
                    {[0, 1].map((slot) => (
                      <span
                        key={slot}
                        className={`h-1.5 sm:h-2 w-4 sm:w-5 rounded-sm transition-colors ${
                          shields > slot ? 'bg-cyan-400' : 'bg-white/12'
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <span className="font-mono-tabular text-[10px] sm:text-[11px] text-cyan-200/85">
                  {pearlsCollected} Pearls
                </span>
              </div>
            </div>

            {turboRatio > 0 && (
              <div className="rounded-lg border border-amber-300/45 bg-slate-950/85 px-3 py-1.5">
                <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-amber-200">
                  <span className="inline-flex items-center gap-1">
                    <Zap className="h-3 w-3 text-amber-300" aria-hidden="true" />
                    <span>Turbo Hydro-Jet</span>
                  </span>
                  <span className="font-mono-tabular">{Math.round(turboRatio * 100)}%</span>
                </div>
                <div className="mt-1 h-1 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-amber-400"
                    style={{ width: `${Math.round(turboRatio * 100)}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Top-Right Depth, Sonar Boost Charge & Pause */}
          <div className="absolute top-[94px] md:top-18 right-3 sm:right-6 flex flex-col items-end gap-2">
            <div className="flex items-center gap-2">
              <div className="rounded-xl border border-white/12 bg-slate-950/85 px-3 py-1.5 sm:px-3.5 sm:py-2 text-right shadow-lg">
                <span className="block font-mono text-[9px] uppercase tracking-[0.14em] text-slate-400 truncate max-w-[115px] sm:max-w-[140px]">
                  {zoneLabel}
                </span>
                <span
                  data-testid="runner-depth"
                  className="font-mono-tabular text-base sm:text-xl font-semibold text-cyan-200"
                >
                  {depthMeters.toLocaleString('en-US')} m
                </span>
              </div>

              <button
                type="button"
                onClick={onTogglePause}
                aria-label={phase === 'paused' ? 'Resume game' : 'Pause game'}
                data-testid="runner-pause-btn"
                className="pointer-events-auto inline-flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl border border-white/15 bg-slate-950/85 text-slate-200 hover:border-cyan-300/50 hover:text-white transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                {phase === 'paused' ? (
                  <Play className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Pause className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={onTriggerSonarBoost}
              disabled={!sonarReady}
              className={`hidden md:block pointer-events-auto w-44 rounded-lg border px-3 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                sonarReady
                  ? 'border-cyan-300/60 bg-slate-950/88 text-cyan-100 hover:bg-cyan-500/20 cursor-pointer'
                  : 'border-white/10 bg-slate-950/75 text-slate-400 cursor-default'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.12em]">
                <span className="inline-flex items-center gap-1">
                  <Radar className="h-3 w-3 text-cyan-300" aria-hidden="true" />
                  <span>Sonar [Space]</span>
                </span>
                <span className="font-semibold text-cyan-200">
                  {sonarReady ? 'READY' : `${Math.round(sonarChargeRatio * 100)}%`}
                </span>
              </div>
              <div className="mt-1 h-1 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className={`h-full transition-all duration-100 ${
                    sonarReady ? 'bg-cyan-300' : 'bg-cyan-500/60'
                  }`}
                  style={{ width: `${Math.round(sonarChargeRatio * 100)}%` }}
                />
              </div>
            </button>
          </div>

          {/* Mobile Touch Action Buttons */}
          <div className="absolute bottom-4 inset-x-4 flex md:hidden items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onMoveLane(-1)}
                aria-label="Move submarine up"
                className="pointer-events-auto inline-flex h-12 w-14 items-center justify-center rounded-xl border border-white/15 bg-slate-950/85 text-white active:bg-cyan-500/30 cursor-pointer"
              >
                <ArrowUp className="h-5 w-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onMoveLane(1)}
                aria-label="Move submarine down"
                className="pointer-events-auto inline-flex h-12 w-14 items-center justify-center rounded-xl border border-white/15 bg-slate-950/85 text-white active:bg-cyan-500/30 cursor-pointer"
              >
                <ArrowDown className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={onTriggerSonarBoost}
              disabled={!sonarReady}
              className={`pointer-events-auto inline-flex h-12 items-center gap-1.5 rounded-xl border px-4 font-mono text-xs uppercase tracking-wider ${
                sonarReady
                  ? 'border-cyan-300/60 bg-slate-950/88 text-cyan-100 active:bg-cyan-500/30 cursor-pointer'
                  : 'border-white/10 bg-slate-950/75 text-slate-500'
              }`}
            >
              <Radar className="h-4 w-4" aria-hidden="true" />
              <span>Sonar</span>
            </button>
          </div>
        </>
      )}

      {/* PAUSED OVERLAY */}
      {phase === 'paused' && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-950/55 px-4">
          <div className="pointer-events-auto w-full max-w-xs rounded-2xl border border-white/15 bg-slate-950/92 p-6 text-center shadow-2xl">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-cyan-300">
              Dive Suspended
            </p>
            <h2 className="mt-1 font-display text-3xl font-semibold text-white">PAUSED</h2>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onTogglePause}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-cyan-300/55 bg-cyan-400/20 px-4 py-2.5 font-mono text-xs uppercase tracking-[0.14em] text-cyan-50 hover:bg-cyan-400/30 cursor-pointer whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Resume</span>
              </button>
              <button
                type="button"
                onClick={onStartRun}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2.5 font-mono text-xs uppercase tracking-[0.14em] text-slate-200 hover:bg-white/10 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Restart Run</span>
              </button>
              <button
                type="button"
                onClick={onSwitchToExpedition}
                className="inline-flex w-full items-center justify-center rounded-full border border-transparent px-4 py-2 font-mono text-[11px] uppercase tracking-[0.12em] text-slate-400 hover:text-white cursor-pointer whitespace-nowrap"
              >
                Expedition Mode
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER MODAL */}
      {phase === 'gameover' && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-950/60 px-4 pt-16">
          <div
            data-testid="runner-gameover-modal"
            className="pointer-events-auto w-full max-w-md rounded-2xl border border-rose-400/35 bg-slate-950/92 p-6 sm:p-7 text-center shadow-2xl"
          >
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-rose-300">
              Hull Breach · Telemetry Lost
            </p>
            <h2 className="mt-1 font-display text-4xl font-semibold text-white">GAME OVER</h2>

            {isNewRecord && (
              <p className="mt-2 inline-block rounded-md border border-amber-300/45 bg-amber-500/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-amber-200">
                New High Score
              </p>
            )}

            <dl className="mt-5 grid grid-cols-2 gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-left">
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400">
                  Final Score
                </dt>
                <dd className="mt-0.5 font-mono-tabular text-2xl font-semibold text-white">
                  {score.toLocaleString('en-US')}
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400">
                  Best Score
                </dt>
                <dd className="mt-0.5 font-mono-tabular text-2xl font-semibold text-amber-200">
                  {bestScore.toLocaleString('en-US')}
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400">
                  Max Depth
                </dt>
                <dd className="mt-0.5 font-mono-tabular text-sm font-semibold text-cyan-200">
                  {depthMeters.toLocaleString('en-US')} m
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400">
                  Pearls Logged
                </dt>
                <dd className="mt-0.5 font-mono-tabular text-sm font-semibold text-slate-200">
                  {pearlsCollected}
                </dd>
              </div>
            </dl>

            <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                data-start="true"
                data-testid="runner-play-again-btn"
                onClick={onStartRun}
                className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-cyan-300/60 bg-cyan-400/25 px-6 py-2.5 font-mono text-xs font-semibold uppercase tracking-[0.15em] text-cyan-50 hover:bg-cyan-400/35 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Play Again</span>
              </button>

              <button
                type="button"
                onClick={onSwitchToExpedition}
                className="inline-flex w-full sm:w-auto items-center justify-center rounded-full border border-white/15 bg-white/5 px-5 py-2.5 font-mono text-xs uppercase tracking-[0.14em] text-slate-200 hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
              >
                Expedition Story
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
