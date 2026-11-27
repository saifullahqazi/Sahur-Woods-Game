import { WeaponId } from './types';

export class HorrorAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private windNode: AudioBufferSourceNode | null = null;
  private windGain: GainNode | null = null;
  private muted = false;

  public init(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.75;
    this.masterGain.connect(this.ctx.destination);

    // Pre-generate 2 seconds of noise buffer for gunshots, wind, and wood cracks
    const sampleRate = this.ctx.sampleRate;
    const len = sampleRate * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, len, sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.96300 * b1 + white * 0.2965164;
      b2 = 0.57000 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.18;
    }

    this.startForestAmbience();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.75, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private startForestAmbience(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.windNode) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 310;
    filter.Q.value = 1.4;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.12;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start();

    this.windNode = src;
    this.windGain = gain;
  }

  public updateAmbience(nearestEnemyDist: number): void {
    if (!this.ctx || !this.windGain) return;
    const tension = Math.max(0, Math.min(1, 1 - nearestEnemyDist / 26));
    this.windGain.gain.setTargetAtTime(0.11 + tension * 0.1, this.ctx.currentTime, 0.2);
  }

  /**
   * Plays the signature "Tung! Tung! Tung! Sahur!" hollow wooden kentongan knock + eerie vocal formant chant.
   * Spatialized by distance (0..45m) and stereo pan (-1..1).
   */
  public playTungTungSahur(distance: number, pan: number, stepIndex: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const maxDist = 42;
    if (distance > maxDist) return;

    const atten = Math.pow(Math.max(0, 1 - distance / maxDist), 1.65);
    if (atten < 0.02) return;

    const now = this.ctx.currentTime;
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    panner.connect(this.masterGain);

    // 1. Hollow wooden kentongan / log drum strike ("TUNG!")
    const isAccent = stepIndex % 4 === 3;
    const pitchBase = isAccent ? 228 : 196 + (stepIndex % 3) * 14;

    const drumOsc = this.ctx.createOscillator();
    drumOsc.type = 'triangle';
    drumOsc.frequency.setValueAtTime(pitchBase * 1.45, now);
    drumOsc.frequency.exponentialRampToValueAtTime(pitchBase * 0.72, now + 0.14);

    const drumBody = this.ctx.createBiquadFilter();
    drumBody.type = 'bandpass';
    drumBody.frequency.value = 460;
    drumBody.Q.value = 3.2;

    const drumGain = this.ctx.createGain();
    drumGain.gain.setValueAtTime(0.001, now);
    drumGain.gain.linearRampToValueAtTime(0.55 * atten, now + 0.006);
    drumGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    drumOsc.connect(drumBody);
    drumBody.connect(drumGain);
    drumGain.connect(panner);
    drumOsc.start(now);
    drumOsc.stop(now + 0.24);

    // Woody stick transient click
    if (this.noiseBuffer) {
      const click = this.ctx.createBufferSource();
      click.buffer = this.noiseBuffer;
      const clickFilter = this.ctx.createBiquadFilter();
      clickFilter.type = 'bandpass';
      clickFilter.frequency.value = 1350;
      clickFilter.Q.value = 4.5;
      const clickGain = this.ctx.createGain();
      clickGain.gain.setValueAtTime(0.45 * atten, now);
      clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      click.connect(clickFilter);
      clickFilter.connect(clickGain);
      clickGain.connect(panner);
      click.start(now);
      click.stop(now + 0.05);
    }

    // 2. Eerie formant voice cadence:
    // steps 0,1,2 -> "TUNG" (/u/ nasal formant)
    // step 3      -> "SA-HUR" (two-syllable /a/ -> /u/ formant)
    if (stepIndex % 4 < 3) {
      this.triggerFormantSyllable(panner, now + 0.01, 0.16, 132 + (stepIndex % 3) * 8, 340, 860, 0.26 * atten);
    } else {
      // "SA-"
      this.triggerFormantSyllable(panner, now, 0.13, 152, 720, 1180, 0.28 * atten);
      // "-HUR!"
      this.triggerFormantSyllable(panner, now + 0.135, 0.25, 168, 360, 920, 0.34 * atten, 118);
    }
  }

  private triggerFormantSyllable(
    dest: AudioNode,
    startTime: number,
    duration: number,
    pitchStart: number,
    f1Freq: number,
    f2Freq: number,
    volume: number,
    pitchEnd?: number
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(pitchStart, startTime);
    if (pitchEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(pitchEnd, startTime + duration);
    } else {
      osc.frequency.exponentialRampToValueAtTime(pitchStart * 0.88, startTime + duration);
    }

    const f1 = this.ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.value = f1Freq;
    f1.Q.value = 6.5;

    const f2 = this.ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.value = f2Freq;
    f2.Q.value = 7.5;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.001, startTime);
    env.gain.linearRampToValueAtTime(volume, startTime + 0.02);
    env.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(f1);
    osc.connect(f2);
    f1.connect(env);
    f2.connect(env);
    env.connect(dest);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  public playWeaponFire(weapon: WeaponId): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    if (weapon === 'assault_rifle' || weapon === 'pistol') {
      const isRifle = weapon === 'assault_rifle';
      if (this.noiseBuffer) {
        const noise = this.ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(isRifle ? 3400 : 2700, now);
        filter.frequency.exponentialRampToValueAtTime(320, now + (isRifle ? 0.14 : 0.11));

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(isRifle ? 0.65 : 0.55, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + (isRifle ? 0.16 : 0.12));

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        noise.start(now);
        noise.stop(now + 0.18);
      }

      // Low punch transient
      const punch = this.ctx.createOscillator();
      punch.type = 'sine';
      punch.frequency.setValueAtTime(isRifle ? 175 : 210, now);
      punch.frequency.exponentialRampToValueAtTime(45, now + 0.08);
      const pGain = this.ctx.createGain();
      pGain.gain.setValueAtTime(0.45, now);
      pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      punch.connect(pGain);
      pGain.connect(this.masterGain);
      punch.start(now);
      punch.stop(now + 0.1);
    } else if (weapon === 'baseball_bat') {
      if (this.noiseBuffer) {
        const whoosh = this.ctx.createBufferSource();
        whoosh.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(280, now);
        filter.frequency.exponentialRampToValueAtTime(750, now + 0.09);
        filter.frequency.exponentialRampToValueAtTime(200, now + 0.22);
        filter.Q.value = 1.6;
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.01, now);
        gain.gain.linearRampToValueAtTime(0.42, now + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        whoosh.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        whoosh.start(now);
        whoosh.stop(now + 0.25);
      }
    } else if (weapon === 'knife') {
      if (this.noiseBuffer) {
        const slash = this.ctx.createBufferSource();
        slash.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.setValueAtTime(1400, now);
        filter.frequency.exponentialRampToValueAtTime(4200, now + 0.08);
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.28, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        slash.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain);
        slash.start(now);
        slash.stop(now + 0.12);
      }
    }
  }

  public playEnemyKill(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Shattering hollow wooden splinter crack
    if (this.noiseBuffer) {
      const crack = this.ctx.createBufferSource();
      crack.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1600, now);
      filter.frequency.exponentialRampToValueAtTime(420, now + 0.22);
      filter.Q.value = 2.0;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.65, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      crack.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      crack.start(now);
      crack.stop(now + 0.25);
    }

    const thud = this.ctx.createOscillator();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(240, now);
    thud.frequency.exponentialRampToValueAtTime(62, now + 0.18);
    const tGain = this.ctx.createGain();
    tGain.gain.setValueAtTime(0.45, now);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    thud.connect(tGain);
    tGain.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.2);
  }

  public playPlayerHit(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // Heavy wooden bat impact thud
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.2);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.7, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playReload(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const click1 = this.ctx.createOscillator();
    click1.type = 'square';
    click1.frequency.setValueAtTime(520, now);
    click1.frequency.exponentialRampToValueAtTime(260, now + 0.04);
    const g1 = this.ctx.createGain();
    g1.gain.setValueAtTime(0.18, now);
    g1.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    click1.connect(g1);
    g1.connect(this.masterGain);
    click1.start(now);
    click1.stop(now + 0.06);

    const click2 = this.ctx.createOscillator();
    click2.type = 'square';
    click2.frequency.setValueAtTime(740, now + 0.35);
    click2.frequency.exponentialRampToValueAtTime(420, now + 0.4);
    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.001, now);
    g2.gain.setValueAtTime(0.2, now + 0.35);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.41);
    click2.connect(g2);
    g2.connect(this.masterGain);
    click2.start(now + 0.35);
    click2.stop(now + 0.42);
  }

  public playWaveHorn(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    const horn = this.ctx.createOscillator();
    horn.type = 'sawtooth';
    horn.frequency.setValueAtTime(88, now);
    horn.frequency.exponentialRampToValueAtTime(64, now + 1.1);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.25);

    horn.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    horn.start(now);
    horn.stop(now + 1.3);
  }

  public playFlashlightClick(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1250, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.03);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  public dispose(): void {
    try {
      this.windNode?.stop();
    } catch {
      // ignore if already stopped
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
