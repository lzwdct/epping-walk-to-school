import { ALL_SCENARIOS } from './scenarios';
import type { ScenarioDef } from './types';

/**
 * Fullscreen Cinematic Cutscene Player:
 * - Preloads `/assets/cutscenes/<id>.mp4?v=v5-all-veo31-glb` (`preload="auto"`, `playsinline`).
 * - Plays real MP4 `<video>` fullscreen with mute/unmute, progress bar, subtitles, and Skip [ESC].
 * - Automatically falls back to an animated Canvas storyboard + Australian English Web Speech (`en-AU`)
 *   ONLY if the MP4 fails to load.
 *
 * CRITICAL PLAYTEST UX GUARANTEE:
 * - NEVER shows any choice buttons while the cutscene or voice narration is playing.
 * - Resolves ONLY when:
 *   (a) The `<video>` fires `ended`, OR
 *   (b) Fallback storyboard completes BOTH its visual duration AND `speechSynthesis` finishes speaking, OR
 *   (c) The player explicitly clicks Skip Cutscene or presses `Escape`.
 */
export class CutscenePlayer {
  private readonly overlay: HTMLElement;
  private readonly videoEl: HTMLVideoElement;
  private readonly canvasEl: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly speakerEl: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly subtitleEl: HTMLElement;
  private readonly progressFill: HTMLElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly skipBtn: HTMLButtonElement;
  private readonly audioHintEl: HTMLElement;

  private readonly preloadedVideos = new Map<string, HTMLVideoElement>();
  private readonly customVideoUrls = new Map<string, string>();
  private muted = false;
  private activeCleanup: (() => void) | null = null;
  private activeResolve: (() => void) | null = null;
  private isPlaying = false;

  constructor() {
    this.overlay = this.requireEl('cutscene-overlay');
    this.videoEl = this.requireEl('cutscene-video') as HTMLVideoElement;
    this.canvasEl = this.requireEl('cutscene-canvas') as HTMLCanvasElement;
    const ctx = this.canvasEl.getContext('2d');
    if (!ctx) throw new Error('Cutscene fallback canvas context missing.');
    this.ctx = ctx;

    this.speakerEl = this.requireEl('cutscene-speaker');
    this.titleEl = this.requireEl('cutscene-title');
    this.subtitleEl = this.requireEl('cutscene-subtitle');
    this.progressFill = this.requireEl('cutscene-progress-fill');
    this.muteBtn = this.requireEl('cutscene-mute-btn') as HTMLButtonElement;
    this.skipBtn = this.requireEl('cutscene-skip-btn') as HTMLButtonElement;
    this.audioHintEl = this.requireEl('cutscene-audio-hint');

    this.videoEl.playsInline = true;
    this.videoEl.setAttribute('playsinline', '');
    this.videoEl.setAttribute('webkit-playsinline', '');

    this.muteBtn.addEventListener('click', () => this.toggleMute());
    this.skipBtn.addEventListener('click', () => this.skip());
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.isPlaying) {
        e.preventDefault();
        this.skip();
      }
    });
  }

  private requireEl(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Missing required DOM element #${id}`);
    return el;
  }

  private static readonly ASSET_VERSION = 'v5-all-veo31-glb';

  /**
   * Warm-preload all 9 cutscene MP4 files in background so transitions are snappy.
   */
  public preloadAll(): void {
    for (const s of ALL_SCENARIOS) {
      const v = document.createElement('video');
      v.src = `/assets/cutscenes/${s.videoFile}?v=${CutscenePlayer.ASSET_VERSION}`;
      v.preload = 'auto';
      v.playsInline = true;
      v.muted = true;
      v.load();
      this.preloadedVideos.set(s.id, v);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): void {
    this.muted = !this.muted;
    this.videoEl.muted = this.muted;
    this.updateMuteButton();
    if (this.muted && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.audioHintEl.classList.add('hidden');
  }

  private updateMuteButton(): void {
    this.muteBtn.textContent = this.muted ? '🔇 Unmute Audio' : '🔊 Sound On';
  }

  public skip(): void {
    if (!this.isPlaying) return;
    this.finishCurrent();
  }

  private finishCurrent(): void {
    if (!this.isPlaying) return;
    this.isPlaying = false;

    if (this.activeCleanup) {
      const cleanup = this.activeCleanup;
      this.activeCleanup = null;
      cleanup();
    }

    this.overlay.classList.add('hidden');
    this.audioHintEl.classList.add('hidden');

    if (this.activeResolve) {
      const resolve = this.activeResolve;
      this.activeResolve = null;
      resolve();
    }
  }

  public play(scenario: ScenarioDef): Promise<void> {
    // Cancel any stale cutscene cleanly
    if (this.isPlaying) {
      this.finishCurrent();
    }

    return new Promise<void>((resolve) => {
      this.isPlaying = true;
      this.activeResolve = resolve;

      this.speakerEl.textContent = scenario.speaker;
      this.titleEl.textContent = scenario.title;
      this.subtitleEl.textContent = scenario.subtitleLines[0] ?? '';
      this.progressFill.style.width = '0%';
      this.audioHintEl.classList.add('hidden');
      this.updateMuteButton();
      this.overlay.classList.remove('hidden');

      this.tryPlayMp4(scenario);
    });
  }

  public setCustomVideoUrl(scenarioId: string, objectUrl: string): void {
    this.customVideoUrls.set(scenarioId, objectUrl);
  }

  private tryPlayMp4(scenario: ScenarioDef): void {
    const srcUrl =
      this.customVideoUrls.get(scenario.id) ??
      `/assets/cutscenes/${scenario.videoFile}?v=${CutscenePlayer.ASSET_VERSION}`;
    let settled = false;
    let rafId = 0;

    this.videoEl.classList.remove('hidden');
    this.canvasEl.classList.add('hidden');

    const stopVideoListeners = (): void => {
      cancelAnimationFrame(rafId);
      this.videoEl.onended = null;
      this.videoEl.onerror = null;
      this.videoEl.oncanplay = null;
      this.videoEl.pause();
    };

    const fallback = (): void => {
      if (settled || !this.isPlaying) return;
      settled = true;
      stopVideoListeners();
      this.playFallbackStoryboard(scenario);
    };

    this.activeCleanup = () => {
      settled = true;
      stopVideoListeners();
    };

    this.videoEl.pause();
    this.videoEl.src = srcUrl;
    this.videoEl.currentTime = 0;
    this.videoEl.preload = 'auto';
    this.videoEl.muted = this.muted;

    const loadTimeout = window.setTimeout(() => {
      if (!settled && this.videoEl.readyState < 2) {
        fallback();
      }
    }, 12000);

    const clearAll = (): void => {
      window.clearTimeout(loadTimeout);
      stopVideoListeners();
    };

    this.activeCleanup = () => {
      settled = true;
      clearAll();
    };

    this.videoEl.onerror = () => {
      window.clearTimeout(loadTimeout);
      fallback();
    };

    this.videoEl.onended = () => {
      if (settled || !this.isPlaying) return;
      settled = true;
      window.clearTimeout(loadTimeout);
      this.progressFill.style.width = '100%';
      // Smooth 400ms final-frame hold so audio tail never clips abruptly before modal appears
      window.setTimeout(() => {
        if (this.isPlaying) {
          this.finishCurrent();
        }
      }, 400);
    };

    const tickProgress = (): void => {
      if (settled || !this.isPlaying) return;
      const dur = this.videoEl.duration;
      if (Number.isFinite(dur) && dur > 0) {
        const pct = Math.min(1, Math.max(0, this.videoEl.currentTime / dur));
        this.progressFill.style.width = `${(pct * 100).toFixed(1)}%`;
        const lineIdx = Math.min(
          scenario.subtitleLines.length - 1,
          Math.floor(pct * scenario.subtitleLines.length)
        );
        this.subtitleEl.textContent = scenario.subtitleLines[lineIdx] ?? '';
      }
      rafId = requestAnimationFrame(tickProgress);
    };

    this.videoEl.oncanplay = () => {
      if (settled || !this.isPlaying) return;
      window.clearTimeout(loadTimeout);
      this.videoEl.oncanplay = null;

      this.videoEl
        .play()
        .then(() => {
          if (!settled && this.isPlaying) {
            rafId = requestAnimationFrame(tickProgress);
          }
        })
        .catch(() => {
          // Autoplay with audio blocked by browser -> play muted and show Unmute prompt
          if (settled || !this.isPlaying) return;
          this.muted = true;
          this.videoEl.muted = true;
          this.updateMuteButton();
          this.audioHintEl.classList.remove('hidden');
          this.videoEl
            .play()
            .then(() => {
              if (!settled && this.isPlaying) {
                rafId = requestAnimationFrame(tickProgress);
              }
            })
            .catch(() => fallback());
        });
    };

    // Check if preloaded element already errored or ready
    const cached = this.preloadedVideos.get(scenario.id);
    if (cached && cached.error) {
      window.clearTimeout(loadTimeout);
      fallback();
      return;
    }

    this.videoEl.load();
  }

  /**
   * Automatic fallback animated Canvas storyboard + Australian English Web Speech (`en-AU`).
   * Waits until BOTH the storyboard duration finishes AND speechSynthesis completes!
   */
  private playFallbackStoryboard(scenario: ScenarioDef): void {
    this.videoEl.classList.add('hidden');
    this.canvasEl.classList.remove('hidden');

    const durationMs = 6800;
    const startTime = performance.now();
    let visualDone = false;
    let speechDone = true;
    let rafId = 0;
    let safetyTimer = 0;

    const tryComplete = (): void => {
      if (!this.isPlaying) return;
      if (visualDone && speechDone) {
        this.progressFill.style.width = '100%';
        this.finishCurrent();
      }
    };

    // Start en-AU narration unless muted
    if (!this.muted && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(scenario.narrationText);
        utter.lang = 'en-AU';
        utter.rate = 0.98;
        utter.pitch = 1.04;

        const voices = window.speechSynthesis.getVoices();
        const auVoice =
          voices.find((v) => v.lang.toLowerCase().startsWith('en-au')) ??
          voices.find((v) => v.lang.toLowerCase().startsWith('en'));
        if (auVoice) utter.voice = auVoice;

        speechDone = false;
        utter.onend = () => {
          speechDone = true;
          tryComplete();
        };
        utter.onerror = () => {
          speechDone = true;
          tryComplete();
        };
        window.speechSynthesis.speak(utter);

        // Failsafe if browser speech synthesis hangs silently
        safetyTimer = window.setTimeout(() => {
          speechDone = true;
          tryComplete();
        }, 16000);
      } catch {
        speechDone = true;
      }
    }

    this.activeCleanup = () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(safetyTimer);
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };

    const renderFrame = (now: number): void => {
      if (!this.isPlaying) return;
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);

      this.drawStoryboardFrame(scenario, elapsed * 0.001, t);
      this.progressFill.style.width = `${(t * 100).toFixed(1)}%`;

      const lineIdx = Math.min(
        scenario.subtitleLines.length - 1,
        Math.floor(t * scenario.subtitleLines.length)
      );
      this.subtitleEl.textContent = scenario.subtitleLines[lineIdx] ?? '';

      if (t >= 1) {
        visualDone = true;
        tryComplete();
        if (!this.isPlaying) return;
      }
      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
  }

  private drawStoryboardFrame(scenario: ScenarioDef, sec: number, progress: number): void {
    const ctx = this.ctx;
    const w = this.canvasEl.width;
    const h = this.canvasEl.height;

    // Warm sunlit Sydney sky backdrop
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.65);
    skyGrad.addColorStop(0, '#2563eb');
    skyGrad.addColorStop(0.65, '#60a5fa');
    skyGrad.addColorStop(1, '#fef3c7');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    // Sun + soft drifting clouds
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(w * 0.85, h * 0.18, 46, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < 3; i += 1) {
      const cx = ((i * 340 + sec * (22 + i * 7)) % (w + 220)) - 110;
      const cy = 78 + i * 44;
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.beginPath();
      ctx.arc(cx, cy, 32, 0, Math.PI * 2);
      ctx.arc(cx + 28, cy - 10, 36, 0, Math.PI * 2);
      ctx.arc(cx + 60, cy, 30, 0, Math.PI * 2);
      ctx.fill();
    }

    // Lush Epping hills & Jacaranda silhouettes
    ctx.fillStyle = '#4d7c3f';
    ctx.fillRect(0, h * 0.56, w, h * 0.44);

    // Asphalt road / footpath band
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, h * 0.68, w, h * 0.2);
    ctx.fillStyle = '#e2dccf';
    ctx.fillRect(0, h * 0.84, w, h * 0.16);

    // Subtle Jacaranda blossom clouds in background
    for (let i = 0; i < 4; i += 1) {
      const tx = 130 + i * 260;
      ctx.fillStyle = '#78350f';
      ctx.fillRect(tx - 8, h * 0.48, 16, 80);
      ctx.fillStyle = i % 2 === 0 ? '#a855f7' : '#16a34a';
      ctx.beginPath();
      ctx.arc(tx, h * 0.46, 48, 0, Math.PI * 2);
      ctx.arc(tx - 32, h * 0.49, 34, 0, Math.PI * 2);
      ctx.arc(tx + 34, h * 0.49, 34, 0, Math.PI * 2);
      ctx.fill();
    }

    // Theme-specific animated centerpiece
    this.drawThemeArt(ctx, scenario.storybookTheme, w, h, sec, progress);

    // Cinematic vignette + badge pill
    const vig = ctx.createRadialGradient(w / 2, h / 2, w * 0.25, w / 2, h / 2, w * 0.65);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(15,23,42,0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fillRect(28, 24, 330, 44);
    ctx.fillStyle = '#fde047';
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${scenario.badgeIcon}  ${scenario.legName}`, 44, 46);
  }

  private drawThemeArt(
    ctx: CanvasRenderingContext2D,
    theme: ScenarioDef['storybookTheme'],
    w: number,
    h: number,
    sec: number,
    progress: number
  ): void {
    // Draw kid avatar on left footpath
    const drawKid = (x: number, y: number, wave = false): void => {
      ctx.save();
      ctx.translate(x, y);
      // Legs
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(-14, 24, 11, 34);
      ctx.fillRect(3, 24, 11, 34);
      // Navy school tunic / polo
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(-20, -24, 40, 50);
      // Gold stripe
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-20, -14, 40, 8);
      // Head
      ctx.fillStyle = '#fed7aa';
      ctx.beginPath();
      ctx.arc(0, -44, 20, 0, Math.PI * 2);
      ctx.fill();
      // Broad-brim navy sun hat
      ctx.fillStyle = '#172554';
      ctx.beginPath();
      ctx.ellipse(0, -56, 34, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-18, -72, 36, 17);
      // Waving arm
      if (wave) {
        ctx.strokeStyle = '#fed7aa';
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(20, -12);
        ctx.lineTo(44, -36 + Math.sin(sec * 8) * 10);
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawCar = (x: number, y: number, color: string, reverseLight = false, brakeLight = false): void => {
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = color;
      ctx.fillRect(-95, -24, 190, 48);
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(-52, -56, 108, 34);
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(-56, 26, 20, 0, Math.PI * 2);
      ctx.arc(56, 26, 20, 0, Math.PI * 2);
      ctx.fill();
      if (reverseLight) {
        ctx.fillStyle = Math.sin(sec * 12) > 0 ? '#ffffff' : '#fef08a';
        ctx.beginPath();
        ctx.arc(-96, -4, 14, 0, Math.PI * 2);
        ctx.fill();
      }
      if (brakeLight) {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(-96, 6, 14, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    if (theme === 'porch') {
      // Federation red-brick house + Dad waving
      ctx.fillStyle = '#b45338';
      ctx.fillRect(w * 0.52, h * 0.34, 320, 210);
      ctx.fillStyle = '#9a3412';
      ctx.beginPath();
      ctx.moveTo(w * 0.49, h * 0.35);
      ctx.lineTo(w * 0.68, h * 0.16);
      ctx.lineTo(w * 0.87, h * 0.35);
      ctx.closePath();
      ctx.fill();
      // Dad waving
      drawKid(w * 0.36, h * 0.78, true);
      ctx.fillStyle = '#0f766e';
      ctx.fillRect(w * 0.64, h * 0.54, 46, 70);
      ctx.fillStyle = '#fed7aa';
      ctx.beginPath();
      ctx.arc(w * 0.663, h * 0.5, 22, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (theme === 'driveway') {
      drawKid(w * 0.25, h * 0.82, false);
      const carX = w * 0.76 - progress * 120;
      drawCar(carX, h * 0.72, '#dc2626', true, false);
      return;
    }

    if (theme === 'zebra') {
      // Zebra stripes + flashing amber beacons
      ctx.fillStyle = '#f8fafc';
      for (let i = 0; i < 6; i += 1) {
        ctx.fillRect(w * 0.4 + i * 38, h * 0.69, 22, h * 0.18);
      }
      const glow = Math.sin(sec * 9) > 0;
      ctx.fillStyle = glow ? '#fbbf24' : '#92400e';
      ctx.beginPath();
      ctx.arc(w * 0.36, h * 0.48, 22, 0, Math.PI * 2);
      ctx.arc(w * 0.66, h * 0.48, 22, 0, Math.PI * 2);
      ctx.fill();
      const carX = Math.min(w * 0.26, w * 0.05 + progress * 240);
      drawCar(carX, h * 0.73, '#2563eb', false, true);
      drawKid(w * 0.52, h * 0.86, false);
      return;
    }

    if (theme === 'magpie') {
      drawKid(w * 0.35 + progress * 120, h * 0.82, false);
      const mx = w * 0.82 - progress * 340;
      const my = h * 0.32 + Math.sin(sec * 5) * 40;
      ctx.save();
      ctx.translate(mx, my);
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.ellipse(0, 0, 34, 14, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(6, -6, 18, 7, -0.2, 0, Math.PI * 2);
      ctx.fill();
      const flap = Math.sin(sec * 16) * 28;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(-26, -24 + flap);
      ctx.moveTo(4, 0);
      ctx.lineTo(28, -24 - flap);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (theme === 'bus') {
      // Blue & white Sydney NSW School Bus
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(w * 0.42, h * 0.44, 380, 145);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(w * 0.42, h * 0.44, 380, 56);
      ctx.fillStyle = '#bae6fd';
      for (let i = 0; i < 5; i += 1) {
        ctx.fillRect(w * 0.44 + i * 70, h * 0.47, 54, 42);
      }
      // Flashing school bus wig-wag lights
      ctx.fillStyle = Math.sin(sec * 10) > 0 ? '#facc15' : '#b45309';
      ctx.beginPath();
      ctx.arc(w * 0.435, h * 0.46, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.72, 24, 0, Math.PI * 2);
      ctx.arc(w * 0.72, h * 0.72, 24, 0, Math.PI * 2);
      ctx.fill();
      drawKid(w * 0.28, h * 0.82, false);
      return;
    }

    // Default animated road/footpath scene for unmarked, stranger, scooter, snake
    drawKid(w * 0.3, h * 0.82, false);
    const moveX = (w * 0.9 - progress * w * 0.65);
    drawCar(moveX, h * 0.72, theme === 'stranger' ? '#6d28d9' : '#ea580c', false, false);
  }
}
