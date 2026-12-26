/**
 * Procedural Web Audio synthesizer for workshop tools & classic engine sounds.
 * Zero external MP3 files required.
 */
class WorkshopAudio {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private engineRunning = false;

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (!enabled) this.stopEngine();
  }

  public isEnabled() {
    return this.enabled;
  }

  public playWrenchClick() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(920 + i * 240, now + i * 0.055);
      osc.frequency.exponentialRampToValueAtTime(260, now + i * 0.055 + 0.035);
      gain.gain.setValueAtTime(0.06, now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.04);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.045);
    }
  }

  public playImpactGun() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 5; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(210 + i * 22, now + i * 0.048);
      osc.frequency.exponentialRampToValueAtTime(90, now + i * 0.048 + 0.035);
      gain.gain.setValueAtTime(0.08, now + i * 0.048);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.048 + 0.04);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.048);
      osc.stop(now + i * 0.048 + 0.045);
    }
  }

  public playSprayPaint() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const bufferSize = Math.floor(ctx.sampleRate * 0.25);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.6;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2800;
    filter.Q.value = 1.1;
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.07, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.25);
  }

  public playSuccessChime() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [523.25, 659.25, 783.99];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.08, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.26);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.28);
    });
  }

  public playShiftPop() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playBeep(freq = 640, duration = 0.12) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public startEngine(soundType: 'i4' | 'v4' | 'i6' | 'v8' | 'boxer') {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.engineRunning) this.stopEngine();

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    const tOsc = ctx.createOscillator();
    const tGain = ctx.createGain();

    osc1.type = soundType === 'v8' || soundType === 'boxer' ? 'sawtooth' : 'triangle';
    osc2.type = 'sawtooth';
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    filter.Q.value = 2.4;

    tOsc.type = 'sine';
    tOsc.frequency.value = 1400;
    tGain.gain.value = 0;

    gain.gain.value = 0.04;

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    tOsc.connect(tGain);
    tGain.connect(ctx.destination);

    osc1.start();
    osc2.start();
    tOsc.start();

    this.engineOsc1 = osc1;
    this.engineOsc2 = osc2;
    this.engineFilter = filter;
    this.engineGain = gain;
    this.turboOsc = tOsc;
    this.turboGain = tGain;
    this.engineRunning = true;
  }

  public updateEngine(rpmRatio: number, soundType: 'i4' | 'v4' | 'i6' | 'v8' | 'boxer', boostBar: number) {
    if (!this.engineRunning || !this.ctx || !this.engineOsc1 || !this.engineOsc2 || !this.engineFilter || !this.engineGain) {
      return;
    }
    const r = Math.max(0, Math.min(1.15, rpmRatio));
    const baseFreq =
      soundType === 'v8' ? 42 : soundType === 'i6' ? 56 : soundType === 'boxer' ? 48 : soundType === 'v4' ? 46 : 52;
    const f1 = baseFreq + r * 145;
    const mult = soundType === 'v8' ? 1.5 : soundType === 'boxer' ? 1.25 : soundType === 'i6' ? 1.5 : 2.0;

    const now = this.ctx.currentTime;
    this.engineOsc1.frequency.setTargetAtTime(f1, now, 0.04);
    this.engineOsc2.frequency.setTargetAtTime(f1 * mult, now, 0.04);
    this.engineFilter.frequency.setTargetAtTime(280 + r * 1450, now, 0.04);
    this.engineGain.gain.setTargetAtTime(0.032 + r * 0.055, now, 0.05);

    if (this.turboOsc && this.turboGain) {
      const whine = boostBar > 0.1 && r > 0.35 ? (r - 0.35) * 0.015 * Math.min(1.6, boostBar) : 0;
      this.turboOsc.frequency.setTargetAtTime(1200 + r * 2600, now, 0.06);
      this.turboGain.gain.setTargetAtTime(whine, now, 0.06);
    }
  }

  public stopEngine() {
    if (!this.engineRunning) return;
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this.turboOsc?.stop();
    } catch {
      // ignore already stopped
    }
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineFilter = null;
    this.engineGain = null;
    this.turboOsc = null;
    this.turboGain = null;
    this.engineRunning = false;
  }
}

export const audio = new WorkshopAudio();
