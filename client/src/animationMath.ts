/**
 * Disney 12 Principles of Animation — Reusable Game Motion Math Helpers.
 * Works across both 2D/Pixel Canvas games and 3D Three.js characters.
 *
 * Implements:
 * - Volume-preserving Squash & Stretch (2D: sx = 1/sy, 3D: sx = sz = 1/sqrt(sy))
 * - 3 : 1 : 4 Anticipation / Action / Hold timing chart (>= 10-frame settle guard)
 * - 240Hz fixed-timestep chained spring follow-through (damping ratio ~ 0.2)
 * - 0.75px pixel hysteresis to eliminate retro/pixel micro-jitter
 */

export interface Scale2D {
  sx: number;
  sy: number;
}

export interface Scale3D {
  sx: number;
  sy: number;
  sz: number;
}

/** Volume-preserving 2D squash & stretch (landing ~0.72, jump ~1.25..1.30). */
export function squashStretch2D(sy: number): Scale2D {
  const safeSy = Math.max(0.4, Math.min(2.0, sy));
  return { sx: 1 / safeSy, sy: safeSy };
}

/** Volume-preserving 3D squash & stretch (sx * sy * sz === 1). */
export function squashStretch3D(sy: number): Scale3D {
  const safeSy = Math.max(0.4, Math.min(2.0, sy));
  const radial = 1 / Math.sqrt(safeSy);
  return { sx: radial, sy: safeSy, sz: radial };
}

/** Standard Slow-In & Slow-Out cubic ease for key-pose transitions. */
export function easeInOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export type ActionPhase = 'anticipation' | 'action' | 'hold';

export interface TimingChartConfig {
  /** Frames in anticipation (default ratio 3 -> 9 frames at 60fps). */
  anticipationFrames: number;
  /** Frames in main strike/leap (default ratio 1 -> 3 frames at 60fps). */
  actionFrames: number;
  /** Frames in settle hold (MUST be >= 10 frames so 240Hz springs settle cleanly). */
  holdFrames: number;
}

/** Builds a stable 3 : 1 : 4 timing chart while enforcing holdFrames >= 10. */
export function createTimingChart(unitFrames = 3): TimingChartConfig {
  const unit = Math.max(2, Math.round(unitFrames));
  return {
    anticipationFrames: unit * 3,
    actionFrames: unit * 1,
    holdFrames: Math.max(10, unit * 4),
  };
}

export function sampleTimingPhase(
  frame: number,
  chart: TimingChartConfig,
): { phase: ActionPhase; phaseT: number } {
  if (frame < chart.anticipationFrames) {
    return {
      phase: 'anticipation',
      phaseT: easeInOutCubic(frame / Math.max(1, chart.anticipationFrames)),
    };
  }
  const actionEnd = chart.anticipationFrames + chart.actionFrames;
  if (frame < actionEnd) {
    return {
      phase: 'action',
      phaseT: (frame - chart.anticipationFrames) / Math.max(1, chart.actionFrames),
    };
  }
  const holdT = Math.min(1, (frame - actionEnd) / Math.max(1, chart.holdFrames));
  return { phase: 'hold', phaseT: easeInOutCubic(holdT) };
}

export interface SpringNode2D {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/**
 * 240Hz fixed-substep damped spring chain for hair, capes, scarves, tails & backpack straps.
 * Default dampingRatio = 0.2 produces 2-3 natural follow-through oscillations before settling.
 */
export class SpringChain240Hz {
  private static readonly FIXED_DT = 1 / 240;
  public readonly nodes: SpringNode2D[];
  private accumulator = 0;
  private readonly omega: number;
  private readonly dampingRatio: number;
  private readonly restOffsetX: number;
  private readonly restOffsetY: number;

  constructor(
    nodeCount: number,
    options?: {
      naturalFreqHz?: number;
      dampingRatio?: number;
      restOffsetX?: number;
      restOffsetY?: number;
      startX?: number;
      startY?: number;
    },
  ) {
    const count = Math.max(1, nodeCount);
    const freqHz = options?.naturalFreqHz ?? 3.2;
    this.omega = 2 * Math.PI * freqHz;
    this.dampingRatio = options?.dampingRatio ?? 0.2;
    this.restOffsetX = options?.restOffsetX ?? 0;
    this.restOffsetY = options?.restOffsetY ?? 4;
    const sx = options?.startX ?? 0;
    const sy = options?.startY ?? 0;

    this.nodes = Array.from({ length: count }, (_, idx) => ({
      x: sx + this.restOffsetX * (idx + 1),
      y: sy + this.restOffsetY * (idx + 1),
      vx: 0,
      vy: 0,
    }));
  }

  public step(anchorX: number, anchorY: number, dtSec: number): void {
    const clampedDt = Math.min(0.05, Math.max(0, dtSec));
    this.accumulator += clampedDt;
    const h = SpringChain240Hz.FIXED_DT;
    const k = this.omega * this.omega;
    const c = 2 * this.dampingRatio * this.omega;

    while (this.accumulator >= h) {
      this.accumulator -= h;
      let parentX = anchorX;
      let parentY = anchorY;

      for (const node of this.nodes) {
        const targetX = parentX + this.restOffsetX;
        const targetY = parentY + this.restOffsetY;
        const ax = -k * (node.x - targetX) - c * node.vx;
        const ay = -k * (node.y - targetY) - c * node.vy;
        node.vx += ax * h;
        node.vy += ay * h;
        node.x += node.vx * h;
        node.y += node.vy * h;
        parentX = node.x;
        parentY = node.y;
      }
    }
  }
}

/**
 * Prevents pixel-art shimmer from micro spring vibrations:
 * updates the snapped integer pixel only when movement exceeds 0.75px.
 */
export class PixelHysteresis {
  private snappedValue: number;
  private readonly threshold: number;

  constructor(initialValue = 0, thresholdPx = 0.75) {
    this.snappedValue = Math.round(initialValue);
    this.threshold = thresholdPx;
  }

  public update(rawValue: number): number {
    if (Math.abs(rawValue - this.snappedValue) >= this.threshold) {
      this.snappedValue = Math.round(rawValue);
    }
    return this.snappedValue;
  }
}
