import {
  getNarrationSegment,
  type NarrationSegmentId,
} from '../ocean/narration';

export type VoiceoverStatus =
  | 'idle'
  | 'loading'
  | 'speaking'
  | 'awaiting-gesture'
  | 'error';

export interface VoiceoverState {
  enabled: boolean;
  status: VoiceoverStatus;
  activeSegmentId: NarrationSegmentId | null;
  errorMessage: string | null;
}

class HttpNarrationError extends Error {
  public readonly statusCode: number;
  constructor(message: string, statusCode: number) {
    super(message);
    this.statusCode = statusCode;
  }
}

export class VoiceoverEngine {
  private enabled = true;
  private status: VoiceoverStatus = 'idle';
  private activeSegmentId: NarrationSegmentId | null = null;
  private pendingSegmentId: NarrationSegmentId | null = null;
  private errorMessage: string | null = null;
  private geminiQuotaBlocked = false;

  private audio: HTMLAudioElement;
  private blobUrlCache = new Map<NarrationSegmentId, string>();
  private inFlightFetches = new Map<NarrationSegmentId, Promise<string>>();
  private activeAbortController: AbortController | null = null;
  private requestSeq = 0;

  private onStateChange?: (state: VoiceoverState) => void;
  private onSpeakingChange?: (isSpeaking: boolean) => void;

  constructor(options?: {
    onStateChange?: (state: VoiceoverState) => void;
    onSpeakingChange?: (isSpeaking: boolean) => void;
  }) {
    this.onStateChange = options?.onStateChange;
    this.onSpeakingChange = options?.onSpeakingChange;

    this.audio = new Audio();
    this.audio.preload = 'auto';

    this.audio.addEventListener('playing', () => {
      if (!this.enabled) return;
      this.status = 'speaking';
      this.errorMessage = null;
      this.onSpeakingChange?.(true);
      this.emitState();
    });

    this.audio.addEventListener('ended', () => {
      this.status = 'idle';
      this.onSpeakingChange?.(false);
      this.emitState();
    });

    this.audio.addEventListener('pause', () => {
      this.onSpeakingChange?.(false);
      if (this.status === 'speaking') {
        this.status = 'idle';
        this.emitState();
      }
    });
  }

  public getState(): VoiceoverState {
    return {
      enabled: this.enabled,
      status: this.status,
      activeSegmentId: this.activeSegmentId,
      errorMessage: this.errorMessage,
    };
  }

  private emitState(): void {
    this.onStateChange?.(this.getState());
  }

  public setEnabled(enabled: boolean, currentSegmentId?: NarrationSegmentId): void {
    this.enabled = enabled;
    if (!enabled) {
      this.stopCurrentPlayback();
      this.pendingSegmentId = null;
      this.status = 'idle';
      this.errorMessage = null;
      this.emitState();
      return;
    }

    this.errorMessage = null;
    this.geminiQuotaBlocked = false;
    if (currentSegmentId) {
      void this.playSegment(currentSegmentId, true);
    } else if (this.pendingSegmentId) {
      void this.playSegment(this.pendingSegmentId, true);
    } else {
      this.emitState();
    }
  }

  public unlockWithUserGesture(): void {
    if (!this.enabled) return;
    if (this.status === 'awaiting-gesture' && this.pendingSegmentId) {
      void this.playSegment(this.pendingSegmentId, true);
    }
  }

  public pausePlayback(): void {
    this.requestSeq += 1;
    this.stopCurrentPlayback();
    if (this.status !== 'idle') {
      this.status = 'idle';
      this.emitState();
    }
  }

  public async playSegment(
    segmentId: NarrationSegmentId,
    forceReplay = false
  ): Promise<void> {
    this.pendingSegmentId = segmentId;
    if (!this.enabled) return;

    if (
      !forceReplay &&
      this.activeSegmentId === segmentId &&
      (this.status === 'loading' || this.status === 'speaking')
    ) {
      return;
    }

    this.stopCurrentPlayback();
    const seq = ++this.requestSeq;
    this.activeSegmentId = segmentId;
    this.status = 'loading';
    this.errorMessage = null;
    this.emitState();

    // If this session already hit Gemini's rate/daily quota and we don't have a cached WAV,
    // use the browser narrator cleanly without hammering /api/narration on every swipe.
    if (this.geminiQuotaBlocked && !this.blobUrlCache.has(segmentId)) {
      if (this.tryBrowserSpeechFallback(segmentId, seq, 'Gemini TTS quota reached — browser narrator active')) {
        return;
      }
    }

    try {
      const controller = new AbortController();
      this.activeAbortController = controller;
      const blobUrl = await this.fetchAudioUrl(segmentId, controller.signal);

      if (seq !== this.requestSeq || !this.enabled) {
        return;
      }

      this.audio.src = blobUrl;
      this.audio.currentTime = 0;

      try {
        await this.audio.play();
        if (seq !== this.requestSeq || !this.enabled) {
          this.audio.pause();
          return;
        }
        this.status = 'speaking';
        this.onSpeakingChange?.(true);
        this.emitState();
      } catch (playErr) {
        if (seq !== this.requestSeq || !this.enabled) return;
        const isAutoplayBlocked =
          playErr instanceof DOMException && playErr.name === 'NotAllowedError';
        if (isAutoplayBlocked) {
          this.status = 'awaiting-gesture';
          this.onSpeakingChange?.(false);
          this.emitState();
        } else {
          throw playErr;
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      if (seq !== this.requestSeq || !this.enabled) return;

      const isQuota = err instanceof HttpNarrationError && err.statusCode === 429;
      if (isQuota) {
        this.geminiQuotaBlocked = true;
      }

      const notice =
        err instanceof Error
          ? err.message
          : 'Unable to reach Gemini voiceover service.';

      if (
        this.tryBrowserSpeechFallback(
          segmentId,
          seq,
          isQuota
            ? 'Gemini TTS quota limit reached — browser narrator active'
            : notice
        )
      ) {
        return;
      }

      this.status = 'error';
      this.errorMessage = notice;
      this.onSpeakingChange?.(false);
      this.emitState();
    }
  }

  private tryBrowserSpeechFallback(
    segmentId: NarrationSegmentId,
    seq: number,
    notice: string
  ): boolean {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return false;
    }
    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const seg = getNarrationSegment(segmentId);
      const utterance = new SpeechSynthesisUtterance(seg.script);
      utterance.rate = 0.94;
      utterance.pitch = 0.92;
      utterance.onstart = () => {
        if (seq !== this.requestSeq || !this.enabled) return;
        this.status = 'speaking';
        this.errorMessage = notice;
        this.onSpeakingChange?.(true);
        this.emitState();
      };
      utterance.onend = () => {
        if (seq !== this.requestSeq) return;
        this.status = 'idle';
        this.onSpeakingChange?.(false);
        this.emitState();
      };
      utterance.onerror = () => {
        if (seq !== this.requestSeq) return;
        this.status = 'idle';
        this.onSpeakingChange?.(false);
        this.emitState();
      };

      this.status = 'speaking';
      this.errorMessage = notice;
      this.onSpeakingChange?.(true);
      this.emitState();
      synth.speak(utterance);
      return true;
    } catch {
      return false;
    }
  }

  private async fetchAudioUrl(
    segmentId: NarrationSegmentId,
    signal?: AbortSignal
  ): Promise<string> {
    const cached = this.blobUrlCache.get(segmentId);
    if (cached) return cached;

    const existing = this.inFlightFetches.get(segmentId);
    if (existing) {
      return existing;
    }

    const promise = (async () => {
      const res = await fetch('/api/narration', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ segmentId }),
        signal,
      });

      if (!res.ok) {
        let message = `Voiceover request failed (${res.status})`;
        try {
          const payload = (await res.json()) as { error?: string };
          if (payload?.error) message = payload.error;
        } catch {
          // Ignore non-JSON error body
        }
        throw new HttpNarrationError(message, res.status);
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      this.blobUrlCache.set(segmentId, url);
      return url;
    })();

    this.inFlightFetches.set(segmentId, promise);
    try {
      return await promise;
    } finally {
      this.inFlightFetches.delete(segmentId);
    }
  }

  private stopCurrentPlayback(): void {
    if (this.activeAbortController) {
      this.activeAbortController.abort();
      this.activeAbortController = null;
    }
    this.audio.pause();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.onSpeakingChange?.(false);
  }

  public dispose(): void {
    this.enabled = false;
    this.stopCurrentPlayback();
    for (const url of this.blobUrlCache.values()) {
      URL.revokeObjectURL(url);
    }
    this.blobUrlCache.clear();
  }
}
