class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;

  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
  }

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.08,
    endFreq?: number,
    delay = 0
  ) {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  public move() {
    this.playTone(260, 0.035, 'triangle', 0.035, 220);
  }

  public rotate() {
    this.playTone(420, 0.055, 'sine', 0.055, 560);
  }

  public softDrop() {
    this.playTone(180, 0.03, 'triangle', 0.03, 140);
  }

  public hardDrop() {
    this.playTone(170, 0.09, 'sawtooth', 0.075, 65);
    this.playTone(95, 0.11, 'sine', 0.09, 45);
  }

  public hold() {
    this.playTone(340, 0.07, 'sine', 0.05, 510);
  }

  public lock() {
    this.playTone(145, 0.05, 'triangle', 0.045, 95);
  }

  public lineClear(lines: number) {
    const baseNotes = [523.25, 659.25, 783.99, 1046.5];
    const count = Math.min(4, Math.max(1, lines));
    for (let i = 0; i < count; i++) {
      this.playTone(baseNotes[i], 0.16, 'triangle', 0.075, baseNotes[i] * 1.03, i * 0.045);
    }
  }

  public levelUp() {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, idx) => {
      this.playTone(freq, 0.14, 'sine', 0.07, undefined, idx * 0.06);
    });
  }

  public gameOver() {
    const notes = [392, 349.23, 311.13, 261.63];
    notes.forEach((freq, idx) => {
      this.playTone(freq, 0.22, 'sawtooth', 0.05, freq * 0.96, idx * 0.11);
    });
  }
}

export const sound = new SoundEngine();
