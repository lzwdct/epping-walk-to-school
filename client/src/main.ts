import * as THREE from 'three';
import { easeInOutCubic } from './animationMath';
import { gameAudio } from './audio';
import { CutscenePlayer } from './cutscene';
import { type PhotoSpotRuntime } from './gameplayExtras';
import {
  clampToWalkable,
  CROSSINGS,
  getLegLabelForPos,
  HOME_FACING,
  HOME_SPAWN,
  SCHOOL_GOAL_BOX
} from './mapData';
import { EppingMinimap } from './minimap';
import {
  HAT_CATALOG,
  isHatUnlocked,
  isPetUnlocked,
  loadSave,
  PET_CATALOG,
  recordRunResult,
  selectHatStyle,
  selectPetType,
  updatePlayerName,
  type LeaderboardEntry,
  type SaveData
} from './progression';
import { DAD_CHECKLIST_SCENARIO, pickRunQuests } from './scenarios';
import type {
  ActiveQuestState,
  GameModeId,
  GamePhase,
  ScenarioChoice,
  ScenarioDef,
  Vec2
} from './types';
import { EppingWorld, WORLD_NPC_POSITIONS } from './world';

interface ModeMeta {
  id: GameModeId;
  badge: string;
  label: string;
  multiplier: number;
}

const MODE_META: Record<GameModeId, ModeMeta> = {
  sunny: { id: 'sunny', badge: '☀️ 1.0×', label: 'Sunny Morning', multiplier: 1.0 },
  storm: { id: 'storm', badge: '🌧️ 1.5×', label: 'Sydney Storm', multiplier: 1.5 },
  'magpie-chaos': { id: 'magpie-chaos', badge: '🐦 2.0×', label: 'Magpie Chaos', multiplier: 2.0 },
  speedrun: { id: 'speedrun', badge: '🏁 1.5×', label: 'Speedrun Race', multiplier: 1.5 }
};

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
  private readonly lightningFlashEl: HTMLElement;

  private readonly startOverlay: HTMLElement;
  private readonly startBankStarsEl: HTMLElement;
  private readonly playerNameInput: HTMLInputElement;
  private readonly startHatListEl: HTMLElement;
  private readonly startPetListEl: HTMLElement;
  private readonly startLeaderboardEl: HTMLElement;

  private readonly hudRoot: HTMLElement;
  private readonly hudModeBadgeEl: HTMLElement;
  private readonly legBadgeEl: HTMLElement;
  private readonly questCounterEl: HTMLElement;
  private readonly hudHeartsEl: HTMLElement;
  private readonly hudScoreEl: HTMLElement;
  private readonly hudComboEl: HTMLElement;
  private readonly hudClockEl: HTMLElement;
  private readonly hudStarsEl: HTMLElement;
  private readonly hudPhotosEl: HTMLElement;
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
  private readonly victoryTitleEl: HTMLElement;
  private readonly victoryTimeEl: HTMLElement;
  private readonly victoryUnlockBannerEl: HTMLElement;
  private readonly victoryBreakdownEl: HTMLElement;
  private readonly victoryBankStarsEl: HTMLElement;
  private readonly victoryHatListEl: HTMLElement;
  private readonly victoryPetListEl: HTMLElement;
  private readonly victoryBadgesEl: HTMLElement;
  private readonly victoryLeaderboardEl: HTMLElement;

  private readonly muteHudBtn: HTMLButtonElement;

  // Persistent progression & mode
  private saveData: SaveData;
  private gameMode: GameModeId = 'sunny';

  // Core Game State
  private phase: GamePhase = 'title';
  private playerPos: Vec2 = { ...HOME_SPAWN };
  private playerHeading = HOME_FACING;
  private clickTarget: Vec2 | null = null;
  private readonly pressedKeys = new Set<string>();
  private pointerSprintHeld = false;

  // Movement & Disney 12 motion state
  private jumpPhase: 'grounded' | 'anticipation' | 'airborne' | 'landing' = 'grounded';
  private jumpPhaseTimer = 0;
  private jumpHeight = 0;
  private jumpVelY = 0;
  private squashY = 1.0;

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
  private comboCount = 0;
  private comboTimer = 0;
  private bellRangAnnounced = false;
  private magpieWarningActive = false;

  // Per-run flags & checkpoints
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
    this.lightningFlashEl = this.requireEl('lightning-flash');

    this.startOverlay = this.requireEl('start-overlay');
    this.startBankStarsEl = this.requireEl('start-bank-stars');
    this.playerNameInput = this.requireEl('player-name-input') as HTMLInputElement;
    this.startHatListEl = this.requireEl('start-hat-list');
    this.startPetListEl = this.requireEl('start-pet-list');
    this.startLeaderboardEl = this.requireEl('start-leaderboard');

    this.hudRoot = this.requireEl('hud-root');
    this.hudModeBadgeEl = this.requireEl('hud-mode-badge');
    this.legBadgeEl = this.requireEl('hud-leg-label');
    this.questCounterEl = this.requireEl('hud-quest-count');
    this.hudHeartsEl = this.requireEl('hud-hearts');
    this.hudScoreEl = this.requireEl('hud-score');
    this.hudComboEl = this.requireEl('hud-combo');
    this.hudClockEl = this.requireEl('hud-clock');
    this.hudStarsEl = this.requireEl('hud-stars');
    this.hudPhotosEl = this.requireEl('hud-photos');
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
    this.victoryTitleEl = this.requireEl('victory-title');
    this.victoryTimeEl = this.requireEl('victory-time');
    this.victoryUnlockBannerEl = this.requireEl('victory-unlock-banner');
    this.victoryBreakdownEl = this.requireEl('victory-breakdown');
    this.victoryBankStarsEl = this.requireEl('victory-bank-stars');
    this.victoryHatListEl = this.requireEl('victory-hat-list');
    this.victoryPetListEl = this.requireEl('victory-pet-list');
    this.victoryBadgesEl = this.requireEl('victory-badges');
    this.victoryLeaderboardEl = this.requireEl('victory-leaderboard');

    this.muteHudBtn = this.requireEl('hud-mute-btn') as HTMLButtonElement;

    this.saveData = loadSave();
    this.applyEquippedCosmetics();
    this.bindEvents();
    this.renderStartMenuUI();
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

  private applyEquippedCosmetics(): void {
    this.world.setCosmeticHat(this.saveData.selectedHat);
    this.world.setBuddyPet(this.saveData.selectedPet, this.playerPos);
  }

  private syncNameUI(): void {
    this.playerNameInput.value = this.saveData.playerName;
    document.querySelectorAll<HTMLButtonElement>('.name-chip').forEach((chip) => {
      const target = chip.dataset.playerName ?? '';
      chip.classList.toggle(
        'active',
        target.toLowerCase() === this.saveData.playerName.toLowerCase()
      );
    });
  }

  private renderCosmeticLists(
    hatContainer: HTMLElement,
    petContainer: HTMLElement
  ): void {
    const stars = this.saveData.bankStars;

    hatContainer.innerHTML = '';
    for (const h of HAT_CATALOG) {
      const unlocked = isHatUnlocked(h.id, stars);
      const active = this.saveData.selectedHat === h.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cosmetic-btn${active ? ' active' : ''}${unlocked ? '' : ' locked'}`;
      btn.title = unlocked ? h.desc : `Collect ${h.cost} total stars to unlock!`;
      btn.innerHTML = `
        <span class="cos-icon">${h.icon}</span>
        <span>${h.name.replace(' Hat', '').replace(' Cap', '')}</span>
        <span class="cos-cost">${active ? '✓ ON' : unlocked ? 'FREE' : `🔒 ${h.cost}⭐`}</span>
      `;
      btn.addEventListener('click', () => {
        if (!unlocked) {
          this.showToast(`Collect ${h.cost} ⭐ total to unlock ${h.name}!`, 2.6);
          return;
        }
        this.saveData = selectHatStyle(h.id);
        this.world.setCosmeticHat(h.id);
        gameAudio.playStarCollect(2);
        this.renderStartMenuUI();
        this.renderVictoryCosmetics();
      });
      hatContainer.appendChild(btn);
    }

    petContainer.innerHTML = '';
    for (const p of PET_CATALOG) {
      const unlocked = isPetUnlocked(p.id, stars);
      const active = this.saveData.selectedPet === p.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cosmetic-btn${active ? ' active' : ''}${unlocked ? '' : ' locked'}`;
      btn.title = unlocked ? p.desc : `Collect ${p.cost} total stars to unlock!`;
      btn.innerHTML = `
        <span class="cos-icon">${p.icon}</span>
        <span>${p.name.replace('Sunny ', '').replace('Gumtree ', '')}</span>
        <span class="cos-cost">${active ? '✓ ON' : unlocked ? 'READY' : `🔒 ${p.cost}⭐`}</span>
      `;
      btn.addEventListener('click', () => {
        if (!unlocked) {
          this.showToast(`Collect ${p.cost} ⭐ total to unlock ${p.name}!`, 2.6);
          return;
        }
        this.saveData = selectPetType(p.id);
        this.world.setBuddyPet(p.id, this.playerPos);
        gameAudio.playStarCollect(3);
        this.renderStartMenuUI();
        this.renderVictoryCosmetics();
      });
      petContainer.appendChild(btn);
    }
  }

  private renderLeaderboardList(
    container: HTMLElement,
    entries: LeaderboardEntry[],
    highlightIdx = -1
  ): void {
    container.innerHTML = '';
    if (entries.length === 0) {
      container.innerHTML =
        '<div class="lb-empty">No runs yet — walk to Epping Public School to claim #1!</div>';
      return;
    }
    entries.forEach((e, idx) => {
      const row = document.createElement('div');
      row.className = `lb-row${idx === highlightIdx ? ' lb-highlight' : ''}`;
      const mins = Math.floor(e.timeSec / 60);
      const secs = (e.timeSec % 60).toString().padStart(2, '0');
      row.innerHTML = `
        <span class="lb-rank-num">#${idx + 1}</span>
        <span class="lb-name">${e.name} <small style="opacity:0.7">(${mins}:${secs})</small></span>
        <span class="lb-score">${e.score.toLocaleString()}</span>
        <span class="lb-grade">${e.rank}</span>
      `;
      container.appendChild(row);
    });
  }

  private renderStartMenuUI(): void {
    this.startBankStarsEl.textContent = `⭐ ${this.saveData.bankStars} Banked`;
    this.syncNameUI();
    this.renderCosmeticLists(this.startHatListEl, this.startPetListEl);
    this.renderLeaderboardList(this.startLeaderboardEl, this.saveData.leaderboard);
  }

  private renderVictoryCosmetics(): void {
    this.victoryBankStarsEl.textContent = `⭐ ${this.saveData.bankStars} Banked`;
    this.renderCosmeticLists(this.victoryHatListEl, this.victoryPetListEl);
  }

  private bindEvents(): void {
    // Player name chips & text input
    document.querySelectorAll<HTMLButtonElement>('.name-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const chosen = chip.dataset.playerName ?? 'Henry';
        this.saveData = updatePlayerName(chosen);
        this.syncNameUI();
      });
    });

    this.playerNameInput.addEventListener('input', () => {
      this.saveData = updatePlayerName(this.playerNameInput.value);
      this.syncNameUI();
    });

    // Weather & Challenge Mode selector pills
    document.querySelectorAll<HTMLButtonElement>('#start-mode-grid .mode-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        const mode = pill.dataset.mode as GameModeId;
        if (!MODE_META[mode]) return;
        this.gameMode = mode;
        document
          .querySelectorAll('#start-mode-grid .mode-pill')
          .forEach((p) => p.classList.toggle('active', p === pill));
        this.world.setGameMode(mode);
        gameAudio.playStep();
      });
    });

    // Start Game button
    this.requireEl('start-game-btn').addEventListener('click', (e) => {
      (e.currentTarget as HTMLButtonElement).blur();
      gameAudio.unlock();
      this.startNewRunFromStart();
    });

    // Frustration-Free Safety Lesson Primary Action (Try Quest Again / Continue From Kerb / Refill Hearts)
    this.lessonPrimaryBtn.addEventListener('click', (e) => {
      (e.currentTarget as HTMLButtonElement).blur();
      gameAudio.unlock();
      this.handleLessonPrimaryAction();
    });

    // Optional Secondary Link: Start Fresh From Home (ONLY when explicitly clicked!)
    this.requireEl('lesson-restart-btn').addEventListener('click', (e) => {
      (e.currentTarget as HTMLButtonElement).blur();
      gameAudio.unlock();
      this.lessonModal.classList.add('hidden');
      this.startNewRunFromStart();
    });

    // Victory Replay & Change Mode
    this.requireEl('victory-replay-btn').addEventListener('click', (e) => {
      (e.currentTarget as HTMLButtonElement).blur();
      gameAudio.unlock();
      this.victoryModal.classList.add('hidden');
      this.world.clearConfetti();
      this.startNewRunFromStart();
    });

    this.requireEl('victory-menu-btn').addEventListener('click', (e) => {
      (e.currentTarget as HTMLButtonElement).blur();
      this.victoryModal.classList.add('hidden');
      this.hudRoot.classList.add('hidden');
      this.world.clearConfetti();
      this.phase = 'title';
      this.renderStartMenuUI();
      this.startOverlay.classList.remove('hidden');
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
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      // Keyboard quick-select inside Choice Modal (1/2/3 or A/B/C via e.code)
      if (this.phase === 'choice' && this.activeScenario) {
        let idx = -1;
        if (e.code === 'Digit1' || e.code === 'KeyA') idx = 0;
        else if (e.code === 'Digit2' || e.code === 'KeyB') idx = 1;
        else if (e.code === 'Digit3' || e.code === 'KeyC') idx = 2;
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

    if (this.gameMode === 'speedrun') {
      gameAudio.startBgm();
      this.showToast(
        '🏁 Speedrun Race! Non-stop sprint to Epping Public School — jump puddles & beat the 9:00 AM bell!',
        4.4
      );
    } else {
      void this.startScenarioSequence(DAD_CHECKLIST_SCENARIO);
    }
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
    this.comboCount = 0;
    this.comboTimer = 0;
    this.bellRangAnnounced = false;
    this.magpieWarningActive = false;

    this.checkpointLeg = 0;
    this.checkpointPos = { x: 66, z: 62 };
    this.checkpointHeading = -Math.PI / 2;
    this.lookedCrossings.clear();
    this.greetedNpcs.clear();
    this.metroHonkedThisRun = false;
    this.nearbyPhotoSpot = null;

    this.activeScenario = null;
    this.lessonAction = null;
    this.runElapsedSec = 0;

    this.choiceModal.classList.add('hidden');
    this.lessonModal.classList.add('hidden');
    this.victoryModal.classList.add('hidden');
    this.photoPromptEl.classList.add('hidden');
    this.crossingBannerEl.classList.add('hidden');

    if (this.gameMode === 'speedrun') {
      this.checklistDone = true;
      this.activeQuests = [];
    } else {
      this.checklistDone = false;
      this.activeQuests = pickRunQuests().map((scenario) => ({
        scenario,
        completed: false
      }));
    }

    this.world.setGameMode(this.gameMode);
    this.world.extras.resetForFreshRun(this.gameMode);
    this.world.setBuddyPet(this.saveData.selectedPet, this.playerPos);
    this.world.setPlayerTransform(
      this.playerPos,
      this.playerHeading,
      {
        isMoving: false,
        isSprinting: false,
        jumpHeight: 0,
        squashY: 1,
        shieldActive: false,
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
    const pos = worldPos ?? new THREE.Vector3(this.playerPos.x, this.jumpHeight + 2.35, this.playerPos.z);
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

  private triggerScreenFlash(el: HTMLElement, durationMs = 340): void {
    el.classList.remove('hidden');
    // Restart CSS keyframe cleanly
    void el.offsetWidth;
    window.setTimeout(() => {
      el.classList.add('hidden');
    }, durationMs);
  }

  private triggerJump(): void {
    if (this.phase !== 'walking') return;
    if (this.jumpPhase !== 'grounded' && this.jumpPhase !== 'landing') return;
    this.jumpPhase = 'anticipation';
    this.jumpPhaseTimer = 0.06;
    this.squashY = 0.84;
  }

  private triggerShield(): void {
    if (this.phase !== 'walking') return;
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
    const crossing = this.findLookableCrossing();
    this.lookAnimTimer = 0.9;
    gameAudio.playLookCheck();

    if (crossing) {
      this.lookedCrossings.add(crossing.id);
      this.actionScore += 150;
      this.spawnFloatingPopup('👀 Stop, Look, Listen! +150', undefined, 'cyan');
      this.showToast(`👀 Stop, Look, Listen! +150 at ${crossing.name}`, 3.0);
    } else {
      this.spawnFloatingPopup('👀 Looking Right & Left!', undefined, 'cyan');
    }
  }

  private triggerPhotoSnap(): void {
    if (this.phase !== 'walking') return;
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
    this.triggerScreenFlash(this.cameraFlashEl, 320);
    this.spawnFloatingPopup(`📷 ${snapped.label} +200!`, undefined, 'cyan');
    this.showToast(`📷 Photo Snapped: ${snapped.label}! (${this.runPhotos}/4)`, 3.4);
  }

  private triggerGday(): void {
    if (this.phase !== 'walking' || this.gdayCooldown > 0) return;
    this.gdayCooldown = 0.7;
    gameAudio.playGdayBell();
    this.world.triggerGdayRing(this.playerPos);
    this.spawnFloatingPopup("G'day! 👋", undefined, 'gold');

    // 1. Friendly NPC Waves (Dad, Lollipop Supervisor, Teacher within 10m)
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

    // 2. Sydney Metro Train Horn reaction!
    if (
      this.playerPos.x < 12 &&
      Math.abs(this.world.trainZ - this.playerPos.z) < 32
    ) {
      gameAudio.playTrainHorn();
      if (!this.metroHonkedThisRun) {
        this.metroHonkedThisRun = true;
        this.actionScore += 150;
        this.spawnFloatingPopup('🚆 Metro Honked Back! +150', undefined, 'cyan');
        this.showToast('🚆 Toot-Toot! The Sydney Metro M1 honked back! +150', 3.2);
      }
    }

    // 3. Nearby live Traffic Car friendly beep!
    for (const v of this.latestVehicles) {
      if (Math.hypot(this.playerPos.x - v.x, this.playerPos.z - v.z) < 9.0) {
        gameAudio.playCarBeep();
        break;
      }
    }

    // 4. Cheeky Magpie Taunt (Epping Oval or Magpie Chaos!)
    const nearMagpie =
      (this.playerPos.z >= -80 && this.playerPos.z <= -30 && this.playerPos.x >= 44) ||
      this.gameMode === 'magpie-chaos';
    if (nearMagpie && this.world.tauntMagpie(this.playerPos)) {
      gameAudio.playMagpieAlert();
      this.showToast('😈 Cheeky! You taunted the magpie — press [E] Shield for +300!', 2.6);
    }
  }

  private updateHudCounters(): void {
    const meta = MODE_META[this.gameMode];
    this.hudModeBadgeEl.textContent = meta.badge;

    if (this.gameMode === 'speedrun') {
      this.questCounterEl.textContent = '🏁 Non-Stop Speedrun';
    } else {
      const done = this.activeQuests.filter((q) => q.completed).length;
      this.questCounterEl.textContent = `${done} / ${this.activeQuests.length} Safety Quests`;
    }
    this.legBadgeEl.textContent = getLegLabelForPos(this.playerPos);

    // Hearts
    const full = '❤️'.repeat(this.hearts);
    const empty = '🖤'.repeat(Math.max(0, MAX_HEARTS - this.hearts));
    this.hudHeartsEl.textContent = `${full}${empty}`;

    // Score & Combo
    this.hudScoreEl.textContent = this.getCurrentTotalScore().toLocaleString();
    const mult = Math.min(4, Math.max(1, this.comboCount));
    if (mult >= 2 && this.comboTimer > 0) {
      this.hudComboEl.classList.remove('hidden');
      this.hudComboEl.classList.toggle('fever', mult >= 4);
      this.hudComboEl.textContent = mult >= 4 ? 'x4 FEVER!' : `x${mult}`;
    } else {
      this.hudComboEl.classList.add('hidden');
    }

    // School Bell Countdown Clock (8:55 AM -> 9:00 AM over 180s)
    const remaining = Math.max(0, SCHOOL_BELL_TOTAL_SEC - this.runElapsedSec);
    const remMins = Math.floor(remaining / 60);
    const remSecs = Math.floor(remaining % 60);
    const schoolMinutesPast855 = Math.min(5, Math.floor((this.runElapsedSec / SCHOOL_BELL_TOTAL_SEC) * 5));
    const clockHour = schoolMinutesPast855 >= 5 ? '9:00' : `8:${(55 + schoolMinutesPast855).toString()}`;
    this.hudClockEl.textContent = `🔔 ${clockHour} · ${remMins}:${remSecs.toString().padStart(2, '0')}`;
    this.hudClockEl.classList.toggle('clock-urgent', remaining <= 30);

    // Stars & Photos
    this.hudStarsEl.textContent = `⭐ ${this.runStars}/36`;
    this.hudPhotosEl.textContent = `📷 ${this.runPhotos}/4`;

    // Stamina bar & Action Pad visual states
    this.staminaFillEl.style.width = `${Math.round(this.stamina)}%`;
    this.btnShield.classList.toggle('is-active', this.shieldTimer > 0);
    this.btnShield.classList.toggle('is-cooldown', this.shieldTimer <= 0 && this.shieldCooldown > 0);
    this.btnShield.classList.toggle('is-ready', this.magpieWarningActive && this.shieldTimer <= 0);
    this.btnLook.classList.toggle('is-ready', this.findLookableCrossing() !== null);
    this.btnSnap.classList.toggle('is-ready', this.nearbyPhotoSpot !== null);
  }

  private showToast(msg: string, durationSec = 3.4): void {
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

    // Update live Fast Thinker timer text inside Choice Modal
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

      this.updateLegCheckpoints();
      this.checkScenarioTriggers();
      this.checkSchoolGateGoal();
    }

    const lookAnimT = this.lookAnimTimer > 0 ? 1 - this.lookAnimTimer / 0.9 : 0;
    this.world.setPlayerTransform(
      this.playerPos,
      this.playerHeading,
      {
        isMoving,
        isSprinting,
        jumpHeight: this.jumpHeight,
        squashY: this.squashY,
        shieldActive: this.shieldTimer > 0,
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
        invulnActive: this.invulnTimer > 0,
        walkingPhase: this.phase === 'walking'
      }
    );

    this.latestVehicles = worldStep.vehicles;

    if (worldStep.lightningFlash) {
      gameAudio.playThunder();
      this.triggerScreenFlash(this.lightningFlashEl, 240);
    }

    // Handle live gameplay extras events (stars, gems, puddles, magpie, photo spots)
    if (this.phase === 'walking') {
      this.handleExtrasEvents(worldStep.extrasEvents);
      this.updateHudCounters();
    }

    // Update road crossing / magpie alert banner
    this.updateCrossingBanner(
      worldStep.activeCrossingId,
      worldStep.extrasEvents.magpieWarningActive
    );

    // Handle live vehicle collision on roadway (FRUSTRATION-FREE — never forces Home restart!)
    if (this.phase === 'walking' && worldStep.hitByVehicle && this.invulnTimer <= 0) {
      this.handleVehicleHit(worldStep.activeCrossingId);
    }

    // Update live Google-Maps-style Epping minimap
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

  private updateActionTimers(dt: number): void {
    if (this.wetShoesTimer > 0) this.wetShoesTimer = Math.max(0, this.wetShoesTimer - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.lookAnimTimer > 0) this.lookAnimTimer = Math.max(0, this.lookAnimTimer - dt);
    if (this.gdayCooldown > 0) this.gdayCooldown = Math.max(0, this.gdayCooldown - dt);
    if (this.staminaExhaustCooldown > 0) {
      this.staminaExhaustCooldown = Math.max(0, this.staminaExhaustCooldown - dt);
    }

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
        this.jumpPhase = 'airborne';
        this.jumpVelY = 8.4; // Peak ~1.55m with g = 22.8
        this.squashY = 1.28;
        gameAudio.playJump();
      }
    } else if (this.jumpPhase === 'airborne') {
      this.jumpHeight += this.jumpVelY * dt;
      this.jumpVelY -= 22.8 * dt;
      const stretchFactor = Math.max(0, Math.min(1, Math.abs(this.jumpVelY) / 8.4));
      this.squashY = 1.0 + 0.28 * stretchFactor;

      if (this.jumpHeight <= 0) {
        this.jumpHeight = 0;
        this.jumpVelY = 0;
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

  private handleExtrasEvents(ev: ReturnType<EppingWorld['update']>['extrasEvents']): void {
    // 1. Collectible Stars & Jacaranda Super Gems
    for (const item of ev.collectedItems) {
      this.runStars += 1;
      this.comboCount += 1;
      this.comboTimer = 3.6;
      const mult = Math.min(4, this.comboCount);
      const pts = item.basePoints * mult;
      this.actionScore += pts;
      gameAudio.playStarCollect(this.comboCount);

      const comboText = mult >= 4 ? ' x4 FEVER!' : mult >= 2 ? ` x${mult}!` : '';
      const prefix = item.kind === 'gem' ? '💎 ' : '⭐ ';
      this.spawnFloatingPopup(
        `${prefix}+${pts}${comboText}`,
        item.worldPos.clone().add(new THREE.Vector3(0, 0.7, 0)),
        item.kind === 'gem' ? 'purple' : 'gold'
      );
    }

    // 2. Rain Puddles (Wet Shoes vs Clean Jump!)
    if (ev.cleanPuddleJump) {
      this.actionScore += 75;
      gameAudio.playStarCollect(3);
      this.spawnFloatingPopup('🦘 Clean Jump! +75', undefined, 'gold');
      this.showToast('🦘 Clean Jump over the rain puddle! +75 pts', 2.4);
    }
    if (ev.puddleSplash) {
      this.wetShoesTimer = 1.8;
      gameAudio.playSplash();
      this.spawnFloatingPopup('💧 Wet Shoes!', undefined, 'cyan');
      this.showToast('💧 Wet Shoes! Press [Space] to jump cleanly over rain puddles!', 2.5);
    }

    // 3. Live Swooping Magpie Event
    this.magpieWarningActive = ev.magpieWarningActive;
    if (ev.magpieAlertStarted) {
      gameAudio.playMagpieAlert();
    }
    if (ev.magpieTauntBlocked) {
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
          body: 'When a magpie swoops, press [E] (or tap Shield) to raise your golden Hat Shield and walk calmly out of its territory. Let’s refill your hearts and keep walking!',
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

    // 4. Sydney Discovery Photo Spot Proximity Prompt
    this.nearbyPhotoSpot = ev.nearbyPhotoSpot;
    if (ev.nearbyPhotoSpot) {
      this.photoPromptEl.textContent = `📷 Press [F] or tap Snap — ${ev.nearbyPhotoSpot.label}!`;
      this.photoPromptEl.classList.remove('hidden');
    } else {
      this.photoPromptEl.classList.add('hidden');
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

    const wantsSprint =
      this.pressedKeys.has('ShiftLeft') ||
      this.pressedKeys.has('ShiftRight') ||
      this.pointerSprintHeld;
    const isInputMoving = Math.hypot(moveX, moveZ) > 0.05 || this.clickTarget !== null;
    const canSprint =
      wantsSprint && isInputMoving && this.stamina > 0.5 && this.staminaExhaustCooldown <= 0;

    if (canSprint) {
      this.stamina = Math.max(0, this.stamina - 32 * dt);
      if (this.stamina <= 0.1) {
        this.staminaExhaustCooldown = 0.45;
      }
    } else {
      this.stamina = Math.min(100, this.stamina + 24 * dt);
    }

    const baseSpeed = canSprint ? 11.2 : 7.4;
    const speed = this.wetShoesTimer > 0 ? baseSpeed * 0.58 : baseSpeed;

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
        if (this.jumpHeight < 0.05) {
          this.tickFootstepSound(dt, canSprint);
        }
        return { isMoving: true, isSprinting: canSprint };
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
        this.tickFootstepSound(dt, canSprint);
      }
      return { isMoving: true, isSprinting: canSprint };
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

    if (magpieWarning) {
      this.crossingBannerEl.classList.remove('hidden', 'banner-danger', 'banner-safe');
      this.crossingBannerEl.classList.add('banner-magpie');
      this.crossingBannerEl.textContent =
        '🐦 MAGPIE SWOOP! Press [E] or tap Shield NOW!';
      return;
    }

    if (!crossingId) {
      this.crossingBannerEl.classList.add('hidden');
      return;
    }

    this.crossingBannerEl.classList.remove(
      'hidden',
      'banner-danger',
      'banner-safe',
      'banner-magpie'
    );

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
    if (this.gameMode === 'speedrun') return;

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
    this.choiceBadgeEl.textContent = `${scenario.badgeIcon}  ${scenario.legName}`;
    this.choiceTitleEl.textContent = scenario.title;
    this.choiceQuestionEl.textContent = scenario.promptQuestion;

    // Shuffle 3 choices cleanly for random quests (keep Dad's checklist order natural)
    const options: ScenarioChoice[] = [...scenario.choices];
    if (!scenario.isIntroChecklist) {
      for (let i = options.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [options[i], options[j]] = [options[j], options[i]];
      }
    }
    this.currentChoiceOptions = options;
    this.choiceOpenedAtMs = performance.now();

    const keys = ['A', 'B', 'C'];
    this.choiceListEl.innerHTML = '';
    options.forEach((opt, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice-btn';
      btn.innerHTML = `<span class="choice-key">${keys[idx] ?? idx + 1}</span><span class="choice-text">${opt.label}</span>`;
      btn.addEventListener('click', () => this.handleChoiceSelection(scenario, opt));
      this.choiceListEl.appendChild(btn);
    });

    this.choiceModal.classList.remove('hidden');
  }

  private handleChoiceSelection(scenario: ScenarioDef, choice: ScenarioChoice): void {
    this.choiceModal.classList.add('hidden');

    if (!choice.isSafe) {
      // FRUSTRATION-FREE MISSION FAILURE: NEVER send player back to Home!
      // Deduct 1 heart, break combo, explain why unsafe, and retry THIS EXACT QUEST right here!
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
        `✅ ${choice.feedbackTitle} Follow the golden chevrons along Oxford St!`,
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
        4.6
      );
    }

    this.activeScenario = null;
    this.updateHudCounters();
    this.phase = 'walking';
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
      // Immediately re-open this exact quest's choices right on the spot!
      this.activeScenario = action.scenario;
      this.phase = 'choice';
      this.updateHudCounters();
      this.showChoiceModal(action.scenario);
      return;
    }

    // Place safely one step back on the kerb / checkpoint with 2.4s invulnerability blink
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

    if (this.gameMode !== 'speedrun') {
      const remaining = this.activeQuests.filter((q) => !q.completed).length;
      if (remaining > 0) {
        this.showToast(
          `Almost there! Complete ${remaining} remaining golden Safety Quest${remaining > 1 ? 's' : ''} on the map first.`,
          3.5
        );
        return;
      }
    }

    // VICTORY CELEBRATION AT EPPING PUBLIC SCHOOL!
    this.phase = 'victory';
    this.clickTarget = null;
    this.pressedKeys.clear();
    this.pointerSprintHeld = false;
    this.crossingBannerEl.classList.add('hidden');
    this.photoPromptEl.classList.add('hidden');

    gameAudio.playVictory();
    gameAudio.playRankFanfare();
    this.world.triggerVictoryConfetti();

    const remainingBellSec = Math.max(0, SCHOOL_BELL_TOTAL_SEC - this.runElapsedSec);
    const bellBonus = Math.round(remainingBellSec * 5);
    const modeMeta = MODE_META[this.gameMode];
    const subtotal = this.questScore + this.actionScore + bellBonus;
    const finalScore = Math.round(subtotal * modeMeta.multiplier);

    const summary = recordRunResult({
      name: this.saveData.playerName,
      score: finalScore,
      timeSec: this.runElapsedSec,
      runStars: this.runStars
    });
    this.saveData = summary.save;

    // Populate Victory Modal
    this.victoryRankBadgeEl.textContent = summary.rank;
    this.victoryRankBadgeEl.className = `rank-medallion rank-${summary.rank.toLowerCase()}`;
    this.victoryTitleEl.textContent = `Awesome Walk, ${this.saveData.playerName}!`;

    const mins = Math.floor(this.runElapsedSec / 60);
    const secs = Math.floor(this.runElapsedSec % 60);
    this.victoryTimeEl.textContent = `${modeMeta.label} (${modeMeta.multiplier.toFixed(1)}×) · Time ${mins}m ${secs.toString().padStart(2, '0')}s · +${this.runStars + summary.rankStarBonus} ⭐`;

    // Newly Unlocked Hat/Pet celebration banner!
    const unlockedNames = [
      ...summary.newlyUnlockedHats.map((h) => `${h.icon} ${h.name}`),
      ...summary.newlyUnlockedPets.map((p) => `${p.icon} ${p.name}`)
    ];
    if (unlockedNames.length > 0) {
      this.victoryUnlockBannerEl.textContent = `🎉 NEW UNLOCKED: ${unlockedNames.join('  •  ')}! Tap below to equip!`;
      this.victoryUnlockBannerEl.classList.remove('hidden');
    } else {
      this.victoryUnlockBannerEl.classList.add('hidden');
    }

    // Score Breakdown
    this.victoryBreakdownEl.innerHTML = `
      <div class="breakdown-cell"><span>Safety Quests</span><strong>+${this.questScore}</strong></div>
      <div class="breakdown-cell"><span>Stars, Photos &amp; Moves</span><strong>+${this.actionScore}</strong></div>
      <div class="breakdown-cell"><span>School Bell Bonus</span><strong>+${bellBonus}</strong></div>
      <div class="breakdown-cell"><span>Final (${modeMeta.multiplier.toFixed(1)}×)</span><strong>${finalScore.toLocaleString()}</strong></div>
    `;

    // Safety Badges
    const badges =
      this.gameMode === 'speedrun'
        ? [
            { icon: '🏁', name: 'Speedrun Finisher' },
            { icon: '⭐', name: `${this.runStars}/36 Stars` },
            { icon: '📷', name: `${this.runPhotos}/4 Photos` }
          ]
        : [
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

    this.renderVictoryCosmetics();
    this.renderLeaderboardList(
      this.victoryLeaderboardEl,
      this.saveData.leaderboard,
      summary.leaderboardIndex
    );

    this.victoryModal.classList.remove('hidden');
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new EppingWalkGame();
});
