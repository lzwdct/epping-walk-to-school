import { ALL_SCENARIOS } from './scenarios';

export type PauseChangeHandler = (paused: boolean) => void;
export type CustomVideoLoadedHandler = (
  scenarioId: string,
  objectUrl: string,
  fileName: string
) => void;

interface FlowSceneSpec {
  readonly index: number;
  readonly badge: string;
  readonly defaultId: string;
  readonly defaultTitle: string;
  readonly filename: string;
  readonly keywords: readonly string[];
  readonly prompt: string;
}

interface ResolvedScene {
  readonly badge: string;
  readonly scenarioId: string;
  readonly title: string;
  readonly filename: string;
  readonly defaultVideoUrl: string;
  readonly prompt: string;
}

const GOOGLE_FLOW_URL = 'https://labs.google/fx/tools/flow';
const DEPLOY_COMMAND =
  './tools/assets/import_flow_videos.sh ~/Downloads && cd client && npm run build && cd .. && firebase deploy --only hosting';

const FLOW_SCENE_SPECS: readonly FlowSceneSpec[] = [
  {
    index: 0,
    badge: '00',
    defaultId: '00-dad-checklist',
    defaultTitle: "Dad's Morning Safety Checklist",
    filename: '00-dad-checklist.mp4',
    keywords: ['dad', 'checklist', 'home', 'morning', 'start'],
    prompt:
      'Pixar-style 3D animated short film, golden 8:20am Sydney spring morning light on a Federation brick house front verandah in Epping NSW with terracotta roof tiles and blooming jacaranda trees. A warm, friendly Australian dad kneels to check his 8-year-old child’s school backpack and wide-brim navy sunhat, smiling as they practise "Stop, Look, Listen, Think" together before stepping onto the front garden path. Crisp 16:9 cinematic framing, gentle dolly-in, warm storybook colours, family-friendly educational tone, no on-screen text.',
  },
  {
    index: 1,
    badge: '01',
    defaultId: '01-driveway-reversing',
    defaultTitle: 'Reversing Ute in the Driveway',
    filename: '01-driveway-reversing.mp4',
    keywords: ['driveway', 'reversing', 'ute', 'reverse', 'carport'],
    prompt:
      'Pixar-style 3D animated short film on a sunlit leafy footpath along Oxford Street in Epping, Sydney NSW, lined with Federation brick houses and concrete driveway crossovers. Ahead, a cherry-red Australian dual-cab ute parked in a side driveway flashes bright white reversing lights with a gentle beeping cue. An 8-year-old primary school student in an Epping navy-and-gold school uniform stops safely before the driveway edge, takes a step back, and waits patiently while making eye contact. Warm morning sunlight, shallow depth of field, 16:9, clear road-safety storytelling, no on-screen text.',
  },
  {
    index: 2,
    badge: '02',
    defaultId: '02-oxford-sidestreet',
    defaultTitle: 'Oxford Street Side-Road Crossing',
    filename: '02-oxford-sidestreet.mp4',
    keywords: ['oxford', 'side', 'sidestreet', 'kerb', 'tactile'],
    prompt:
      'Pixar-style 3D animated short film at a suburban Sydney side-street junction on Oxford Street, Epping NSW, featuring yellow tactile kerb ramps and eucalyptus trees. An 8-year-old Australian schoolchild stops squarely at the kerb edge, clearly turns their head right, then left, then right again as a silver hatchback signals and turns past. Once the street is completely clear, the child walks briskly and confidently across the side road. Warm quarter-view cinematic camera, vibrant Australian daylight, 16:9, no on-screen text.',
  },
  {
    index: 3,
    badge: '03',
    defaultId: '03-pembroke-zebra',
    defaultTitle: 'Pembroke Street Zebra Crossing',
    filename: '03-pembroke-zebra.mp4',
    keywords: ['pembroke', 'zebra', 'crossing', 'pedestrian'],
    prompt:
      'Pixar-style 3D animated short film at a crisp white Australian zebra pedestrian crossing on Pembroke Street, Epping NSW, with yellow-and-black NSW crossing signs and sandstone garden walls. An 8-year-old child in a school sunhat waits calmly at the yellow tactile ramp until an approaching blue family SUV comes to a complete stop and the smiling driver waves through the windscreen. The child smiles back and walks smoothly across the white stripes. Golden morning shadows, 16:9 cinematic animation, no on-screen text.',
  },
  {
    index: 4,
    badge: '04',
    defaultId: '04-footpath-awareness',
    defaultTitle: 'Sharing the Jacaranda Footpath',
    filename: '04-footpath-awareness.mp4',
    keywords: ['footpath', 'scooter', 'bike', 'jacaranda', 'cyclist', 'share'],
    prompt:
      'Pixar-style 3D animated short film along a wide concrete suburban footpath in Epping, Sydney NSW, dappled with purple fallen jacaranda blossoms and lush green council nature strips. Hearing a friendly bicycle bell behind them, an 8-year-old schoolchild glances over their shoulder and steps smoothly to the left side of the footpath as a helmeted local cyclist glides safely past with a polite wave. Bright morning light, warm suburban atmosphere, 16:9, no on-screen text.',
  },
  {
    index: 5,
    badge: '05',
    defaultId: '05-parked-cars',
    defaultTitle: 'Parked Cars & Door-Zone Safety',
    filename: '05-parked-cars.mp4',
    keywords: ['parked', 'door', 'car', 'kerbside', 'blind'],
    prompt:
      'Pixar-style 3D animated short film on a tree-lined Sydney suburb street in Epping NSW where family cars are parked along the kerb. An 8-year-old student notices red brake lights and a driver silhouette inside a parked white wagon, calmly stays well toward the fence side of the footpath away from the kerb edge, and avoids stepping out between parked cars where drivers cannot see them. Crisp golden morning illumination, reassuring educational mood, 16:9, no on-screen text.',
  },
  {
    index: 6,
    badge: '06',
    defaultId: '06-epping-oval',
    defaultTitle: 'Epping Oval & Stopping at the Kerb',
    filename: '06-epping-oval.mp4',
    keywords: ['oval', 'ball', 'park', 'verge', 'norfolk'],
    prompt:
      'Pixar-style 3D animated short film beside lush green Epping Oval along Norfolk Road in Sydney NSW, framed by tall gum trees and white picket sports fencing. A bright soccer ball rolls near the footpath kerb edge toward the road. An 8-year-old schoolchild stops firmly well back from the road instead of chasing it, looks toward a nearby parent walking along the verge, and waits safely for an adult to help. Warm sunlit 3D storytelling, 16:9, no on-screen text.',
  },
  {
    index: 7,
    badge: '07',
    defaultId: '07-school-crossing',
    defaultTitle: 'Norfolk Road School Crossing Supervisor',
    filename: '07-school-crossing.mp4',
    keywords: ['lollipop', 'supervisor', 'school-crossing', 'zone', '40'],
    prompt:
      'Pixar-style 3D animated short film outside Epping Public School on Norfolk Road, Sydney NSW, with red-and-white NSW 40 km/h School Zone signs and flashing amber beacons. A cheerful Australian School Crossing Supervisor in a bright hi-vis yellow vest steps into the children’s crossing holding a large red-and-white STOP lollipop sign high. Cars halt neatly behind the white stop line, and happy primary school students walk together across to the brick school gates. Crisp sunny morning, 16:9, no on-screen text.',
  },
  {
    index: 8,
    badge: '08',
    defaultId: '08-school-bus-blindspot',
    defaultTitle: 'School Bus Blindspot Safety',
    filename: '08-school-bus-blindspot.mp4',
    keywords: ['bus', 'blindspot', 'blind', 'gates', 'arrival'],
    prompt:
      'Pixar-style 3D animated short film right outside Epping Public School on Norfolk Road, Sydney NSW. A large white-and-blue Transport for NSW school bus slows to a gentle stop at the bus bay kerb. An 8-year-old schoolchild stands well back behind the footpath safety zone, never walks directly in front of or behind the bus blindspot, and waits patiently until the bus pulls smoothly away so they have a clear view in both directions before smiling and entering the school courtyard. Warm triumphant morning glow, 16:9, no on-screen text.',
  },
];

function readOptionalString(source: unknown, keys: readonly string[]): string | undefined {
  if (!source || typeof source !== 'object') return undefined;
  const record = source as Record<string, unknown>;
  for (const key of keys) {
    const val = record[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
  }
  return undefined;
}

function extractFilename(pathOrName: string): string {
  const clean = pathOrName.split('?')[0].split('#')[0];
  const parts = clean.split('/');
  const last = parts[parts.length - 1] || pathOrName;
  return last.endsWith('.mp4') || last.endsWith('.webm') ? last : `${last}.mp4`;
}

function resolveScenes(): ResolvedScene[] {
  const list: readonly unknown[] = Array.isArray(ALL_SCENARIOS) ? ALL_SCENARIOS : [];

  if (list.length === 0) {
    return FLOW_SCENE_SPECS.map((spec) => ({
      badge: spec.badge,
      scenarioId: spec.defaultId,
      title: spec.defaultTitle,
      filename: spec.filename,
      defaultVideoUrl: `/assets/cutscenes/${spec.filename}`,
      prompt: spec.prompt,
    }));
  }

  return list.map((raw, idx) => {
    const scenarioId =
      readOptionalString(raw, ['id', 'scenarioId']) ??
      FLOW_SCENE_SPECS[idx]?.defaultId ??
      `0${idx}-scene`;
    const title =
      readOptionalString(raw, ['title', 'name', 'heading']) ??
      FLOW_SCENE_SPECS[idx]?.defaultTitle ??
      `Scene ${String(idx).padStart(2, '0')}`;
    const rawVideo = readOptionalString(raw, [
      'videoUrl',
      'videoPath',
      'videoFile',
      'cutsceneUrl',
      'cutsceneFile',
      'cutscene',
      'video',
    ]);

    const lowered = `${scenarioId} ${title} ${rawVideo ?? ''}`.toLowerCase();
    const matchedSpec =
      FLOW_SCENE_SPECS.find((s) => s.defaultId === scenarioId) ??
      FLOW_SCENE_SPECS.find((s) => rawVideo && extractFilename(rawVideo) === s.filename) ??
      FLOW_SCENE_SPECS.find((s) => s.keywords.some((kw) => lowered.includes(kw))) ??
      FLOW_SCENE_SPECS[idx];

    const badge = matchedSpec ? matchedSpec.badge : String(idx).padStart(2, '0');
    const filename = rawVideo
      ? extractFilename(rawVideo)
      : (matchedSpec?.filename ?? `${badge}-${scenarioId}.mp4`);
    const defaultVideoUrl =
      rawVideo && (rawVideo.startsWith('/') || rawVideo.startsWith('http'))
        ? rawVideo
        : `/assets/cutscenes/${filename}`;

    const prompt =
      matchedSpec?.prompt ??
      `Pixar-style 3D animated short film in sunny Epping, Sydney NSW showing an 8-year-old primary school student practising "${title}" safely on the morning walk to Epping Public School. Golden morning light, Australian suburban street details, warm educational storytelling, 16:9, no on-screen text.`;

    return {
      badge,
      scenarioId,
      title,
      filename,
      defaultVideoUrl,
      prompt,
    };
  });
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below
  }

  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', 'true');
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const FLOW_STUDIO_CSS = `
#open-flow-studio-btn.flow-studio-fab {
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 950;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 15px;
  border-radius: 999px;
  border: 2px solid rgba(255, 255, 255, 0.85);
  background: linear-gradient(135deg, #1b4332 0%, #2d6a4f 100%);
  color: #fffdf7;
  font-family: 'Nunito', 'Segoe UI', system-ui, -apple-system, sans-serif;
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.01em;
  cursor: pointer;
  box-shadow: 0 8px 24px rgba(16, 40, 30, 0.32);
  transition: transform 0.16s ease, box-shadow 0.16s ease, filter 0.16s ease;
}
#open-flow-studio-btn.flow-studio-fab:hover {
  transform: translateY(-2px);
  box-shadow: 0 12px 28px rgba(16, 40, 30, 0.42);
  filter: brightness(1.06);
}
.flow-studio-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2400;
  display: none;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(15, 29, 24, 0.72);
  backdrop-filter: blur(7px);
  font-family: 'Nunito', 'Segoe UI', system-ui, -apple-system, sans-serif;
  color: #162620;
}
.flow-studio-backdrop.is-open {
  display: flex;
}
.flow-studio-modal {
  width: min(1140px, 96vw);
  max-height: 92vh;
  display: flex;
  flex-direction: column;
  border-radius: 22px;
  background: #fdfaf3;
  border: 2px solid #d9cfb9;
  box-shadow: 0 28px 70px rgba(8, 20, 15, 0.46);
  overflow: hidden;
}
.flow-studio-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 18px 22px;
  background: linear-gradient(135deg, #183a2c 0%, #245743 100%);
  color: #fffdf8;
  flex-wrap: wrap;
}
.flow-studio-title-wrap h2 {
  margin: 0;
  font-size: 20px;
  font-weight: 900;
  letter-spacing: -0.01em;
}
.flow-studio-title-wrap p {
  margin: 3px 0 0;
  font-size: 13px;
  color: #cfe7da;
}
.flow-studio-header-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}
.flow-btn-primary {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 9px 15px;
  border-radius: 12px;
  border: none;
  background: #f4c430;
  color: #1b2a22;
  font-size: 13px;
  font-weight: 800;
  text-decoration: none;
  cursor: pointer;
  transition: transform 0.14s ease, filter 0.14s ease;
}
.flow-btn-primary:hover {
  transform: translateY(-1px);
  filter: brightness(1.05);
}
.flow-btn-close {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.28);
  background: rgba(255, 255, 255, 0.12);
  color: #ffffff;
  font-size: 18px;
  font-weight: 800;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.flow-btn-close:hover {
  background: rgba(255, 255, 255, 0.24);
}
.flow-studio-steps {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  padding: 14px 22px;
  background: #f3ece0;
  border-bottom: 1px solid #e1d7c4;
}
.flow-step-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  background: #fffdf8;
  border: 1px solid #e5dcc9;
  border-radius: 14px;
  padding: 10px 12px;
}
.flow-step-num {
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: #245743;
  color: #fff;
  font-size: 12px;
  font-weight: 900;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.flow-step-text strong {
  display: block;
  font-size: 13px;
  color: #163327;
}
.flow-step-text span {
  display: block;
  font-size: 12px;
  color: #4d5f57;
  line-height: 1.35;
  margin-top: 2px;
}
.flow-studio-body {
  padding: 18px 22px;
  overflow-y: auto;
  flex: 1;
}
.flow-scene-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(315px, 1fr));
  gap: 14px;
}
.flow-scene-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: 16px;
  background: #ffffff;
  border: 1.5px solid #e3dac8;
  box-shadow: 0 4px 12px rgba(24, 58, 44, 0.06);
}
.flow-scene-card.is-custom {
  border-color: #2f9e44;
  box-shadow: 0 6px 18px rgba(47, 158, 68, 0.14);
}
.flow-card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}
.flow-card-heading {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  min-width: 0;
}
.flow-badge {
  flex-shrink: 0;
  padding: 3px 8px;
  border-radius: 8px;
  background: #1d4d3a;
  color: #fffdf7;
  font-size: 12px;
  font-weight: 900;
  font-variant-numeric: tabular-nums;
}
.flow-card-title {
  margin: 0;
  font-size: 14.5px;
  font-weight: 800;
  color: #152b22;
  line-height: 1.25;
}
.flow-card-filename {
  margin-top: 2px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11px;
  color: #5d6e66;
  word-break: break-all;
}
.flow-status-pill {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 800;
  background: #e9f2ee;
  color: #1d4d3a;
}
.flow-status-pill.is-custom {
  background: #d8f5df;
  color: #166534;
}
.flow-prompt-details {
  border: 1px solid #e7dfd0;
  border-radius: 11px;
  background: #faf6ed;
  padding: 8px 10px;
}
.flow-prompt-details summary {
  cursor: pointer;
  font-size: 12px;
  font-weight: 800;
  color: #2c4c3f;
  user-select: none;
}
.flow-prompt-text {
  margin: 7px 0 0;
  font-size: 12px;
  line-height: 1.45;
  color: #2f3e38;
  white-space: pre-wrap;
}
.flow-card-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: auto;
}
.flow-action-btn {
  flex: 1 1 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid #d5cbb7;
  background: #f8f4ea;
  color: #1b362b;
  font-size: 12px;
  font-weight: 800;
  cursor: pointer;
  transition: background 0.14s ease, border-color 0.14s ease;
}
.flow-action-btn:hover {
  background: #efe7d5;
  border-color: #bcae92;
}
.flow-action-btn.is-upload {
  background: #e6f4ec;
  border-color: #9ed0b5;
  color: #14532d;
}
.flow-action-btn.is-upload:hover {
  background: #d3ecd9;
}
.flow-action-btn.is-copied {
  background: #2f9e44;
  border-color: #2f9e44;
  color: #ffffff;
}
.flow-preview-wrap {
  display: none;
  border-radius: 12px;
  overflow: hidden;
  background: #0d1612;
  border: 1px solid #263d33;
}
.flow-preview-wrap.is-visible {
  display: block;
}
.flow-preview-wrap video {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 9;
  background: #000;
}
.flow-studio-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 13px 22px;
  background: #172d24;
  color: #e2efe8;
  flex-wrap: wrap;
}
.flow-deploy-box {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1 1 420px;
  min-width: 0;
}
.flow-deploy-label {
  font-size: 11px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #9ad1b6;
}
.flow-deploy-cmd {
  display: block;
  padding: 7px 10px;
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.15);
  color: #fffef9;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11.5px;
  overflow-x: auto;
  white-space: nowrap;
}
@media (max-width: 780px) {
  .flow-studio-steps {
    grid-template-columns: 1fr;
  }
  .flow-studio-modal {
    max-height: 95vh;
  }
}
`;

export class GoogleFlowStudio {
  private readonly onPauseChange: PauseChangeHandler;
  private readonly onCustomVideoLoaded: CustomVideoLoadedHandler;
  private readonly scenes: ResolvedScene[];
  private readonly customUrls = new Map<string, string>();
  private readonly backdrop: HTMLDivElement;
  private readonly createdFab: HTMLButtonElement | null;
  private opened = false;

  private readonly handleDocumentClick: (event: MouseEvent) => void;
  private readonly handleKeyDown: (event: KeyboardEvent) => void;

  constructor(
    onPauseChange: PauseChangeHandler,
    onCustomVideoLoaded: CustomVideoLoadedHandler
  ) {
    this.onPauseChange = onPauseChange;
    this.onCustomVideoLoaded = onCustomVideoLoaded;
    this.scenes = resolveScenes();

    this.injectStyles();
    this.backdrop = this.buildModal();
    document.body.appendChild(this.backdrop);

    this.createdFab = this.ensureTriggerButton();

    this.handleDocumentClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      const trigger = target.closest('#open-flow-studio-btn, [data-open-flow-studio]');
      if (trigger) {
        event.preventDefault();
        this.open();
      }
    };

    this.handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && this.opened) {
        event.preventDefault();
        this.close();
      }
    };

    document.addEventListener('click', this.handleDocumentClick);
    document.addEventListener('keydown', this.handleKeyDown);
  }

  public open(): void {
    if (this.opened) return;
    this.opened = true;
    this.backdrop.classList.add('is-open');
    this.backdrop.setAttribute('aria-hidden', 'false');
    this.onPauseChange(true);
  }

  public close(): void {
    if (!this.opened) return;
    this.opened = false;
    this.pauseAllPreviewVideos();
    this.backdrop.classList.remove('is-open');
    this.backdrop.setAttribute('aria-hidden', 'true');
    this.onPauseChange(false);
  }

  public toggle(): void {
    if (this.opened) {
      this.close();
    } else {
      this.open();
    }
  }

  public isOpen(): boolean {
    return this.opened;
  }

  public destroy(): void {
    this.pauseAllPreviewVideos();
    document.removeEventListener('click', this.handleDocumentClick);
    document.removeEventListener('keydown', this.handleKeyDown);
    for (const blobUrl of this.customUrls.values()) {
      URL.revokeObjectURL(blobUrl);
    }
    this.customUrls.clear();
    this.backdrop.remove();
    if (this.createdFab) {
      this.createdFab.remove();
    }
  }

  private injectStyles(): void {
    if (document.getElementById('flow-studio-styles')) return;
    const style = document.createElement('style');
    style.id = 'flow-studio-styles';
    style.textContent = FLOW_STUDIO_CSS;
    document.head.appendChild(style);
  }

  private ensureTriggerButton(): HTMLButtonElement | null {
    const existing = document.querySelector('#open-flow-studio-btn, [data-open-flow-studio]');
    if (existing) {
      return null;
    }
    const fab = document.createElement('button');
    fab.id = 'open-flow-studio-btn';
    fab.type = 'button';
    fab.className = 'flow-studio-fab';
    fab.setAttribute('data-open-flow-studio', 'true');
    fab.textContent = '🎬 Google Flow Studio';
    document.body.appendChild(fab);
    return fab;
  }

  private pauseAllPreviewVideos(): void {
    const videos = this.backdrop.querySelectorAll('video');
    videos.forEach((video) => {
      try {
        video.pause();
      } catch {
        // Ignore pause errors on unloaded media elements
      }
    });
  }

  private buildModal(): HTMLDivElement {
    const backdrop = document.createElement('div');
    backdrop.className = 'flow-studio-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-hidden', 'true');
    backdrop.setAttribute('aria-label', 'Google Flow Cutscene Studio');

    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) {
        this.close();
      }
    });

    const modal = document.createElement('div');
    modal.className = 'flow-studio-modal';

    // Header
    const header = document.createElement('div');
    header.className = 'flow-studio-header';
    header.innerHTML = `
      <div class="flow-studio-title-wrap">
        <h2>🎬 Google Flow Cutscene Studio</h2>
        <p>Generate Pixar-style Veo 3 Sydney Epping cutscenes and test them live in-game.</p>
      </div>
      <div class="flow-studio-header-actions">
        <a
          class="flow-btn-primary"
          href="${GOOGLE_FLOW_URL}"
          target="_blank"
          rel="noopener noreferrer"
        >Open Google Flow ↗</a>
        <button type="button" class="flow-btn-close" aria-label="Close Google Flow Studio">✕</button>
      </div>
    `;
    const closeBtn = header.querySelector('.flow-btn-close');
    closeBtn?.addEventListener('click', () => this.close());
    modal.appendChild(header);

    // 3-Step Workflow Banner
    const steps = document.createElement('div');
    steps.className = 'flow-studio-steps';
    steps.innerHTML = `
      <div class="flow-step-item">
        <span class="flow-step-num">1</span>
        <div class="flow-step-text">
          <strong>Copy Prompt</strong>
          <span>Click any scene's Copy Prompt button below for a ready-made Veo 3 Sydney Epping prompt.</span>
        </div>
      </div>
      <div class="flow-step-item">
        <span class="flow-step-num">2</span>
        <div class="flow-step-text">
          <strong>Generate in Google Flow</strong>
          <span>Paste into Veo 3 at labs.google/fx/tools/flow and download the finished MP4 clip.</span>
        </div>
      </div>
      <div class="flow-step-item">
        <span class="flow-step-num">3</span>
        <div class="flow-step-text">
          <strong>Instant Preview or Deploy</strong>
          <span>Click Load Flow MP4 to play it in-game straight away, or save to client/public/assets/cutscenes/.</span>
        </div>
      </div>
    `;
    modal.appendChild(steps);

    // Body with 9 scene cards
    const body = document.createElement('div');
    body.className = 'flow-studio-body';
    const grid = document.createElement('div');
    grid.className = 'flow-scene-grid';

    for (const scene of this.scenes) {
      grid.appendChild(this.buildSceneCard(scene));
    }

    body.appendChild(grid);
    modal.appendChild(body);

    // Footer with 1-line deploy command
    const footer = document.createElement('div');
    footer.className = 'flow-studio-footer';
    footer.innerHTML = `
      <div class="flow-deploy-box">
        <span class="flow-deploy-label">Import &amp; Deploy Google Flow MP4s (1-Line Command)</span>
        <code class="flow-deploy-cmd">${escapeHtml(DEPLOY_COMMAND)}</code>
      </div>
      <button type="button" class="flow-btn-primary" data-copy-deploy>📋 Copy Command</button>
    `;
    const copyCmdBtn = footer.querySelector('[data-copy-deploy]') as HTMLButtonElement | null;
    copyCmdBtn?.addEventListener('click', () => {
      void this.handleTimedCopy(copyCmdBtn, DEPLOY_COMMAND, '📋 Copy Command');
    });
    modal.appendChild(footer);

    backdrop.appendChild(modal);
    return backdrop;
  }

  private buildSceneCard(scene: ResolvedScene): HTMLDivElement {
    const card = document.createElement('div');
    card.className = 'flow-scene-card';
    card.setAttribute('data-scenario-id', scene.scenarioId);

    card.innerHTML = `
      <div class="flow-card-top">
        <div class="flow-card-heading">
          <span class="flow-badge">${escapeHtml(scene.badge)}</span>
          <div>
            <h3 class="flow-card-title">${escapeHtml(scene.title)}</h3>
            <div class="flow-card-filename">${escapeHtml(scene.filename)}</div>
          </div>
        </div>
      </div>
      <div class="flow-status-pill" data-status-pill>Active (Chirp 3 HD MP4)</div>
      <details class="flow-prompt-details">
        <summary>Veo 3 Google Flow Prompt</summary>
        <p class="flow-prompt-text">${escapeHtml(scene.prompt)}</p>
      </details>
      <div class="flow-preview-wrap" data-preview-wrap>
        <video controls playsinline preload="none"></video>
      </div>
      <div class="flow-card-actions">
        <button type="button" class="flow-action-btn" data-copy-prompt>📋 Copy Prompt</button>
        <button type="button" class="flow-action-btn" data-toggle-preview>▶ Preview</button>
        <button type="button" class="flow-action-btn is-upload" data-load-mp4>📁 Load Flow MP4</button>
        <input type="file" accept="video/mp4,video/webm,video/quicktime" hidden data-file-input />
      </div>
    `;

    const statusPill = card.querySelector('[data-status-pill]') as HTMLDivElement;
    const previewWrap = card.querySelector('[data-preview-wrap]') as HTMLDivElement;
    const videoEl = previewWrap.querySelector('video') as HTMLVideoElement;
    const copyBtn = card.querySelector('[data-copy-prompt]') as HTMLButtonElement;
    const previewBtn = card.querySelector('[data-toggle-preview]') as HTMLButtonElement;
    const loadBtn = card.querySelector('[data-load-mp4]') as HTMLButtonElement;
    const fileInput = card.querySelector('[data-file-input]') as HTMLInputElement;

    const getActiveUrl = (): string =>
      this.customUrls.get(scene.scenarioId) ?? scene.defaultVideoUrl;

    copyBtn.addEventListener('click', () => {
      void this.handleTimedCopy(copyBtn, scene.prompt, '📋 Copy Prompt');
    });

    previewBtn.addEventListener('click', () => {
      const willShow = !previewWrap.classList.contains('is-visible');
      if (willShow) {
        const activeUrl = getActiveUrl();
        if (videoEl.getAttribute('src') !== activeUrl) {
          videoEl.src = activeUrl;
        }
        previewWrap.classList.add('is-visible');
        previewBtn.textContent = '⏹ Hide Preview';
        void videoEl.play().catch(() => {
          // User can click native play control if autoplay is restricted
        });
      } else {
        videoEl.pause();
        previewWrap.classList.remove('is-visible');
        previewBtn.textContent = '▶ Preview';
      }
    });

    loadBtn.addEventListener('click', () => {
      fileInput.value = '';
      fileInput.click();
    });

    fileInput.addEventListener('change', () => {
      const file = fileInput.files?.[0];
      if (!file) return;

      const previousUrl = this.customUrls.get(scene.scenarioId);
      if (previousUrl) {
        URL.revokeObjectURL(previousUrl);
      }

      const objectUrl = URL.createObjectURL(file);
      this.customUrls.set(scene.scenarioId, objectUrl);

      card.classList.add('is-custom');
      statusPill.classList.add('is-custom');
      statusPill.textContent = '✓ Custom Google Flow MP4 Loaded!';
      statusPill.title = file.name;

      videoEl.src = objectUrl;
      previewWrap.classList.add('is-visible');
      previewBtn.textContent = '⏹ Hide Preview';
      void videoEl.play().catch(() => {
        // Ignore autoplay restrictions
      });

      this.onCustomVideoLoaded(scene.scenarioId, objectUrl, file.name);
    });

    return card;
  }

  private async handleTimedCopy(
    button: HTMLButtonElement,
    text: string,
    defaultLabel: string
  ): Promise<void> {
    const copied = await copyTextToClipboard(text);
    button.textContent = copied ? '✓ Copied!' : '⚠ Copy Failed';
    if (copied) {
      button.classList.add('is-copied');
    }
    window.setTimeout(() => {
      button.textContent = defaultLabel;
      button.classList.remove('is-copied');
    }, 2000);
  }
}
