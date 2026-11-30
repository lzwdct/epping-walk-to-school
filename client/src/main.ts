import * as THREE from 'three';
import { easeInOutCubic } from './animationMath';
import { gameAudio } from './audio';
import { CutscenePlayer } from './cutscene';
import { type PhotoSpotRuntime, type PowerUpKind } from './gameplayExtras';
import {
  clampToWalkable,
  CROSSINGS,
  getLegLabelForPos,
  HOME_FACING,
  HOME_SPAWN,
  SCHOOL_GOAL_BOX
} from './mapData';
import { EppingMinimap } from './minimap';
import { computeRank } from './progression';
import { DAD_CHECKLIST_SCENARIO, pickRunQuests } from './scenarios';
import type {
  ActiveQuestState,
  GamePhase,
  ScenarioChoice,
  ScenarioDef,
  Vec2
} from './types';
import { EppingWorld, WORLD_NPC_POSITIONS } from './world';

const SCHOOL_BELL_TOTAL_SEC = 180;
const MAX_HEARTS = 3;

type LessonResumeAction =
  | { kind: 'quest-retry'; scenario: ScenarioDef; refillHearts: boolean }
  | { kind: 'kerb-continue'; safePos: Vec2; safeHeading: number; refillHearts: boolean };

class EppingWalkGame {
  private readonly world: EppingWorld;
  private readonly minimap: EppingMinimap;
  private readonly cutscene: CutscenePlayer;

  // DOM elements
  private readonly fxLayer: HTMLElement;
  private readonly cameraFlashEl: HTMLElement;

  private readonly startOverlay: HTMLElement;
  private readonly hudRoot: HTMLElement;
  private readonly legBadgeEl: HTMLElement;
  private readonly questCounterEl: HTMLElement;
  private readonly hudHeartsEl: HTMLElement;
  private readonly hudScoreEl: HTMLElement;
  private readonly hudComboEl: HTMLElement;
  private readonly hudClockEl: HTMLElement;
  private readonly hudStarsEl: HTMLElement;
  private readonly hudPhotosEl: HTMLElement;
  private readonly hudPowerupEl: HTMLElement;
  private readonly crossingBannerEl: HTMLElement;
  private readonly photoPromptEl: HTMLElement;
  private readonly toastEl: HTMLElement;

  // Action Pad buttons
  private readonly staminaFillEl: HTMLElement;
  private readonly btnJump: HTMLButtonElement;
  private readonly btnSprint: HTMLButtonElement;
  private readonly btnShield: HTMLButtonElement;
  private readonly btnLook: HTMLButtonElement;
  private readonly btnSnap: HTMLButtonElement;
  private readonly btnGday: HTMLButtonElement;

  // Modals
  private readonly choiceModal: HTMLElement;
  private readonly choiceBadgeEl: HTMLElement;
  private readonly choiceSpeedHintEl: HTMLElement;
  private readonly choiceTitleEl: HTMLElement;
  private readonly choiceQuestionEl: HTMLElement;
  private readonly choiceListEl: HTMLElement;

  private readonly lessonModal: HTMLElement;
  private readonly lessonTagEl: HTMLElement;
  private readonly lessonTitleEl: HTMLElement;
  private readonly lessonBodyEl: HTMLElement;
  private readonly lessonPrimaryBtn: HTMLButtonElement;

  private readonly victoryModal: HTMLElement;
  private readonly victoryRankBadgeEl: HTMLElement;
  private readonly victoryTimeEl: HTMLElement;
  private readonly victoryBreakdownEl: HTMLElement;
  private readonly victoryBadgesEl: HTMLElement;

  private readonly muteHudBtn: HTMLButtonElement;

  // Core Game State
  private phase: GamePhase = 'title';
  private playerPos: Vec2 = { ...HOME_SPAWN };
  private playerHeading = HOME_FACING;
  private clickTarget: Vec2 | null = null;
  private readonly pressedKeys = new Set<string>();
  private pointerSprintHeld = false;

  // Jump, Double-Jump Somersault & Disney 12 motion state
  private jumpPhase: 'grounded' | 'anticipation' | 'airborne' | 'landing' = 'grounded';
  private jumpPhaseTimer = 0;
  private jumpHeight = 0;
  private jumpVelY = 0;
  private squashY = 1.0;
  private doubleJumpUsed = false;
  private doubleJumpFlipTimer = 0;

  // Mario & Sonic Power-Ups, Scooter, Spring/Boost Carry & Stumble
  private turboTimer = 0;
  private magnetTimer = 0;
  private starShieldTimer = 0;
  private superFeverTimer = 0;
  private scooterTimer = 0;
  private boostPadTimer = 0;
  private boostPadDir: Vec2 = { x: 0, z: -1 };
  private bakeryBoostTimer = 0;
  private hoopBoostTimer = 0;
  private springCarryTimer = 0;
  private springCarryDir: Vec2 = { x: 0, z: -1 };
  private stumbleTimer = 0;
  private stumbleVel: Vec2 = { x: 0, z: 0 };

  // v2.3 Playable Toy-Box State & Badges
  private redCoinActive = false;
  private redCoinCount = 0;
  private redCoinTimeLeft = 0;
  private nearFetchDog = false;
  private scooterProBadge = false;
  private redCoinMasterBadge = false;
  private balloonMasterBadge = false;
  private fetchBuddyBadge = false;
  private ecoHeroBadge = false;

  // Movement & Action Timers
  private stamina = 100;
  private staminaExhaustCooldown = 0;
  private wetShoesTimer = 0;
  private shieldTimer = 0;
  private shieldCooldown = 0;
  private invulnTimer = 0;
  private lookAnimTimer = 0;
  private kerbStillTimer = 0;
  private gdayCooldown = 0;

  // Arcade & Scoring State
  private hearts = MAX_HEARTS;
  private questScore = 0;
  private actionScore = 0;
  private runStars = 0;
  private runPhotos = 0;
  private runKoalas = 0;
  private comboCount = 0;
  private comboTimer = 0;
  private bellRangAnnounced = false;
  private magpieWarningActive = false;

  // Neighborhood Set-Piece flags
  private metroRaceActive = false;
  private metroRaceSprintSec = 0;
  private metroRaceWon = false;
  private lollipopHighFived = false;

  // Quests & Checkpoints
  private checklistDone = false;
  private activeQuests: ActiveQuestState[] = [];
  private activeScenario: ScenarioDef | null = null;
  private currentChoiceOptions: ScenarioChoice[] = [];
  private choiceOpenedAtMs = 0;
  private lessonAction: LessonResumeAction | null = null;

  private checkpointLeg = 0;
  private checkpointPos: Vec2 = { x: 66, z: 62 };
  private checkpointHeading = -Math.PI / 2;
  private readonly lookedCrossings = new Set<string>();
  private readonly greetedNpcs = new Set<string>();
  private metroHonkedThisRun = false;
  private nearbyPhotoSpot: PhotoSpotRuntime | null = null;
  private latestVehicles: { x: number; z: number }[] = [];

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

    this.fxLayer = this.requireEl('fx-layer');
    this.cameraFlashEl = this.requireEl('camera-flash');

    this.startOverlay = this.requireEl('start-overlay');
    this.hudRoot = this.requireEl('hud-root');
    this.legBadgeEl = this.requireEl('hud-leg-label');
    this.questCounterEl = this.requireEl('hud-quest-count');
    this.hudHeartsEl = this.requireEl('hud-hearts');
    this.hudScoreEl = this.requireEl('hud-score');
    this.hudComboEl = this.requireEl('hud-combo');
    this.hudClockEl = this.requireEl('hud-clock');
    this.hudStarsEl = this.requireEl('hud-stars');
    this.hudPhotosEl = this.requireEl('hud-photos');
    this.hudPowerupEl = this.requireEl('hud-powerup');
    this.crossingBannerEl = this.requireEl('crossing-banner');
    this.photoPromptEl = this.requireEl('photo-prompt');
    this.toastEl = this.requireEl('hud-toast');

    this.staminaFillEl = this.requireEl('stamina-fill');
    this.btnJump = this.requireEl('btn-jump') as HTMLButtonElement;
    this.btnSprint = this.requireEl('btn-sprint') as HTMLButtonElement;
    this.btnShield = this.requireEl('btn-shield') as HTMLButtonElement;
    this.btnLook = this.requireEl('btn-look') as HTMLButtonElement;
    this.btnSnap = this.requireEl('btn-snap') as HTMLButtonElement;
    this.btnGday = this.requireEl('btn-gday') as HTMLButtonElement;

    this.choiceModal = this.requireEl('choice-modal');
    this.choiceBadgeEl = this.requireEl('choice-badge');
    this.choiceSpeedHintEl = this.requireEl('choice-speed-hint');
    this.choiceTitleEl = this.requireEl('choice-title');
    this.choiceQuestionEl = this.requireEl('choice-question');
    this.choiceListEl = this.requireEl('choice-buttons');

    this.lessonModal = this.requireEl('lesson-modal');
    this.lessonTagEl = this.requireEl('lesson-tag');
    this.lessonTitleEl = this.requireEl('lesson-title');
    this.lessonBodyEl = this.requireEl('lesson-body');
    this.lessonPrimaryBtn = this.requireEl('lesson-primary-btn') as HTMLButtonElement;

    this.victoryModal = this.requireEl('victory-modal');
    this.victoryRankBadgeEl = this.requireEl('victory-rank-badge');
    this.victoryTimeEl = this.requireEl('victory-time');
    this.victoryBreakdownEl = this.requireEl('victory-breakdown');
    this.victoryBadgesEl = this.requireEl('victory-badges');

    this.muteHudBtn = this.requireEl('hud-mute-btn') as HTMLButtonElement;

    this.bindEvents();
    this.cutscene.preloadAll();
    this.setupFreshRun();

    if (
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('inspect') === '1'
    ) {
      this.startOverlay.classList.add('hidden');
      this.hudRoot.classList.remove('hidden');
      this.phase = 'walking';
    }

    requestAnimationFrame(this.loop);
  }

  private requireEl(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) throw new Error(`Missing DOM element #${id}`);
    return el;
  }

  private bindEvents(): void {
    // Instant Play Now button
    this.requireEl('start-game-btn').addEventListener('click', (e) => {
      (e.currentTarget as HTMLButtonElement).blur();
      gameAudio.unlock();
      this.startNewRunFromStart();
    });

    // Frustration-Free Safety Lesson Primary Action
    this.lessonPrimaryBtn.addEventListener('click', (e) => {
      (e.currentTarget as HTMLButtonElement).blur();
      gameAudio.unlock();
      this.handleLessonPrimaryAction();
    });

    // Optional Secondary Link: Start Fresh From Home
    this.requireEl('lesson-restart-btn').addEventListener('click', (e) => {
      (e.currentTarget as HTMLButtonElement).blur();
      gameAudio.unlock();
      this.lessonModal.classList.add('hidden');
      this.startNewRunFromStart();
    });

    // Victory Play Again
    this.requireEl('victory-replay-btn').addEventListener('click', (e) => {
      (e.currentTarget as HTMLButtonElement).blur();
      gameAudio.unlock();
      this.victoryModal.classList.add('hidden');
      this.world.clearConfetti();
      this.startNewRunFromStart();
    });

    // HUD tools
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

    // Bottom-Right Action Pad (mouse & touch friendly!)
    this.btnJump.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      gameAudio.unlock();
      this.triggerJump();
    });
    this.btnSprint.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      gameAudio.unlock();
      this.pointerSprintHeld = true;
    });
    const releaseSprint = (): void => {
      this.pointerSprintHeld = false;
    };
    this.btnSprint.addEventListener('pointerup', releaseSprint);
    this.btnSprint.addEventListener('pointerleave', releaseSprint);
    this.btnSprint.addEventListener('pointercancel', releaseSprint);

    this.btnShield.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      gameAudio.unlock();
      this.triggerShield();
    });
    this.btnLook.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      gameAudio.unlock();
      this.triggerLookCheck();
    });
    this.btnSnap.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      gameAudio.unlock();
      this.triggerPhotoSnap();
    });
    this.btnGday.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      gameAudio.unlock();
      this.triggerGday();
    });

    // Clickable proximity prompt (Photo Snap OR Park Dog Play Fetch!)
    this.photoPromptEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      gameAudio.unlock();
      if (this.nearbyPhotoSpot) {
        this.triggerPhotoSnap();
      } else if (this.nearFetchDog) {
        this.tryPlayDogFetch();
      }
    });

    // Strict e.code keyboard handler (100% Korean IME safe!)
    const heldCodes = new Set([
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'ShiftLeft',
      'ShiftRight'
    ]);

    window.addEventListener('keydown', (e) => {
      // Instant start with Space or Enter from Start screen!
      if (this.phase === 'title' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        gameAudio.unlock();
        this.startNewRunFromStart();
        return;
      }

      // Keyboard quick-select inside Choice Modal (ONLY Digit1/Digit2/Digit3 — NEVER KeyA/KeyB/KeyC so WASD/Shield never auto-submit!)
      if (this.phase === 'choice' && this.activeScenario) {
        if (e.repeat || performance.now() - this.choiceOpenedAtMs < 450) {
          return;
        }
        let idx = -1;
        if (e.code === 'Digit1') idx = 0;
        else if (e.code === 'Digit2') idx = 1;
        else if (e.code === 'Digit3') idx = 2;
        if (idx >= 0 && idx < this.currentChoiceOptions.length) {
          e.preventDefault();
          this.handleChoiceSelection(this.activeScenario, this.currentChoiceOptions[idx]);
        }
        return;
      }

      if (this.phase !== 'walking') return;

      if (heldCodes.has(e.code)) {
        e.preventDefault();
        this.pressedKeys.add(e.code);
        if (e.code !== 'ShiftLeft' && e.code !== 'ShiftRight') {
          this.clickTarget = null;
        }
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        this.triggerJump();
      } else if (e.code === 'KeyE' || e.code === 'KeyC') {
        e.preventDefault();
        this.triggerShield();
      } else if (e.code === 'KeyQ') {
        e.preventDefault();
        this.triggerLookCheck();
      } else if (e.code === 'KeyF') {
        e.preventDefault();
        this.triggerPhotoSnap();
      } else if (e.code === 'KeyH') {
        e.preventDefault();
        this.triggerGday();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.pressedKeys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.pressedKeys.clear();
      this.pointerSprintHeld = false;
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

  private startNewRunFromStart(): void {
    this.startOverlay.classList.add('hidden');
    this.hudRoot.classList.remove('hidden');
    this.setupFreshRun();
    this.phase = 'walking';
    void this.startScenarioSequence(DAD_CHECKLIST_SCENARIO);
  }

  private setupFreshRun(): void {
    this.playerPos = { ...HOME_SPAWN };
    this.playerHeading = HOME_FACING;
    this.clickTarget = null;
    this.pressedKeys.clear();
    this.pointerSprintHeld = false;

    this.jumpPhase = 'grounded';
    this.jumpPhaseTimer = 0;
    this.jumpHeight = 0;
    this.jumpVelY = 0;
    this.squashY = 1.0;
    this.doubleJumpUsed = false;
    this.doubleJumpFlipTimer = 0;

    this.turboTimer = 0;
    this.magnetTimer = 0;
    this.starShieldTimer = 0;
    this.superFeverTimer = 0;
    this.scooterTimer = 0;
    this.boostPadTimer = 0;
    this.bakeryBoostTimer = 0;
    this.hoopBoostTimer = 0;
    this.springCarryTimer = 0;
    this.stumbleTimer = 0;

    this.redCoinActive = false;
    this.redCoinCount = 0;
    this.redCoinTimeLeft = 0;
    this.nearFetchDog = false;
    this.scooterProBadge = false;
    this.redCoinMasterBadge = false;
    this.balloonMasterBadge = false;
    this.fetchBuddyBadge = false;
    this.ecoHeroBadge = false;

    this.stamina = 100;
    this.staminaExhaustCooldown = 0;
    this.wetShoesTimer = 0;
    this.shieldTimer = 0;
    this.shieldCooldown = 0;
    this.invulnTimer = 0;
    this.lookAnimTimer = 0;
    this.kerbStillTimer = 0;
    this.gdayCooldown = 0;

    this.hearts = MAX_HEARTS;
    this.questScore = 0;
    this.actionScore = 0;
    this.runStars = 0;
    this.runPhotos = 0;
    this.runKoalas = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.bellRangAnnounced = false;
    this.magpieWarningActive = false;

    this.metroRaceActive = false;
    this.metroRaceSprintSec = 0;
    this.metroRaceWon = false;
    this.lollipopHighFived = false;

    this.checkpointLeg = 0;
    this.checkpointPos = { x: 66, z: 62 };
    this.checkpointHeading = -Math.PI / 2;
    this.lookedCrossings.clear();
    this.greetedNpcs.clear();
    this.metroHonkedThisRun = false;
    this.nearbyPhotoSpot = null;

    this.checklistDone = false;
    this.activeScenario = null;
    this.lessonAction = null;
    this.runElapsedSec = 0;

    this.choiceModal.classList.add('hidden');
    this.lessonModal.classList.add('hidden');
    this.victoryModal.classList.add('hidden');
    this.photoPromptEl.classList.add('hidden');
    this.crossingBannerEl.classList.add('hidden');
    this.hudPowerupEl.classList.add('hidden');

    this.activeQuests = pickRunQuests().map((scenario) => ({
      scenario,
      completed: false
    }));

    this.world.extras.resetForFreshRun();
    this.world.toybox.resetForFreshRun();
    this.world.setPlayerTransform(
      this.playerPos,
      this.playerHeading,
      {
        isMoving: false,
        isSprinting: false,
        turboOrBoostActive: false,
        superFeverActive: false,
        scooterActive: false,
        jumpHeight: 0,
        doubleJumpFlipRad: 0,
        squashY: 1,
        shieldActive: false,
        starShieldActive: false,
        magnetActive: false,
        invulnActive: false,
        lookAnimT: 0
      },
      0
    );
    this.world.snapCameraTo(this.playerPos);
    this.world.syncQuestBeacons(this.activeQuests);
    this.updateHudCounters();
  }

  private getCurrentTotalScore(): number {
    return this.questScore + this.actionScore;
  }

  private spawnFloatingPopup(
    text: string,
    worldPos?: THREE.Vector3,
    variant: 'gold' | 'purple' | 'cyan' | 'danger' = 'gold'
  ): void {
    const pos =
      worldPos ?? new THREE.Vector3(this.playerPos.x, this.jumpHeight + 2.35, this.playerPos.z);
    const screen = this.world.projectWorldToScreen(pos);
    const el = document.createElement('div');
    el.className = `floating-popup${variant === 'gold' ? '' : ` popup-${variant}`}`;
    el.textContent = text;
    el.style.left = `${Math.max(80, Math.min(window.innerWidth - 80, screen.x))}px`;
    el.style.top = `${Math.max(70, Math.min(window.innerHeight - 90, screen.y))}px`;
    this.fxLayer.appendChild(el);
    window.setTimeout(() => {
      el.remove();
    }, 1120);
  }

  private triggerCameraFlash(): void {
    this.cameraFlashEl.classList.remove('hidden');
    void this.cameraFlashEl.offsetWidth;
    window.setTimeout(() => {
      this.cameraFlashEl.classList.add('hidden');
    }, 320);
  }

  private triggerJump(): void {
    if (this.phase !== 'walking') return;

    // 1. Grounded -> crisp Disney anticipation crouch + launch!
    if (this.jumpPhase === 'grounded' || this.jumpPhase === 'landing') {
      this.jumpPhase = 'anticipation';
      this.jumpPhaseTimer = 0.055;
      this.squashY = 0.84;
      this.doubleJumpUsed = false;
      return;
    }

    // 2. Airborne -> Mario Double-Jump 360° Somersault Flip (OR Scooter Ollie Flip when riding!)
    if (this.jumpPhase === 'airborne' && !this.doubleJumpUsed) {
      this.doubleJumpUsed = true;
      const feverBoost = this.superFeverTimer > 0 ? 1.18 : 1.0;
      this.jumpVelY = Math.max(this.jumpVelY * 0.35 + 6.4, 7.6 * feverBoost);
      this.doubleJumpFlipTimer = 0.42;
      this.squashY = 1.26;
      this.world.spawnDoubleJumpPuff(this.playerPos, this.jumpHeight);
      if (this.scooterTimer > 0) {
        this.actionScore += 150;
        this.scooterProBadge = true;
        gameAudio.playScooterOllie();
        this.world.triggerCameraShake(0.22, 0.16);
        this.world.toybox.spawnBurst(
          new THREE.Vector3(this.playerPos.x, this.jumpHeight + 0.3, this.playerPos.z),
          '#facc15',
          16,
          4.4
        );
        this.spawnFloatingPopup('🛹 SICK OLLIE! +150', undefined, 'purple');
      } else {
        gameAudio.playDoubleJump();
      }
    }
  }

  private handleCrossingButtonReward(res: { label: string; worldPos: THREE.Vector3 }): void {
    this.actionScore += 150;
    gameAudio.playAussieCrossingBeep();
    this.spawnFloatingPopup('🟢 Green Man Ready! +150', res.worldPos, 'cyan');
    this.showToast(
      `🟢 Bip-bip-bip! ${res.label} button pressed — wait for cars to stop!`,
      3.4
    );
  }

  private tryPlayDogFetch(): boolean {
    if (!this.world.toybox.triggerDogFetch(this.playerPos)) return false;
    this.nearFetchDog = false;
    this.actionScore += 250;
    this.fetchBuddyBadge = true;
    gameAudio.playDogBarkHappy();
    this.spawnFloatingPopup('🎾 Good Boy Fetch! +250', undefined, 'gold');
    this.showToast('🎾 Good boy! Watch the friendly Epping Oval pup fetch your ball! +250', 3.4);
    return true;
  }

  private triggerShield(): void {
    if (this.phase !== 'walking') return;
    const btnHit = this.world.toybox.tryPressCrossingButton(this.playerPos);
    if (btnHit) {
      this.handleCrossingButtonReward(btnHit);
      return;
    }
    if (this.shieldTimer > 0 || this.shieldCooldown > 0) return;
    this.shieldTimer = 1.2;
    this.shieldCooldown = 0;
    gameAudio.playShield();
    this.spawnFloatingPopup('🛡️ HAT SHIELD!', undefined, 'gold');
  }

  private findLookableCrossing(): (typeof CROSSINGS)[number] | null {
    const p = this.playerPos;
    for (const c of CROSSINGS) {
      if (this.lookedCrossings.has(c.id)) continue;
      const inApproach =
        p.x >= c.approachBox.minX &&
        p.x <= c.approachBox.maxX &&
        p.z >= c.approachBox.minZ &&
        p.z <= c.approachBox.maxZ;
      const inHazard =
        p.x >= c.hazardBox.minX &&
        p.x <= c.hazardBox.maxX &&
        p.z >= c.hazardBox.minZ &&
        p.z <= c.hazardBox.maxZ;
      if (inApproach && !inHazard) {
        return c;
      }
    }
    return null;
  }

  private triggerLookCheck(): void {
    if (this.phase !== 'walking') return;
    const btnHit = this.world.toybox.tryPressCrossingButton(this.playerPos);
    if (btnHit) {
      this.handleCrossingButtonReward(btnHit);
    }
    const crossing = this.findLookableCrossing();
    this.lookAnimTimer = 0.9;
    gameAudio.playLookCheck();

    if (crossing) {
      this.lookedCrossings.add(crossing.id);
      this.actionScore += 150;
      this.spawnFloatingPopup('👀 Stop, Look, Listen! +150', undefined, 'cyan');
      this.showToast(`👀 Stop, Look, Listen! +150 at ${crossing.name}`, 3.0);
    } else if (!btnHit) {
      this.spawnFloatingPopup('👀 Looking Right & Left!', undefined, 'cyan');
    }
  }

  private triggerPhotoSnap(): void {
    if (this.phase !== 'walking') return;
    const btnHit = this.world.toybox.tryPressCrossingButton(this.playerPos);
    if (btnHit) {
      this.handleCrossingButtonReward(btnHit);
      return;
    }
    if (!this.nearbyPhotoSpot && this.tryPlayDogFetch()) {
      return;
    }
    if (!this.nearbyPhotoSpot) {
      this.showToast('📷 Walk closer to a glowing cyan Photo Spot to snap a Sydney landmark!', 2.4);
      return;
    }
    const snapped = this.world.extras.snapPhotoSpot(this.nearbyPhotoSpot.id);
    if (!snapped) return;
    this.nearbyPhotoSpot = null;
    this.runPhotos += 1;
    this.actionScore += 200;
    gameAudio.playPhotoSnap();
    this.triggerCameraFlash();
    this.spawnFloatingPopup(`📷 ${snapped.label} +200!`, undefined, 'cyan');
    this.showToast(`📷 Photo Snapped: ${snapped.label}! (${this.runPhotos}/4)`, 3.4);
  }

  private triggerGday(): void {
    if (this.phase !== 'walking' || this.gdayCooldown > 0) return;
    this.gdayCooldown = 0.7;
    gameAudio.playGdayBell();
    this.world.triggerGdayRing(this.playerPos);
    this.spawnFloatingPopup("G'day! 👋", undefined, 'gold');

    // Interactive Friendly Park Dog Play Fetch!
    this.tryPlayDogFetch();

    const npcs: { id: 'dad' | 'lollipop' | 'teacher'; label: string; pos: Vec2 }[] = [
      { id: 'dad', label: 'Dad', pos: WORLD_NPC_POSITIONS.dad },
      { id: 'lollipop', label: 'Lollipop Supervisor', pos: WORLD_NPC_POSITIONS.lollipop },
      { id: 'teacher', label: 'Teacher', pos: WORLD_NPC_POSITIONS.teacher }
    ];
    for (const npc of npcs) {
      const dist = Math.hypot(this.playerPos.x - npc.pos.x, this.playerPos.z - npc.pos.z);
      if (dist < 10.0) {
        this.world.boostNpcWave(npc.id);
        if (!this.greetedNpcs.has(npc.id)) {
          this.greetedNpcs.add(npc.id);
          this.actionScore += 100;
          this.spawnFloatingPopup('👋 Friendly Wave! +100', undefined, 'gold');
          this.showToast(`👋 ${npc.label} waved right back! +100`, 2.8);
        }
      }
    }

    if (this.playerPos.x < 12 && Math.abs(this.world.trainZ - this.playerPos.z) < 32) {
      gameAudio.playTrainHorn();
      if (!this.metroHonkedThisRun) {
        this.metroHonkedThisRun = true;
        this.actionScore += 150;
        this.spawnFloatingPopup('🚆 Metro Honked Back! +150', undefined, 'cyan');
        this.showToast('🚆 Toot-Toot! The Sydney Metro M1 honked back! +150', 3.2);
      }
    }

    for (const v of this.latestVehicles) {
      if (Math.hypot(this.playerPos.x - v.x, this.playerPos.z - v.z) < 9.0) {
        gameAudio.playCarBeep();
        break;
      }
    }

    const nearMagpie =
      this.playerPos.z >= -80 && this.playerPos.z <= -30 && this.playerPos.x >= 44;
    if (nearMagpie && this.world.tauntMagpie(this.playerPos)) {
      gameAudio.playMagpieAlert();
      this.showToast('😈 Cheeky! You taunted the magpie — press [E] Shield for +300!', 2.6);
    }
  }

  private activatePowerUp(kind: PowerUpKind, worldPos: THREE.Vector3): void {
    gameAudio.playBlockBonk();
    gameAudio.playPowerUp();
    this.world.triggerCameraShake(0.24, 0.18);

    if (kind === 'turbo') {
      this.turboTimer = 7.0;
      this.stamina = 100;
      this.spawnFloatingPopup('⚡ TURBO SNEAKERS!', worldPos, 'cyan');
      this.showToast('⚡ Turbo Sneakers! Zoom down the footpath for 7 seconds!', 3.0);
    } else if (kind === 'magnet') {
      this.magnetTimer = 10.0;
      this.spawnFloatingPopup('🧲 STAR MAGNET!', worldPos, 'purple');
      this.showToast('🧲 Star Magnet! Every nearby star & ring zips right to you!', 3.0);
    } else if (kind === 'star-shield') {
      this.starShieldTimer = 14.0;
      this.spawnFloatingPopup('⭐ STAR SHIELD!', worldPos, 'gold');
      this.showToast('⭐ Orbiting Star Shield! Auto-deflects magpies & cones!', 3.0);
    } else {
      this.actionScore += 100;
      this.spawnFloatingPopup('🎉 STAR FOUNTAIN!', worldPos, 'gold');
      this.showToast('🎉 Star Fountain! Grab the bouncy golden bonus stars!', 2.8);
    }
  }

  private updateHudCounters(): void {
    const done = this.activeQuests.filter((q) => q.completed).length;
    this.questCounterEl.textContent = `${done} / ${this.activeQuests.length} Safety Quests`;
    this.legBadgeEl.textContent = getLegLabelForPos(this.playerPos);

    const full = '❤️'.repeat(this.hearts);
    const empty = '🖤'.repeat(Math.max(0, MAX_HEARTS - this.hearts));
    this.hudHeartsEl.textContent = `${full}${empty}`;

    this.hudScoreEl.textContent = this.getCurrentTotalScore().toLocaleString();
    const mult = Math.min(4, Math.max(1, this.comboCount));
    if (this.superFeverTimer > 0) {
      this.hudComboEl.classList.remove('hidden');
      this.hudComboEl.classList.add('fever');
      this.hudComboEl.textContent = `🌟 x${this.comboCount} FEVER`;
    } else if (mult >= 2 && this.comboTimer > 0) {
      this.hudComboEl.classList.remove('hidden');
      this.hudComboEl.classList.toggle('fever', mult >= 4);
      this.hudComboEl.textContent = mult >= 4 ? `x4 (${this.comboCount})` : `x${mult}`;
    } else {
      this.hudComboEl.classList.add('hidden');
    }

    // Active Power-Up / Red Coins / Scooter / Super Fever HUD pill
    if (this.superFeverTimer > 0) {
      this.hudPowerupEl.classList.remove('hidden');
      this.hudPowerupEl.classList.add('powerup-fever');
      const extra = this.redCoinActive
        ? `  •  🔴 ${this.redCoinCount}/5 (${this.redCoinTimeLeft.toFixed(1)}s)`
        : '';
      this.hudPowerupEl.textContent = `🌟 SUPER FEVER!! ${this.superFeverTimer.toFixed(1)}s${extra}`;
    } else {
      this.hudPowerupEl.classList.remove('powerup-fever');
      const pills: string[] = [];
      if (this.redCoinActive) {
        pills.push(`🔴 Red Coins: ${this.redCoinCount}/5 · ${this.redCoinTimeLeft.toFixed(1)}s`);
      }
      if (this.scooterTimer > 0) pills.push(`🛹 Scooter ${this.scooterTimer.toFixed(1)}s`);
      if (this.turboTimer > 0) pills.push(`⚡ Turbo ${this.turboTimer.toFixed(1)}s`);
      if (this.magnetTimer > 0) pills.push(`🧲 Magnet ${this.magnetTimer.toFixed(1)}s`);
      if (this.starShieldTimer > 0) pills.push(`⭐ Star Shield ${this.starShieldTimer.toFixed(1)}s`);
      if (this.bakeryBoostTimer > 0) pills.push(`🥐 Bakery Boost ${this.bakeryBoostTimer.toFixed(1)}s`);
      if (pills.length > 0) {
        this.hudPowerupEl.classList.remove('hidden');
        this.hudPowerupEl.textContent = pills.join('  •  ');
      } else {
        this.hudPowerupEl.classList.add('hidden');
      }
    }

    // School Bell Countdown Clock (8:55 AM -> 9:00 AM over 180s)
    const remaining = Math.max(0, SCHOOL_BELL_TOTAL_SEC - this.runElapsedSec);
    const remMins = Math.floor(remaining / 60);
    const remSecs = Math.floor(remaining % 60);
    const schoolMinutesPast855 = Math.min(
      5,
      Math.floor((this.runElapsedSec / SCHOOL_BELL_TOTAL_SEC) * 5)
    );
    const clockHour = schoolMinutesPast855 >= 5 ? '9:00' : `8:${(55 + schoolMinutesPast855).toString()}`;
    this.hudClockEl.textContent = `🔔 ${clockHour} · ${remMins}:${remSecs.toString().padStart(2, '0')}`;
    this.hudClockEl.classList.toggle('clock-urgent', remaining <= 30);

    this.hudStarsEl.textContent = `⭐ ${this.runStars}`;
    this.hudPhotosEl.textContent = `📷 ${this.runPhotos}/4`;

    this.staminaFillEl.style.width = `${Math.round(this.stamina)}%`;
    this.btnShield.classList.toggle('is-active', this.shieldTimer > 0);
    this.btnShield.classList.toggle('is-cooldown', this.shieldTimer <= 0 && this.shieldCooldown > 0);
    this.btnShield.classList.toggle('is-ready', this.magpieWarningActive && this.shieldTimer <= 0);
    this.btnLook.classList.toggle('is-ready', this.findLookableCrossing() !== null);
    this.btnSnap.classList.toggle('is-ready', this.nearbyPhotoSpot !== null);
  }

  private showToast(msg: string, durationSec = 3.2): void {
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

    if (this.phase === 'choice') {
      const elapsedChoiceSec = (performance.now() - this.choiceOpenedAtMs) / 1000;
      const remFast = Math.max(0, 6.0 - elapsedChoiceSec);
      this.choiceSpeedHintEl.textContent =
        remFast > 0
          ? `⚡ Fast Thinker Bonus (+150): ${remFast.toFixed(1)}s`
          : '💡 Take your time — pick the safest choice!';
    }

    let isMoving = false;
    let isSprinting = false;

    if (this.phase === 'walking') {
      this.runElapsedSec += dt;

      if (!this.bellRangAnnounced && this.runElapsedSec >= SCHOOL_BELL_TOTAL_SEC) {
        this.bellRangAnnounced = true;
        gameAudio.playWarning();
        this.showToast('🔔 School Bell Rang! Hurry safely to Epping Public School gate!', 4.2);
      }

      this.updateActionTimers(dt);
      this.updateJumpAndSquash(dt);

      const moveRes = this.updatePlayerMovement(dt);
      isMoving = moveRes.isMoving;
      isSprinting = moveRes.isSprinting;

      // Auto Look-Right-Left bonus when pausing still at a crossing kerb for 0.65s!
      const lookable = this.findLookableCrossing();
      if (lookable && !isMoving) {
        this.kerbStillTimer += dt;
        if (this.kerbStillTimer >= 0.65) {
          this.kerbStillTimer = 0;
          this.triggerLookCheck();
        }
      } else {
        this.kerbStillTimer = 0;
      }

      this.updateNeighborhoodSetPieces(dt, isSprinting || this.isSpeedBoosted());
      this.updateLegCheckpoints();
      this.checkScenarioTriggers();
      this.checkSchoolGateGoal();
    }

    const lookAnimT = this.lookAnimTimer > 0 ? 1 - this.lookAnimTimer / 0.9 : 0;
    const doubleJumpFlipRad =
      this.doubleJumpFlipTimer > 0
        ? (1 - this.doubleJumpFlipTimer / 0.42) * Math.PI * 2
        : 0;
    const turboOrBoostActive = this.isSpeedBoosted();

    this.world.setPlayerTransform(
      this.playerPos,
      this.playerHeading,
      {
        isMoving,
        isSprinting,
        turboOrBoostActive,
        superFeverActive: this.superFeverTimer > 0,
        scooterActive: this.scooterTimer > 0,
        jumpHeight: this.jumpHeight,
        doubleJumpFlipRad,
        squashY: this.squashY,
        shieldActive: this.shieldTimer > 0,
        starShieldActive: this.starShieldTimer > 0,
        magnetActive: this.magnetTimer > 0,
        invulnActive: this.invulnTimer > 0,
        lookAnimT
      },
      dt
    );

    const simulateTraffic = this.phase === 'walking' || this.phase === 'title';
    const worldStep = this.world.update(
      dt,
      this.playerPos,
      this.playerHeading,
      simulateTraffic,
      {
        jumpHeight: this.jumpHeight,
        shieldActive: this.shieldTimer > 0,
        starShieldActive: this.starShieldTimer > 0,
        magnetActive: this.magnetTimer > 0,
        superFeverActive: this.superFeverTimer > 0,
        boostFovActive:
          this.boostPadTimer > 0 ||
          this.turboTimer > 0 ||
          this.hoopBoostTimer > 0 ||
          this.scooterTimer > 0,
        invulnActive: this.invulnTimer > 0,
        walkingPhase: this.phase === 'walking'
      }
    );

    this.latestVehicles = worldStep.vehicles;

    if (this.phase === 'walking') {
      this.handleExtrasEvents(worldStep.extrasEvents);
      this.handleToyboxEvents(worldStep.toyboxEvents, worldStep.activeCrossingId);
      this.updateHudCounters();
    }

    this.updateCrossingBanner(
      worldStep.activeCrossingId,
      worldStep.extrasEvents.magpieWarningActive
    );

    if (this.phase === 'walking' && worldStep.hitByVehicle && this.invulnTimer <= 0) {
      this.handleVehicleHit(worldStep.activeCrossingId);
    }

    this.minimap.render({
      playerPos: this.playerPos,
      playerHeading: this.playerHeading,
      activeQuests: this.activeQuests,
      checklistDone: this.checklistDone,
      vehicles: worldStep.vehicles,
      trainZ: this.world.trainZ,
      elapsedSec: this.totalClockSec,
      stars: this.world.extras.collectibles
        .filter((c) => !c.collected)
        .map((c) => ({ x: c.pos.x, z: c.pos.z, kind: c.kind })),
      photoSpots: this.world.extras.photoSpots.map((s) => ({
        x: s.pos.x,
        z: s.pos.z,
        snapped: s.snapped
      }))
    });

    requestAnimationFrame(this.loop);
  };

  private isSpeedBoosted(): boolean {
    return (
      this.turboTimer > 0 ||
      this.boostPadTimer > 0 ||
      this.bakeryBoostTimer > 0 ||
      this.hoopBoostTimer > 0 ||
      this.superFeverTimer > 0
    );
  }

  private updateActionTimers(dt: number): void {
    if (this.wetShoesTimer > 0) this.wetShoesTimer = Math.max(0, this.wetShoesTimer - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.lookAnimTimer > 0) this.lookAnimTimer = Math.max(0, this.lookAnimTimer - dt);
    if (this.gdayCooldown > 0) this.gdayCooldown = Math.max(0, this.gdayCooldown - dt);
    if (this.doubleJumpFlipTimer > 0) {
      this.doubleJumpFlipTimer = Math.max(0, this.doubleJumpFlipTimer - dt);
    }
    if (this.staminaExhaustCooldown > 0) {
      this.staminaExhaustCooldown = Math.max(0, this.staminaExhaustCooldown - dt);
    }
    if (this.turboTimer > 0) this.turboTimer = Math.max(0, this.turboTimer - dt);
    if (this.magnetTimer > 0) this.magnetTimer = Math.max(0, this.magnetTimer - dt);
    if (this.starShieldTimer > 0) this.starShieldTimer = Math.max(0, this.starShieldTimer - dt);
    if (this.superFeverTimer > 0) this.superFeverTimer = Math.max(0, this.superFeverTimer - dt);
    if (this.scooterTimer > 0) this.scooterTimer = Math.max(0, this.scooterTimer - dt);
    if (this.boostPadTimer > 0) this.boostPadTimer = Math.max(0, this.boostPadTimer - dt);
    if (this.bakeryBoostTimer > 0) this.bakeryBoostTimer = Math.max(0, this.bakeryBoostTimer - dt);
    if (this.hoopBoostTimer > 0) this.hoopBoostTimer = Math.max(0, this.hoopBoostTimer - dt);
    if (this.springCarryTimer > 0) this.springCarryTimer = Math.max(0, this.springCarryTimer - dt);
    if (this.stumbleTimer > 0) this.stumbleTimer = Math.max(0, this.stumbleTimer - dt);

    if (this.shieldTimer > 0) {
      this.shieldTimer = Math.max(0, this.shieldTimer - dt);
      if (this.shieldTimer <= 0) {
        this.shieldCooldown = 0.8;
      }
    } else if (this.shieldCooldown > 0) {
      this.shieldCooldown = Math.max(0, this.shieldCooldown - dt);
    }

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.comboCount = 0;
      }
    }
  }

  private updateJumpAndSquash(dt: number): void {
    if (this.jumpPhase === 'anticipation') {
      this.jumpPhaseTimer -= dt;
      this.squashY = 0.84;
      if (this.jumpPhaseTimer <= 0) {
        const feverBoost = this.superFeverTimer > 0 ? 1.18 : 1.0;
        this.jumpPhase = 'airborne';
        this.jumpVelY = 8.4 * feverBoost;
        this.squashY = 1.28;
        gameAudio.playJump();
      }
    } else if (this.jumpPhase === 'airborne') {
      this.jumpHeight += this.jumpVelY * dt;
      this.jumpVelY -= 22.8 * dt;
      const stretchFactor = Math.max(0, Math.min(1, Math.abs(this.jumpVelY) / 9.2));
      this.squashY = 1.0 + 0.3 * stretchFactor;

      if (this.jumpHeight <= 0) {
        this.jumpHeight = 0;
        this.jumpVelY = 0;
        this.doubleJumpUsed = false;
        this.doubleJumpFlipTimer = 0;
        this.jumpPhase = 'landing';
        this.jumpPhaseTimer = 0.22;
        this.squashY = 0.72;
        gameAudio.playLand();
      }
    } else if (this.jumpPhase === 'landing') {
      this.jumpPhaseTimer -= dt;
      const t = 1 - Math.max(0, this.jumpPhaseTimer) / 0.22;
      this.squashY = 0.72 + 0.28 * easeInOutCubic(t);
      if (this.jumpPhaseTimer <= 0) {
        this.jumpPhase = 'grounded';
        this.squashY = 1.0;
      }
    } else {
      this.squashY += (1.0 - this.squashY) * Math.min(1, dt * 14);
    }
  }

  private updateNeighborhoodSetPieces(dt: number, fastRunning: boolean): void {
    // 1. Leg 2: RACE THE SYDNEY METRO!
    const onPembroke =
      this.playerPos.x < 6 && this.playerPos.z >= -18 && this.playerPos.z <= 52;
    const trainNearby = Math.abs(this.world.trainZ - this.playerPos.z) < 32;

    if (!this.metroRaceWon && onPembroke && (trainNearby || this.metroRaceActive)) {
      if (!this.metroRaceActive && trainNearby) {
        this.metroRaceActive = true;
        this.metroRaceSprintSec = 0;
        gameAudio.playTrainHorn();
        this.showToast('🚆 RACE THE SYDNEY METRO! Hold [Shift] or hit a Boost Pad for 3s!', 3.6);
      }
      if (this.metroRaceActive) {
        if (fastRunning) {
          this.metroRaceSprintSec += dt;
          if (this.metroRaceSprintSec >= 3.0) {
            this.metroRaceWon = true;
            this.metroRaceActive = false;
            this.actionScore += 350;
            gameAudio.playTrainHorn();
            gameAudio.playSafeSuccess();
            this.world.triggerCameraShake(0.26, 0.22);
            this.spawnFloatingPopup('🏆 BEAT THE METRO!! +350', undefined, 'purple');
            this.showToast('🏆 YOU BEAT THE SYDNEY METRO!! +350 pts!', 3.8);
          }
        }
      }
    } else if (!onPembroke) {
      this.metroRaceActive = false;
    }

    // 2. Leg 4: Lollipop Supervisor High-Five!
    if (!this.lollipopHighFived) {
      const dist = Math.hypot(
        this.playerPos.x - WORLD_NPC_POSITIONS.lollipop.x,
        this.playerPos.z - WORLD_NPC_POSITIONS.lollipop.z
      );
      if (dist <= 4.5) {
        this.lollipopHighFived = true;
        this.actionScore += 200;
        this.world.boostNpcWave('lollipop');
        this.world.extras.spawnBurst(
          new THREE.Vector3(WORLD_NPC_POSITIONS.lollipop.x, 1.8, WORLD_NPC_POSITIONS.lollipop.z),
          '#fde047',
          22,
          5.0
        );
        gameAudio.playHighFive();
        this.spawnFloatingPopup('✋ High-Five! +200', undefined, 'gold');
        this.showToast('✋ High-Five with the Lollipop Supervisor! +200 pts!', 3.2);
      }
    }
  }

  private handleExtrasEvents(ev: ReturnType<EppingWorld['update']>['extrasEvents']): void {
    // 1. Collectibles (Stars, Gems, Sonic Rings, Fountain Stars) + SUPER FEVER trigger at 8+ Combo!
    for (const item of ev.collectedItems) {
      this.runStars += 1;
      this.comboCount += 1;
      this.comboTimer = 4.0;

      if (this.comboCount >= 8 && this.superFeverTimer <= 0) {
        this.superFeverTimer = 8.0;
        this.stamina = 100;
        gameAudio.playFeverStart();
        this.world.triggerCameraShake(0.28, 0.24);
        this.spawnFloatingPopup('🌟 SUPER FEVER MODE!!', undefined, 'purple');
        this.showToast('🌟 SUPER FEVER MODE! Turbo Speed + Rainbow Magnet + Auto-Shield!', 3.6);
      }

      const mult = Math.min(4, this.comboCount);
      const pts = item.basePoints * mult;
      this.actionScore += pts;
      if (item.kind === 'ring') {
        gameAudio.playRingCollect(this.comboCount);
      } else {
        gameAudio.playStarCollect(this.comboCount);
      }

      const comboText =
        this.superFeverTimer > 0
          ? ' 🌟FEVER!'
          : mult >= 4
            ? ' x4!'
            : mult >= 2
              ? ` x${mult}!`
              : '';
      const prefix = item.kind === 'gem' ? '💎 ' : item.kind === 'ring' ? '⭕ ' : '⭐ ';
      this.spawnFloatingPopup(
        `${prefix}+${pts}${comboText}`,
        item.worldPos.clone().add(new THREE.Vector3(0, 0.7, 0)),
        item.kind === 'gem' ? 'purple' : 'gold'
      );
    }

    // 2. Mario `?` Mystery Block Bonk!
    if (ev.blockBonked) {
      this.activatePowerUp(ev.blockBonked.powerUp, ev.blockBonked.worldPos);
    }

    // 3. Sonic Spring Bounce Pad -> High Soar Through Golden Ring Arc!
    if (ev.springLaunched) {
      this.jumpPhase = 'airborne';
      this.jumpVelY = 12.6; // Peak ~3.45m right through aerial Golden Ring Arc!
      this.doubleJumpUsed = false;
      this.doubleJumpFlipTimer = 0;
      this.squashY = 1.34;
      this.springCarryTimer = 0.72;
      this.springCarryDir = { x: ev.springLaunched.dirX, z: ev.springLaunched.dirZ };
      gameAudio.playSpringBounce();
      this.world.triggerCameraShake(0.24, 0.18);
      this.spawnFloatingPopup('🌀 BOING!!', undefined, 'gold');
    }

    // 4. Leg 2 Jacaranda Petal Vortex Lift!
    if (ev.vortexLaunched) {
      this.jumpPhase = 'airborne';
      this.jumpVelY = 12.5;
      this.doubleJumpUsed = false;
      this.squashY = 1.32;
      gameAudio.playSpringBounce();
      this.world.triggerCameraShake(0.22, 0.18);
      this.spawnFloatingPopup('🌸 PETAL VORTEX!', undefined, 'purple');
      this.showToast('🌸 Jacaranda Petal Vortex! Grab the secret sky stars!', 2.6);
    }

    // 5. Sonic Dash Boost Pad!
    if (ev.boostPadTriggered) {
      this.boostPadTimer = 1.8;
      this.boostPadDir = { x: ev.boostPadTriggered.dirX, z: ev.boostPadTriggered.dirZ };
      this.actionScore += 100;
      gameAudio.playBoostPad();
      this.world.triggerCameraShake(0.22, 0.16);
      this.spawnFloatingPopup('⚡ SPEED BOOST! +100', undefined, 'cyan');
    }

    // 6. Giant Rainbow Style Hoops!
    if (ev.styleHoopPassed) {
      this.actionScore += 200;
      this.hoopBoostTimer = 1.25;
      gameAudio.playStyleHoop();
      this.world.triggerCameraShake(0.26, 0.2);
      this.spawnFloatingPopup('🌈 STYLE HOOP! +200', undefined, 'purple');
      this.showToast('🌈 Awesome Style Hoop Jump! +200 pts + Speed Burst!', 2.8);
    }

    // 7. Leg 1 Golden Epping Bakery Sausage Roll!
    if (ev.bakeryRollGrabbed) {
      this.stamina = 100;
      this.bakeryBoostTimer = 4.0;
      this.actionScore += 150;
      gameAudio.playBakeryBoost();
      this.spawnFloatingPopup('🥐 Bakery Boost! +150', undefined, 'gold');
      this.showToast('🥐 Golden Epping Bakery Sausage Roll! Full Stamina + 4s Speed Burst!', 3.2);
    }

    // 8. Leg 3 Interactive Epping Oval Soccer Ball Kick-Back!
    if (ev.soccerBallKicked) {
      this.actionScore += 200;
      gameAudio.playBallKick();
      this.world.triggerCameraShake(0.32, 0.22);
      this.spawnFloatingPopup('⚽ GOAL! Nice Kick! +200', undefined, 'gold');
      this.showToast('⚽ GOAL! You booted the soccer ball right back onto Epping Oval! +200', 3.4);
    }

    // 9. 3 Secret Hidden Golden Koalas!
    if (ev.koalaDiscovered) {
      this.runKoalas = ev.koalaDiscovered.index;
      this.actionScore += 250;
      gameAudio.playKoalaChirp();
      this.spawnFloatingPopup(
        `🐨 Secret Koala (${ev.koalaDiscovered.index}/${ev.koalaDiscovered.total})! +250`,
        ev.koalaDiscovered.worldPos,
        'gold'
      );
      this.showToast(
        `🐨 Secret Golden Koala Discovered (${ev.koalaDiscovered.index}/${ev.koalaDiscovered.total})! +250 pts!`,
        3.2
      );
    }

    // 10. Playful Obstacles (Jumpable Cones & Ball — playful bump, ZERO heart loss!)
    if (ev.obstacleHopped) {
      this.actionScore += 75;
      gameAudio.playStarCollect(3);
      this.spawnFloatingPopup('🦘 Nice Hop! +75', undefined, 'gold');
    }
    if (ev.obstacleStarSmashed) {
      this.actionScore += 100;
      if (this.superFeverTimer <= 0) {
        this.starShieldTimer = 0; // Consumed single-use Orbiting Star Shield
      }
      gameAudio.playPowerUp();
      this.world.triggerCameraShake(0.24, 0.16);
      this.spawnFloatingPopup('⭐ Star Smash! +100', undefined, 'gold');
    }
    if (ev.obstacleBumped) {
      this.stumbleTimer = 0.78;
      this.stumbleVel = { x: ev.obstacleBumped.pushX * 4.5, z: ev.obstacleBumped.pushZ * 4.5 };
      gameAudio.playObstacleBump();
      this.world.triggerCameraShake(0.2, 0.14);
      this.spawnFloatingPopup('💥 Boing! Jump [Space]!', undefined, 'cyan');
    }

    // 11. Rain Puddles (Wet Shoes vs Clean Jump!)
    if (ev.cleanPuddleJump) {
      this.actionScore += 75;
      gameAudio.playStarCollect(3);
      this.spawnFloatingPopup('🦘 Clean Jump! +75', undefined, 'gold');
    }
    if (ev.puddleSplash) {
      this.wetShoesTimer = 1.8;
      gameAudio.playSplash();
      this.spawnFloatingPopup('💧 Wet Shoes!', undefined, 'cyan');
      this.showToast('💧 Wet Shoes! Press [Space] to jump cleanly over rain puddles!', 2.4);
    }

    // 12. Live Swooping Magpie Event
    this.magpieWarningActive = ev.magpieWarningActive;
    if (ev.magpieAlertStarted) {
      gameAudio.playMagpieAlert();
    }
    if (ev.magpieStarShieldBlocked) {
      this.actionScore += 250;
      if (this.superFeverTimer <= 0) {
        this.starShieldTimer = 0;
      }
      gameAudio.playSafeSuccess();
      this.world.triggerCameraShake(0.24, 0.18);
      this.spawnFloatingPopup('⭐ Star Shield Block! +250', undefined, 'gold');
      this.showToast('⭐ Your Orbiting Star Shield deflected the swooping magpie! +250!', 3.2);
    } else if (ev.magpieTauntBlocked) {
      this.actionScore += 300;
      gameAudio.playSafeSuccess();
      this.spawnFloatingPopup('😈 Magpie Bait! +300', undefined, 'purple');
      this.showToast('😈 Cheeky Magpie Bait Blocked! +300 pts!', 3.2);
    } else if (ev.magpieBlocked) {
      this.actionScore += 200;
      gameAudio.playSafeSuccess();
      this.spawnFloatingPopup('🛡️ Magpie Blocked! +200', undefined, 'gold');
      this.showToast('🛡️ Magpie Blocked with your Hat Shield! +200 pts!', 3.0);
    }
    if (ev.magpieBonked) {
      this.hearts = Math.max(0, this.hearts - 1);
      this.comboCount = 0;
      this.comboTimer = 0;
      gameAudio.playHeartLoss();
      this.spawnFloatingPopup('🐦 Bonk! -1 ❤️', undefined, 'danger');

      if (this.hearts === 0) {
        this.openFrustrationFreeLesson({
          tag: 'MAGPIE SAFETY TIP — REFILL HEARTS & CONTINUE!',
          title: 'Protect Your Head From Spring Magpies!',
          body: 'When a magpie swoops, press [E] (or tap Shield) to raise your golden Hat Shield and walk calmly out of its territory. Let’s refill your hearts and keep going!',
          action: {
            kind: 'kerb-continue',
            safePos: { ...this.playerPos },
            safeHeading: this.playerHeading,
            refillHearts: true
          }
        });
      } else {
        this.invulnTimer = 1.8;
        this.showToast(
          '🐦 Bonk! Protect your head with [E] Shield when the magpie swoops!',
          3.4
        );
      }
    }

    // 13. Sydney Discovery Photo Spot Proximity Prompt
    this.nearbyPhotoSpot = ev.nearbyPhotoSpot;
    if (ev.nearbyPhotoSpot) {
      this.photoPromptEl.textContent = `📷 Press [F] or tap Snap — ${ev.nearbyPhotoSpot.label}!`;
      this.photoPromptEl.classList.remove('hidden');
    } else if (!this.nearFetchDog) {
      this.photoPromptEl.classList.add('hidden');
    }
  }

  private handleToyboxEvents(
    ev: ReturnType<EppingWorld['update']>['toyboxEvents'],
    activeCrossingId: string | null
  ): void {
    // 1. Rideable 3D Kick-Scooter Mount + Stealth Road-Safety Dismount at Crossings!
    if (ev.scooterMounted) {
      this.scooterTimer = 12.0;
      this.stamina = 100;
      gameAudio.playPowerUp();
      this.world.triggerCameraShake(0.22, 0.16);
      this.spawnFloatingPopup('🛹 KICK-SCOOTER! 12s', undefined, 'gold');
      this.showToast('🛹 Kick-Scooter mounted! Press [Space] ×2 in mid-air for a SICK OLLIE!', 3.4);
    }

    if (this.scooterTimer > 0 && activeCrossingId) {
      this.scooterTimer = 0;
      this.actionScore += 150;
      this.scooterProBadge = true;
      gameAudio.playSafeSuccess();
      this.spawnFloatingPopup('🛹 Safe Dismount! +150', undefined, 'cyan');
      this.showToast('🛹 Safe Dismount! Smart — always hop off your scooter to walk across roads!', 3.6);
    }

    // 2. Iconic Sydney Yellow PB/5 Crossing Push-Button!
    if (ev.crossingButtonPressed) {
      this.handleCrossingButtonReward(ev.crossingButtonPressed);
    }

    // 3. Mario-Style Red Coin 15-Second Timed Challenge!
    this.redCoinActive = ev.redCoinActive;
    this.redCoinCount = ev.redCoinCount;
    this.redCoinTimeLeft = ev.redCoinTimeLeft;

    if (ev.redCoinStarted) {
      gameAudio.playPowerUp();
      this.world.triggerCameraShake(0.22, 0.16);
      this.spawnFloatingPopup('🔴 RED COIN CHALLENGE!', undefined, 'danger');
      this.showToast('🔴 15s Red Coin Challenge! Grab all 5 Red Coins along Jacaranda Walk!', 3.4);
    }
    if (ev.redCoinCollected) {
      this.actionScore += 100;
      gameAudio.playRedCoinTick(ev.redCoinCollected.count);
      this.spawnFloatingPopup(
        `🔴 Red Coin ${ev.redCoinCollected.count}/${ev.redCoinCollected.total}! +100`,
        ev.redCoinCollected.worldPos,
        'danger'
      );
    }
    if (ev.redCoinJackpot) {
      this.actionScore += 500;
      this.starShieldTimer = Math.max(this.starShieldTimer, 14.0);
      this.redCoinMasterBadge = true;
      gameAudio.playRankFanfare();
      this.world.triggerCameraShake(0.3, 0.24);
      this.spawnFloatingPopup('🔴 RED COIN JACKPOT!! +500', undefined, 'purple');
      this.showToast('🔴 RED COIN JACKPOT!! +500 pts + Orbiting Star Shield!', 3.8);
    }
    if (ev.redCoinExpired) {
      this.showToast('🔴 Red Coin timer finished — great try! Keep walking safely!', 2.6);
    }

    // 4. 6 Poppable Floating Party Balloons at Epping Oval!
    if (ev.balloonPopped) {
      this.actionScore += 80;
      gameAudio.playBalloonPop();
      this.spawnFloatingPopup(
        `🎈 POP! +80 (${ev.balloonPopped.count}/${ev.balloonPopped.total})`,
        ev.balloonPopped.worldPos,
        'gold'
      );
    }
    if (ev.balloonMaster) {
      this.actionScore += 300;
      this.balloonMasterBadge = true;
      gameAudio.playSafeSuccess();
      this.world.triggerCameraShake(0.24, 0.2);
      this.spawnFloatingPopup('🎈 BALLOON MASTER! +300', undefined, 'purple');
      this.showToast('🎈 BALLOON MASTER! All 6 Epping Oval balloons popped! +300 pts!', 3.6);
    }

    // 5. Interactive Friendly Park Dog "Play Fetch!"
    this.nearFetchDog = ev.nearFetchDog;
    if (ev.nearFetchDog && !this.nearbyPhotoSpot) {
      this.photoPromptEl.textContent = '🎾 Press [H] or [F] (or tap!) to Play Fetch!';
      this.photoPromptEl.classList.remove('hidden');
    } else if (!this.nearbyPhotoSpot && !ev.nearFetchDog) {
      this.photoPromptEl.classList.add('hidden');
    }

    // 6. Epping Street "Eco Slam-Dunk!" (4 Recycling Tosses!)
    if (ev.ecoDunked) {
      this.actionScore += 150;
      gameAudio.playEcoDunk();
      this.world.triggerCameraShake(0.18, 0.14);
      this.spawnFloatingPopup(
        `♻️ Eco Slam Dunk! +150 (${ev.ecoDunked.count}/${ev.ecoDunked.total})`,
        ev.ecoDunked.worldPos,
        'cyan'
      );
    }
    if (ev.ecoHero) {
      this.actionScore += 300;
      this.ecoHeroBadge = true;
      gameAudio.playSafeSuccess();
      this.spawnFloatingPopup('🌏 EPPING ECO HERO! +300', undefined, 'gold');
      this.showToast('🌏 EPPING ECO HERO! All 4 bottles slammed into recycling bins! +300!', 3.6);
    }
  }

  private updateLegCheckpoints(): void {
    const p = this.playerPos;
    let newLeg = this.checkpointLeg;
    let pos = this.checkpointPos;
    let heading = this.checkpointHeading;
    let label = '';

    if (this.checkpointLeg < 1 && p.x < 5 && p.z > 28 && p.z < 60) {
      newLeg = 1;
      pos = { x: 0, z: 54 };
      heading = Math.PI;
      label = 'Leg 2 — Pembroke St';
    } else if (this.checkpointLeg < 2 && p.x > 4 && p.z < -18 && p.z > -26) {
      newLeg = 2;
      pos = { x: 6, z: -22 };
      heading = Math.PI / 2;
      label = 'Leg 2 — Jacaranda Walk';
    } else if (this.checkpointLeg < 3 && p.x > 48 && p.z < -28 && p.z > -86) {
      newLeg = 3;
      pos = { x: 52, z: -28 };
      heading = Math.PI;
      label = 'Leg 3 — Epping Oval';
    } else if (this.checkpointLeg < 4 && p.x > 48 && p.z <= -86) {
      newLeg = 4;
      pos = { x: 52, z: -88 };
      heading = Math.PI;
      label = 'Leg 4 — Norfolk Rd School Zone';
    }

    if (newLeg > this.checkpointLeg) {
      this.checkpointLeg = newLeg;
      this.checkpointPos = pos;
      this.checkpointHeading = heading;
      gameAudio.playCheckpoint();
      this.showToast(`🚩 Checkpoint Saved — ${label}!`, 2.8);
    }
  }

  private updatePlayerMovement(dt: number): { isMoving: boolean; isSprinting: boolean } {
    // 1. Playful brief knockback stumble from bumping a cone/ball
    if (this.stumbleTimer > 0) {
      const decay = this.stumbleTimer / 0.78;
      this.playerPos = clampToWalkable(
        this.playerPos.x + this.stumbleVel.x * decay * dt,
        this.playerPos.z + this.stumbleVel.z * decay * dt
      );
      return { isMoving: false, isSprinting: false };
    }

    // 2. Automatic Sonic Dash Boost Pad burst along safe footpath!
    if (this.boostPadTimer > 0) {
      const speed = 13.2;
      const next = clampToWalkable(
        this.playerPos.x + this.boostPadDir.x * speed * dt,
        this.playerPos.z + this.boostPadDir.z * speed * dt
      );
      this.playerPos = next;
      this.playerHeading = Math.atan2(this.boostPadDir.x, this.boostPadDir.z);
      if (this.jumpHeight < 0.05) {
        this.tickFootstepSound(dt, true);
      }
      return { isMoving: true, isSprinting: true };
    }

    let moveX = 0;
    let moveZ = 0;

    this.world.camera.getWorldDirection(this.camForward);
    this.camForward.y = 0;
    if (this.camForward.lengthSq() > 0.0001) {
      this.camForward.normalize();
    } else {
      this.camForward.set(0, 0, -1);
    }
    this.camRight.crossVectors(this.camForward, this.worldUp).normalize();

    const up = this.pressedKeys.has('KeyW') || this.pressedKeys.has('ArrowUp');
    const down = this.pressedKeys.has('KeyS') || this.pressedKeys.has('ArrowDown');
    const left = this.pressedKeys.has('KeyA') || this.pressedKeys.has('ArrowLeft');
    const right = this.pressedKeys.has('KeyD') || this.pressedKeys.has('ArrowRight');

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

    // Gentle forward carry while soaring off a Sonic Spring Pad!
    if (this.springCarryTimer > 0 && Math.hypot(moveX, moveZ) < 0.1) {
      moveX = this.springCarryDir.x;
      moveZ = this.springCarryDir.z;
    }

    const wantsSprint =
      this.pressedKeys.has('ShiftLeft') ||
      this.pressedKeys.has('ShiftRight') ||
      this.pointerSprintHeld;
    const isInputMoving = Math.hypot(moveX, moveZ) > 0.05 || this.clickTarget !== null;
    const canSprint =
      wantsSprint && isInputMoving && this.stamina > 0.5 && this.staminaExhaustCooldown <= 0;

    if (canSprint && this.superFeverTimer <= 0 && this.turboTimer <= 0 && this.scooterTimer <= 0) {
      this.stamina = Math.max(0, this.stamina - 32 * dt);
      if (this.stamina <= 0.1) {
        this.staminaExhaustCooldown = 0.45;
      }
    } else {
      this.stamina = Math.min(100, this.stamina + 26 * dt);
    }

    let baseSpeed = canSprint ? 11.2 : 7.4;
    if (this.superFeverTimer > 0) baseSpeed = Math.max(baseSpeed, 12.5);
    else if (this.turboTimer > 0) baseSpeed = Math.max(baseSpeed, 12.2);
    else if (this.hoopBoostTimer > 0) baseSpeed = Math.max(baseSpeed, 11.8);
    else if (this.scooterTimer > 0) baseSpeed = Math.max(baseSpeed, 11.6);
    else if (this.bakeryBoostTimer > 0) baseSpeed = Math.max(baseSpeed, 11.4);

    if (this.springCarryTimer > 0 && Math.hypot(moveX, moveZ) > 0.05 && !wantsSprint) {
      baseSpeed = Math.min(baseSpeed, 7.6);
    }

    const speed =
      this.wetShoesTimer > 0 && this.superFeverTimer <= 0 ? baseSpeed * 0.58 : baseSpeed;

    if (Math.hypot(moveX, moveZ) > 0.05) {
      const len = Math.hypot(moveX, moveZ);
      const nx = moveX / len;
      const nz = moveZ / len;
      const next = clampToWalkable(
        this.playerPos.x + nx * speed * dt,
        this.playerPos.z + nz * speed * dt
      );
      const movedDist = Math.hypot(next.x - this.playerPos.x, next.z - this.playerPos.z);
      this.playerPos = next;
      if (movedDist > 0.002) {
        this.playerHeading = Math.atan2(nx, nz);
        if (this.jumpHeight < 0.05) {
          this.tickFootstepSound(dt, canSprint || this.isSpeedBoosted());
        }
        return { isMoving: true, isSprinting: canSprint || this.isSpeedBoosted() };
      }
      return { isMoving: false, isSprinting: false };
    }

    if (this.clickTarget) {
      const dx = this.clickTarget.x - this.playerPos.x;
      const dz = this.clickTarget.z - this.playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.35) {
        this.clickTarget = null;
        return { isMoving: false, isSprinting: false };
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
        this.clickTarget = null;
        return { isMoving: false, isSprinting: false };
      }
      this.playerPos = next;
      this.playerHeading = Math.atan2(moveDx, moveDz);
      if (this.jumpHeight < 0.05) {
        this.tickFootstepSound(dt, canSprint || this.isSpeedBoosted());
      }
      return { isMoving: true, isSprinting: canSprint || this.isSpeedBoosted() };
    }

    return { isMoving: false, isSprinting: false };
  }

  private tickFootstepSound(dt: number, sprinting: boolean): void {
    this.stepSoundTimer -= dt;
    if (this.stepSoundTimer <= 0) {
      this.stepSoundTimer = sprinting ? 0.21 : 0.32;
      gameAudio.playStep();
    }
  }

  private updateCrossingBanner(
    crossingId: string | null,
    magpieWarning: boolean
  ): void {
    if (this.phase !== 'walking') {
      this.crossingBannerEl.classList.add('hidden');
      return;
    }

    this.crossingBannerEl.classList.remove(
      'banner-danger',
      'banner-safe',
      'banner-magpie',
      'banner-metro'
    );

    if (magpieWarning) {
      this.crossingBannerEl.classList.remove('hidden');
      this.crossingBannerEl.classList.add('banner-magpie');
      this.crossingBannerEl.textContent =
        '🐦 MAGPIE SWOOP! Press [E] or tap Shield NOW!';
      return;
    }

    if (this.metroRaceActive && !this.metroRaceWon && !crossingId) {
      const pct = Math.min(100, Math.round((this.metroRaceSprintSec / 3.0) * 100));
      this.crossingBannerEl.classList.remove('hidden');
      this.crossingBannerEl.classList.add('banner-metro');
      this.crossingBannerEl.textContent = `🚆 RACE THE METRO! Hold [Shift] / Boost (${pct}%)`;
      return;
    }

    if (!crossingId) {
      this.crossingBannerEl.classList.add('hidden');
      return;
    }

    this.crossingBannerEl.classList.remove('hidden');
    const lookHint = this.lookedCrossings.has(crossingId)
      ? ''
      : ' · Press [Q] to Look R&L (+150)';

    if (crossingId === 'oxford-unmarked') {
      this.crossingBannerEl.classList.add('banner-danger');
      this.crossingBannerEl.textContent = `⚠️ Unmarked Oxford St Side-Street — Stop, Look, Listen, Think!${lookHint}`;
    } else if (crossingId === 'pembroke-zebra') {
      this.crossingBannerEl.classList.add('banner-safe');
      this.crossingBannerEl.textContent = `🦓 Pembroke St Zebra Crossing — Wait for red brake lights & STOP!${lookHint}`;
    } else if (crossingId === 'norfolk-zebra') {
      this.crossingBannerEl.classList.add('banner-safe');
      this.crossingBannerEl.textContent = `🛑 Norfolk Rd 40 km/h School Zone — Cross with Lollipop Supervisor!${lookHint}`;
    }
  }

  private checkScenarioTriggers(): void {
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

  private async startScenarioSequence(scenario: ScenarioDef): Promise<void> {
    if (this.phase !== 'walking') return;

    this.phase = 'cutscene';
    this.activeScenario = scenario;
    this.clickTarget = null;
    this.pressedKeys.clear();
    this.pointerSprintHeld = false;
    this.boostPadTimer = 0;
    this.crossingBannerEl.classList.add('hidden');
    this.photoPromptEl.classList.add('hidden');

    this.choiceModal.classList.add('hidden');
    gameAudio.fadeBgmForCutscene();
    gameAudio.playQuestTrigger();

    await this.cutscene.play(scenario);

    if (this.phase !== 'cutscene' || this.activeScenario?.id !== scenario.id) {
      return;
    }

    this.phase = 'choice';
    this.showChoiceModal(scenario);
  }

  private showChoiceModal(scenario: ScenarioDef): void {
    (document.activeElement as HTMLElement | null)?.blur();

    this.choiceBadgeEl.textContent = `${scenario.badgeIcon}  ${scenario.legName}`;
    this.choiceTitleEl.textContent = scenario.title;
    this.choiceQuestionEl.textContent = scenario.promptQuestion;

    const options: ScenarioChoice[] = [...scenario.choices];
    if (!scenario.isIntroChecklist) {
      for (let i = options.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [options[i], options[j]] = [options[j], options[i]];
      }
    }
    this.currentChoiceOptions = options;
    this.choiceOpenedAtMs = performance.now();

    const keys = ['1', '2', '3'];
    this.choiceListEl.innerHTML = '';
    options.forEach((opt, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice-btn';
      btn.innerHTML = `<span class="choice-key">${keys[idx] ?? idx + 1}</span><span class="choice-text">${opt.label}</span>`;
      btn.addEventListener('click', (e) => {
        (e.currentTarget as HTMLButtonElement).blur();
        this.handleChoiceSelection(scenario, opt);
      });
      this.choiceListEl.appendChild(btn);
    });

    this.choiceModal.classList.remove('hidden');
  }

  private handleChoiceSelection(scenario: ScenarioDef, choice: ScenarioChoice): void {
    // Strict phase, scenario, and 300ms click-through grace guards
    if (this.phase !== 'choice' || this.activeScenario?.id !== scenario.id) {
      return;
    }
    if (performance.now() - this.choiceOpenedAtMs < 300) {
      return;
    }

    // Immediately consume choice options & transition phase before any side effects
    this.currentChoiceOptions = [];
    this.choiceModal.classList.add('hidden');

    if (!choice.isSafe) {
      this.phase = 'lesson';
      this.hearts = Math.max(0, this.hearts - 1);
      this.comboCount = 0;
      this.comboTimer = 0;
      gameAudio.playHeartLoss();

      this.openFrustrationFreeLesson({
        tag:
          this.hearts > 0
            ? `SAFETY LESSON — ❤️ ${this.hearts} LEFT · TRY AGAIN RIGHT HERE!`
            : 'SAFETY LESSON — REFILL HEARTS & TRY THIS QUEST AGAIN!',
        title: choice.feedbackTitle,
        body: choice.feedbackBody,
        action: {
          kind: 'quest-retry',
          scenario,
          refillHearts: this.hearts === 0
        }
      });
      return;
    }

    this.phase = 'walking';
    this.activeScenario = null;
    this.invulnTimer = Math.max(this.invulnTimer, 1.8);
    this.world.extras.resetMagpieSwoop();

    const answerSec = (performance.now() - this.choiceOpenedAtMs) / 1000;
    const isFast = answerSec <= 6.0;
    const basePts = scenario.isIntroChecklist ? 100 : 200;
    const speedBonus = !scenario.isIntroChecklist && isFast ? 150 : 0;
    this.questScore += basePts + speedBonus;

    gameAudio.playSafeSuccess();
    gameAudio.resumeBgmAfterCutscene();

    if (scenario.isIntroChecklist) {
      this.checklistDone = true;
      this.spawnFloatingPopup(`🧢 +${basePts} READY!`, undefined, 'gold');
      this.showToast(
        `✅ ${choice.feedbackTitle} Jump into ? Blocks & Springs along Oxford St!`,
        4.2
      );
    } else {
      const entry = this.activeQuests.find((q) => q.scenario.id === scenario.id);
      if (entry) {
        entry.completed = true;
        this.world.markQuestBeaconComplete(scenario.id);
      }
      const fastBanner = isFast ? ` ⚡ Fast Thinker! +${speedBonus}` : '';
      this.spawnFloatingPopup(
        `${scenario.badgeIcon} +${basePts + speedBonus}${isFast ? ' FAST!' : ''}`,
        undefined,
        isFast ? 'purple' : 'gold'
      );
      this.showToast(
        `${scenario.badgeIcon} ${choice.feedbackTitle}! +${basePts}${fastBanner}`,
        4.4
      );
    }

    this.updateHudCounters();
  }

  private getSafeKerbForCrossing(crossingId: string | null): { pos: Vec2; heading: number } {
    if (crossingId === 'oxford-unmarked') {
      return { pos: { x: 30.2, z: 62.0 }, heading: -Math.PI / 2 };
    }
    if (crossingId === 'pembroke-zebra') {
      return { pos: { x: 0.0, z: 26.2 }, heading: Math.PI };
    }
    if (crossingId === 'norfolk-zebra') {
      return { pos: { x: 51.4, z: -136.0 }, heading: -Math.PI / 2 };
    }
    return { pos: { ...this.checkpointPos }, heading: this.checkpointHeading };
  }

  private handleVehicleHit(crossingId: string | null): void {
    this.hearts = Math.max(0, this.hearts - 1);
    this.comboCount = 0;
    this.comboTimer = 0;
    this.boostPadTimer = 0;
    gameAudio.playHeartLoss();

    const safeKerb = this.getSafeKerbForCrossing(crossingId);
    this.openFrustrationFreeLesson({
      tag:
        this.hearts > 0
          ? `ROAD SAFETY LESSON — ❤️ ${this.hearts} LEFT`
          : 'ROAD SAFETY LESSON — REFILL HEARTS & CONTINUE!',
      title: 'Whoa! Stop, Look, Listen, Think!',
      body: 'In Australia cars drive on the LEFT — always stop one step back from the kerb, look RIGHT, look LEFT, look RIGHT again, and cross only when every lane is completely clear or stopped!',
      action: {
        kind: 'kerb-continue',
        safePos: safeKerb.pos,
        safeHeading: safeKerb.heading,
        refillHearts: this.hearts === 0
      }
    });
  }

  private openFrustrationFreeLesson(params: {
    tag: string;
    title: string;
    body: string;
    action: LessonResumeAction;
  }): void {
    this.phase = 'lesson';
    this.clickTarget = null;
    this.pressedKeys.clear();
    this.pointerSprintHeld = false;
    this.boostPadTimer = 0;
    this.choiceModal.classList.add('hidden');
    this.crossingBannerEl.classList.add('hidden');
    this.photoPromptEl.classList.add('hidden');
    this.lessonAction = params.action;

    gameAudio.playWarning();
    this.lessonTagEl.textContent = params.tag;
    this.lessonTitleEl.textContent = params.title;
    this.lessonBodyEl.textContent = params.body;

    if (params.action.kind === 'quest-retry') {
      this.lessonPrimaryBtn.textContent = params.action.refillHearts
        ? '💖 Refill Hearts & Try This Quest Again'
        : '🎯 Try This Quest Again';
    } else if (params.action.refillHearts) {
      this.lessonPrimaryBtn.textContent = '💖 Refill Hearts & Continue From Checkpoint';
    } else {
      this.lessonPrimaryBtn.textContent = `🔄 Continue From Kerb (❤️ ${this.hearts} left)`;
    }

    this.updateHudCounters();
    this.lessonModal.classList.remove('hidden');
  }

  private handleLessonPrimaryAction(): void {
    this.lessonModal.classList.add('hidden');
    const action = this.lessonAction;
    this.lessonAction = null;

    if (!action) {
      this.phase = 'walking';
      return;
    }

    if (action.refillHearts) {
      this.hearts = MAX_HEARTS;
      this.comboCount = 0;
      this.comboTimer = 0;
    }

    if (action.kind === 'quest-retry') {
      this.activeScenario = action.scenario;
      this.phase = 'choice';
      this.updateHudCounters();
      this.showChoiceModal(action.scenario);
      return;
    }

    this.playerPos = clampToWalkable(action.safePos.x, action.safePos.z);
    this.playerHeading = action.safeHeading;
    this.invulnTimer = 2.4;
    this.world.extras.resetMagpieSwoop();
    this.world.snapCameraTo(this.playerPos);
    gameAudio.resumeBgmAfterCutscene();
    this.updateHudCounters();
    this.phase = 'walking';
    this.showToast(
      action.refillHearts
        ? '💖 Hearts Refilled! Walk safely from the kerb!'
        : '🔄 Back safely on the kerb — look right, look left, then cross!',
      3.0
    );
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

    // Mario Flagpole Finish Jump Bonus!
    const superGateJump = this.jumpHeight > 0.35;
    if (superGateJump) {
      this.actionScore += 300;
      this.world.triggerSuperGateFireworks();
      this.spawnFloatingPopup('🎌 SUPER GATE JUMP! +300', undefined, 'purple');
    }

    // VICTORY CELEBRATION AT EPPING PUBLIC SCHOOL!
    this.phase = 'victory';
    this.clickTarget = null;
    this.pressedKeys.clear();
    this.pointerSprintHeld = false;
    this.crossingBannerEl.classList.add('hidden');
    this.photoPromptEl.classList.add('hidden');
    this.hudPowerupEl.classList.add('hidden');

    gameAudio.playVictory();
    gameAudio.playRankFanfare();
    this.world.triggerVictoryConfetti();

    const remainingBellSec = Math.max(0, SCHOOL_BELL_TOTAL_SEC - this.runElapsedSec);
    const bellBonus = Math.round(remainingBellSec * 5);
    const finalScore = this.questScore + this.actionScore + bellBonus;
    const rank = computeRank(finalScore);

    this.victoryRankBadgeEl.textContent = rank;
    this.victoryRankBadgeEl.className = `rank-medallion rank-${rank.toLowerCase()}`;

    const mins = Math.floor(this.runElapsedSec / 60);
    const secs = Math.floor(this.runElapsedSec % 60);
    const koalaText = this.runKoalas > 0 ? ` · 🐨 ${this.runKoalas}/3 Koalas` : '';
    const jumpText = superGateJump ? ' · 🎌 Super Gate Jump!' : '';
    this.victoryTimeEl.textContent = `Time ${mins}m ${secs.toString().padStart(2, '0')}s · ⭐ ${this.runStars} Stars/Rings · 📷 ${this.runPhotos}/4 Photos${koalaText}${jumpText}`;

    this.victoryBreakdownEl.innerHTML = `
      <div class="breakdown-cell"><span>Safety Quests</span><strong>+${this.questScore}</strong></div>
      <div class="breakdown-cell"><span>Stars, Stunts &amp; Sets</span><strong>+${this.actionScore}</strong></div>
      <div class="breakdown-cell"><span>School Bell Bonus</span><strong>+${bellBonus}</strong></div>
      <div class="breakdown-cell"><span>Total Score</span><strong>${finalScore.toLocaleString()}</strong></div>
    `;

    const badges = [
      { icon: DAD_CHECKLIST_SCENARIO.badgeIcon, name: DAD_CHECKLIST_SCENARIO.badgeName },
      ...this.activeQuests.map((q) => ({
        icon: q.scenario.badgeIcon,
        name: q.scenario.badgeName
      }))
    ];
    if (this.metroRaceWon) badges.push({ icon: '🚆', name: 'Metro Racer' });
    if (this.scooterProBadge) badges.push({ icon: '🛹', name: 'Scooter Pro' });
    if (this.redCoinMasterBadge) badges.push({ icon: '🔴', name: 'Red Coin Master' });
    if (this.balloonMasterBadge) badges.push({ icon: '🎈', name: 'Balloon Popper' });
    if (this.fetchBuddyBadge) badges.push({ icon: '🎾', name: 'Fetch Buddy' });
    if (this.ecoHeroBadge) badges.push({ icon: '♻️', name: 'Eco Hero' });
    if (superGateJump) badges.push({ icon: '🎌', name: 'Super Gate Jump' });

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
