/**
 * Procedural Web Audio API documentary soundscape:
 * - Subtle dark forensic room tone / low cello-like drone
 * - Crisp mechanical relay clicks when international transfer arcs ignite
 * Zero external audio files.
 */
export class DocumentaryAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private enabled = false;

  public toggle(): boolean {
    if (this.enabled) {
      this.disable();
    } else {
      this.enable();
    }
    return this.enabled;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private enable(): void {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new AudioCtx();

        const master = this.ctx.createGain();
        master.gain.value = 0.0;
        master.connect(this.ctx.destination);
        this.masterGain = master;

        // Low-pass filter for warm documentary sub-atmosphere
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 185;
        filter.Q.value = 1.4;
        filter.connect(master);

        const osc1 = this.ctx.createOscillator();
        osc1.type = 'sawtooth';
        osc1.frequency.value = 55.0; // Low A1 tension bed

        const osc2 = this.ctx.createOscillator();
        osc2.type = 'triangle';
        osc2.frequency.value = 82.41; // E2 fifth harmonic

        const g1 = this.ctx.createGain();
        g1.gain.value = 0.14;
        const g2 = this.ctx.createGain();
        g2.gain.value = 0.08;

        osc1.connect(g1).connect(filter);
        osc2.connect(g2).connect(filter);

        osc1.start();
        osc2.start();
        this.droneOsc1 = osc1;
        this.droneOsc2 = osc2;
      }

      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (this.masterGain && this.ctx) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
        this.masterGain.gain.linearRampToValueAtTime(0.32, now + 0.6);
      }
      this.enabled = true;
    } catch {
      this.enabled = false;
    }
  }

  private disable(): void {
    this.enabled = false;
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
      this.masterGain.gain.linearRampToValueAtTime(0.0, now + 0.25);
    }
  }

  public triggerRelayTick(isSwift = false): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isSwift ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(isSwift ? 640 : 420, now);
    osc.frequency.exponentialRampToValueAtTime(isSwift ? 190 : 120, now + 0.065);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isSwift ? 0.16 : 0.09, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public dispose(): void {
    this.enabled = false;
    try {
      this.droneOsc1?.stop();
      this.droneOsc2?.stop();
      void this.ctx?.close();
    } catch {
      // ignore cleanup error
    }
    this.ctx = null;
    this.masterGain = null;
    this.droneOsc1 = null;
    this.droneOsc2 = null;
  }
}
