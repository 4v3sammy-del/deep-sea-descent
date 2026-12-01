import { Compass, Gamepad2, Mic, MicOff, Radar, Volume2, VolumeX } from 'lucide-react';
import type { VoiceoverStatus } from '../audio/voiceoverEngine';
import { CHAPTERS } from '../ocean/telemetry';

export type AppMode = 'expedition' | 'runner';

interface TopNavProps {
  appMode: AppMode;
  activeChapterId: string;
  sonarEnabled: boolean;
  voiceoverEnabled: boolean;
  voiceoverStatus: VoiceoverStatus;
  onSwitchMode: (mode: AppMode) => void;
  onJumpToChapter: (scrollFraction: number) => void;
  onToggleSonar: () => void;
  onToggleVoiceover: () => void;
  onPingSonar: () => void;
}

export function TopNav({
  appMode,
  activeChapterId,
  sonarEnabled,
  voiceoverEnabled,
  voiceoverStatus,
  onSwitchMode,
  onJumpToChapter,
  onToggleSonar,
  onToggleVoiceover,
  onPingSonar,
}: TopNavProps) {
  const isExpedition = appMode === 'expedition';

  return (
    <header className="fixed top-0 inset-x-0 z-30 border-b border-white/10 bg-slate-950/90">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-2 px-3 sm:gap-3 sm:px-5">
        {/* Zone 1: Brand Title + Mode Switcher */}
        <div className="flex items-center gap-2.5 lg:gap-4 min-w-0 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (!isExpedition) {
                onSwitchMode('expedition');
              } else {
                onJumpToChapter(0);
              }
            }}
            className="font-display text-sm sm:text-base font-semibold tracking-[0.12em] uppercase text-slate-100 hover:text-cyan-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-sm"
          >
            DEEP SEA DESCENT
          </button>

          {/* Desktop & Tablet Mode Switcher */}
          <div
            role="tablist"
            aria-label="Application mode"
            className="hidden md:inline-flex items-center rounded-full border border-white/12 bg-white/[0.04] p-0.5 shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={isExpedition}
              data-testid="mode-expedition-btn"
              onClick={() => onSwitchMode('expedition')}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[10.5px] uppercase tracking-[0.08em] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                isExpedition
                  ? 'bg-cyan-400/20 text-cyan-100 border border-cyan-300/45 shadow-[0_0_12px_rgba(34,211,238,0.2)]'
                  : 'text-slate-300/80 hover:text-white border border-transparent'
              }`}
            >
              <Compass className="h-3 w-3 text-cyan-300" aria-hidden="true" />
              <span>1. Expedition</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={!isExpedition}
              data-testid="mode-runner-btn"
              onClick={() => onSwitchMode('runner')}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[10.5px] uppercase tracking-[0.08em] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                !isExpedition
                  ? 'bg-amber-400/20 text-amber-100 border border-amber-300/50 shadow-[0_0_12px_rgba(251,191,36,0.22)]'
                  : 'text-slate-300/80 hover:text-white border border-transparent'
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              <span>2. Abyssal Runner</span>
            </button>
          </div>
        </div>

        {/* Zone 2: Quick-Jump Chapter Links (Expedition Mode on XL screens) */}
        {isExpedition && (
          <nav
            aria-label="Ocean depth chapters"
            className="hidden xl:flex items-center gap-0.5"
          >
            {CHAPTERS.map((chapter) => {
              const isActive = chapter.id === activeChapterId;
              return (
                <button
                  key={chapter.id}
                  type="button"
                  onClick={() => onJumpToChapter(chapter.scrollFraction)}
                  aria-current={isActive ? 'location' : undefined}
                  className={`px-2 py-1 text-[11px] font-medium rounded-full transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                    isActive
                      ? 'bg-cyan-400/20 text-cyan-200 border border-cyan-300/40'
                      : 'text-slate-300/85 hover:text-white hover:bg-white/10 border border-transparent'
                  }`}
                >
                  {chapter.navLabel}
                </button>
              );
            })}
          </nav>
        )}

        {/* Zone 3: Ping Sonar, Voiceover & Audio Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          {isExpedition && (
            <>
              <button
                type="button"
                onClick={onPingSonar}
                data-testid="ping-sonar-btn"
                aria-label="Ping sonar wave"
                className="inline-flex items-center gap-1 rounded-full border border-cyan-300/40 bg-cyan-500/15 px-2.5 py-1.5 text-[10px] sm:text-[10.5px] font-mono tracking-wider uppercase text-cyan-100 hover:bg-cyan-500/28 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <Radar className="h-3 w-3 text-cyan-300" aria-hidden="true" />
                <span>PING</span>
              </button>

              <button
                type="button"
                onClick={onToggleVoiceover}
                aria-pressed={voiceoverEnabled}
                aria-label={voiceoverEnabled ? 'Turn voiceover narration off' : 'Turn voiceover narration on'}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-[10px] sm:text-[10.5px] font-mono tracking-wider uppercase transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                  voiceoverEnabled
                    ? 'border-cyan-400/55 bg-cyan-500/18 text-cyan-100'
                    : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {voiceoverEnabled ? (
                  <Mic className="h-3 w-3 text-cyan-300" aria-hidden="true" />
                ) : (
                  <MicOff className="h-3 w-3 text-slate-400" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">VOICE</span>
                <span className={voiceoverEnabled ? 'text-cyan-300 font-semibold' : 'text-slate-400 font-semibold'}>
                  {voiceoverEnabled ? (voiceoverStatus === 'loading' ? 'SYNC' : 'ON') : 'OFF'}
                </span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onToggleSonar}
            aria-pressed={sonarEnabled}
            aria-label={sonarEnabled ? 'Turn sonar audio off' : 'Turn sonar audio on'}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-[10px] sm:text-[10.5px] font-mono tracking-wider uppercase transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
              sonarEnabled
                ? 'border-cyan-400/55 bg-cyan-500/18 text-cyan-100'
                : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            {sonarEnabled ? (
              <Volume2 className="h-3 w-3 text-cyan-300" aria-hidden="true" />
            ) : (
              <VolumeX className="h-3 w-3 text-slate-400" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">AUDIO</span>
            <span className={sonarEnabled ? 'text-cyan-300 font-semibold' : 'text-slate-400 font-semibold'}>
              {sonarEnabled ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>
      </div>

      {/* Mobile Mode Switcher Strip */}
      <div className="flex md:hidden items-center justify-center gap-1.5 border-t border-white/10 px-3 py-1.5">
        <button
          type="button"
          onClick={() => onSwitchMode('expedition')}
          aria-pressed={isExpedition}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[10.5px] uppercase tracking-[0.08em] whitespace-nowrap transition-colors cursor-pointer ${
            isExpedition
              ? 'bg-cyan-400/20 text-cyan-100 border border-cyan-300/45'
              : 'text-slate-300/80 border border-white/10'
          }`}
        >
          <Compass className="h-3 w-3 text-cyan-300" aria-hidden="true" />
          <span>1. Expedition</span>
        </button>

        <button
          type="button"
          onClick={() => onSwitchMode('runner')}
          aria-pressed={!isExpedition}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[10.5px] uppercase tracking-[0.08em] whitespace-nowrap transition-colors cursor-pointer ${
            !isExpedition
              ? 'bg-amber-400/20 text-amber-100 border border-amber-300/45'
              : 'text-slate-300/80 border border-white/10'
          }`}
        >
          <Gamepad2 className="h-3 w-3 text-amber-300" aria-hidden="true" />
          <span>2. Abyssal Runner</span>
        </button>
      </div>

      {/* Compact Tablet/Mobile Chapter Bar (Expedition Mode Only) */}
      {isExpedition && (
        <nav
          aria-label="Mobile ocean depth chapters"
          className="flex xl:hidden items-center justify-between gap-1 overflow-x-auto border-t border-white/10 px-2.5 py-1.5 no-scrollbar"
        >
          {CHAPTERS.map((chapter) => {
            const isActive = chapter.id === activeChapterId;
            return (
              <button
                key={chapter.id}
                type="button"
                onClick={() => onJumpToChapter(chapter.scrollFraction)}
                aria-current={isActive ? 'location' : undefined}
                className={`px-2 py-0.5 text-[10.5px] font-medium rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-cyan-400/20 text-cyan-200 border border-cyan-300/40'
                    : 'text-slate-300/85 border border-transparent'
                }`}
              >
                {chapter.navLabel}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}
