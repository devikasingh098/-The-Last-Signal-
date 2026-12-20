import { LevelId, SoundPrefs } from './types';

/**
 * Procedural Web Audio soundtrack & SFX engine.
 * Never autoplays before a user gesture calls unlock().
 */
class IslandAudioEngine {
  private ctx: AudioContext | null = null;
  private prefs: SoundPrefs = { music: true, sfx: true };
  private musicTimer: number | null = null;
  private ambientTimer: number | null = null;
  private musicStep = 0;
  private currentTheme: 'beach' | 'forest' | 'lake' | 'cabin' | 'tower' = 'beach';
  private active = false;
  private waterGain: GainNode | null = null;
  private staticGain: GainNode | null = null;
  private staticSource: AudioBufferSourceNode | null = null;

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.active) {
      this.active = true;
      this.startLoops();
    }
    this.updateAmbientLevels();
  }

  public setPrefs(prefs: SoundPrefs): void {
    this.prefs = prefs;
    this.updateAmbientLevels();
  }

  public setLevel(levelId: LevelId): void {
    const map: Record<LevelId, 'beach' | 'forest' | 'lake' | 'cabin' | 'tower'> = {
      1: 'beach',
      2: 'forest',
      3: 'lake',
      4: 'cabin',
      5: 'tower',
    };
    this.currentTheme = map[levelId];
    this.updateAmbientLevels();
  }

  private startLoops(): void {
    if (!this.ctx) return;

    // Gentle ocean / lake filtered noise bed
    const bufSize = this.ctx.sampleRate * 3;
    const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let b0 = 0;
    for (let i = 0; i < bufSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.992 * b0 + white * 0.08;
      data[i] = b0 * 0.6;
    }

    const noiseSrc = this.ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    noiseSrc.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 380;

    const gain = this.ctx.createGain();
    gain.gain.value = 0;

    noiseSrc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noiseSrc.start();
    this.waterGain = gain;

    // Gentle pentatonic island marimba motif
    const scales: Record<string, number[]> = {
      beach: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25],
      forest: [293.66, 329.63, 392.0, 440.0, 493.88, 587.33],
      lake: [329.63, 392.0, 440.0, 493.88, 587.33, 659.25],
      cabin: [246.94, 293.66, 329.63, 369.99, 440.0, 493.88],
      tower: [261.63, 329.63, 392.0, 493.88, 523.25, 659.25],
    };

    const pattern = [0, 2, 3, 1, 4, 2, 5, 3, 2, 0, 3, 4, 1, 2, 0, -1];
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.prefs.music || this.ctx.state !== 'running') return;
      const scale = scales[this.currentTheme] ?? scales.beach;
      const idx = pattern[this.musicStep % pattern.length];
      this.musicStep++;
      if (idx < 0) return;

      const freq = scale[idx % scale.length];
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = this.currentTheme === 'tower' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.032, now + 0.04);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);

      osc.connect(env);
      env.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 1.4);

      // Soft harmony bass every 4 beats
      if (this.musicStep % 4 === 1) {
        const bass = this.ctx.createOscillator();
        const bEnv = this.ctx.createGain();
        bass.type = 'sine';
        bass.frequency.setValueAtTime(scale[0] * 0.5, now);
        bEnv.gain.setValueAtTime(0.0001, now);
        bEnv.gain.linearRampToValueAtTime(0.025, now + 0.12);
        bEnv.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);
        bass.connect(bEnv);
        bEnv.connect(this.ctx.destination);
        bass.start(now);
        bass.stop(now + 2.25);
      }
    }, 680);

    // Periodic bird chirps on sunlit island levels
    this.ambientTimer = window.setInterval(() => {
      if (!this.ctx || !this.prefs.sfx || this.ctx.state !== 'running') return;
      if (this.currentTheme === 'tower') return;
      if (Math.random() > 0.55) return;
      this.playBirdChirp();
    }, 4800);
  }

  private updateAmbientLevels(): void {
    if (!this.ctx || !this.waterGain) return;
    const target =
      this.prefs.music && (this.currentTheme === 'beach' || this.currentTheme === 'lake')
        ? 0.055
        : this.prefs.music
          ? 0.014
          : 0;
    this.waterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.35);
  }

  public setRadioStatic(clarity: number): void {
    // clarity 0 = loud static, 1 = clean signal
    if (!this.ctx || !this.prefs.sfx) {
      if (this.staticGain && this.ctx) {
        this.staticGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      }
      return;
    }
    if (!this.staticSource) {
      const len = this.ctx.sampleRate * 1.5;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = Math.random() * 2 - 1;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800;
      bp.Q.value = 0.8;

      const g = this.ctx.createGain();
      g.gain.value = 0;
      src.connect(bp);
      bp.connect(g);
      g.connect(this.ctx.destination);
      src.start();
      this.staticSource = src;
      this.staticGain = g;
    }
    if (this.staticGain) {
      const clamped = Math.max(0, Math.min(1, clarity));
      this.staticGain.gain.setTargetAtTime((1 - clamped) * 0.032, this.ctx.currentTime, 0.08);
    }
  }

  public stopRadioStatic(): void {
    if (this.staticGain && this.ctx) {
      this.staticGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
  }

  private playBirdChirp(): void {
    if (!this.ctx || !this.prefs.sfx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    const base = 1800 + Math.random() * 600;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.35, now + 0.07);
    osc.frequency.exponentialRampToValueAtTime(base * 0.92, now + 0.14);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.022, now + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(env);
    env.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playPickup(): void {
    if (!this.ctx || !this.prefs.sfx) return;
    const notes = [523.25, 659.25, 783.99];
    const now = this.ctx.currentTime;
    notes.forEach((f, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.055);
      env.gain.setValueAtTime(0.0001, now + i * 0.055);
      env.gain.linearRampToValueAtTime(0.08, now + i * 0.055 + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.055 + 0.22);
      osc.connect(env);
      env.connect(this.ctx.destination);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.24);
    });
  }

  public playClue(): void {
    if (!this.ctx || !this.prefs.sfx) return;
    const notes = [440, 554.37, 659.25, 880];
    const now = this.ctx.currentTime;
    notes.forEach((f, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.08);
      env.gain.setValueAtTime(0.0001, now + i * 0.08);
      env.gain.linearRampToValueAtTime(0.065, now + i * 0.08 + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.08 + 0.45);
      osc.connect(env);
      env.connect(this.ctx.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.48);
    });
  }

  public playRadioPing(): void {
    if (!this.ctx || !this.prefs.sfx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(990, now + 0.12);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.06, now + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
    osc.connect(env);
    env.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.58);
  }

  public playClick(): void {
    if (!this.ctx || !this.prefs.sfx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.06);
    env.gain.setValueAtTime(0.05, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    osc.connect(env);
    env.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playStep(): void {
    if (!this.ctx || !this.prefs.sfx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110 + Math.random() * 25, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.045);
    env.gain.setValueAtTime(0.018, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    osc.connect(env);
    env.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public playSuccess(): void {
    if (!this.ctx || !this.prefs.sfx) return;
    const notes = [392.0, 493.88, 587.33, 783.99, 987.77];
    const now = this.ctx.currentTime;
    notes.forEach((f, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.09);
      env.gain.setValueAtTime(0.0001, now + i * 0.09);
      env.gain.linearRampToValueAtTime(0.085, now + i * 0.09 + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.09 + 0.52);
      osc.connect(env);
      env.connect(this.ctx.destination);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.55);
    });
  }

  public destroy(): void {
    if (this.musicTimer !== null) window.clearInterval(this.musicTimer);
    if (this.ambientTimer !== null) window.clearInterval(this.ambientTimer);
    this.stopRadioStatic();
  }
}

export const audioEngine = new IslandAudioEngine();
