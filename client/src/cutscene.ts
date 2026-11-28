import type { SoundEngine } from './audio';
import type { CutsceneDescriptor, CutsceneId } from './types';

interface CutsceneDom {
  overlay: HTMLElement;
  tag: HTMLElement;
  speaker: HTMLElement;
  subtitle: HTMLElement;
  video: HTMLVideoElement;
  canvas: HTMLCanvasElement;
  progressBar: HTMLElement;
  skipBtn: HTMLButtonElement;
  voiceBtn: HTMLButtonElement;
}

export class CutscenePlayer {
  private readonly dom: CutsceneDom;
  private readonly sound: SoundEngine;
  private readonly availabilityCache = new Map<CutsceneId, boolean>();
  private readonly preloadedVideos = new Map<CutsceneId, HTMLVideoElement>();

  private activeCleanup: (() => void) | null = null;

  constructor(dom: CutsceneDom, sound: SoundEngine) {
    this.dom = dom;
    this.sound = sound;

    this.dom.voiceBtn.addEventListener('click', () => {
      const enabled = this.sound.toggleVoice();
      this.syncVoiceButton(enabled);
    });
  }

  syncVoiceButton(enabled: boolean): void {
    this.dom.voiceBtn.textContent = enabled ? '🗣️ Voice: On' : '🔇 Voice: Off';
  }

  private getVideoUrl(id: CutsceneId): string {
    return `/assets/cutscenes/${id}.mp4`;
  }

  async preload(id: CutsceneId): Promise<void> {
    if (this.availabilityCache.has(id)) return;
    const url = this.getVideoUrl(id);
    try {
      const res = await fetch(url, { method: 'HEAD' });
      const contentType = res.headers.get('content-type') || '';
      const isMp4 = res.ok && (contentType.includes('video') || contentType.includes('octet-stream'));
      this.availabilityCache.set(id, isMp4);

      if (isMp4 && !this.preloadedVideos.has(id)) {
        const v = document.createElement('video');
        v.preload = 'auto';
        v.src = url;
        v.load();
        this.preloadedVideos.set(id, v);
      }
    } catch {
      this.availabilityCache.set(id, false);
    }
  }

  async play(desc: CutsceneDescriptor): Promise<void> {
    if (this.activeCleanup) {
      this.activeCleanup();
      this.activeCleanup = null;
    }

    await this.preload(desc.id);
    const hasRealVideo = this.availabilityCache.get(desc.id) === true;

    this.sound.fadeBgm(true);
    this.syncVoiceButton(this.sound.isVoiceEnabled());

    this.dom.tag.textContent = desc.tag;
    this.dom.speaker.textContent = desc.speaker;
    this.dom.subtitle.textContent = desc.subtitle;
    this.dom.progressBar.style.width = '0%';
    this.dom.overlay.classList.remove('hidden');

    if (hasRealVideo) {
      await this.playVideoCutscene(desc);
    } else {
      await this.playAnimatedCanvasCutscene(desc);
    }

    this.sound.stopNarration();
    this.dom.overlay.classList.add('hidden');
  }

  private playVideoCutscene(desc: CutsceneDescriptor): Promise<void> {
    return new Promise((resolve) => {
      const { video, canvas, progressBar, skipBtn } = this.dom;
      canvas.classList.add('hidden');
      video.classList.remove('hidden');

      let finished = false;
      let rafId = 0;

      const finish = () => {
        if (finished) return;
        finished = true;
        cancelAnimationFrame(rafId);
        video.pause();
        video.removeEventListener('ended', finish);
        video.removeEventListener('error', onError);
        skipBtn.removeEventListener('click', finish);
        window.removeEventListener('keydown', onKeyDown);
        this.activeCleanup = null;
        resolve();
      };

      const onError = () => {
        // Fallback smoothly to animated canvas if video fails to decode
        this.availabilityCache.set(desc.id, false);
        cancelAnimationFrame(rafId);
        video.removeEventListener('ended', finish);
        video.removeEventListener('error', onError);
        skipBtn.removeEventListener('click', finish);
        window.removeEventListener('keydown', onKeyDown);
        this.activeCleanup = null;
        if (!finished) {
          finished = true;
          void this.playAnimatedCanvasCutscene(desc).then(resolve);
        }
      };

      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          finish();
        }
      };

      const updateProgress = () => {
        if (finished) return;
        if (video.duration && Number.isFinite(video.duration)) {
          const pct = Math.min(100, (video.currentTime / video.duration) * 100);
          progressBar.style.width = `${pct}%`;
        }
        rafId = requestAnimationFrame(updateProgress);
      };

      this.activeCleanup = finish;
      video.src = this.getVideoUrl(desc.id);
      video.currentTime = 0;
      video.muted = this.sound.isMuted();
      video.addEventListener('ended', finish);
      video.addEventListener('error', onError);
      skipBtn.addEventListener('click', finish);
      window.addEventListener('keydown', onKeyDown);

      video.play().then(() => {
        rafId = requestAnimationFrame(updateProgress);
      }).catch(onError);
    });
  }

  private playAnimatedCanvasCutscene(desc: CutsceneDescriptor): Promise<void> {
    return new Promise((resolve) => {
      const { video, canvas, progressBar, skipBtn } = this.dom;
      video.classList.add('hidden');
      canvas.classList.remove('hidden');

      const ctx = canvas.getContext('2d');
      const durationMs = desc.durationSec * 1000;
      const startTime = performance.now();
      let finished = false;
      let rafId = 0;

      // Speak Aussie narration for fallback canvas scenes
      this.sound.speakAustralian(desc.subtitle);

      const finish = () => {
        if (finished) return;
        finished = true;
        cancelAnimationFrame(rafId);
        skipBtn.removeEventListener('click', finish);
        window.removeEventListener('keydown', onKeyDown);
        this.activeCleanup = null;
        resolve();
      };

      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          finish();
        }
      };

      this.activeCleanup = finish;
      skipBtn.addEventListener('click', finish);
      window.addEventListener('keydown', onKeyDown);

      const frame = (now: number) => {
        if (finished) return;
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / durationMs);
        progressBar.style.width = `${progress * 100}%`;

        if (ctx) {
          this.renderStorybookScene(ctx, canvas.width, canvas.height, desc.id, elapsed / 1000, progress);
        }

        if (progress >= 1) {
          finish();
          return;
        }
        rafId = requestAnimationFrame(frame);
      };

      rafId = requestAnimationFrame(frame);
    });
  }

  private renderStorybookScene(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    id: CutsceneId,
    t: number,
    progress: number
  ): void {
    ctx.save();

    // Gentle cinematic Ken Burns zoom
    const zoom = 1 + progress * 0.055;
    ctx.translate(w / 2, h / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-w / 2, -h / 2);

    // Warm Sydney sky backdrop (stormy tint for powerline)
    const isStorm = id === '07-fallen-powerline';
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.65);
    if (isStorm) {
      sky.addColorStop(0, '#3a4c63');
      sky.addColorStop(1, '#8ea4ba');
    } else {
      sky.addColorStop(0, '#4ea3f0');
      sky.addColorStop(0.65, '#9ed5fc');
      sky.addColorStop(1, '#fff3d6');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Morning sun & clouds
    if (!isStorm) {
      ctx.fillStyle = 'rgba(255, 240, 175, 0.9)';
      ctx.beginPath();
      ctx.arc(w * 0.84, h * 0.19, 54, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 240, 175, 0.25)';
      ctx.beginPath();
      ctx.arc(w * 0.84, h * 0.19, 88 + Math.sin(t * 2) * 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Drifting fluffy clouds
    this.drawCloud(ctx, ((w * 0.2 + t * 18) % (w + 260)) - 130, h * 0.16, 1.0, isStorm);
    this.drawCloud(ctx, ((w * 0.62 + t * 12) % (w + 260)) - 130, h * 0.23, 0.8, isStorm);

    // Distant Sydney greenery & jacaranda canopies
    ctx.fillStyle = isStorm ? '#3c5a47' : '#589d65';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.56);
    for (let x = 0; x <= w; x += 80) {
      ctx.quadraticCurveTo(x + 40, h * 0.46 + Math.sin(x * 0.02) * 18, x + 80, h * 0.56);
    }
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.fill();

    // Jacaranda purple canopy accents
    if (!isStorm) {
      ctx.fillStyle = '#9270db';
      [180, 960, 1140].forEach((cx, idx) => {
        ctx.beginPath();
        ctx.arc(cx, h * 0.43 + (idx % 2) * 16, 62, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Footpath & lawn foreground
    ctx.fillStyle = isStorm ? '#4c6d45' : '#6cb359';
    ctx.fillRect(0, h * 0.56, w, h * 0.44);
    ctx.fillStyle = '#d7d1c3';
    ctx.fillRect(0, h * 0.68, w, h * 0.18);
    ctx.fillStyle = '#505966';
    ctx.fillRect(0, h * 0.84, w, h * 0.16);

    // Scene-specific storybook animation
    switch (id) {
      case '00-dad-checklist':
        this.drawDadChecklistScene(ctx, w, h, t);
        break;
      case '01-stranger-lure':
        this.drawStrangerScene(ctx, w, h, t);
        break;
      case '02-magpie-swoop':
        this.drawMagpieScene(ctx, w, h, t);
        break;
      case '03-driveway-reversing':
        this.drawDrivewayScene(ctx, w, h, t);
        break;
      case '04-fake-pickup':
        this.drawFakePickupScene(ctx, w, h, t);
        break;
      case '05-brown-snake':
        this.drawBrownSnakeScene(ctx, w, h, t);
        break;
      case '06-loose-dog':
        this.drawLooseDogScene(ctx, w, h, t);
        break;
      case '07-fallen-powerline':
        this.drawPowerlineScene(ctx, w, h, t);
        break;
      case '08-school-bus-blindspot':
        this.drawSchoolBusScene(ctx, w, h, t);
        break;
    }

    ctx.restore();

    // Subtle top cinematic vignette
    const vig = ctx.createLinearGradient(0, 0, 0, h * 0.25);
    vig.addColorStop(0, 'rgba(9, 17, 31, 0.35)');
    vig.addColorStop(1, 'rgba(9, 17, 31, 0)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h * 0.25);
  }

  private drawCloud(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, stormy: boolean): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = stormy ? 'rgba(110, 126, 146, 0.85)' : 'rgba(255, 255, 255, 0.86)';
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.arc(36, -12, 42, 0, Math.PI * 2);
    ctx.arc(78, 0, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawChild(ctx: CanvasRenderingContext2D, x: number, y: number, scale = 1, wave = false, t = 0): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Backpack
    ctx.fillStyle = '#e85d3f';
    ctx.beginPath();
    ctx.roundRect(-34, -90, 22, 54, 8);
    ctx.fill();

    // Navy school uniform body
    ctx.fillStyle = '#1b365d';
    ctx.beginPath();
    ctx.roundRect(-22, -92, 44, 62, 12);
    ctx.fill();

    // Gold school crest
    ctx.fillStyle = '#f4b942';
    ctx.beginPath();
    ctx.arc(8, -72, 6, 0, Math.PI * 2);
    ctx.fill();

    // Legs
    ctx.fillStyle = '#142642';
    ctx.fillRect(-16, -32, 12, 32);
    ctx.fillRect(4, -32, 12, 32);

    // Head
    ctx.fillStyle = '#f8cfa9';
    ctx.beginPath();
    ctx.arc(0, -118, 26, 0, Math.PI * 2);
    ctx.fill();

    // Eyes & smile
    ctx.fillStyle = '#1d2733';
    ctx.beginPath();
    ctx.arc(-8, -120, 3.2, 0, Math.PI * 2);
    ctx.arc(10, -120, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7c432b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(1, -111, 8, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();

    // Broad-brim Aussie school sun hat
    ctx.fillStyle = '#1b365d';
    ctx.beginPath();
    ctx.ellipse(0, -138, 42, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -140, 23, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#f4b942';
    ctx.fillRect(-23, -142, 46, 5);

    // Waving arm
    if (wave) {
      ctx.save();
      ctx.translate(22, -80);
      ctx.rotate(-0.8 + Math.sin(t * 7) * 0.35);
      ctx.fillStyle = '#f8cfa9';
      ctx.beginPath();
      ctx.roundRect(0, -6, 38, 12, 6);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  private drawCar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    color: string,
    facingRight: boolean,
    reverseLights = false
  ): void {
    ctx.save();
    ctx.translate(x, y);
    if (!facingRight) ctx.scale(-1, 1);

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 44, 118, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Lower body
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(-115, -18, 230, 56, 16);
    ctx.fill();

    // Roof cabin
    ctx.beginPath();
    ctx.roundRect(-65, -62, 130, 50, 18);
    ctx.fill();

    // Windows
    ctx.fillStyle = '#cde6f7';
    ctx.beginPath();
    ctx.roundRect(-52, -52, 48, 32, 8);
    ctx.roundRect(4, -52, 48, 32, 8);
    ctx.fill();

    // Headlight
    ctx.fillStyle = '#fff5b8';
    ctx.fillRect(102, -6, 13, 16);

    // Tail / reverse lights
    ctx.fillStyle = reverseLights ? '#ffffff' : '#d93829';
    ctx.fillRect(-115, -6, 14, 18);
    if (reverseLights) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath();
      ctx.arc(-116, 3, 28, 0, Math.PI * 2);
      ctx.fill();
    }

    // Wheels
    [-68, 68].forEach((wx) => {
      ctx.fillStyle = '#222831';
      ctx.beginPath();
      ctx.arc(wx, 38, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b9c4d0';
      ctx.beginPath();
      ctx.arc(wx, 38, 11, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.restore();
  }

  private drawDadChecklistScene(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
    // Red-brick Sydney house on left
    ctx.fillStyle = '#b5523d';
    ctx.fillRect(70, h * 0.24, 380, h * 0.44);
    // Terracotta roof
    ctx.fillStyle = '#9a3f28';
    ctx.beginPath();
    ctx.moveTo(40, h * 0.25);
    ctx.lineTo(260, h * 0.08);
    ctx.lineTo(480, h * 0.25);
    ctx.closePath();
    ctx.fill();
    // Front door
    ctx.fillStyle = '#fdfaf2';
    ctx.fillRect(280, h * 0.42, 76, h * 0.26);

    // Dad waving on porch
    ctx.save();
    ctx.translate(395, h * 0.72);
    ctx.fillStyle = '#2d7a4f';
    ctx.beginPath();
    ctx.roundRect(-28, -126, 56, 78, 14);
    ctx.fill();
    ctx.fillStyle = '#29394d';
    ctx.fillRect(-20, -48, 16, 48);
    ctx.fillRect(4, -48, 16, 48);
    ctx.fillStyle = '#f2c19b';
    ctx.beginPath();
    ctx.arc(0, -158, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4a3426';
    ctx.beginPath();
    ctx.arc(0, -166, 30, Math.PI, 0);
    ctx.fill();
    // Waving hand
    ctx.save();
    ctx.translate(28, -110);
    ctx.rotate(-1.0 + Math.sin(t * 6.5) * 0.35);
    ctx.fillStyle = '#f2c19b';
    ctx.beginPath();
    ctx.roundRect(0, -8, 52, 16, 8);
    ctx.fill();
    ctx.restore();
    ctx.restore();

    // Child on front path
    this.drawChild(ctx, w * 0.56, h * 0.78, 1.05, true, t);

    // Floating checklist badges (Lunchbox, Drink Bottle, School Bag, Sun Hat)
    const items = ['🥪 Lunchbox', '💧 Drink Bottle', '🎒 School Bag', '👒 School Hat'];
    items.forEach((label, i) => {
      const bob = Math.sin(t * 3 + i * 1.1) * 7;
      const bx = w * 0.74;
      const by = h * 0.22 + i * 68 + bob;
      ctx.fillStyle = 'rgba(253, 250, 242, 0.94)';
      ctx.strokeStyle = '#f4b942';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(bx, by, 230, 48, 24);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#16325b';
      ctx.font = 'bold 21px system-ui, sans-serif';
      ctx.fillText(label, bx + 20, by + 31);
    });
  }

  private drawStrangerScene(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
    // Epping shops backdrop
    ctx.fillStyle = '#e7dcc8';
    ctx.fillRect(100, h * 0.24, 520, h * 0.44);
    ctx.fillStyle = '#245d8f';
    ctx.fillRect(90, h * 0.38, 540, 28);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('EPPING CORNER SHOPS', 190, h * 0.33);

    // Parked dark sedan
    this.drawCar(ctx, w * 0.76, h * 0.83, '#3b4252', false);

    // Unfamiliar adult gesturing near car
    ctx.save();
    ctx.translate(w * 0.62, h * 0.74);
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.roundRect(-26, -122, 52, 78, 12);
    ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-18, -44, 14, 44);
    ctx.fillRect(4, -44, 14, 44);
    ctx.fillStyle = '#eac09e';
    ctx.beginPath();
    ctx.arc(0, -150, 26, 0, Math.PI * 2);
    ctx.fill();
    // Gesturing arm
    ctx.save();
    ctx.translate(-22, -104);
    ctx.rotate(0.4 + Math.sin(t * 4) * 0.2);
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.roundRect(-48, -7, 48, 14, 7);
    ctx.fill();
    ctx.restore();
    ctx.restore();

    // Child standing back cautiously
    this.drawChild(ctx, w * 0.34, h * 0.77, 1.05, false, t);

    // Subtle warning emblem
    this.drawPulseIcon(ctx, w * 0.48, h * 0.42, '🛡️', t);
  }

  private drawMagpieScene(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
    // Tall gum tree on left
    ctx.fillStyle = '#c8bca9';
    ctx.fillRect(150, h * 0.16, 48, h * 0.54);
    ctx.fillStyle = '#3f7c4f';
    ctx.beginPath();
    ctx.arc(174, h * 0.17, 115, 0, Math.PI * 2);
    ctx.arc(260, h * 0.23, 85, 0, Math.PI * 2);
    ctx.fill();

    // Child walking briskly & protecting head
    const childX = w * 0.44 + Math.sin(t * 1.4) * 28;
    this.drawChild(ctx, childX, h * 0.78, 1.05, false, t);

    // Swooping Australian Magpie (black & white!)
    const swoopT = (t * 0.65) % 1;
    const mx = w * 0.88 - swoopT * w * 0.68;
    const my = h * 0.2 + Math.sin(swoopT * Math.PI) * 190;

    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(-0.2 + Math.cos(swoopT * Math.PI) * 0.35);
    const wingY = Math.sin(t * 16) * 26;
    // Black body
    ctx.fillStyle = '#12161c';
    ctx.beginPath();
    ctx.ellipse(0, 0, 38, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    // Classic Aussie white back patch
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(6, -6, 20, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wings
    ctx.strokeStyle = '#12161c';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(-4, -2);
    ctx.quadraticCurveTo(10, -45 + wingY, 44, -28 + wingY);
    ctx.stroke();
    // Sharp pale beak
    ctx.fillStyle = '#dfe6ee';
    ctx.beginPath();
    ctx.moveTo(-36, -4);
    ctx.lineTo(-56, 2);
    ctx.lineTo(-36, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawDrivewayScene(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
    // Concrete driveway sloping down to footpath
    ctx.fillStyle = '#c4bfb2';
    ctx.beginPath();
    ctx.moveTo(w * 0.44, h * 0.34);
    ctx.lineTo(w * 0.78, h * 0.34);
    ctx.lineTo(w * 0.86, h * 0.84);
    ctx.lineTo(w * 0.36, h * 0.84);
    ctx.closePath();
    ctx.fill();

    // Garage
    ctx.fillStyle = '#9e4c3a';
    ctx.fillRect(w * 0.44, h * 0.14, w * 0.34, h * 0.22);
    ctx.fillStyle = '#e2ddd2';
    ctx.fillRect(w * 0.48, h * 0.19, w * 0.26, h * 0.17);

    // Reversing car inching backwards across footpath
    const backOffset = Math.min(1, t / 4.2) * 120;
    const blink = Math.floor(t * 4) % 2 === 0;
    this.drawCar(ctx, w * 0.64 - backOffset, h * 0.69, '#2b6cb0', true, blink);

    // Beep arcs behind car
    if (blink) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 5;
      for (let r = 24; r <= 54; r += 15) {
        ctx.beginPath();
        ctx.arc(w * 0.64 - backOffset - 120, h * 0.69, r, 0.7 * Math.PI, 1.3 * Math.PI);
        ctx.stroke();
      }
    }

    // Child stopping safely back
    this.drawChild(ctx, w * 0.24, h * 0.78, 1.05, false, t);
  }

  private drawFakePickupScene(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
    // Pembroke St street sign
    ctx.fillStyle = '#16325b';
    ctx.fillRect(140, h * 0.28, 220, 44);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('PEMBROKE ST', 175, h * 0.28 + 30);
    ctx.fillStyle = '#6c7a89';
    ctx.fillRect(244, h * 0.28 + 44, 12, 160);

    // Unfamiliar silver car pulling up to kerb
    const carX = w * 0.85 - Math.min(1, t / 2.2) * 210;
    this.drawCar(ctx, carX, h * 0.84, '#94a3b8', false);

    // Speech bubble from car window
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath();
    ctx.roundRect(carX - 180, h * 0.48, 320, 66, 18);
    ctx.fill();
    ctx.fillStyle = '#16325b';
    ctx.font = 'bold 21px system-ui, sans-serif';
    ctx.fillText('"Hop in! Your Dad sent me!"', carX - 158, h * 0.48 + 41);

    // Child stepping back from kerb
    this.drawChild(ctx, w * 0.3, h * 0.76, 1.05, false, t);
    this.drawPulseIcon(ctx, w * 0.3, h * 0.44, '🔑', t);
  }

  private drawBrownSnakeScene(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
    // Long native bushland grass tufts
    for (let i = 0; i < 18; i++) {
      const gx = w * 0.45 + i * 42;
      ctx.strokeStyle = i % 2 === 0 ? '#4e833d' : '#6f9c45';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(gx, h * 0.72);
      ctx.quadraticCurveTo(gx + Math.sin(t * 2 + i) * 14, h * 0.58, gx + 10, h * 0.51);
      ctx.stroke();
    }

    // Slithering Eastern Brown Snake near footpath edge
    ctx.strokeStyle = '#7c5329';
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    ctx.beginPath();
    const baseX = w * 0.56;
    const baseY = h * 0.74;
    for (let i = 0; i <= 10; i++) {
      const sx = baseX + i * 24;
      const sy = baseY + Math.sin(t * 5 + i * 0.8) * 16;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();

    // Snake head
    ctx.fillStyle = '#5e3d1c';
    ctx.beginPath();
    ctx.ellipse(baseX - 6, baseY + Math.sin(t * 5) * 16, 14, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Child frozen safely on sealed path
    this.drawChild(ctx, w * 0.28, h * 0.77, 1.05, false, t);
    this.drawPulseIcon(ctx, w * 0.65, h * 0.44, '🐍', t);
  }

  private drawLooseDogScene(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
    // Park bench
    ctx.fillStyle = '#8b5a2b';
    ctx.fillRect(140, h * 0.54, 180, 18);
    ctx.fillRect(140, h * 0.59, 180, 14);
    ctx.fillStyle = '#3c4856';
    ctx.fillRect(160, h * 0.61, 12, 46);
    ctx.fillRect(290, h * 0.61, 12, 46);

    // Child standing still like a tree
    this.drawChild(ctx, w * 0.34, h * 0.78, 1.05, false, t);

    // Excited unfamiliar barking dog
    const dx = w * 0.72 - Math.min(1, t / 2.5) * 120;
    const hop = Math.abs(Math.sin(t * 7)) * 12;
    ctx.save();
    ctx.translate(dx, h * 0.76 - hop);
    ctx.fillStyle = '#b97a3d';
    // Body
    ctx.beginPath();
    ctx.roundRect(-44, -48, 88, 36, 16);
    ctx.fill();
    // Legs
    ctx.fillRect(-34, -16, 12, 26);
    ctx.fillRect(20, -16, 12, 26);
    // Head
    ctx.beginPath();
    ctx.arc(-44, -56, 22, 0, Math.PI * 2);
    ctx.fill();
    // Ear
    ctx.fillStyle = '#7e4e20';
    ctx.beginPath();
    ctx.ellipse(-34, -66, 8, 16, 0.3, 0, Math.PI * 2);
    ctx.fill();
    // Bark text
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('WOOF!', -112, -88);
    ctx.restore();
  }

  private drawPowerlineScene(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
    // Timber telegraph pole
    ctx.fillStyle = '#5c4632';
    ctx.fillRect(w * 0.74, h * 0.08, 28, h * 0.64);
    ctx.fillRect(w * 0.68, h * 0.16, 150, 14);

    // Sagging fallen powerline
    ctx.strokeStyle = '#1b2028';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(w * 0.75, h * 0.17);
    ctx.quadraticCurveTo(w * 0.62, h * 0.72, w * 0.56, h * 0.74);
    ctx.stroke();

    // Crackling blue/yellow electric sparks
    if (Math.sin(t * 24) > -0.2) {
      const sx = w * 0.56;
      const sy = h * 0.74;
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 4;
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + t * 5;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + Math.cos(ang) * 32, sy + Math.sin(ang) * 32);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(116, 220, 255, 0.45)';
      ctx.beginPath();
      ctx.arc(sx, sy, 42, 0, Math.PI * 2);
      ctx.fill();
    }

    // Child staying well back (>10m)
    this.drawChild(ctx, w * 0.22, h * 0.77, 1.05, false, t);
    this.drawPulseIcon(ctx, w * 0.56, h * 0.44, '⚡', t);
  }

  private drawSchoolBusScene(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
    // NSW School Zone 40 sign
    ctx.fillStyle = '#f4b942';
    ctx.beginPath();
    ctx.roundRect(120, h * 0.24, 110, 145, 10);
    ctx.fill();
    ctx.fillStyle = '#16253b';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText('SCHOOL', 142, h * 0.24 + 28);
    ctx.fillText('ZONE', 152, h * 0.24 + 48);
    ctx.strokeStyle = '#c93424';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(175, h * 0.24 + 92, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('40', 157, h * 0.24 + 103);

    // Hidden oncoming car passing behind the bus
    const passingX = ((t * 210) % (w + 300)) - 150;
    this.drawCar(ctx, passingX, h * 0.87, '#d94a38', true);

    // Big white/blue/yellow Sydney NSW bus stopped at kerb
    ctx.save();
    ctx.translate(w * 0.64, h * 0.78);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.roundRect(-210, -110, 420, 124, 16);
    ctx.fill();
    ctx.fillStyle = '#009ed7';
    ctx.fillRect(-210, -24, 420, 34);
    ctx.fillStyle = '#f4b942';
    ctx.fillRect(-210, -34, 420, 12);
    // Bus windows
    ctx.fillStyle = '#9ec5e6';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.roundRect(-186 + i * 76, -92, 62, 46, 6);
      ctx.fill();
    }
    // Wheels
    [-130, 130].forEach((wx) => {
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(wx, 18, 28, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();

    // Child waiting safely on footpath
    this.drawChild(ctx, w * 0.24, h * 0.77, 1.05, false, t);
  }

  private drawPulseIcon(ctx: CanvasRenderingContext2D, x: number, y: number, emoji: string, t: number): void {
    const scale = 1 + Math.sin(t * 5) * 0.08;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(253, 250, 242, 0.94)';
    ctx.strokeStyle = '#f4b942';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.font = '40px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(emoji, 0, 2);
    ctx.restore();
  }
}
