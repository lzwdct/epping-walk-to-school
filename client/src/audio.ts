/**
 * Game Audio Manager:
 * - Plays joyful Google Lyria-002 morning walk BGM (`/assets/audio/morning-walk-bgm.mp3`)
 *   with smooth fade-out during Veo 3.1 cutscenes and fade-in when walking resumes.
 * - Lightweight Web Audio SFX for warm, kid-friendly game feedback.
 */
class GameAudio {
  private ctx: AudioContext | null = null;
  private bgm: HTMLAudioElement | null = null;
  private bgmFadeRaf = 0;
  private bgmTargetVol = 0.28;
  private _muted = false;

  public get muted(): boolean {
    return this._muted;
  }

  public set muted(val: boolean) {
    this._muted = val;
    if (this.bgm) {
      this.bgm.muted = val;
      if (!val && this.bgm.paused && this.bgmTargetVol > 0) {
        void this.bgm.play().catch(() => {});
      }
    }
  }

  private ensureContext(): AudioContext | null {
    if (this._muted) return null;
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

  private ensureBgm(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    if (!this.bgm) {
      const el = new Audio('/assets/audio/morning-walk-bgm.mp3?v=v4-lyria');
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0;
      el.muted = this._muted;
      this.bgm = el;
    }
    return this.bgm;
  }

  private rampBgmVolume(target: number, durationMs = 600): void {
    const el = this.ensureBgm();
    if (!el) return;
    cancelAnimationFrame(this.bgmFadeRaf);
    this.bgmTargetVol = target;

    if (target > 0 && el.paused && !this._muted) {
      void el.play().catch(() => {});
    }

    const startVol = el.volume;
    const startTime = performance.now();
    const step = (now: number): void => {
      const t = Math.min(1, (now - startTime) / Math.max(1, durationMs));
      el.volume = Math.max(0, Math.min(1, startVol + (target - startVol) * t));
      if (t < 1) {
        this.bgmFadeRaf = requestAnimationFrame(step);
      } else if (target <= 0.001) {
        el.pause();
      }
    };
    this.bgmFadeRaf = requestAnimationFrame(step);
  }

  public startBgm(): void {
    this.ensureBgm();
    this.rampBgmVolume(0.28, 900);
  }

  public fadeBgmForCutscene(): void {
    this.rampBgmVolume(0.0, 400);
  }

  public resumeBgmAfterCutscene(): void {
    this.rampBgmVolume(0.28, 800);
  }

  public unlock(): void {
    this.ensureContext();
    this.ensureBgm();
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
