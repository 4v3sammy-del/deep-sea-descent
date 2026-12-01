/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Analytics } from '@vercel/analytics/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { SonarAudioEngine } from './audio/sonarAudio';
import {
  VoiceoverEngine,
  type VoiceoverStatus,
} from './audio/voiceoverEngine';
import { OceanRenderer } from './canvas/OceanRenderer';
import {
  RunnerRenderer,
  type RunnerHudSnapshot,
} from './canvas/RunnerRenderer';
import {
  BathymetricRuler,
  type BathymetricRulerHandle,
} from './components/BathymetricRuler';
import { EditorialActs } from './components/EditorialActs';
import { RunnerOverlay } from './components/RunnerOverlay';
import {
  ScanOverlay,
  type ScanOverlayHandle,
} from './components/ScanOverlay';
import { SpecimenCard } from './components/SpecimenCard';
import {
  TelemetryHud,
  type TelemetryHudHandle,
} from './components/TelemetryHud';
import { TopNav, type AppMode } from './components/TopNav';
import {
  NARRATION_SEGMENTS,
  selectNarrationSegmentForDepth,
  type NarrationSegmentId,
} from './ocean/narration';
import {
  getSpecimenById,
  type SpecimenId,
} from './ocean/specimens';
import { computeTelemetry, progressToDepth } from './ocean/telemetry';

const INITIAL_RUNNER_HUD: RunnerHudSnapshot = {
  phase: 'title',
  score: 0,
  bestScore: 0,
  isNewRecord: false,
  depthMeters: 0,
  zoneLabel: 'Sunlit Shallows',
  pearlsCollected: 0,
  shields: 0,
  turboRatio: 0,
  sonarChargeRatio: 1,
  sonarReady: true,
};

function getInitialUrlParams(): { mode: AppMode; autostart: boolean } {
  if (typeof window === 'undefined') {
    return { mode: 'expedition', autostart: false };
  }
  const params = new URLSearchParams(window.location.search);
  const autostart = params.get('autostart') === '1';
  const modeParam = params.get('mode');
  const mode: AppMode = modeParam === 'runner' || autostart ? 'runner' : 'expedition';
  return { mode, autostart };
}

export default function App() {
  const initialParams = useRef(getInitialUrlParams());

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<OceanRenderer | null>(null);
  const runnerRef = useRef<RunnerRenderer | null>(null);
  const sonarRef = useRef<SonarAudioEngine | null>(null);
  const voiceoverRef = useRef<VoiceoverEngine | null>(null);
  const rulerRef = useRef<BathymetricRulerHandle | null>(null);
  const telemetryHudRef = useRef<TelemetryHudHandle | null>(null);
  const scanOverlayRef = useRef<ScanOverlayHandle | null>(null);
  const swipeDebounceRef = useRef<number | null>(null);
  const savedExpeditionScrollRef = useRef(0);

  const [appMode, setAppMode] = useState<AppMode>(initialParams.current.mode);
  const [activeChapterId, setActiveChapterId] = useState('sunlight');
  const [zoneName, setZoneName] = useState('Sunlight Zone');
  const [sonarEnabled, setSonarEnabled] = useState(false);
  const [runnerSfxEnabled, setRunnerSfxEnabled] = useState(true);

  const [voiceoverEnabled, setVoiceoverEnabled] = useState(true);
  const [voiceoverStatus, setVoiceoverStatus] = useState<VoiceoverStatus>('idle');
  const [activeNarrationId, setActiveNarrationId] = useState<NarrationSegmentId | null>('sunlight');
  const [lockedSpecimenId, setLockedSpecimenId] = useState<SpecimenId | null>(null);
  const [loggedSpecimens, setLoggedSpecimens] = useState<Set<SpecimenId>>(() => new Set());
  const [runnerHud, setRunnerHud] = useState<RunnerHudSnapshot>(INITIAL_RUNNER_HUD);

  const lastZoneRef = useRef({ activeChapterId: 'sunlight', zoneName: 'Sunlight Zone' });
  const focusedSegmentRef = useRef<NarrationSegmentId>('sunlight');
  const lockedSpecimenRef = useRef<SpecimenId | null>(null);

  // Shared audio & voiceover engine lifecycle
  useEffect(() => {
    const sonar = new SonarAudioEngine();
    sonarRef.current = sonar;

    const voiceover = new VoiceoverEngine({
      onStateChange: (state) => {
        setVoiceoverEnabled(state.enabled);
        setVoiceoverStatus(state.status);
        setActiveNarrationId(state.activeSegmentId);
      },
      onSpeakingChange: (isSpeaking) => {
        sonarRef.current?.setDucking(isSpeaking);
      },
    });
    voiceoverRef.current = voiceover;

    const handleGestureUnlock = () => {
      voiceover.unlockWithUserGesture();
    };

    window.addEventListener('pointerdown', handleGestureUnlock, { passive: true });
    window.addEventListener('touchstart', handleGestureUnlock, { passive: true });
    window.addEventListener('keydown', handleGestureUnlock, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', handleGestureUnlock);
      window.removeEventListener('touchstart', handleGestureUnlock);
      window.removeEventListener('keydown', handleGestureUnlock);
      sonar.dispose();
      voiceover.dispose();
    };
  }, []);

  const detectCenteredSegment = useCallback((): NarrationSegmentId => {
    const viewportMid = window.innerHeight * 0.5;
    let bestId: NarrationSegmentId = focusedSegmentRef.current;
    let bestDist = Infinity;

    for (const seg of NARRATION_SEGMENTS) {
      const el = document.getElementById(seg.sectionElementId);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      const center = rect.top + rect.height * 0.5;
      const dist = Math.abs(center - viewportMid);
      if (dist < bestDist) {
        bestDist = dist;
        bestId = seg.id;
      }
    }
    return bestId;
  }, []);

  const applyDepthToHud = useCallback((lerpedDepth: number) => {
    const t = computeTelemetry(lerpedDepth);
    rulerRef.current?.updateDepth(lerpedDepth);
    telemetryHudRef.current?.updateTelemetry(t);
    sonarRef.current?.setDepth(lerpedDepth);

    const activeLock = lockedSpecimenRef.current;
    if (activeLock) {
      const info = getSpecimenById(activeLock);
      if (lerpedDepth < info.minDepth - 220 || lerpedDepth > info.maxDepth + 220) {
        lockedSpecimenRef.current = null;
        rendererRef.current?.setLockedSpecimen(null);
        setLockedSpecimenId(null);
      }
    }

    if (
      lastZoneRef.current.activeChapterId !== t.activeChapterId ||
      lastZoneRef.current.zoneName !== t.zoneName
    ) {
      lastZoneRef.current = {
        activeChapterId: t.activeChapterId,
        zoneName: t.zoneName,
      };
      setActiveChapterId(t.activeChapterId);
      setZoneName(t.zoneName);
    }
  }, []);

  const handlePingSonar = useCallback(() => {
    if (appMode !== 'expedition') return;
    rendererRef.current?.triggerSonarWave();
    sonarRef.current?.triggerSonarPulse(1.0);
  }, [appMode]);

  // Mode-specific canvas & input lifecycle
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    document.body.dataset.mode = appMode;

    if (appMode === 'expedition') {
      delete document.body.dataset.state;
      sonarRef.current?.setRunnerEngine(false, 0, false);

      if (savedExpeditionScrollRef.current > 0) {
        window.scrollTo({ top: savedExpeditionScrollRef.current, behavior: 'auto' });
      }

      const renderer = new OceanRenderer(canvas, {
        onFrameDepthUpdate: applyDepthToHud,
        onScanTargetsUpdate: (targets) => {
          scanOverlayRef.current?.updateTargets(targets);
        },
      });
      rendererRef.current = renderer;

      const voiceover = voiceoverRef.current;

      const scheduleSwipeNarration = () => {
        if (swipeDebounceRef.current !== null) {
          window.clearTimeout(swipeDebounceRef.current);
        }
        swipeDebounceRef.current = window.setTimeout(() => {
          swipeDebounceRef.current = null;
          if (!voiceover) return;
          const nextSegment = detectCenteredSegment();
          if (
            nextSegment !== focusedSegmentRef.current ||
            voiceover.getState().status === 'awaiting-gesture'
          ) {
            focusedSegmentRef.current = nextSegment;
            if (voiceover.getState().enabled) {
              void voiceover.playSegment(nextSegment);
            }
          }
        }, 260);
      };

      const updateTargetDepthFromScroll = (snap = false) => {
        const maxScroll = Math.max(
          1,
          document.documentElement.scrollHeight - window.innerHeight
        );
        const progress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
        const targetDepth = progressToDepth(progress);
        if (snap) {
          renderer.snapToDepth(targetDepth);
          applyDepthToHud(targetDepth);
          focusedSegmentRef.current = selectNarrationSegmentForDepth(targetDepth);
        } else {
          renderer.setTargetDepth(targetDepth);
          scheduleSwipeNarration();
        }
      };

      const handleScroll = () => {
        savedExpeditionScrollRef.current = window.scrollY;
        updateTargetDepthFromScroll(false);
      };
      const handleResize = () => {
        renderer.resize();
        updateTargetDepthFromScroll(false);
      };
      const handlePointerMove = (e: PointerEvent) => {
        renderer.setPointerPosition(e.clientX, e.clientY);
      };
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.code === 'Space' && !e.repeat) {
          const tag = (e.target as HTMLElement | null)?.tagName;
          if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'A') {
            return;
          }
          e.preventDefault();
          renderer.triggerSonarWave();
          sonarRef.current?.triggerSonarPulse(1.0);
        }
      };

      updateTargetDepthFromScroll(true);
      renderer.start();

      if (voiceover && voiceover.getState().enabled) {
        void voiceover.playSegment(focusedSegmentRef.current);
      }

      window.addEventListener('scroll', handleScroll, { passive: true });
      window.addEventListener('resize', handleResize);
      window.addEventListener('pointermove', handlePointerMove, { passive: true });
      window.addEventListener('keydown', handleKeyDown);

      return () => {
        if (swipeDebounceRef.current !== null) {
          window.clearTimeout(swipeDebounceRef.current);
          swipeDebounceRef.current = null;
        }
        window.removeEventListener('scroll', handleScroll);
        window.removeEventListener('resize', handleResize);
        window.removeEventListener('pointermove', handlePointerMove);
        window.removeEventListener('keydown', handleKeyDown);
        renderer.stop();
        rendererRef.current = null;
      };
    }

    // MODE 2: ABYSSAL RUNNER
    savedExpeditionScrollRef.current = window.scrollY;
    window.scrollTo({ top: 0, behavior: 'auto' });
    voiceoverRef.current?.pausePlayback();
    sonarRef.current?.setSfxMuted(!runnerSfxEnabled);

    const runner = new RunnerRenderer(canvas, {
      autostart: initialParams.current.autostart,
      audio: sonarRef.current,
      onHudUpdate: (snapshot) => {
        setRunnerHud(snapshot);
      },
    });
    initialParams.current.autostart = false;
    runnerRef.current = runner;
    runner.start();

    let touchStartY: number | null = null;
    let pointerStartY: number | null = null;

    const handleResize = () => {
      runner.resize();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      if (
        code === 'ArrowUp' ||
        code === 'KeyW' ||
        code === 'ArrowDown' ||
        code === 'KeyS' ||
        code === 'Space'
      ) {
        const snap = runner.getHudSnapshot();
        if (snap.phase === 'playing') {
          e.preventDefault();
        }
      }

      if (e.repeat) return;

      if (code === 'ArrowUp' || code === 'KeyW') {
        runner.moveLane(-1);
      } else if (code === 'ArrowDown' || code === 'KeyS') {
        runner.moveLane(1);
      } else if (code === 'Space') {
        const snap = runner.getHudSnapshot();
        if (snap.phase === 'title' || snap.phase === 'gameover') {
          e.preventDefault();
          runner.launchRun();
        } else if (snap.phase === 'playing') {
          runner.triggerSonarBoost();
        }
      } else if (code === 'KeyP' || code === 'Escape') {
        const snap = runner.getHudSnapshot();
        if (snap.phase === 'playing' || snap.phase === 'paused') {
          runner.togglePause();
        }
      } else if (code === 'Enter') {
        const snap = runner.getHudSnapshot();
        if (snap.phase === 'title' || snap.phase === 'gameover') {
          runner.launchRun();
        }
      }
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        touchStartY = e.touches[0].clientY;
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (touchStartY === null || e.changedTouches.length === 0) return;
      const dy = e.changedTouches[0].clientY - touchStartY;
      touchStartY = null;
      if (Math.abs(dy) >= 26) {
        runner.moveLane(dy < 0 ? -1 : 1);
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const target = e.target as HTMLElement | null;
      if (target && target.closest('button, header')) return;
      pointerStartY = e.clientY;
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (pointerStartY === null || e.pointerType !== 'mouse') return;
      const dy = e.clientY - pointerStartY;
      pointerStartY = null;
      if (Math.abs(dy) >= 24) {
        runner.moveLane(dy < 0 ? -1 : 1);
      } else if (runner.getHudSnapshot().phase === 'playing') {
        // Quick click in top/mid/bottom third selects lane directly
        const normY = e.clientY / Math.max(1, window.innerHeight);
        if (normY < 0.38) runner.setLane(0);
        else if (normY < 0.63) runner.setLane(1);
        else runner.setLane(2);
      }
    };

    const handleBlur = () => {
      touchStartY = null;
      pointerStartY = null;
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('blur', handleBlur);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('blur', handleBlur);
      runner.stop();
      runnerRef.current = null;
    };
  }, [appMode, applyDepthToHud, detectCenteredSegment, runnerSfxEnabled]);

  const handleJumpToFraction = useCallback((scrollFraction: number) => {
    const maxScroll = Math.max(
      1,
      document.documentElement.scrollHeight - window.innerHeight
    );
    const targetY = Math.round(scrollFraction * maxScroll);
    window.scrollTo({ top: targetY, behavior: 'smooth' });
    sonarRef.current?.triggerPing(1.04 - scrollFraction * 0.14);

    const targetDepth = progressToDepth(scrollFraction);
    const targetSegment = selectNarrationSegmentForDepth(targetDepth);
    focusedSegmentRef.current = targetSegment;
    if (voiceoverRef.current?.getState().enabled) {
      void voiceoverRef.current.playSegment(targetSegment, true);
    }
  }, []);

  const handleToggleSonar = useCallback(async () => {
    const engine = sonarRef.current;
    if (!engine) return;
    if (appMode === 'runner') {
      const next = !runnerSfxEnabled;
      setRunnerSfxEnabled(next);
      engine.setSfxMuted(!next);
      return;
    }
    const next = !sonarEnabled;
    const active = await engine.setEnabled(next);
    setSonarEnabled(active);
    if (active) {
      engine.setDucking(voiceoverRef.current?.getState().status === 'speaking');
    }
  }, [appMode, runnerSfxEnabled, sonarEnabled]);

  const handleToggleVoiceover = useCallback(() => {
    const engine = voiceoverRef.current;
    if (!engine) return;
    const next = !voiceoverEnabled;
    const current = detectCenteredSegment();
    focusedSegmentRef.current = current;
    engine.setEnabled(next, current);
  }, [detectCenteredSegment, voiceoverEnabled]);

  const handleNarrateSegment = useCallback((segmentId: NarrationSegmentId) => {
    const engine = voiceoverRef.current;
    if (!engine) return;
    focusedSegmentRef.current = segmentId;
    if (!engine.getState().enabled) {
      engine.setEnabled(true, segmentId);
    } else {
      void engine.playSegment(segmentId, true);
    }
  }, []);

  const handleScanSpecimen = useCallback((id: SpecimenId) => {
    const next = lockedSpecimenRef.current === id ? null : id;
    lockedSpecimenRef.current = next;
    setLockedSpecimenId(next);
    rendererRef.current?.setLockedSpecimen(next);

    if (next !== null) {
      sonarRef.current?.triggerScanLock();
      setLoggedSpecimens((prev) => {
        if (prev.has(next)) return prev;
        const copy = new Set(prev);
        copy.add(next);
        return copy;
      });
    }
  }, []);

  const handleCloseSpecimen = useCallback(() => {
    lockedSpecimenRef.current = null;
    setLockedSpecimenId(null);
    rendererRef.current?.setLockedSpecimen(null);
  }, []);

  const handleSwitchMode = useCallback((mode: AppMode) => {
    if (mode === appMode) return;
    if (mode === 'runner') {
      lockedSpecimenRef.current = null;
      setLockedSpecimenId(null);
    }
    setAppMode(mode);
  }, [appMode]);

  const lockedSpecimen = lockedSpecimenId ? getSpecimenById(lockedSpecimenId) : null;
  const loggedCount = loggedSpecimens.size;

  return (
    <div
      className={`relative w-full overflow-x-clip text-slate-100 ${
        appMode === 'runner' ? 'h-screen overflow-hidden' : 'min-h-screen'
      }`}
      data-chapter={activeChapterId}
      data-mode={appMode}
    >
      {/* Fixed 60 FPS Full-Viewport Dual-Mode Ocean Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="ocean-canvas"
        aria-hidden="true"
        className="fixed inset-0 z-0 h-full w-full pointer-events-none"
      />

      {/* Sleek Top Navigation & Mode Switcher */}
      <TopNav
        appMode={appMode}
        activeChapterId={activeChapterId}
        sonarEnabled={appMode === 'runner' ? runnerSfxEnabled : sonarEnabled}
        voiceoverEnabled={voiceoverEnabled}
        voiceoverStatus={voiceoverStatus}
        onSwitchMode={handleSwitchMode}
        onJumpToChapter={handleJumpToFraction}
        onToggleSonar={handleToggleSonar}
        onToggleVoiceover={handleToggleVoiceover}
        onPingSonar={handlePingSonar}
      />

      {appMode === 'expedition' ? (
        <>
          {/* Interactive Specimen Scanner Reticles (12 Discoveries) */}
          <ScanOverlay
            ref={scanOverlayRef}
            lockedSpecimenId={lockedSpecimenId}
            loggedSpecimens={loggedSpecimens}
            onScanSpecimen={handleScanSpecimen}
          />

          {/* Fixed Left Rail: Vertical Bathymetric Ruler */}
          <BathymetricRuler
            ref={rulerRef}
            activeChapterId={activeChapterId}
            onJumpToFraction={handleJumpToFraction}
          />

          {/* Fixed Right Rail: Live Bathysphere Telemetry Counters */}
          <TelemetryHud
            ref={telemetryHudRef}
            zoneName={zoneName}
            loggedCount={loggedCount}
          />

          {/* Compact Specimen Field Card */}
          <SpecimenCard specimen={lockedSpecimen} onClose={handleCloseSpecimen} />

          {/* 700vh Continuous Scrollytelling Content */}
          <div className="relative z-10 w-full">
            <EditorialActs
              activeNarrationId={activeNarrationId}
              narrationStatus={voiceoverStatus}
              voiceoverEnabled={voiceoverEnabled}
              loggedCount={loggedCount}
              onJumpToFraction={handleJumpToFraction}
              onNarrateSegment={handleNarrateSegment}
              onTriggerSonarPing={handlePingSonar}
              onLaunchRunner={() => handleSwitchMode('runner')}
            />
          </div>
        </>
      ) : (
        <RunnerOverlay
          hud={runnerHud}
          onStartRun={() => runnerRef.current?.launchRun()}
          onTogglePause={() => runnerRef.current?.togglePause()}
          onMoveLane={(delta) => runnerRef.current?.moveLane(delta)}
          onTriggerSonarBoost={() => runnerRef.current?.triggerSonarBoost()}
          onSwitchToExpedition={() => handleSwitchMode('expedition')}
        />
      )}
      <Analytics />
    </div>
  );
}
