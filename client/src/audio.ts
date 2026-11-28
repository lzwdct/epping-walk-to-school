/**
 * Lightweight Web Audio synthesizer for warm, kid-friendly game SFX.
 * Zero external audio assets required; respects user mute toggle.
 */
class GameAudio {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    delaySec = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public playStep(): void {
    this.playTone(150 + Math.random() * 25, 0.05, 'triangle', 0.03);
  }

  public playQuestTrigger(): void {
    this.playTone(523.25, 0.16, 'sine', 0.12, 0);
    this.playTone(659.25, 0.22, 'sine', 0.12, 0.1);
  }

  public playSafeSuccess(): void {
    this.playTone(523.25, 0.14, 'triangle', 0.14, 0);
    this.playTone(659.25, 0.14, 'triangle', 0.14, 0.09);
    this.playTone(783.99, 0.24, 'triangle', 0.15, 0.18);
  }

  public playWarning(): void {
    this.playTone(260, 0.18, 'sawtooth', 0.11, 0);
    this.playTone(195, 0.28, 'sawtooth', 0.11, 0.16);
  }

  public playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.28, 'triangle', 0.15, idx * 0.11);
    });
  }
}

export const gameAudio = new GameAudio();
