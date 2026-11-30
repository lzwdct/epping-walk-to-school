/**
 * Game Audio Manager:
 * - Plays joyful Google Lyria-002 morning walk BGM (`/assets/audio/morning-walk-bgm.mp3?v=v4-lyria`)
 *   with smooth fade-out during Veo 3.1 cutscenes and fade-in when walking resumes.
 * - Lightweight Web Audio SFX for warm, kid-friendly arcade game feedback.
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
    delaySec = 0,
    endFreq?: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.025);
  }

  private playNoiseBurst(
    durationSec: number,
    volume: number,
    filterType: BiquadFilterType,
    filterFreq: number,
    delaySec = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + durationSec + 0.02);
  }

  public playStep(): void {
    this.playTone(150 + Math.random() * 25, 0.05, 'triangle', 0.03);
  }

  public playJump(): void {
    this.playTone(280, 0.16, 'sine', 0.12, 0, 620);
    this.playTone(420, 0.11, 'triangle', 0.06, 0.03, 740);
  }

  public playLand(): void {
    this.playTone(165, 0.09, 'triangle', 0.09, 0, 72);
  }

  public playStarCollect(combo = 1): void {
    const clamped = Math.max(1, Math.min(8, combo));
    const base = 587.33 * Math.pow(1.06, clamped - 1);
    this.playTone(base, 0.13, 'triangle', 0.13, 0);
    this.playTone(base * 1.25, 0.18, 'sine', 0.12, 0.055);
  }

  public playSplash(): void {
    this.playNoiseBurst(0.22, 0.12, 'bandpass', 1100, 0);
    this.playTone(340, 0.15, 'sine', 0.08, 0.02, 160);
  }

  public playShield(): void {
    this.playTone(392, 0.18, 'sine', 0.12, 0, 587.33);
    this.playTone(783.99, 0.24, 'triangle', 0.09, 0.05, 880);
  }

  public playMagpieAlert(): void {
    this.playTone(960, 0.11, 'sawtooth', 0.09, 0, 1280);
    this.playTone(1240, 0.12, 'sawtooth', 0.09, 0.13, 860);
    this.playTone(1040, 0.14, 'triangle', 0.09, 0.27, 1380);
  }

  public playPhotoSnap(): void {
    this.playNoiseBurst(0.06, 0.14, 'highpass', 2200, 0);
    this.playTone(1320, 0.07, 'sine', 0.09, 0.03);
    this.playTone(1760, 0.12, 'triangle', 0.08, 0.09);
  }

  public playLookCheck(): void {
    this.playTone(523.25, 0.11, 'sine', 0.11, 0);
    this.playTone(659.25, 0.11, 'sine', 0.11, 0.09);
    this.playTone(987.77, 0.18, 'triangle', 0.12, 0.18);
  }

  public playHeartLoss(): void {
    this.playTone(280, 0.16, 'sawtooth', 0.12, 0, 185);
    this.playTone(190, 0.24, 'triangle', 0.13, 0.13, 110);
  }

  public playCheckpoint(): void {
    this.playTone(440, 0.11, 'triangle', 0.1, 0);
    this.playTone(554.37, 0.11, 'triangle', 0.1, 0.08);
    this.playTone(659.25, 0.2, 'sine', 0.11, 0.16);
  }

  public playRankFanfare(): void {
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    chord.forEach((freq, idx) => {
      this.playTone(freq, 0.34, 'triangle', 0.13, idx * 0.085);
    });
  }

  public playGdayBell(): void {
    this.playTone(1174.66, 0.15, 'sine', 0.12, 0);
    this.playTone(1567.98, 0.26, 'sine', 0.13, 0.08);
  }

  public playTrainHorn(): void {
    // Classic Sydney two-tone rail chime horn
    this.playTone(311.13, 0.42, 'sawtooth', 0.08, 0);
    this.playTone(392.0, 0.42, 'triangle', 0.1, 0);
    this.playTone(311.13, 0.28, 'sawtooth', 0.07, 0.46);
    this.playTone(466.16, 0.28, 'triangle', 0.09, 0.46);
  }

  public playCarBeep(): void {
    this.playTone(440, 0.09, 'square', 0.055, 0);
    this.playTone(554.37, 0.09, 'square', 0.055, 0);
    this.playTone(440, 0.09, 'square', 0.055, 0.13);
    this.playTone(554.37, 0.09, 'square', 0.055, 0.13);
  }

  public playThunder(): void {
    this.playNoiseBurst(0.75, 0.11, 'lowpass', 240, 0.05);
    this.playTone(72, 0.65, 'sine', 0.09, 0.08, 38);
  }

  public playBlockBonk(): void {
    this.playTone(220, 0.09, 'square', 0.11, 0, 520);
    this.playTone(587.33, 0.11, 'triangle', 0.12, 0.05, 880);
  }

  public playPowerUp(): void {
    const notes = [392.0, 493.88, 587.33, 783.99, 987.77, 1174.66];
    notes.forEach((f, idx) => {
      this.playTone(f, 0.14, 'triangle', 0.12, idx * 0.055);
    });
  }

  public playSpringBounce(): void {
    this.playTone(210, 0.28, 'sine', 0.15, 0, 960);
    this.playTone(320, 0.22, 'triangle', 0.1, 0.04, 1180);
  }

  public playBoostPad(): void {
    this.playNoiseBurst(0.24, 0.1, 'bandpass', 1800, 0);
    this.playTone(440, 0.22, 'sawtooth', 0.08, 0, 1120);
    this.playTone(659.25, 0.26, 'triangle', 0.11, 0.04, 1318.5);
  }

  public playRingCollect(combo = 1): void {
    const pitchBoost = Math.pow(1.04, Math.min(8, Math.max(0, combo - 1)));
    this.playTone(1318.5 * pitchBoost, 0.11, 'sine', 0.11, 0);
    this.playTone(1975.5 * pitchBoost, 0.18, 'sine', 0.1, 0.045);
  }

  public playObstacleBump(): void {
    this.playTone(240, 0.14, 'triangle', 0.12, 0, 110);
    this.playTone(520, 0.1, 'sine', 0.07, 0.05, 290);
    this.playTone(680, 0.11, 'sine', 0.06, 0.1, 360);
  }

  public playDoubleJump(): void {
    this.playTone(460, 0.14, 'sine', 0.12, 0, 920);
    this.playTone(680, 0.14, 'triangle', 0.09, 0.04, 1160);
  }

  public playFeverStart(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
    notes.forEach((f, i) => {
      this.playTone(f, 0.22, 'triangle', 0.13, i * 0.05);
      this.playTone(f * 1.5, 0.16, 'sine', 0.06, i * 0.05 + 0.02);
    });
  }

  public playStyleHoop(): void {
    const harp = [587.33, 739.99, 880.0, 1174.66, 1479.98];
    harp.forEach((f, i) => {
      this.playTone(f, 0.2, 'sine', 0.12, i * 0.045);
    });
  }

  public playBallKick(): void {
    this.playTone(180, 0.11, 'triangle', 0.16, 0, 65);
    this.playNoiseBurst(0.08, 0.12, 'bandpass', 720, 0);
    this.playTone(523.25, 0.14, 'sine', 0.1, 0.08, 783.99);
  }

  public playKoalaChirp(): void {
    this.playTone(880, 0.09, 'sine', 0.11, 0, 1180);
    this.playTone(1046.5, 0.14, 'triangle', 0.12, 0.09, 1480);
  }

  public playHighFive(): void {
    this.playNoiseBurst(0.07, 0.15, 'highpass', 1500, 0);
    this.playTone(659.25, 0.12, 'triangle', 0.12, 0.04);
    this.playTone(987.77, 0.18, 'sine', 0.12, 0.11);
  }

  public playBakeryBoost(): void {
    this.playTone(440, 0.12, 'triangle', 0.12, 0);
    this.playTone(554.37, 0.12, 'triangle', 0.12, 0.07);
    this.playTone(659.25, 0.14, 'triangle', 0.13, 0.14);
    this.playTone(880, 0.22, 'sine', 0.13, 0.21);
  }

  public playScooterOllie(): void {
    this.playTone(330, 0.12, 'sawtooth', 0.08, 0, 780);
    this.playTone(587.33, 0.14, 'triangle', 0.12, 0.05, 1174.66);
    this.playTone(1318.5, 0.18, 'sine', 0.1, 0.11);
  }

  public playAussieCrossingBeep(): void {
    // Authentic Sydney PB/5 pedestrian crossing sound: low metallic "tok!" + cheerful rapid "bip-bip-bip-bip-bip!"
    this.playTone(190, 0.06, 'triangle', 0.15, 0, 110);
    const bips = [0.09, 0.19, 0.29, 0.39, 0.49];
    bips.forEach((delay) => {
      this.playTone(2350, 0.055, 'sine', 0.095, delay, 1950);
    });
  }

  public playRedCoinTick(count: number): void {
    const scale = [523.25, 587.33, 659.25, 783.99, 1046.5];
    const f = scale[Math.min(scale.length - 1, Math.max(0, count - 1))];
    this.playTone(f, 0.16, 'triangle', 0.14, 0);
    this.playTone(f * 1.5, 0.2, 'sine', 0.1, 0.06);
  }

  public playBalloonPop(): void {
    this.playNoiseBurst(0.055, 0.18, 'bandpass', 1650, 0);
    this.playTone(620, 0.06, 'sine', 0.11, 0, 180);
  }

  public playDogBarkHappy(): void {
    this.playTone(460, 0.09, 'sawtooth', 0.08, 0, 620);
    this.playTone(520, 0.11, 'triangle', 0.11, 0.13, 760);
    this.playTone(680, 0.14, 'sine', 0.09, 0.25, 880);
  }

  public playEcoDunk(): void {
    this.playTone(493.88, 0.11, 'triangle', 0.12, 0);
    this.playTone(659.25, 0.12, 'triangle', 0.12, 0.08);
    this.playTone(987.77, 0.22, 'sine', 0.13, 0.16);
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
