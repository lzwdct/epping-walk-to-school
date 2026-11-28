import * as THREE from 'three';
import { SoundEngine } from './audio';
import { CutscenePlayer } from './cutscene';
import {
  createRandomisedQuestRun,
  DAD_CHECKLIST_CUTSCENE,
  questToCutsceneDescriptor,
} from './quests';
import './styles.css';
import { TrafficSystem } from './traffic';
import type { ActiveQuestSlot, FailLesson, GamePhase, SafetyQuest } from './types';
import {
  EppingWorld,
  SCHOOL_GATE_Z,
  WALK_MAX_X,
  WALK_MAX_Z,
  WALK_MIN_X,
  WALK_MIN_Z,
} from './world';

const WALK_SPEED_MPS = 6.2;
const DAD_TRIGGER_Z = -4.5;

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing required DOM element: #${id}`);
  return el as T;
}

class EppingSafeWalkGame {
  private readonly world: EppingWorld;
  private readonly traffic: TrafficSystem;
  private readonly sound = new SoundEngine();
  private readonly cutscene: CutscenePlayer;

  // DOM references
  private readonly startScreen = byId<HTMLElement>('start-screen');
  private readonly hud = byId<HTMLElement>('hud');
  private readonly streetNameEl = byId<HTMLElement>('hud-street-name');
  private readonly distanceEl = byId<HTMLElement>('hud-distance');
  private readonly progressFillEl = byId<HTMLElement>('hud-progress-fill');
  private readonly progressMarkerEl = byId<HTMLElement>('hud-progress-marker');
  private readonly questCountEl = byId<HTMLElement>('hud-quest-count');
  private readonly attemptEl = byId<HTMLElement>('hud-attempt');
  private readonly alertEl = byId<HTMLElement>('hud-alert');
  private readonly alertIconEl = byId<HTMLElement>('hud-alert-icon');
  private readonly alertTextEl = byId<HTMLElement>('hud-alert-text');
  private readonly badgesTrayEl = byId<HTMLElement>('hud-badges');
  private readonly toastEl = byId<HTMLElement>('toast');

  private readonly choiceModal = byId<HTMLElement>('choice-modal');
  private readonly choiceCategoryEl = byId<HTMLElement>('choice-category');
  private readonly choiceTitleEl = byId<HTMLElement>('choice-title');
  private readonly choicePromptEl = byId<HTMLElement>('choice-prompt');
  private readonly choiceButtonsEl = byId<HTMLElement>('choice-buttons');

  private readonly failModal = byId<HTMLElement>('fail-modal');
  private readonly failTitleEl = byId<HTMLElement>('fail-title');
  private readonly failReasonEl = byId<HTMLElement>('fail-reason');
  private readonly failRuleEl = byId<HTMLElement>('fail-rule');

  private readonly victoryModal = byId<HTMLElement>('victory-modal');
  private readonly victoryTimeEl = byId<HTMLElement>('victory-time');
  private readonly victoryAttemptsEl = byId<HTMLElement>('victory-attempts');
  private readonly victoryBadgeCountEl = byId<HTMLElement>('victory-badge-count');
  private readonly victoryBadgesEl = byId<HTMLElement>('victory-badges');

  private readonly btnToggleAudio = byId<HTMLButtonElement>('btn-toggle-audio');
  private readonly btnToggleVoice = byId<HTMLButtonElement>('btn-toggle-voice');

  // Game State
  private phase: GamePhase = 'title';
  private activeQuests: ActiveQuestSlot[] = [];
  private earnedBadges: SafetyQuest[] = [];
  private dadChecklistDone = false;
  private dadChecklistActive = false;
  private attempts = 1;
  private runElapsedSec = 0;

  // Input State
  private readonly keysPressed = new Set<string>();
  private walkTarget: THREE.Vector3 | null = null;
  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private toastTimeout: number | null = null;
  private lastFrameTime = performance.now();

  constructor() {
    const container = byId<HTMLElement>('canvas-container');
    this.world = new EppingWorld(container);
    this.traffic = new TrafficSystem(this.world.scene);
    this.cutscene = new CutscenePlayer(
      {
        overlay: byId<HTMLElement>('cutscene-overlay'),
        tag: byId<HTMLElement>('cutscene-tag'),
        speaker: byId<HTMLElement>('cutscene-speaker'),
        subtitle: byId<HTMLElement>('cutscene-subtitle'),
        video: byId<HTMLVideoElement>('cutscene-video'),
        canvas: byId<HTMLCanvasElement>('cutscene-canvas'),
        progressBar: byId<HTMLElement>('cutscene-progress-bar'),
        skipBtn: byId<HTMLButtonElement>('btn-cutscene-skip'),
        voiceBtn: byId<HTMLButtonElement>('btn-cutscene-voice'),
      },
      this.sound
    );

    this.bindEvents();
    this.setupNewRun(false);
    this.animate(performance.now());
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => {
      const container = byId<HTMLElement>('canvas-container');
      this.world.resize(container.clientWidth, container.clientHeight);
    });

    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (
        code === 'KeyW' ||
        code === 'KeyA' ||
        code === 'KeyS' ||
        code === 'KeyD' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight'
      ) {
        if (this.phase === 'playing') {
          e.preventDefault();
          this.keysPressed.add(code);
          this.walkTarget = null;
          this.world.setWalkTargetIndicator(null);
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keysPressed.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keysPressed.clear();
    });

    // Click / Tap-to-Walk on desktop & iPad/mobile
    this.world.renderer.domElement.addEventListener('pointerdown', (e) => {
      if (this.phase !== 'playing') return;
      this.sound.unlock();
      const rect = this.world.renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      this.raycaster.setFromCamera(ndc, this.world.camera);
      const hit = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
        hit.x = THREE.MathUtils.clamp(hit.x, WALK_MIN_X, WALK_MAX_X);
        hit.z = THREE.MathUtils.clamp(hit.z, WALK_MIN_Z, WALK_MAX_Z);
        hit.y = 0;
        this.walkTarget = hit;
        this.world.setWalkTargetIndicator(hit);
      }
    });

    byId<HTMLButtonElement>('btn-start-game').addEventListener('click', () => {
      this.sound.unlock();
      this.startScreen.classList.add('hidden');
      this.hud.classList.remove('hidden');
      this.phase = 'playing';
      void this.cutscene.preload('00-dad-checklist');
      this.showToast("Step off the front porch to check in with Dad before walking to school!", 'info');
    });

    byId<HTMLButtonElement>('btn-restart-home').addEventListener('click', () => {
      this.failModal.classList.add('hidden');
      this.attempts += 1;
      this.setupNewRun(true);
      this.phase = 'playing';
      this.sound.fadeBgm(false);
    });

    byId<HTMLButtonElement>('btn-play-again').addEventListener('click', () => {
      this.victoryModal.classList.add('hidden');
      this.attempts = 1;
      this.setupNewRun(true);
      this.phase = 'playing';
      this.sound.fadeBgm(false);
    });

    this.btnToggleAudio.addEventListener('click', () => {
      this.sound.unlock();
      const muted = this.sound.toggleMute();
      this.btnToggleAudio.textContent = muted ? '🔇' : '🔊';
      this.btnToggleAudio.classList.toggle('muted', muted);
    });

    this.btnToggleVoice.addEventListener('click', () => {
      const enabled = this.sound.toggleVoice();
      this.btnToggleVoice.textContent = enabled ? '🗣️' : '🔕';
      this.btnToggleVoice.classList.toggle('muted', !enabled);
      this.cutscene.syncVoiceButton(enabled);
    });
  }

  private setupNewRun(showFreshToast: boolean): void {
    this.keysPressed.clear();
    this.walkTarget = null;
    this.dadChecklistDone = false;
    this.dadChecklistActive = false;
    this.runElapsedSec = 0;
    this.earnedBadges = [];
    this.activeQuests = createRandomisedQuestRun();

    this.world.resetPlayer();
    this.world.setGearPacked(true);
    this.world.setQuestMarkers(this.activeQuests);
    this.traffic.reset();

    this.setChecklistUi(false);
    this.badgesTrayEl.innerHTML = '';
    this.alertEl.classList.add('hidden');
    this.updateHud();

    void this.cutscene.preload('00-dad-checklist');
    if (showFreshToast) {
      this.showToast('Fresh walk started with 6 randomised safety challenges! Step out to chat with Dad.', 'info');
    }
  }

  private setChecklistUi(checked: boolean): void {
    const ids = ['chk-lunchbox', 'chk-water', 'chk-bag', 'chk-hat'];
    for (const id of ids) {
      const li = byId<HTMLElement>(id);
      li.classList.toggle('checked', checked);
      const box = li.querySelector('.chk-box');
      if (box) box.textContent = checked ? '✅' : '☐';
    }
  }

  private showToast(message: string, style: 'success' | 'info' = 'success'): void {
    if (this.toastTimeout !== null) {
      window.clearTimeout(this.toastTimeout);
    }
    this.toastEl.textContent = message;
    this.toastEl.classList.remove('hidden', 'info');
    if (style === 'info') {
      this.toastEl.classList.add('info');
    }
    this.toastTimeout = window.setTimeout(() => {
      this.toastEl.classList.add('hidden');
      this.toastTimeout = null;
    }, 4200);
  }

  private async triggerDadChecklist(): Promise<void> {
    this.dadChecklistActive = true;
    this.phase = 'cutscene';
    this.keysPressed.clear();
    this.walkTarget = null;
    this.world.setWalkTargetIndicator(null);

    await this.cutscene.play(DAD_CHECKLIST_CUTSCENE);

    this.phase = 'choice';
    this.choiceCategoryEl.textContent = "Dad's Morning Checklist";
    this.choiceTitleEl.textContent = 'Are You Packed & Ready for School?';
    this.choicePromptEl.textContent =
      'Have you got your lunchbox, drink bottle, school bag, and broad-brim school hat? Remember: No Hat, No Play!';

    this.choiceButtonsEl.innerHTML = '';
    const options = [
      {
        label: "Yes, Dad! I've got everything!",
        action: () => {
          this.choiceModal.classList.add('hidden');
          this.dadChecklistDone = true;
          this.dadChecklistActive = false;
          this.setChecklistUi(true);
          this.world.setGearPacked(true);
          this.sound.playSuccessChime();
          this.sound.fadeBgm(false);
          this.phase = 'playing';
          this.showToast('All packed! Lunchbox, drink bottle, bag & sun hat checked. Have a safe walk, mate!');
        },
      },
      {
        label: 'Oops, no! I forgot something!',
        action: () => {
          this.choiceModal.classList.add('hidden');
          this.dadChecklistActive = false;
          this.sound.fadeBgm(false);
          // Briefly dash back to porch and equip hat + bag cleanly
          this.world.playerGroup.position.set(0, 0, 0.8);
          this.world.setGearPacked(false);
          this.phase = 'playing';
          this.showToast("Good catch! Let's dash back inside and pack your gear properly.", 'info');
          window.setTimeout(() => {
            this.world.setGearPacked(true);
            this.sound.playSuccessChime();
            this.showToast('Hat & backpack packed! Step back out onto the footpath when you are ready.');
          }, 750);
        },
      },
    ];

    options.forEach((opt, idx) => {
      const btn = document.createElement('button');
      btn.className = 'choice-btn';
      btn.innerHTML = `<span class="choice-letter">${idx === 0 ? 'A' : 'B'}</span><span>${opt.label}</span>`;
      btn.addEventListener('click', opt.action);
      this.choiceButtonsEl.appendChild(btn);
    });

    this.choiceModal.classList.remove('hidden');
  }

  private async triggerSafetyQuest(slot: ActiveQuestSlot): Promise<void> {
    slot.triggered = true;
    this.phase = 'cutscene';
    this.keysPressed.clear();
    this.walkTarget = null;
    this.world.setWalkTargetIndicator(null);

    await this.cutscene.play(questToCutsceneDescriptor(slot.quest));

    this.phase = 'choice';
    this.choiceCategoryEl.textContent = `Safety Challenge • ${slot.quest.badgeIcon} ${slot.quest.title}`;
    this.choiceTitleEl.textContent = 'What Should You Do?';
    this.choicePromptEl.textContent = slot.quest.promptQuestion;

    const options = [
      { text: slot.quest.safeChoice, safe: true },
      { text: slot.quest.unsafeChoice, safe: false },
    ];
    // Randomise button order each time so kids genuinely read both options
    if (Math.random() < 0.5) {
      options.reverse();
    }

    this.choiceButtonsEl.innerHTML = '';
    options.forEach((opt, idx) => {
      const btn = document.createElement('button');
      btn.className = 'choice-btn';
      btn.innerHTML = `<span class="choice-letter">${idx === 0 ? 'A' : 'B'}</span><span>${opt.text}</span>`;
      btn.addEventListener('click', () => {
        this.choiceModal.classList.add('hidden');
        if (opt.safe) {
          slot.completed = true;
          this.earnedBadges.push(slot.quest);
          this.world.markQuestCompleted(slot.slotIndex);
          this.addBadgeChip(slot.quest);
          this.sound.playSuccessChime();
          this.sound.fadeBgm(false);
          this.phase = 'playing';
          this.updateHud();
          this.showToast(`${slot.quest.badgeIcon} ${slot.quest.safeFeedback}`);
        } else {
          this.triggerFailLesson({
            title: slot.quest.failTitle,
            reason: slot.quest.failReason,
            nswRule: slot.quest.nswRule,
          });
        }
      });
      this.choiceButtonsEl.appendChild(btn);
    });

    this.choiceModal.classList.remove('hidden');
  }

  private addBadgeChip(quest: SafetyQuest): void {
    const chip = document.createElement('span');
    chip.className = 'badge-chip';
    chip.textContent = `${quest.badgeIcon} ${quest.badgeName}`;
    this.badgesTrayEl.appendChild(chip);
  }

  private triggerFailLesson(lesson: FailLesson, isTraffic = false): void {
    this.phase = 'fail';
    this.keysPressed.clear();
    this.walkTarget = null;
    this.world.setWalkTargetIndicator(null);
    this.sound.fadeBgm(true);
    if (isTraffic) {
      this.sound.playCarHorn();
    } else {
      this.sound.playWarningTone();
    }

    this.failTitleEl.textContent = lesson.title;
    this.failReasonEl.textContent = lesson.reason;
    this.failRuleEl.textContent = lesson.nswRule;
    this.failModal.classList.remove('hidden');
  }

  private triggerVictory(): void {
    this.phase = 'victory';
    this.keysPressed.clear();
    this.walkTarget = null;
    this.world.setWalkTargetIndicator(null);
    this.world.setVictoryCelebration(true);
    this.sound.playVictoryFanfare();

    const mins = Math.floor(this.runElapsedSec / 60);
    const secs = Math.floor(this.runElapsedSec % 60);
    this.victoryTimeEl.textContent = `${mins}:${secs.toString().padStart(2, '0')}`;
    this.victoryAttemptsEl.textContent = String(this.attempts);
    this.victoryBadgeCountEl.textContent = `${this.earnedBadges.length} / ${this.activeQuests.length}`;

    this.victoryBadgesEl.innerHTML = '';
    if (this.earnedBadges.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'badge-chip';
      empty.textContent = '🏫 Safe Walker';
      this.victoryBadgesEl.appendChild(empty);
    } else {
      for (const q of this.earnedBadges) {
        const chip = document.createElement('span');
        chip.className = 'badge-chip';
        chip.textContent = `${q.badgeIcon} ${q.badgeName}`;
        this.victoryBadgesEl.appendChild(chip);
      }
    }

    this.victoryModal.classList.remove('hidden');
  }

  private updateHud(): void {
    const z = this.world.playerGroup.position.z;
    const totalDist = Math.abs(SCHOOL_GATE_Z);
    const covered = THREE.MathUtils.clamp(-z, 0, totalDist);
    const remaining = Math.max(0, Math.round(totalDist - covered));
    const pct = (covered / totalDist) * 100;

    this.streetNameEl.textContent = this.world.getStreetNameForZ(z);
    this.distanceEl.textContent = remaining === 0 ? 'Arrived!' : `${remaining} m to go`;
    this.progressFillEl.style.width = `${pct.toFixed(1)}%`;
    this.progressMarkerEl.style.left = `${pct.toFixed(1)}%`;
    this.questCountEl.textContent = `Safety Quests: ${this.earnedBadges.length} / ${this.activeQuests.length}`;
    this.attemptEl.textContent = `Walk #${this.attempts}`;
  }

  private updatePlayerMovement(dt: number): { moving: boolean; dirX: number; dirZ: number } {
    let vx = 0;
    let vz = 0;

    if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) vz -= 1;
    if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) vz += 1;
    if (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft')) vx -= 1;
    if (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight')) vx += 1;

    if (vx !== 0 || vz !== 0) {
      const len = Math.hypot(vx, vz);
      vx /= len;
      vz /= len;
      const p = this.world.playerGroup.position;
      p.x = THREE.MathUtils.clamp(p.x + vx * WALK_SPEED_MPS * dt, WALK_MIN_X, WALK_MAX_X);
      p.z = THREE.MathUtils.clamp(p.z + vz * WALK_SPEED_MPS * dt, WALK_MIN_Z, WALK_MAX_Z);
      this.sound.playFootstep(dt);
      return { moving: true, dirX: vx, dirZ: vz };
    }

    if (this.walkTarget) {
      const p = this.world.playerGroup.position;
      const dx = this.walkTarget.x - p.x;
      const dz = this.walkTarget.z - p.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 0.25) {
        this.walkTarget = null;
        this.world.setWalkTargetIndicator(null);
        return { moving: false, dirX: 0, dirZ: 0 };
      }

      const step = Math.min(dist, WALK_SPEED_MPS * dt);
      const nx = dx / dist;
      const nz = dz / dist;
      p.x = THREE.MathUtils.clamp(p.x + nx * step, WALK_MIN_X, WALK_MAX_X);
      p.z = THREE.MathUtils.clamp(p.z + nz * step, WALK_MIN_Z, WALK_MAX_Z);
      this.sound.playFootstep(dt);
      return { moving: true, dirX: nx, dirZ: nz };
    }

    return { moving: false, dirX: 0, dirZ: 0 };
  }

  private animate = (now: number): void => {
    requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    if (this.phase === 'playing') {
      this.runElapsedSec += dt;
      const { moving, dirX, dirZ } = this.updatePlayerMovement(dt);
      this.world.update(dt, moving, dirX, dirZ);

      const playerPos = this.world.playerGroup.position;
      const { status, collision } = this.traffic.update(dt, playerPos);

      // Update road safety alert banner
      if (status.alertType === 'none') {
        this.alertEl.classList.add('hidden');
      } else {
        this.alertEl.classList.remove('hidden', 'danger', 'zebra', 'school-zone');
        this.alertEl.classList.add(status.alertType);
        this.alertIconEl.textContent = status.alertIcon;
        this.alertTextEl.textContent = status.alertText;
      }

      this.updateHud();

      // 1. Check traffic collision first
      if (collision) {
        this.triggerFailLesson(collision, true);
      }
      // 2. Check Dad's Morning Checklist as player steps off the front porch
      else if (!this.dadChecklistDone && !this.dadChecklistActive && playerPos.z <= DAD_TRIGGER_Z) {
        void this.triggerDadChecklist();
      }
      // 3. Check quest preloads & triggers
      else {
        for (const slot of this.activeQuests) {
          if (slot.triggered) continue;
          const distZ = Math.abs(playerPos.z - slot.z);
          if (!slot.preloaded && distZ <= 28) {
            slot.preloaded = true;
            void this.cutscene.preload(slot.quest.id);
          }
          if (distZ <= 3.6) {
            void this.triggerSafetyQuest(slot);
            break;
          }
        }
      }

      // 4. Check Epping Public School gate arrival
      if (this.phase === 'playing' && playerPos.z <= SCHOOL_GATE_Z + 1.4) {
        this.triggerVictory();
      }
    } else if (this.phase === 'title' || this.phase === 'victory') {
      // Keep world gently animated behind title / victory screens
      this.world.update(dt, false, 0, 0);
      this.traffic.update(dt, this.world.playerGroup.position);
    }

    this.world.render();
  };
}

new EppingSafeWalkGame();
