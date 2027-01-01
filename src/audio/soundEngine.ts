/**
 * Procedural Web Audio pentatonic soundscape (zero external audio files).
 * Synthesizes Guqin-like plucked strings, bronze chime harmonics,
 * bamboo tile clicks, and soft Li River mist ambience.
 */

// D Major Pentatonic scale (宫商角徵羽: D, E, F#, A, B) across 2 octaves
const PENTATONIC_HZ = [
  293.66, // D4
  329.63, // E4
  369.99, // F#4
  440.0,  // A4
  493.88, // B4
  587.33, // D5
  659.25, // E5
  739.99, // F#5
  880.0,  // A5
  987.77, // B5
  1174.66, // D6
] as const;

class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private ambienceEnabled = false;
  private ambienceNode: AudioNode | null = null;
  private ambienceGain: GainNode | null = null;
  private ambienceLfo: OscillatorNode | null = null;
  private noteCursor = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setEnabled(value: boolean): void {
    this.enabled = value;
    if (!value) {
      this.stopAmbience();
    } else if (this.ambienceEnabled) {
      this.startAmbience();
    }
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setAmbience(value: boolean): void {
    this.ambienceEnabled = value;
    if (value && this.enabled) {
      this.startAmbience();
    } else {
      this.stopAmbience();
    }
  }

  isAmbienceEnabled(): boolean {
    return this.ambienceEnabled;
  }

  /** Guqin-inspired plucked string voice. */
  private playPluck(freq: number, startOffset = 0, duration = 1.35, volume = 0.14): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + startOffset;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);

    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, now);

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.setValueAtTime(0.28, now);
    osc2Gain.gain.exponentialRampToValueAtTime(0.01, now + duration * 0.55);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(4800, freq * 6), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(320, freq * 1.4), now + duration * 0.7);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc1.connect(filter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.04);
    osc2.stop(now + duration + 0.04);
  }

  /** Crisp bamboo slip tap on tile rotation. */
  playRotate(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(290, now + 0.055);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.07, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  /** Expressive pentatonic response scaled to matched edge count. */
  playPlace(matchedCount: number, hasMismatch: boolean): void {
    if (!this.enabled) return;
    if (matchedCount === 0 && hasMismatch) {
      this.playPluck(220, 0, 0.5, 0.09);
      return;
    }

    const baseIdx = (this.noteCursor % 5) + Math.min(3, Math.floor(matchedCount / 2));
    this.noteCursor = (this.noteCursor + 1) % 10;

    const root = PENTATONIC_HZ[Math.min(PENTATONIC_HZ.length - 1, baseIdx)]!;
    this.playPluck(root, 0, 1.25, 0.13);

    if (matchedCount >= 2) {
      const fifth = PENTATONIC_HZ[Math.min(PENTATONIC_HZ.length - 1, baseIdx + 2)]!;
      this.playPluck(fifth, 0.065, 1.35, 0.1);
    }
    if (matchedCount >= 4) {
      const high = PENTATONIC_HZ[Math.min(PENTATONIC_HZ.length - 1, baseIdx + 4)]!;
      this.playPluck(high, 0.13, 1.5, 0.085);
    }
  }

  /** Ascending bronze-chime arpeggio for Perfect Fit (天衣无缝). */
  playPerfect(): void {
    if (!this.enabled) return;
    const notes = [587.33, 739.99, 880.0, 1174.66];
    notes.forEach((hz, i) => {
      this.playPluck(hz, i * 0.075, 1.9, 0.115);
    });
  }

  /** Celebratory five-note flourish for completing a vermilion quest seal. */
  playQuestComplete(): void {
    if (!this.enabled) return;
    const notes = [440.0, 587.33, 659.25, 880.0, 987.77];
    notes.forEach((hz, i) => {
      this.playPluck(hz, i * 0.065, 1.75, 0.105);
    });
  }

  /** Gentle descending pair on Undo. */
  playUndo(): void {
    if (!this.enabled) return;
    this.playPluck(493.88, 0, 0.55, 0.08);
    this.playPluck(369.99, 0.06, 0.65, 0.075);
  }

  /** Soft filtered pink-noise wind & Li River mist ambience. */
  private startAmbience(): void {
    if (this.ambienceNode) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const bufferSize = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Deterministic LCG for zero Math.random() pink-noise generation
    let seed = 0x51a7f319;
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const white = (seed / 4294967296) * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.018) * 0.35;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 540;
    filter.Q.value = 0.7;

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.14;
    lfoGain.gain.value = 210;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.gain.linearRampToValueAtTime(0.042, ctx.currentTime + 0.9);

    src.connect(filter);
    filter.connect(masterGain);
    masterGain.connect(ctx.destination);

    src.start();
    lfo.start();

    this.ambienceNode = src;
    this.ambienceGain = masterGain;
    this.ambienceLfo = lfo;
  }

  private stopAmbience(): void {
    const ctx = this.ctx;
    const node = this.ambienceNode as AudioBufferSourceNode | null;
    const gain = this.ambienceGain;
    const lfo = this.ambienceLfo;
    this.ambienceNode = null;
    this.ambienceGain = null;
    this.ambienceLfo = null;

    if (!node || !gain || !ctx) return;
    try {
      const now = ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
      gain.gain.linearRampToValueAtTime(0.0001, now + 0.35);
      node.stop(now + 0.4);
      lfo?.stop(now + 0.4);
    } catch {
      // Already stopped
    }
  }
}

export const soundEngine = new SoundEngine();
