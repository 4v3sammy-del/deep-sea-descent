import { ArrowDown, ArrowUp, Award, Compass, Gamepad2, Radar, Volume2 } from 'lucide-react';
import type { VoiceoverStatus } from '../audio/voiceoverEngine';
import type { NarrationSegmentId } from '../ocean/narration';
import { getMissionDebriefRank } from '../ocean/specimens';
import { EverestScaleDiagram } from './EverestScaleDiagram';

interface EditorialActsProps {
  activeNarrationId: NarrationSegmentId | null;
  narrationStatus: VoiceoverStatus;
  voiceoverEnabled: boolean;
  loggedCount: number;
  onJumpToFraction: (fraction: number) => void;
  onNarrateSegment: (id: NarrationSegmentId) => void;
  onTriggerSonarPing: () => void;
  onLaunchRunner: () => void;
}

function NarrationCue({
  segmentId,
  activeNarrationId,
  narrationStatus,
  voiceoverEnabled,
  onNarrateSegment,
}: {
  segmentId: NarrationSegmentId;
  activeNarrationId: NarrationSegmentId | null;
  narrationStatus: VoiceoverStatus;
  voiceoverEnabled: boolean;
  onNarrateSegment: (id: NarrationSegmentId) => void;
}) {
  const isCurrent = activeNarrationId === segmentId && voiceoverEnabled;
  const label = isCurrent
    ? narrationStatus === 'speaking'
      ? 'Reading aloud'
      : narrationStatus === 'loading'
      ? 'Preparing voice'
      : narrationStatus === 'awaiting-gesture'
      ? 'Tap or swipe to listen'
      : 'Listen'
    : 'Listen';

  return (
    <button
      type="button"
      onClick={() => onNarrateSegment(segmentId)}
      aria-label={`${label}: ${segmentId}`}
      className={`inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.12em] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-sm ${
        isCurrent && (narrationStatus === 'speaking' || narrationStatus === 'loading')
          ? 'text-cyan-200'
          : 'text-slate-300/75 hover:text-cyan-200'
      }`}
    >
      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}

export function EditorialActs({
  activeNarrationId,
  narrationStatus,
  voiceoverEnabled,
  loggedCount,
  onJumpToFraction,
  onNarrateSegment,
  onTriggerSonarPing,
  onLaunchRunner,
}: EditorialActsProps) {
  const debrief = getMissionDebriefRank(loggedCount);

  return (
    <main className="relative w-full pointer-events-none" style={{ height: '700vh' }}>
      {/* ACT I: 0m - 200m | Sunlight Zone (scrollY = 0) */}
      <section
        id="act-sunlight"
        aria-labelledby="act-sunlight-title"
        className="absolute top-0 inset-x-0 min-h-screen flex items-end md:items-center justify-center md:justify-end px-4 pt-28 pb-20 md:py-16 md:pr-60 lg:pr-68"
      >
        <div className="pointer-events-auto w-full max-w-md rounded-2xl border border-white/15 bg-slate-950/76 p-5 sm:p-6 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tracking-[0.14em] uppercase text-cyan-200/90">
              <span>Act I</span>
              <span aria-hidden="true">·</span>
              <span>0m – 200m</span>
              <span aria-hidden="true">·</span>
              <span>Sunlight Zone</span>
            </div>
            <NarrationCue
              segmentId="sunlight"
              activeNarrationId={activeNarrationId}
              narrationStatus={narrationStatus}
              voiceoverEnabled={voiceoverEnabled}
              onNarrateSegment={onNarrateSegment}
            />
          </div>

          <h1
            id="act-sunlight-title"
            className="mt-2.5 font-display text-3xl sm:text-4xl font-semibold tracking-tight text-white text-balance leading-[1.06]"
          >
            Where the Ocean Breathes
          </h1>

          <p className="mt-3 text-sm sm:text-[15px] leading-relaxed text-slate-100/90">
            Although this sunlit ceiling spans under 2% of ocean depth,{' '}
            <strong className="font-semibold text-white">90% of marine life</strong> thrives here—powered by solar energy and phytoplankton generating half of Earth&rsquo;s oxygen.
          </p>

          <div className="mt-4 pt-4 border-t border-white/15 flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={onTriggerSonarPing}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-mono uppercase tracking-[0.1em] text-cyan-100/90 hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
            >
              <Radar className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
              <span>Ping Sonar [Space]</span>
            </button>

            <button
              type="button"
              onClick={() => onJumpToFraction(0.18)}
              className="inline-flex items-center gap-2 rounded-full border border-cyan-300/45 bg-cyan-400/20 px-4 py-2 text-xs font-mono uppercase tracking-[0.14em] text-cyan-50 hover:bg-cyan-400/30 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
            >
              <span>Begin Descent</span>
              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>

      {/* ACT II: 200m - 1,000m | Twilight Zone (centered around 18% of 600vh = 108vh) */}
      <section
        id="act-twilight"
        aria-labelledby="act-twilight-title"
        style={{ top: '108vh' }}
        className="absolute inset-x-0 min-h-[90vh] flex items-end md:items-center justify-center md:justify-end px-4 pb-16 md:pb-0 md:pr-60 lg:pr-68"
      >
        <div className="pointer-events-auto w-full max-w-md rounded-2xl border border-white/12 bg-slate-950/70 p-5 sm:p-6 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tracking-[0.14em] uppercase text-sky-300/90">
              <span>Act II</span>
              <span aria-hidden="true">·</span>
              <span>200m – 1,000m</span>
              <span aria-hidden="true">·</span>
              <span>Twilight Zone</span>
            </div>
            <NarrationCue
              segmentId="twilight"
              activeNarrationId={activeNarrationId}
              narrationStatus={narrationStatus}
              voiceoverEnabled={voiceoverEnabled}
              onNarrateSegment={onNarrateSegment}
            />
          </div>

          <h2
            id="act-twilight-title"
            className="mt-2.5 font-display text-3xl sm:text-4xl font-semibold tracking-tight text-white text-balance leading-[1.08]"
          >
            The Great Nightly Migration
          </h2>

          <p className="mt-3 text-sm sm:text-[15px] leading-relaxed text-slate-200/90">
            Sunlight fades to <strong className="font-semibold text-white">1%</strong> and temperatures drop toward{' '}
            <strong className="font-semibold text-white">5°C</strong>. Each dusk, billions of organisms rise toward the surface in Earth&rsquo;s largest animal migration.
          </p>

          <div className="mt-4 pt-3.5 border-t border-white/10 flex flex-wrap items-center gap-2.5 text-[11px] font-mono text-slate-300/80">
            <span>Mesopelagic Corridor</span>
            <span aria-hidden="true">·</span>
            <span>1% Blue Spectrum</span>
          </div>
        </div>
      </section>

      {/* ACT III: 1,000m - 4,000m | Midnight Zone (centered around 36% of 600vh = 216vh) */}
      <section
        id="act-midnight"
        aria-labelledby="act-midnight-title"
        style={{ top: '216vh' }}
        className="absolute inset-x-0 min-h-[90vh] flex items-end md:items-center justify-center md:justify-end px-4 pb-16 md:pb-0 md:pr-60 lg:pr-68"
      >
        <div className="pointer-events-auto w-full max-w-md rounded-2xl border border-white/12 bg-slate-950/74 p-5 sm:p-6 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tracking-[0.14em] uppercase text-cyan-300/90">
              <span>Act III</span>
              <span aria-hidden="true">·</span>
              <span>1,000m – 4,000m</span>
              <span aria-hidden="true">·</span>
              <span>Midnight Zone</span>
            </div>
            <NarrationCue
              segmentId="midnight"
              activeNarrationId={activeNarrationId}
              narrationStatus={narrationStatus}
              voiceoverEnabled={voiceoverEnabled}
              onNarrateSegment={onNarrateSegment}
            />
          </div>

          <h2
            id="act-midnight-title"
            className="mt-2.5 font-display text-3xl sm:text-4xl font-semibold tracking-tight text-white text-balance leading-[1.08]"
          >
            In Total Darkness, Creatures Make Their Own Stars
          </h2>

          <p className="mt-3 text-sm sm:text-[15px] leading-relaxed text-slate-200/90">
            Under <strong className="font-semibold text-white">400 ATM</strong> of pressure, over{' '}
            <strong className="font-semibold text-white">75% of animals</strong> generate living bioluminescent glow to hunt, signal mates, or evade predators.
          </p>

          <div className="mt-4 pt-3.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-cyan-200/85">
            <span className="inline-flex items-center gap-1.5">
              <Compass className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
              <span>Aim headlights with cursor</span>
            </span>
            <span className="text-slate-400">Zero Solar Light</span>
          </div>
        </div>
      </section>

      {/* 3,800m RMS Titanic Resting Depth Milestone (0.54 * 600vh = 324vh) */}
      <section
        id="milestone-titanic"
        aria-label="3,800 meters RMS Titanic resting depth milestone"
        style={{ top: '324vh' }}
        className="absolute inset-x-0 min-h-[80vh] flex items-end md:items-center justify-center md:justify-end px-4 pb-16 md:pb-0 md:pr-60 lg:pr-68"
      >
        <div className="pointer-events-auto w-full max-w-md rounded-xl border border-amber-300/30 bg-slate-950/76 px-5 py-4 sm:p-6 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono-tabular text-xs sm:text-sm font-semibold tracking-wider text-amber-200">
              3,800m — RMS Titanic Resting Depth
            </span>
            <NarrationCue
              segmentId="titanic"
              activeNarrationId={activeNarrationId}
              narrationStatus={narrationStatus}
              voiceoverEnabled={voiceoverEnabled}
              onNarrateSegment={onNarrateSegment}
            />
          </div>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
            Resting beneath 380 atmospheres of perpetual darkness on the North Atlantic continental rise—scan the bow hull to inspect wreck telemetry.
          </p>
          <div className="mt-3.5 pt-3 border-t border-white/10 flex flex-wrap items-center gap-3 font-mono text-[11px] uppercase tracking-[0.14em] text-slate-400">
            <span>North Atlantic Abyss</span>
            <span aria-hidden="true">·</span>
            <span>380 ATM</span>
          </div>
        </div>
      </section>

      {/* ACT IV: 4,000m - 6,000m | Abyssal Plain (0.68 * 600vh = 408vh) */}
      <section
        id="act-abyss"
        aria-labelledby="act-abyss-title"
        style={{ top: '408vh' }}
        className="absolute inset-x-0 min-h-[90vh] flex items-end md:items-center justify-center md:justify-end px-4 pb-16 md:pb-0 md:pr-60 lg:pr-68"
      >
        <div className="pointer-events-auto w-full max-w-md rounded-2xl border border-white/12 bg-slate-950/74 p-5 sm:p-6 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tracking-[0.14em] uppercase text-amber-300/90">
              <span>Act IV</span>
              <span aria-hidden="true">·</span>
              <span>4,000m – 6,000m</span>
              <span aria-hidden="true">·</span>
              <span>Abyssal Plain</span>
            </div>
            <NarrationCue
              segmentId="abyss"
              activeNarrationId={activeNarrationId}
              narrationStatus={narrationStatus}
              voiceoverEnabled={voiceoverEnabled}
              onNarrateSegment={onNarrateSegment}
            />
          </div>

          <h2
            id="act-abyss-title"
            className="mt-2.5 font-display text-3xl sm:text-4xl font-semibold tracking-tight text-white text-balance leading-[1.08]"
          >
            Life Without the Sun
          </h2>

          <p className="mt-3 text-sm sm:text-[15px] leading-relaxed text-slate-200/90">
            Near-freezing plains fed by drifting &ldquo;marine snow&rdquo; and superheated{' '}
            <strong className="font-semibold text-white">hydrothermal vents</strong>—anchoring thriving chemosynthetic ecosystems and hovering Dumbo octopuses without a single ray of sun.
          </p>

          <div className="mt-4 pt-3.5 border-t border-white/10 flex flex-wrap items-center gap-3 text-[11px] font-mono text-amber-200/85">
            <span>Chemosynthetic Chimneys</span>
            <span aria-hidden="true">·</span>
            <span className="text-slate-400">Marine Snow</span>
          </div>
        </div>
      </section>

      {/* ACT V: 11,000m | Challenger Deep Finale (anchored cleanly at bottom of 700vh) */}
      <section
        id="act-trench"
        aria-labelledby="act-trench-title"
        className="absolute bottom-0 inset-x-0 min-h-screen flex items-end md:items-center justify-center md:justify-end px-4 pt-24 pb-16 md:py-14 md:pr-60 lg:pr-68"
      >
        <div className="pointer-events-auto w-full max-w-xl rounded-2xl border border-white/15 bg-slate-950/82 p-5 sm:p-7 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tracking-[0.14em] uppercase text-cyan-300">
              <span>Act V</span>
              <span aria-hidden="true">·</span>
              <span>11,000m</span>
              <span aria-hidden="true">·</span>
              <span>Challenger Deep Finale</span>
            </div>
            <NarrationCue
              segmentId="trench"
              activeNarrationId={activeNarrationId}
              narrationStatus={narrationStatus}
              voiceoverEnabled={voiceoverEnabled}
              onNarrateSegment={onNarrateSegment}
            />
          </div>

          <h2
            id="act-trench-title"
            className="mt-2 font-display text-3xl sm:text-4xl font-semibold tracking-tight text-white text-balance leading-[1.06]"
          >
            The Bottom of the World
          </h2>

          <p className="mt-2 text-sm leading-relaxed text-slate-200/90">
            Submerge Mount Everest (8,849m) on the Challenger Deep floor and 2,151 meters of pitch-black ocean still roll above its peak.
          </p>

          {/* Interactive Everest vs Mariana Trench Scale Comparison */}
          <EverestScaleDiagram />

          {/* Mission Debrief Rank (0-12 Specimens Logged) */}
          <div
            data-testid="mission-debrief-card"
            className="mt-4 rounded-xl border border-cyan-300/30 bg-cyan-950/30 px-4 py-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-cyan-300">
                <Award className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Mission Debrief</span>
              </span>
              <span className="font-mono-tabular text-[10.5px] font-semibold text-amber-200">
                {debrief.badgeCode}
              </span>
            </div>
            <p className="mt-1 font-display text-xl font-semibold text-white">
              {debrief.rank}
            </p>
            <p className="mt-0.5 text-xs text-slate-300">{debrief.summary}</p>
          </div>

          {/* Finale Controls & Footer Credit */}
          <footer className="mt-4 pt-4 border-t border-white/12 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs font-mono tracking-wide text-slate-400">
              Crafted by Kinetix Web Studio
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onJumpToFraction(0)}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-mono uppercase tracking-[0.12em] text-slate-200 hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
              >
                <span>Dive Again</span>
                <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              <button
                type="button"
                data-testid="launch-runner-cta"
                onClick={onLaunchRunner}
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/55 bg-amber-400/20 px-4 py-2 text-xs font-mono font-semibold uppercase tracking-[0.12em] text-amber-100 hover:bg-amber-400/30 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                <Gamepad2 className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                <span>Launch Endless Abyssal Runner →</span>
              </button>
            </div>
          </footer>
        </div>
      </section>
    </main>
  );
}
