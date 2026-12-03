class ProceduralAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOscMain: OscillatorNode | null = null;
  private engineOscSub: OscillatorNode | null = null;
  private engineOscHarmonic: OscillatorNode | null = null;
  private engineMainGain: GainNode | null = null;
  private engineSubGain: GainNode | null = null;
  private engineHarmonicGain: GainNode | null = null;
  private engineDrive: WaveShaperNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private screechSrc: AudioBufferSourceNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private screechGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private platformMuted = false;
  private paused = false;
  private engineActive = false;
  private lastGearShiftAtMs = 0;

  public isMuted(): boolean {
    return this.muted || this.platformMuted;
  }

  public isPlatformMuted(): boolean {
    return this.platformMuted;
  }

  private applyMasterGain(): void {
    if (this.masterGain && this.ctx) {
      const effectiveMuted = this.muted || this.platformMuted;
      this.masterGain.gain.setTargetAtTime(effectiveMuted ? 0 : 0.45, this.ctx.currentTime, 0.04);
    }
  }

  public setPlatformMuted(mute: boolean): boolean {
    this.platformMuted = mute;
    this.applyMasterGain();
    return this.isMuted();
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    this.applyMasterGain();
  }

  public toggleMute(): boolean {
    if (this.platformMuted) {
      // Platform mute overrides user toggle cleanly
      this.applyMasterGain();
      return true;
    }
    this.setMuted(!this.muted);
    return this.isMuted();
  }

  public ensureUnlocked(): void {
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.isMuted() ? 0 : 0.45;
        this.masterGain.connect(this.ctx.destination);
        this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.5;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private createSoftClipCurve(amount: number): Float32Array<ArrayBuffer> {
    const samples = 512;
    const buffer = new ArrayBuffer(samples * 4);
    const curve = new Float32Array(buffer);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = ((Math.PI + amount) * x) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  public startEngineLoop(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (this.engineActive) {
      this.paused = false;
      return;
    }

    // Subtle saturation for realistic combustion rasp
    this.engineDrive = ctx.createWaveShaper();
    this.engineDrive.curve = this.createSoftClipCurve(2.2);
    this.engineDrive.oversample = '2x';

    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 260;
    this.engineFilter.Q.value = 2.8;

    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.001;

    // 3-layer combustion synth: primary sawtooth, sub-bass rumble, high harmonic whine
    this.engineOscMain = ctx.createOscillator();
    this.engineOscMain.type = 'sawtooth';
    this.engineOscMain.frequency.value = 52;

    this.engineOscSub = ctx.createOscillator();
    this.engineOscSub.type = 'triangle';
    this.engineOscSub.frequency.value = 26;

    this.engineOscHarmonic = ctx.createOscillator();
    this.engineOscHarmonic.type = 'sawtooth';
    this.engineOscHarmonic.frequency.value = 104.5;

    this.engineMainGain = ctx.createGain();
    this.engineMainGain.gain.value = 0.52;

    this.engineSubGain = ctx.createGain();
    this.engineSubGain.gain.value = 0.42;

    this.engineHarmonicGain = ctx.createGain();
    this.engineHarmonicGain.gain.value = 0.22;

    this.engineOscMain.connect(this.engineMainGain);
    this.engineOscSub.connect(this.engineSubGain);
    this.engineOscHarmonic.connect(this.engineHarmonicGain);

    this.engineMainGain.connect(this.engineDrive);
    this.engineSubGain.connect(this.engineDrive);
    this.engineHarmonicGain.connect(this.engineDrive);

    this.engineDrive.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);

    this.engineOscMain.start();
    this.engineOscSub.start();
    this.engineOscHarmonic.start();

    // Tire screech loop
    if (this.noiseBuffer) {
      this.screechSrc = ctx.createBufferSource();
      this.screechSrc.buffer = this.noiseBuffer;
      this.screechSrc.loop = true;

      this.screechFilter = ctx.createBiquadFilter();
      this.screechFilter.type = 'bandpass';
      this.screechFilter.frequency.value = 1350;
      this.screechFilter.Q.value = 4.5;

      this.screechGain = ctx.createGain();
      this.screechGain.gain.value = 0;

      this.screechSrc.connect(this.screechFilter);
      this.screechFilter.connect(this.screechGain);
      this.screechGain.connect(this.masterGain);
      this.screechSrc.start();
    }

    this.paused = false;
    this.engineActive = true;
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused && this.ctx) {
      const t = this.ctx.currentTime;
      this.engineGain?.gain.setTargetAtTime(0, t, 0.03);
      this.screechGain?.gain.setTargetAtTime(0, t, 0.02);
    }
  }

  /**
   * Dynamically pitch-shifts the 3-layer engine synthesizer directly from the HUD RPM ratio
   * (or shifts into a turbine whine + afterburner roar when flying the Military Jet).
   */
  public updateEngine(
    rpmRatio: number,
    isDrifting: boolean,
    nitroActive: boolean,
    throttleLoad = 0,
    gear = 1,
    isJetMode = false,
  ): void {
    if (
      !this.ctx ||
      !this.engineActive ||
      !this.engineOscMain ||
      !this.engineOscSub ||
      !this.engineOscHarmonic ||
      !this.engineFilter ||
      !this.engineGain ||
      !this.engineHarmonicGain
    ) {
      return;
    }
    const t = this.ctx.currentTime;
    if (this.paused) {
      this.engineGain.gain.setTargetAtTime(0, t, 0.03);
      if (this.screechGain) this.screechGain.gain.setTargetAtTime(0, t, 0.02);
      return;
    }

    const rpm = Math.max(0, Math.min(1.2, rpmRatio));
    const load = Math.max(0, Math.min(1, throttleLoad));

    if (isJetMode) {
      // High-altitude turbofan turbine whistle + afterburner roar
      const turbineBase = 115 + rpm * 210 + (nitroActive ? 85 : 0);
      this.engineOscMain.frequency.setTargetAtTime(turbineBase, t, 0.04);
      this.engineOscSub.frequency.setTargetAtTime(turbineBase * 0.48, t, 0.045);
      this.engineOscHarmonic.frequency.setTargetAtTime(turbineBase * 3.1, t, 0.04);
      this.engineFilter.frequency.setTargetAtTime(650 + rpm * 2200 + (nitroActive ? 1100 : 0), t, 0.04);
      this.engineFilter.Q.setTargetAtTime(3.6 + (nitroActive ? 1.5 : 0), t, 0.05);
      this.engineHarmonicGain.gain.setTargetAtTime(0.28 + rpm * 0.22, t, 0.04);
      this.engineGain.gain.setTargetAtTime(0.08 + rpm * 0.09 + (nitroActive ? 0.04 : 0), t, 0.05);
      if (this.screechGain && this.screechFilter) {
        // Repurpose filtered white noise as jet airflow / afterburner thrust rush
        this.screechFilter.frequency.setTargetAtTime(nitroActive ? 900 : 520, t, 0.06);
        this.screechGain.gain.setTargetAtTime(0.055 + rpm * 0.075 + (nitroActive ? 0.065 : 0), t, 0.05);
      }
      return;
    }

    const gearOffset = Math.max(0, gear - 1) * 5.5;

    // Exponential-feeling pitch curve from deep idle rumble (~44Hz) to high-RPM supercar scream (~235Hz+)
    const curvedRpm = Math.pow(rpm, 1.15);
    const fundamental = 44 + curvedRpm * 165 + gearOffset + (nitroActive ? 42 : 0);

    this.engineOscMain.frequency.setTargetAtTime(fundamental, t, 0.032);
    this.engineOscSub.frequency.setTargetAtTime(fundamental * 0.5, t, 0.035);
    this.engineOscHarmonic.frequency.setTargetAtTime(fundamental * (nitroActive ? 2.52 : 2.01), t, 0.032);

    // Filter opens wide under throttle load & high RPM for aggressive rev roar
    const filterCutoff = 210 + curvedRpm * 1650 + load * 420 + (nitroActive ? 950 : 0);
    this.engineFilter.frequency.setTargetAtTime(filterCutoff, t, 0.038);
    this.engineFilter.Q.setTargetAtTime(2.2 + load * 1.6 + (nitroActive ? 1.2 : 0), t, 0.05);

    // Harmonic presence rises when revving hard
    this.engineHarmonicGain.gain.setTargetAtTime(0.14 + rpm * 0.24 + load * 0.1 + (nitroActive ? 0.1 : 0), t, 0.04);

    // Overall engine level breathes with throttle load & RPM
    const masterLevel = 0.075 + rpm * 0.105 + load * 0.045 + (nitroActive ? 0.035 : 0);
    this.engineGain.gain.setTargetAtTime(masterLevel, t, 0.045);

    if (this.screechGain && this.screechFilter) {
      this.screechFilter.frequency.setTargetAtTime(1350, t, 0.06);
      this.screechGain.gain.setTargetAtTime(isDrifting ? 0.095 : 0, t, 0.04);
    }
  }

  public playGearShift(gear: number): void {
    const nowMs = performance.now();
    if (nowMs - this.lastGearShiftAtMs < 95) return;
    this.lastGearShiftAtMs = nowMs;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer || this.paused) return;
    const t = ctx.currentTime;

    // Crisp sequential gearbox exhaust pop / turbo flutter
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520 + gear * 110, t);
    filter.frequency.exponentialRampToValueAtTime(220, t + 0.11);
    filter.Q.value = 2.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.onended = () => {
      try {
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };
    src.start(t);
    src.stop(t + 0.13);
  }

  public stopEngineLoop(): void {
    if (!this.engineActive) return;
    try {
      this.engineOscMain?.stop();
      this.engineOscSub?.stop();
      this.engineOscHarmonic?.stop();
      this.screechSrc?.stop();
    } catch {
      // ignore
    }
    try {
      this.engineOscMain?.disconnect();
      this.engineOscSub?.disconnect();
      this.engineOscHarmonic?.disconnect();
      this.engineMainGain?.disconnect();
      this.engineSubGain?.disconnect();
      this.engineHarmonicGain?.disconnect();
      this.engineDrive?.disconnect();
      this.engineFilter?.disconnect();
      this.engineGain?.disconnect();
      this.screechSrc?.disconnect();
      this.screechFilter?.disconnect();
      this.screechGain?.disconnect();
    } catch {
      // ignore
    }
    this.engineOscMain = null;
    this.engineOscSub = null;
    this.engineOscHarmonic = null;
    this.engineMainGain = null;
    this.engineSubGain = null;
    this.engineHarmonicGain = null;
    this.engineDrive = null;
    this.engineFilter = null;
    this.engineGain = null;
    this.screechSrc = null;
    this.screechFilter = null;
    this.screechGain = null;
    this.paused = false;
    this.engineActive = false;
  }

  public playCoinPickup(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(987.77, t);
    osc.frequency.setValueAtTime(1318.51, t + 0.06);
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  public playPowerUpChime(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const t = ctx.currentTime;
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.055);
      gain.gain.setValueAtTime(0.16, t + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.055 + 0.22);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t + i * 0.055);
      osc.stop(t + i * 0.055 + 0.24);
    });
  }

  public playNitroBoost(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(300, t);
    filter.frequency.exponentialRampToValueAtTime(2200, t + 0.35);
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.28, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.65);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.onended = () => {
      try {
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };
    src.start(t);
    src.stop(t + 0.68);
  }

  public playMissileLaunch(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(640, t);
    osc.frequency.exponentialRampToValueAtTime(190, t + 0.28);
    gain.gain.setValueAtTime(0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.32);
  }

  public playExplosion(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const t = ctx.currentTime;

    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(130, t);
    sub.frequency.exponentialRampToValueAtTime(28, t + 0.45);
    subGain.gain.setValueAtTime(0.45, t);
    subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
    sub.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start(t);
    sub.stop(t + 0.5);

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1400, t);
    lp.frequency.exponentialRampToValueAtTime(120, t + 0.5);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.32, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.52);
    noise.connect(lp);
    lp.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(t);
    noise.stop(t + 0.54);
  }

  public playShieldActivate(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, t);
    osc.frequency.exponentialRampToValueAtTime(880, t + 0.22);
    gain.gain.setValueAtTime(0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.36);
  }

  public playEmpPulse(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(65, t + 0.42);
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.44);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.45);
  }

  public playCountdownBeep(isGo: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isGo ? 880 : 440, t);
    gain.gain.setValueAtTime(0.24, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (isGo ? 0.38 : 0.18));
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + (isGo ? 0.4 : 0.2));
  }

  public playUpgradeClick(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, t);
    osc.frequency.exponentialRampToValueAtTime(990, t + 0.08);
    gain.gain.setValueAtTime(0.15, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  public playChatPing(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(740, t);
    osc.frequency.exponentialRampToValueAtTime(1046.5, t + 0.06);
    gain.gain.setValueAtTime(0.09, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.13);
  }

  public playTeleportWhoosh(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(1240, t + 0.22);
    osc.frequency.exponentialRampToValueAtTime(340, t + 0.42);
    gain.gain.setValueAtTime(0.24, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.46);
  }

  public playCaseTick(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920, t);
    osc.frequency.exponentialRampToValueAtTime(420, t + 0.03);
    gain.gain.setValueAtTime(0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.05);
  }

  public playCaseWin(rarity: 'common' | 'rare' | 'epic' | 'legendary'): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const master = this.masterGain;
    const t = ctx.currentTime;
    const freqs =
      rarity === 'legendary'
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
        : rarity === 'epic'
          ? [440, 554.37, 659.25, 880]
          : rarity === 'rare'
            ? [392, 493.88, 587.33, 783.99]
            : [349.23, 440, 523.25];

    freqs.forEach((freq, idx) => {
      const startTime = t + idx * 0.1;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = rarity === 'legendary' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, startTime);
      gain.gain.setValueAtTime(rarity === 'legendary' ? 0.2 : 0.16, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.4);
      osc.connect(gain);
      gain.connect(master);
      osc.start(startTime);
      osc.stop(startTime + 0.45);
    });
  }

  public playDriftTierChime(tier: 1 | 2 | 3): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const baseFreq = tier === 1 ? 587.33 : tier === 2 ? 783.99 : 1046.5;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.25, t + 0.11);
    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.17);
  }

  public playThreatBeep(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1180, t);
    osc.frequency.setValueAtTime(920, t + 0.06);
    gain.gain.setValueAtTime(0.11, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  public playCryoShatter(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    [1480, 1980, 2640].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + i * 0.025);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.55, t + 0.22);
      gain.gain.setValueAtTime(0.14, t + i * 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t + i * 0.025);
      osc.stop(t + 0.26);
    });
  }

  public playIonStrike(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(940, t);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.45);
    gain.gain.setValueAtTime(0.28, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.5);
  }

  public playChristmasJackpot(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const master = this.masterGain;
    const t = ctx.currentTime;
    // Festive sleigh bell arpeggio (E5-E5-E5, E5-E5-E5, E5-G5-C5-D5-E5!)
    const notes = [659.25, 659.25, 659.25, 783.99, 523.25, 587.33, 659.25, 1046.5];
    notes.forEach((freq, idx) => {
      const st = t + idx * 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, st);
      gain.gain.setValueAtTime(0.18, st);
      gain.gain.exponentialRampToValueAtTime(0.001, st + 0.36);
      osc.connect(gain);
      gain.connect(master);
      osc.start(st);
      osc.stop(st + 0.38);
    });
  }

  public playGiftSentChime(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const master = this.masterGain;
    const t = ctx.currentTime;
    const notes = [587.33, 783.99, 1174.66];
    notes.forEach((freq, idx) => {
      const st = t + idx * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, st);
      gain.gain.setValueAtTime(0.16, st);
      gain.gain.exponentialRampToValueAtTime(0.001, st + 0.28);
      osc.connect(gain);
      gain.connect(master);
      osc.start(st);
      osc.stop(st + 0.3);
    });
  }

  public playGiftUnwrapAnticipation(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const master = this.masterGain;
    const t = ctx.currentTime;

    // Satin ribbon untie shimmer
    const notes = [523.25, 659.25, 783.99, 987.77];
    notes.forEach((freq, idx) => {
      const st = t + idx * 0.09;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, st);
      gain.gain.setValueAtTime(0.13, st);
      gain.gain.exponentialRampToValueAtTime(0.001, st + 0.25);
      osc.connect(gain);
      gain.connect(master);
      osc.start(st);
      osc.stop(st + 0.27);
    });
  }

  public playGiftOpenBurst(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const master = this.masterGain;
    const t = ctx.currentTime;

    // Warm lid pop whoosh + jubilant celebratory chord + shimmering coin cascade
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(360, t);
      bp.frequency.exponentialRampToValueAtTime(2400, t + 0.22);
      bp.Q.value = 1.4;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.22, t);
      nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      src.connect(bp);
      bp.connect(nGain);
      nGain.connect(master);
      src.start(t);
      src.stop(t + 0.34);
    }

    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    chord.forEach((freq, idx) => {
      const st = t + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx < 3 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, st);
      gain.gain.setValueAtTime(0.16, st);
      gain.gain.exponentialRampToValueAtTime(0.001, st + 0.55);
      osc.connect(gain);
      gain.connect(master);
      osc.start(st);
      osc.stop(st + 0.58);
    });
  }
}

export const soundFX = new ProceduralAudioEngine();
