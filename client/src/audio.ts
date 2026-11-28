/**
 * Lightweight procedural Web Audio engine & Australian English speech narration.
 * Zero external audio files needed — works instantaneously and cleanly pauses/fades during cutscenes.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private bgmGain: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private muted = false;
  private voiceEnabled = true;
  private footstepCooldown = 0;

  // Warm Sydney morning C-major pentatonic melody (frequencies in Hz)
  private readonly melody = [
    523.25, 659.25, 783.99, 659.25,
    587.33, 659.25, 523.25, 392.0,
    440.0, 523.25, 659.25, 587.33,
    523.25, 392.0, 440.0, 523.25,
  ];

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.85;
      this.masterGain.connect(this.ctx.destination);

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = 0.22;
      this.bgmGain.connect(this.masterGain);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    if (this.bgmTimer === null) {
      this.startBgmLoop();
    }
  }

  private startBgmLoop(): void {
    const playStep = () => {
      if (!this.ctx || !this.bgmGain || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const freq = this.melody[this.bgmStep % this.melody.length];

      // Gentle marimba/kalimba morning note
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(0.18, now + 0.025);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

      osc.connect(env);
      env.connect(this.bgmGain);
      osc.start(now);
      osc.stop(now + 0.45);

      // Soft bass pulse every 4 beats
      if (this.bgmStep % 4 === 0) {
        const bass = this.ctx.createOscillator();
        const bassEnv = this.ctx.createGain();
        bass.type = 'sine';
        const bassNote = this.bgmStep % 8 === 0 ? 130.81 : 196.0;
        bass.frequency.setValueAtTime(bassNote, now);
        bassEnv.gain.setValueAtTime(0.0001, now);
        bassEnv.gain.exponentialRampToValueAtTime(0.14, now + 0.05);
        bassEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
        bass.connect(bassEnv);
        bassEnv.connect(this.bgmGain);
        bass.start(now);
        bass.stop(now + 0.95);
      }

      // Occasional cheerful morning bird chirp
      if (this.bgmStep % 12 === 7) {
        this.playBirdChirp(now + 0.15);
      }

      this.bgmStep += 1;
    };

    playStep();
    this.bgmTimer = window.setInterval(playStep, 430);
  }

  private playBirdChirp(startTime: number): void {
    if (!this.ctx || !this.bgmGain) return;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1950, startTime);
    osc.frequency.exponentialRampToValueAtTime(2750, startTime + 0.07);
    osc.frequency.exponentialRampToValueAtTime(2150, startTime + 0.14);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(0.055, startTime + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.16);

    osc.connect(env);
    env.connect(this.bgmGain);
    osc.start(startTime);
    osc.stop(startTime + 0.18);
  }

  fadeBgm(dimmed: boolean): void {
    if (!this.ctx || !this.bgmGain) return;
    const now = this.ctx.currentTime;
    const target = dimmed ? 0.035 : 0.22;
    this.bgmGain.gain.cancelScheduledValues(now);
    this.bgmGain.gain.setValueAtTime(this.bgmGain.gain.value, now);
    this.bgmGain.gain.linearRampToValueAtTime(target, now + 0.35);
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setValueAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime);
    }
    return this.muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleVoice(): boolean {
    this.voiceEnabled = !this.voiceEnabled;
    if (!this.voiceEnabled) {
      this.stopNarration();
    }
    return this.voiceEnabled;
  }

  isVoiceEnabled(): boolean {
    return this.voiceEnabled;
  }

  playFootstep(dt: number): void {
    this.footstepCooldown -= dt;
    if (this.footstepCooldown > 0 || !this.ctx || !this.masterGain || this.muted) return;
    this.footstepCooldown = 0.33;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145 + Math.random() * 25, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.045);

    env.gain.setValueAtTime(0.06, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);

    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  playSuccessChime(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const now = this.ctx.currentTime;
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.085;
      osc.frequency.setValueAtTime(freq, t);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(0.24, t + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
      osc.connect(env);
      env.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.34);
    });
  }

  playWarningTone(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [340, 255].forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sawtooth';
      const t = now + i * 0.16;
      osc.frequency.setValueAtTime(freq, t);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.14, t + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      osc.connect(env);
      env.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.22);
    });
  }

  playCarHorn(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [415, 520].forEach((freq) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.12, now + 0.03);
      env.gain.linearRampToValueAtTime(0.1, now + 0.32);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
      osc.connect(env);
      env.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.46);
    });
  }

  playVictoryFanfare(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5];
    const times = [0, 0.11, 0.22, 0.34, 0.5, 0.62];
    const now = this.ctx.currentTime;
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + times[i];
      osc.frequency.setValueAtTime(freq, t);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(0.28, t + 0.025);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      osc.connect(env);
      env.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  speakAustralian(text: string): void {
    if (!this.voiceEnabled || this.muted || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-AU';
      utterance.rate = 0.98;
      utterance.pitch = 1.02;

      const voices = window.speechSynthesis.getVoices();
      const auVoice =
        voices.find((v) => v.lang.toLowerCase() === 'en-au') ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en-au')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('en-gb'));
      if (auVoice) {
        utterance.voice = auVoice;
      }
      window.speechSynthesis.speak(utterance);
    } catch {
      // SpeechSynthesis unavailable or blocked — subtitles remain crisp and readable
    }
  }

  stopNarration(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }
}
