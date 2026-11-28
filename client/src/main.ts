import * as THREE from 'three';
import { gameAudio } from './audio';
import { CutscenePlayer } from './cutscene';
import { GoogleFlowStudio } from './flowStudio';
import {
  clampToWalkable,
  getLegLabelForPos,
  HOME_FACING,
  HOME_SPAWN,
  SCHOOL_GOAL_BOX
} from './mapData';
import { EppingMinimap } from './minimap';
import { DAD_CHECKLIST_SCENARIO, pickRunQuests } from './scenarios';
import type {
  ActiveQuestState,
  GamePhase,
  ScenarioChoice,
  ScenarioDef,
  Vec2
} from './types';
import { EppingWorld } from './world';

class EppingWalkGame {
  private readonly world: EppingWorld;
  private readonly minimap: EppingMinimap;
  private readonly cutscene: CutscenePlayer;
  private readonly flowStudio: GoogleFlowStudio;
  private flowStudioPaused = false;

  // HUD & Modal DOM elements
  private readonly startOverlay: HTMLElement;
  private readonly hudRoot: HTMLElement;
  private readonly legBadgeEl: HTMLElement;
  private readonly questCounterEl: HTMLElement;
  private readonly crossingBannerEl: HTMLElement;
  private readonly toastEl: HTMLElement;

  private readonly choiceModal: HTMLElement;
  private readonly choiceBadgeEl: HTMLElement;
  private readonly choiceTitleEl: HTMLElement;
  private readonly choiceQuestionEl: HTMLElement;
  private readonly choiceListEl: HTMLElement;

  private readonly lessonModal: HTMLElement;
  private readonly lessonTitleEl: HTMLElement;
  private readonly lessonBodyEl: HTMLElement;

  private readonly victoryModal: HTMLElement;
  private readonly victoryTimeEl: HTMLElement;
  private readonly victoryBadgesEl: HTMLElement;

  private readonly muteHudBtn: HTMLButtonElement;

  // Game State
  private phase: GamePhase = 'title';
  private playerPos: Vec2 = { ...HOME_SPAWN };
  private playerHeading = HOME_FACING;
  private clickTarget: Vec2 | null = null;
  private readonly pressedKeys = new Set<string>();

  private checklistDone = false;
  private activeQuests: ActiveQuestState[] = [];
  private activeScenario: ScenarioDef | null = null;

  private runElapsedSec = 0;
  private totalClockSec = 0;
  private stepSoundTimer = 0;
  private toastTimer = 0;
  private lastFrameMs = performance.now();

  private readonly camForward = new THREE.Vector3();
  private readonly camRight = new THREE.Vector3();
  private readonly worldUp = new THREE.Vector3(0, 1, 0);

  constructor() {
    const viewport = this.requireEl('game-viewport');
    this.world = new EppingWorld(viewport);
    this.minimap = new EppingMinimap(
      this.requireEl('minimap-canvas') as HTMLCanvasElement
    );
    this.cutscene = new CutscenePlayer();
    this.flowStudio = new GoogleFlowStudio(
      (paused) => {
        this.flowStudioPaused = paused;
      },
      (scenarioId, objectUrl, fileName) => {
        this.cutscene.setCustomVideoUrl(scenarioId, objectUrl);
        this.showToast(`🎬 Loaded Google Flow MP4 "${fileName}" — ready to play in-game!`, 4.5);
      }
    );

    this.startOverlay = this.requireEl('start-overlay');
    this.hudRoot = this.requireEl('hud-root');
    this.legBadgeEl = this.requireEl('hud-leg-label');
    this.questCounterEl = this.requireEl('hud-quest-count');
    this.crossingBannerEl = this.requireEl('crossing-banner');
    this.toastEl = this.requireEl('hud-toast');

    this.choiceModal = this.requireEl('choice-modal');
    this.choiceBadgeEl = this.requireEl('choice-badge');
    this.choiceTitleEl = this.requireEl('choice-title');
    this.choiceQuestionEl = this.requireEl('choice-question');
    this.choiceListEl = this.requireEl('choice-buttons');

    this.lessonModal = this.requireEl('lesson-modal');
    this.lessonTitleEl = this.requireEl('lesson-title');
    this.lessonBodyEl = this.requireEl('lesson-body');

    this.victoryModal = this.requireEl('victory-modal');
    this.victoryTimeEl = this.requireEl('victory-time');
    this.victoryBadgesEl = this.requireEl('victory-badges');

    this.muteHudBtn = this.requireEl('hud-mute-btn') as HTMLButtonElement;

    this.bindEvents();
    this.cutscene.preloadAll();
    this.setupFreshRun();

    requestAnimationFrame(this.loop);
  }

  private requireEl(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Missing DOM element #${id}`);
    return el;
  }

  private bindEvents(): void {
    this.requireEl('start-game-btn').addEventListener('click', () => {
      gameAudio.unlock();
      this.startOverlay.classList.add('hidden');
      this.hudRoot.classList.remove('hidden');
      this.phase = 'walking';
      this.showToast("Walk down the front path to check in with Dad on the verandah!", 4.5);
    });

    this.requireEl('lesson-restart-btn').addEventListener('click', () => {
      gameAudio.unlock();
      this.lessonModal.classList.add('hidden');
      this.setupFreshRun();
      this.phase = 'walking';
      this.showToast('Back at Home! Let’s practise walking safely to Epping Public School.', 4.0);
    });

    this.requireEl('victory-replay-btn').addEventListener('click', () => {
      gameAudio.unlock();
      this.victoryModal.classList.add('hidden');
      this.world.clearConfetti();
      this.setupFreshRun();
      this.phase = 'walking';
      this.showToast('New Epping Safety Walk! 6 fresh random safety quests await!', 4.2);
    });

    this.muteHudBtn.addEventListener('click', () => {
      gameAudio.muted = !gameAudio.muted;
      if (this.cutscene.isMuted() !== gameAudio.muted) {
        this.cutscene.toggleMute();
      }
      this.muteHudBtn.textContent = gameAudio.muted ? '🔇' : '🔊';
    });

    this.requireEl('zoom-in-btn').addEventListener('click', () => {
      this.world.adjustZoom(-0.12);
    });
    this.requireEl('zoom-out-btn').addEventListener('click', () => {
      this.world.adjustZoom(0.12);
    });

    window.addEventListener('keydown', (e) => {
      if (this.flowStudio.isOpen()) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        if (this.phase === 'walking') {
          e.preventDefault();
          this.pressedKeys.add(k);
          this.clickTarget = null;
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.pressedKeys.delete(e.key.toLowerCase());
    });

    window.addEventListener('blur', () => {
      this.pressedKeys.clear();
    });

    const canvas = this.world.renderer.domElement;
    canvas.addEventListener('pointerdown', (e) => {
      if (this.phase !== 'walking') return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      gameAudio.unlock();
      const raw = this.world.screenToGround(e.clientX, e.clientY);
      if (!raw) return;
      const clamped = clampToWalkable(raw.x, raw.z);
      this.clickTarget = clamped;
      this.world.showClickRipple(clamped);
    });

    canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.phase !== 'walking') return;
        e.preventDefault();
        this.world.adjustZoom(e.deltaY > 0 ? 0.08 : -0.08);
      },
      { passive: false }
    );
  }

  private setupFreshRun(): void {
    this.playerPos = { ...HOME_SPAWN };
    this.playerHeading = HOME_FACING;
    this.clickTarget = null;
    this.pressedKeys.clear();
    this.checklistDone = false;
    this.activeScenario = null;
    this.runElapsedSec = 0;

    // Ensure all modals are strictly hidden
    this.choiceModal.classList.add('hidden');
    this.lessonModal.classList.add('hidden');
    this.victoryModal.classList.add('hidden');

    // Pick 6 random quests out of the 8 Epping quests in geographic order
    this.activeQuests = pickRunQuests().map((scenario) => ({
      scenario,
      completed: false
    }));

    this.world.setPlayerTransform(this.playerPos, this.playerHeading, false, 0);
    this.world.snapCameraTo(this.playerPos);
    this.world.syncQuestBeacons(this.activeQuests);
    this.updateHudCounters();
  }

  private updateHudCounters(): void {
    const done = this.activeQuests.filter((q) => q.completed).length;
    this.questCounterEl.textContent = `${done} / ${this.activeQuests.length} Safety Quests`;
    this.legBadgeEl.textContent = getLegLabelForPos(this.playerPos);
  }

  private showToast(msg: string, durationSec = 3.6): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.remove('hidden');
    this.toastTimer = durationSec;
  }

  private readonly loop = (nowMs: number): void => {
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;
    this.totalClockSec += dt;

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toastEl.classList.add('hidden');
      }
    }

    let isMoving = false;
    if (this.phase === 'walking' && !this.flowStudioPaused) {
      this.runElapsedSec += dt;
      isMoving = this.updatePlayerMovement(dt);
      this.updateHudCounters();
      this.checkScenarioTriggers();
      this.checkSchoolGateGoal();
    }

    this.world.setPlayerTransform(this.playerPos, this.playerHeading, isMoving, dt);

    const simulateTraffic = !this.flowStudioPaused && (this.phase === 'walking' || this.phase === 'title');
    const worldStep = this.world.update(
      dt,
      this.playerPos,
      this.playerHeading,
      simulateTraffic
    );

    // Update road crossing alert banner
    this.updateCrossingBanner(worldStep.activeCrossingId);

    // Handle live vehicle collision on roadway
    if (this.phase === 'walking' && worldStep.hitByVehicle) {
      this.triggerSafetyLesson(
        'Whoa! Stop, Look, Listen, Think!',
        'You stepped onto the road in front of a moving vehicle! In Australia cars drive on the LEFT — always stop one step back from the kerb, look RIGHT, look LEFT, look RIGHT again, and cross only when every lane is completely clear or stopped.'
      );
    }

    // Update live Google-Maps-style Epping minimap
    this.minimap.render({
      playerPos: this.playerPos,
      playerHeading: this.playerHeading,
      activeQuests: this.activeQuests,
      checklistDone: this.checklistDone,
      vehicles: worldStep.vehicles,
      trainZ: this.world.trainZ,
      elapsedSec: this.totalClockSec
    });

    requestAnimationFrame(this.loop);
  };

  private updatePlayerMovement(dt: number): boolean {
    let moveX = 0;
    let moveZ = 0;

    // Camera-aligned WASD / Arrow movement so Up always walks visually UP-screen
    this.world.camera.getWorldDirection(this.camForward);
    this.camForward.y = 0;
    if (this.camForward.lengthSq() > 0.0001) {
      this.camForward.normalize();
    } else {
      this.camForward.set(0, 0, -1);
    }
    this.camRight.crossVectors(this.camForward, this.worldUp).normalize();

    const up = this.pressedKeys.has('w') || this.pressedKeys.has('arrowup');
    const down = this.pressedKeys.has('s') || this.pressedKeys.has('arrowdown');
    const left = this.pressedKeys.has('a') || this.pressedKeys.has('arrowleft');
    const right = this.pressedKeys.has('d') || this.pressedKeys.has('arrowright');

    if (up) {
      moveX += this.camForward.x;
      moveZ += this.camForward.z;
    }
    if (down) {
      moveX -= this.camForward.x;
      moveZ -= this.camForward.z;
    }
    if (right) {
      moveX += this.camRight.x;
      moveZ += this.camRight.z;
    }
    if (left) {
      moveX -= this.camRight.x;
      moveZ -= this.camRight.z;
    }

    const speed = 7.4;

    if (Math.hypot(moveX, moveZ) > 0.05) {
      const len = Math.hypot(moveX, moveZ);
      const nx = moveX / len;
      const nz = moveZ / len;
      const next = clampToWalkable(
        this.playerPos.x + nx * speed * dt,
        this.playerPos.z + nz * speed * dt
      );
      const movedDist = Math.hypot(
        next.x - this.playerPos.x,
        next.z - this.playerPos.z
      );
      this.playerPos = next;
      if (movedDist > 0.002) {
        this.playerHeading = Math.atan2(nx, nz);
        this.tickFootstepSound(dt);
        return true;
      }
      return false;
    }

    // Click / Tap-to-walk smoothly toward target with corridor clamping
    if (this.clickTarget) {
      const dx = this.clickTarget.x - this.playerPos.x;
      const dz = this.clickTarget.z - this.playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.35) {
        this.clickTarget = null;
        return false;
      }
      const step = Math.min(dist, speed * dt);
      const nx = dx / dist;
      const nz = dz / dist;
      const next = clampToWalkable(
        this.playerPos.x + nx * step,
        this.playerPos.z + nz * step
      );
      const moveDx = next.x - this.playerPos.x;
      const moveDz = next.z - this.playerPos.z;
      const actualMove = Math.hypot(moveDx, moveDz);
      if (actualMove < 0.01) {
        // Blocked by corner boundary -> cancel stale click target
        this.clickTarget = null;
        return false;
      }
      this.playerPos = next;
      this.playerHeading = Math.atan2(moveDx, moveDz);
      this.tickFootstepSound(dt);
      return true;
    }

    return false;
  }

  private tickFootstepSound(dt: number): void {
    this.stepSoundTimer -= dt;
    if (this.stepSoundTimer <= 0) {
      this.stepSoundTimer = 0.32;
      gameAudio.playStep();
    }
  }

  private updateCrossingBanner(crossingId: string | null): void {
    if (this.phase !== 'walking' || !crossingId) {
      this.crossingBannerEl.classList.add('hidden');
      return;
    }

    this.crossingBannerEl.classList.remove('hidden', 'banner-danger', 'banner-safe');

    if (crossingId === 'oxford-unmarked') {
      this.crossingBannerEl.classList.add('banner-danger');
      this.crossingBannerEl.textContent =
        '⚠️ Unmarked Oxford St Side-Street — Stop, Look, Listen, Think!';
    } else if (crossingId === 'pembroke-zebra') {
      this.crossingBannerEl.classList.add('banner-safe');
      this.crossingBannerEl.textContent =
        '🦓 Pembroke St Zebra Crossing — Watch for red brake lights & wait until cars STOP!';
    } else if (crossingId === 'norfolk-zebra') {
      this.crossingBannerEl.classList.add('banner-safe');
      this.crossingBannerEl.textContent =
        '🛑 Norfolk Rd 40 km/h School Zone — Cross safely with the Lollipop Supervisor!';
    }
  }

  private checkScenarioTriggers(): void {
    // 1. Trigger Dad's Morning Checklist first on Home front path
    if (!this.checklistDone) {
      const d = Math.hypot(
        this.playerPos.x - DAD_CHECKLIST_SCENARIO.triggerPos.x,
        this.playerPos.z - DAD_CHECKLIST_SCENARIO.triggerPos.z
      );
      if (d <= DAD_CHECKLIST_SCENARIO.triggerRadius) {
        void this.startScenarioSequence(DAD_CHECKLIST_SCENARIO);
        return;
      }
    }

    // 2. Check active uncompleted quests along the 4 Epping legs
    for (const q of this.activeQuests) {
      if (q.completed) continue;
      const d = Math.hypot(
        this.playerPos.x - q.scenario.triggerPos.x,
        this.playerPos.z - q.scenario.triggerPos.z
      );
      if (d <= q.scenario.triggerRadius) {
        void this.startScenarioSequence(q.scenario);
        return;
      }
    }
  }

  /**
   * CRITICAL PLAYTEST UX FLOW:
   * Trigger -> Pause Game -> Ensure Choice Modal is HIDDEN -> Play Full Cutscene ->
   * ONLY AFTER Cutscene Ends (or Skip clicked) -> Show Choice Modal!
   */
  private async startScenarioSequence(scenario: ScenarioDef): Promise<void> {
    if (this.phase !== 'walking') return;

    // 1. Pause game & clear all movement input
    this.phase = 'cutscene';
    this.activeScenario = scenario;
    this.clickTarget = null;
    this.pressedKeys.clear();
    this.crossingBannerEl.classList.add('hidden');

    // 2. Strictly hide choice modal while cutscene / voice narration plays!
    this.choiceModal.classList.add('hidden');
    gameAudio.playQuestTrigger();

    // 3. Play full cutscene video (or fallback storyboard + speech) to completion or Skip
    await this.cutscene.play(scenario);

    // Guard against external phase reset
    if (this.phase !== 'cutscene' || this.activeScenario?.id !== scenario.id) {
      return;
    }

    // 4. Cutscene finished (or Skip clicked) -> NOW reveal the choice modal cleanly!
    this.phase = 'choice';
    this.showChoiceModal(scenario);
  }

  private showChoiceModal(scenario: ScenarioDef): void {
    this.choiceBadgeEl.textContent = `${scenario.badgeIcon}  ${scenario.legName}`;
    this.choiceTitleEl.textContent = scenario.title;
    this.choiceQuestionEl.textContent = scenario.promptQuestion;

    // Shuffle choice order for random quests (keep Dad's Yes first for natural reading)
    const options: ScenarioChoice[] = scenario.isIntroChecklist
      ? [...scenario.choices]
      : Math.random() < 0.5
        ? [scenario.choices[0], scenario.choices[1]]
        : [scenario.choices[1], scenario.choices[0]];

    this.choiceListEl.innerHTML = '';
    options.forEach((opt, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice-btn';
      btn.innerHTML = `<span class="choice-key">${idx === 0 ? 'A' : 'B'}</span><span class="choice-text">${opt.label}</span>`;
      btn.addEventListener('click', () => this.handleChoiceSelection(scenario, opt));
      this.choiceListEl.appendChild(btn);
    });

    this.choiceModal.classList.remove('hidden');
  }

  private handleChoiceSelection(scenario: ScenarioDef, choice: ScenarioChoice): void {
    this.choiceModal.classList.add('hidden');

    if (!choice.isSafe) {
      this.triggerSafetyLesson(choice.feedbackTitle, choice.feedbackBody);
      return;
    }

    gameAudio.playSafeSuccess();

    if (scenario.isIntroChecklist) {
      this.checklistDone = true;
      this.showToast(
        `✅ ${choice.feedbackTitle} Follow the golden chevrons along Oxford St!`,
        4.6
      );
    } else {
      const entry = this.activeQuests.find((q) => q.scenario.id === scenario.id);
      if (entry) {
        entry.completed = true;
        this.world.markQuestBeaconComplete(scenario.id);
      }
      this.showToast(
        `${scenario.badgeIcon} ${choice.feedbackTitle} — ${choice.feedbackBody}`,
        5.0
      );
    }

    this.activeScenario = null;
    this.updateHudCounters();
    this.phase = 'walking';
  }

  private triggerSafetyLesson(title: string, body: string): void {
    this.phase = 'lesson';
    this.clickTarget = null;
    this.pressedKeys.clear();
    this.choiceModal.classList.add('hidden');
    this.crossingBannerEl.classList.add('hidden');

    gameAudio.playWarning();
    this.lessonTitleEl.textContent = title;
    this.lessonBodyEl.textContent = body;
    this.lessonModal.classList.remove('hidden');
  }

  private checkSchoolGateGoal(): void {
    const p = this.playerPos;
    const inGoal =
      p.x >= SCHOOL_GOAL_BOX.minX &&
      p.x <= SCHOOL_GOAL_BOX.maxX &&
      p.z >= SCHOOL_GOAL_BOX.minZ &&
      p.z <= SCHOOL_GOAL_BOX.maxZ;

    if (!inGoal) return;

    const remaining = this.activeQuests.filter((q) => !q.completed).length;
    if (remaining > 0) {
      this.showToast(
        `Almost there! Complete ${remaining} remaining golden Safety Quest${remaining > 1 ? 's' : ''} on the map first.`,
        3.5
      );
      return;
    }

    // VICTORY CELEBRATION AT EPPING PUBLIC SCHOOL!
    this.phase = 'victory';
    this.clickTarget = null;
    this.pressedKeys.clear();
    this.crossingBannerEl.classList.add('hidden');

    gameAudio.playVictory();
    this.world.triggerVictoryConfetti();

    const mins = Math.floor(this.runElapsedSec / 60);
    const secs = Math.floor(this.runElapsedSec % 60);
    this.victoryTimeEl.textContent = `Safe Walk Time: ${mins}m ${secs.toString().padStart(2, '0')}s`;

    const badges = [
      { icon: DAD_CHECKLIST_SCENARIO.badgeIcon, name: DAD_CHECKLIST_SCENARIO.badgeName },
      ...this.activeQuests.map((q) => ({
        icon: q.scenario.badgeIcon,
        name: q.scenario.badgeName
      }))
    ];

    this.victoryBadgesEl.innerHTML = '';
    for (const b of badges) {
      const pill = document.createElement('div');
      pill.className = 'badge-pill';
      pill.innerHTML = `<span class="badge-icon">${b.icon}</span><span>${b.name}</span>`;
      this.victoryBadgesEl.appendChild(pill);
    }

    this.victoryModal.classList.remove('hidden');
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new EppingWalkGame();
});
