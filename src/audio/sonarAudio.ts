export class SonarAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseFilter: BiquadFilterNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private droneOscA: OscillatorNode | null = null;
  private droneOscB: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;
  private pingTimer: number | null = null;
  private isEnabled = false;
  private currentDepth = 0;

  public async setEnabled(enabled: boolean): Promise<boolean> {
    if (enabled === this.isEnabled) return this.isEnabled;

    if (enabled) {
      try {
        await this.start();
        this.isEnabled = true;
        this.triggerPing(1.0);
        return true;
      } catch {
        this.isEnabled = false;
        return false;
      }
    } else {
      this.stop();
      this.isEnabled = false;
      return false;
    }
  }

  public getEnabled(): boolean {
    return this.isEnabled;
  }

  public setDucking(ducked: boolean): void {
    if (!this.ctx || !this.masterGain || !this.isEnabled) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(ducked ? 0.34 : 0.85, now, 0.25);
  }

  public setDepth(depthMeters: number): void {
    this.currentDepth = depthMeters;
    if (!this.ctx || !this.noiseFilter || !this.droneGain || !this.isEnabled) return;

    const now = this.ctx.currentTime;
    const depthRatio = Math.min(1, Math.max(0, depthMeters / 11000));
    const extremeRatio = depthMeters >= 6000 ? Math.min(1, (depthMeters - 6000) / 5000) : 0;

    // Deeper water shifts ambient rumble cutoff lower and enriches sub-bass hull pressure
    const targetCutoff = 190 - depthRatio * 135; // 190Hz -> 55Hz
    this.noiseFilter.frequency.setTargetAtTime(targetCutoff, now, 0.25);

    if (this.droneOscA && this.droneOscB) {
      this.droneOscA.frequency.setTargetAtTime(42 - extremeRatio * 13, now, 0.35);
      this.droneOscB.frequency.setTargetAtTime(63.2 - extremeRatio * 19.7, now, 0.35);
    }

    const targetDroneGain = 0.045 + depthRatio * 0.055 + extremeRatio * 0.05;
    this.droneGain.gain.setTargetAtTime(targetDroneGain, now, 0.25);
  }

  private sfxMuted = false;
  private runnerOsc: OscillatorNode | null = null;
  private runnerGain: GainNode | null = null;

  public setSfxMuted(muted: boolean): void {
    this.sfxMuted = muted;
    if (muted) {
      this.setRunnerEngine(false, 0, false);
    }
  }

  private ensureAudioContext(): AudioContext | null {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public triggerScanLock(): void {
    if (this.sfxMuted) return;
    const ctx = this.ensureAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const outGain = ctx.createGain();
    outGain.gain.setValueAtTime(0.16, now);
    outGain.connect(ctx.destination);

    const notes = [
      { freq: 880, start: 0, dur: 0.09 },
      { freq: 1318.5, start: 0.065, dur: 0.14 },
      { freq: 1760, start: 0.13, dur: 0.22 },
    ];

    for (const n of notes) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.start);

      g.gain.setValueAtTime(0.0001, now + n.start);
      g.gain.linearRampToValueAtTime(0.55, now + n.start + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);

      osc.connect(g);
      g.connect(outGain);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.02);
    }

    window.setTimeout(() => {
      outGain.disconnect();
    }, 650);
  }

  public triggerSonarPulse(pitchMultiplier = 1.0): void {
    if (this.sfxMuted) return;
    const ctx = this.ensureAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const depthRatio = Math.min(1, Math.max(0, this.currentDepth / 11000));
    const baseFreq = (1320 - depthRatio * 240) * pitchMultiplier;

    const osc = ctx.createOscillator();
    const pingGain = ctx.createGain();
    const delay = ctx.createDelay(1.0);
    const feedback = ctx.createGain();
    const echoFilter = ctx.createBiquadFilter();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.89, now + 0.22);

    pingGain.gain.setValueAtTime(0.0001, now);
    pingGain.gain.linearRampToValueAtTime(0.15, now + 0.015);
    pingGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);

    delay.delayTime.setValueAtTime(0.32, now);
    feedback.gain.setValueAtTime(0.38, now);
    echoFilter.type = 'lowpass';
    echoFilter.frequency.setValueAtTime(980, now);

    osc.connect(pingGain);
    pingGain.connect(ctx.destination);
    pingGain.connect(delay);
    delay.connect(echoFilter);
    echoFilter.connect(feedback);
    feedback.connect(delay);
    echoFilter.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.7);

    window.setTimeout(() => {
      osc.disconnect();
      pingGain.disconnect();
      delay.disconnect();
      feedback.disconnect();
      echoFilter.disconnect();
    }, 2000);
  }

  public triggerPearlChime(): void {
    if (this.sfxMuted) return;
    const ctx = this.ensureAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const freqs = [987.77, 1318.51];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.045);
      g.gain.setValueAtTime(0.0001, now + idx * 0.045);
      g.gain.linearRampToValueAtTime(0.11, now + idx * 0.045 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.045 + 0.18);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.2);
    });
  }

  public triggerShieldPickup(): void {
    if (this.sfxMuted) return;
    const ctx = this.ensureAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.035);
      g.gain.setValueAtTime(0.0001, now + idx * 0.035);
      g.gain.linearRampToValueAtTime(0.09, now + idx * 0.035 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.035 + 0.26);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + idx * 0.035);
      osc.stop(now + idx * 0.035 + 0.28);
    });
  }

  public triggerTurboBoost(): void {
    if (this.sfxMuted) return;
    const ctx = this.ensureAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.28);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(750, now);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

    osc.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.45);
  }

  public triggerShieldBreak(): void {
    if (this.sfxMuted) return;
    const ctx = this.ensureAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + 0.24);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public triggerExplosion(): void {
    if (this.sfxMuted) return;
    const ctx = this.ensureAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    // Sub boom
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.48);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.52);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.55);

    // Filtered noise burst
    const bufLen = Math.floor(ctx.sampleRate * 0.45);
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      ch[i] = (Math.random() * 2 - 1) * (1 - i / bufLen);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, now);
    lp.frequency.exponentialRampToValueAtTime(90, now + 0.42);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.22, now);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.44);
    src.connect(lp);
    lp.connect(ng);
    ng.connect(ctx.destination);
    src.start(now);
  }

  public setRunnerEngine(active: boolean, speedNorm: number, isTurbo: boolean): void {
    if (!active || this.sfxMuted) {
      if (this.runnerGain && this.ctx) {
        this.runnerGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
      }
      return;
    }

    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;

    if (!this.runnerOsc || !this.runnerGain) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(52, ctx.currentTime);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(140, ctx.currentTime);
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      this.runnerOsc = osc;
      this.runnerGain = gain;
    }

    const now = ctx.currentTime;
    const targetFreq = 48 + speedNorm * 34 + (isTurbo ? 28 : 0);
    this.runnerOsc.frequency.setTargetAtTime(targetFreq, now, 0.12);
    this.runnerGain.gain.setTargetAtTime(isTurbo ? 0.055 : 0.028, now, 0.12);
  }

  public triggerPing(pitchMultiplier = 1.0): void {
    if (!this.ctx || !this.masterGain || !this.isEnabled) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    const now = this.ctx.currentTime;
    const depthRatio = Math.min(1, Math.max(0, this.currentDepth / 11000));

    // Slight pitch darkening at extreme depths
    const baseFreq = (1320 - depthRatio * 240) * pitchMultiplier;

    const osc = this.ctx.createOscillator();
    const pingGain = this.ctx.createGain();
    const delay = this.ctx.createDelay(1.0);
    const feedback = this.ctx.createGain();
    const echoFilter = this.ctx.createBiquadFilter();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.89, now + 0.22);

    pingGain.gain.setValueAtTime(0.0001, now);
    pingGain.gain.linearRampToValueAtTime(0.14, now + 0.015);
    pingGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);

    delay.delayTime.setValueAtTime(0.38, now);
    feedback.gain.setValueAtTime(0.42, now);
    echoFilter.type = 'lowpass';
    echoFilter.frequency.setValueAtTime(920, now);

    // Dry signal
    osc.connect(pingGain);
    pingGain.connect(this.masterGain);

    // Wet echo loop
    pingGain.connect(delay);
    delay.connect(echoFilter);
    echoFilter.connect(feedback);
    feedback.connect(delay);
    echoFilter.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.7);

    window.setTimeout(() => {
      osc.disconnect();
      pingGain.disconnect();
      delay.disconnect();
      feedback.disconnect();
      echoFilter.disconnect();
    }, 2400);
  }

  private async start(): Promise<void> {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      throw new Error('Web Audio API is unavailable');
    }

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }

    const now = this.ctx.currentTime;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(0.0001, now);
    this.masterGain.gain.linearRampToValueAtTime(0.85, now + 0.45);
    this.masterGain.connect(this.ctx.destination);

    // Generate seamless 2-second brownian ocean noise buffer
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      data[i] = lastOut * 3.2;
    }

    this.noiseSource = this.ctx.createBufferSource();
    this.noiseSource.buffer = buffer;
    this.noiseSource.loop = true;

    this.noiseFilter = this.ctx.createBiquadFilter();
    this.noiseFilter.type = 'lowpass';
    this.noiseFilter.frequency.setValueAtTime(175, now);
    this.noiseFilter.Q.setValueAtTime(1.4, now);

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.24, now);

    this.noiseSource.connect(this.noiseFilter);
    this.noiseFilter.connect(noiseGain);
    noiseGain.connect(this.masterGain);
    this.noiseSource.start(now);

    // Sub-bass bathysphere hull resonance drone
    this.droneOscA = this.ctx.createOscillator();
    this.droneOscB = this.ctx.createOscillator();
    this.droneGain = this.ctx.createGain();

    this.droneOscA.type = 'sine';
    this.droneOscA.frequency.setValueAtTime(42, now);
    this.droneOscB.type = 'triangle';
    this.droneOscB.frequency.setValueAtTime(63.2, now);

    const droneFilter = this.ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.setValueAtTime(110, now);

    this.droneGain.gain.setValueAtTime(0.05, now);

    this.droneOscA.connect(droneFilter);
    this.droneOscB.connect(droneFilter);
    droneFilter.connect(this.droneGain);
    this.droneGain.connect(this.masterGain);

    this.droneOscA.start(now);
    this.droneOscB.start(now);

    this.setDepth(this.currentDepth);

    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
    }
    this.pingTimer = window.setInterval(() => {
      if (this.isEnabled) {
        this.triggerPing(0.96 + Math.random() * 0.08);
      }
    }, 5600);
  }

  private stop(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }

    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.25);
    }

    window.setTimeout(() => {
      try {
        this.noiseSource?.stop();
        this.droneOscA?.stop();
        this.droneOscB?.stop();
      } catch {
        // Ignore already-stopped nodes
      }
      this.noiseSource?.disconnect();
      this.droneOscA?.disconnect();
      this.droneOscB?.disconnect();
      this.masterGain?.disconnect();

      this.noiseSource = null;
      this.droneOscA = null;
      this.droneOscB = null;
      this.noiseFilter = null;
      this.droneGain = null;
      this.masterGain = null;
    }, 280);
  }

  public dispose(): void {
    this.isEnabled = false;
    this.stop();
    try {
      this.runnerOsc?.stop();
    } catch {
      // Ignore already-stopped runner oscillator
    }
    this.runnerOsc?.disconnect();
    this.runnerGain?.disconnect();
    this.runnerOsc = null;
    this.runnerGain = null;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
