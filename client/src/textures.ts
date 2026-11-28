import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context for procedural texture.');
  }
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export function createAsphaltTextures(
  repeatX: number,
  repeatY: number,
  dashedCenterLine = true
): PbrTextureSet {
  const [canvas, ctx] = makeCanvas(512, 512);
  const [bCanvas, bCtx] = makeCanvas(512, 512);

  // Base dark Sydney road asphalt
  ctx.fillStyle = '#31363f';
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 512, 512);

  // Subtle tyre wear tracks
  ctx.fillStyle = 'rgba(20, 23, 28, 0.28)';
  ctx.fillRect(92, 0, 74, 512);
  ctx.fillRect(346, 0, 74, 512);

  // Aggregate mineral speckle
  for (let i = 0; i < 6500; i += 1) {
    const x = (i * 197) % 512;
    const y = ((i * 353) + Math.floor(i / 512) * 31) % 512;
    const v = 38 + ((i * 73) % 44);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);

    const bv = 90 + ((i * 61) % 85);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, 2, 2);
  }

  // Edge shoulder lines
  ctx.fillStyle = 'rgba(241, 245, 249, 0.65)';
  ctx.fillRect(14, 0, 8, 512);
  ctx.fillRect(490, 0, 8, 512);

  // Dashed white centre divider
  if (dashedCenterLine) {
    ctx.fillStyle = '#f8fafc';
    for (let y = 24; y < 512; y += 128) {
      ctx.fillRect(250, y, 12, 74);
    }
  }

  return {
    map: finalizeTexture(canvas, repeatX, repeatY, true),
    bumpMap: finalizeTexture(bCanvas, repeatX, repeatY, false)
  };
}

export function createFootpathTextures(repeatX: number, repeatY: number): PbrTextureSet {
  const [canvas, ctx] = makeCanvas(512, 512);
  const [bCanvas, bCtx] = makeCanvas(512, 512);

  ctx.fillStyle = '#dbd5c9';
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#a0a0a0';
  bCtx.fillRect(0, 0, 512, 512);

  // Subtle concrete slab tonal variation
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 2; col += 1) {
      const shade = ((row * 3 + col * 5) % 4) * 4 - 6;
      ctx.fillStyle = `rgb(${216 + shade},${210 + shade},${198 + shade})`;
      ctx.fillRect(col * 256 + 4, row * 128 + 4, 248, 120);
    }
  }

  // Fine sand grain
  for (let i = 0; i < 4200; i += 1) {
    const x = (i * 157) % 512;
    const y = (i * 293) % 512;
    const c = 195 + ((i * 29) % 30);
    ctx.fillStyle = `rgba(${c},${c - 4},${c - 10},0.45)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Expansion joints
  ctx.strokeStyle = '#9c9689';
  ctx.lineWidth = 4;
  bCtx.strokeStyle = '#303030';
  bCtx.lineWidth = 5;

  for (let y = 0; y <= 512; y += 128) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(0, y);
    bCtx.lineTo(512, y);
    bCtx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(256, 0);
  ctx.lineTo(256, 512);
  ctx.stroke();
  bCtx.beginPath();
  bCtx.moveTo(256, 0);
  bCtx.lineTo(256, 512);
  bCtx.stroke();

  return {
    map: finalizeTexture(canvas, repeatX, repeatY, true),
    bumpMap: finalizeTexture(bCanvas, repeatX, repeatY, false)
  };
}

export function createBrickTextures(
  repeatX: number,
  repeatY: number,
  variant: 'federation' | 'school' = 'federation'
): PbrTextureSet {
  const [canvas, ctx] = makeCanvas(512, 512);
  const [bCanvas, bCtx] = makeCanvas(512, 512);

  // Cream mortar background
  ctx.fillStyle = variant === 'school' ? '#ddd4c0' : '#d8cfc2';
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#383838';
  bCtx.fillRect(0, 0, 512, 512);

  const rows = 16;
  const cols = 8;
  const bh = 512 / rows;
  const bw = 512 / cols;

  for (let r = 0; r < rows; r += 1) {
    const offset = r % 2 === 0 ? 0 : bw / 2;
    for (let c = -1; c <= cols; c += 1) {
      const seed = (r * 31 + (c + 2) * 17) % 11;
      const baseR = variant === 'school' ? 156 : 168;
      const baseG = variant === 'school' ? 66 : 74;
      const baseB = variant === 'school' ? 52 : 56;
      const delta = (seed - 5) * 4;
      ctx.fillStyle = `rgb(${baseR + delta},${baseG + Math.floor(delta * 0.6)},${baseB + Math.floor(delta * 0.5)})`;
      ctx.fillRect(c * bw + offset + 3, r * bh + 3, bw - 6, bh - 6);

      bCtx.fillStyle = `rgb(${180 + seed * 4},${180 + seed * 4},${180 + seed * 4})`;
      bCtx.fillRect(c * bw + offset + 3, r * bh + 3, bw - 6, bh - 6);
    }
  }

  return {
    map: finalizeTexture(canvas, repeatX, repeatY, true),
    bumpMap: finalizeTexture(bCanvas, repeatX, repeatY, false)
  };
}

export function createTerracottaRoofTextures(repeatX: number, repeatY: number): PbrTextureSet {
  const [canvas, ctx] = makeCanvas(512, 512);
  const [bCanvas, bCtx] = makeCanvas(512, 512);

  ctx.fillStyle = '#b4532a';
  ctx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, 512, 512);

  const rows = 16;
  const cols = 12;
  const rh = 512 / rows;
  const cw = 512 / cols;

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const variation = ((r * 13 + c * 7) % 7) * 4 - 12;
      ctx.fillStyle = `rgb(${182 + variation},${84 + Math.floor(variation * 0.5)},${46 + Math.floor(variation * 0.4)})`;
      ctx.fillRect(c * cw + 1, r * rh + 1, cw - 2, rh - 3);

      // Tile shadow overlap lip
      ctx.fillStyle = 'rgba(66, 22, 10, 0.35)';
      ctx.fillRect(c * cw, (r + 1) * rh - 4, cw, 4);

      bCtx.fillStyle = '#d4d4d4';
      bCtx.fillRect(c * cw + 2, r * rh + 2, cw - 4, rh - 6);
      bCtx.fillStyle = '#333333';
      bCtx.fillRect(c * cw, (r + 1) * rh - 5, cw, 5);
    }
  }

  return {
    map: finalizeTexture(canvas, repeatX, repeatY, true),
    bumpMap: finalizeTexture(bCanvas, repeatX, repeatY, false)
  };
}

export function createGrassTexture(
  repeatX: number,
  repeatY: number,
  style: 'suburb' | 'oval' = 'suburb'
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);

  ctx.fillStyle = style === 'oval' ? '#4ea345' : '#659e4c';
  ctx.fillRect(0, 0, 512, 512);

  if (style === 'oval') {
    // Mowed cricket oval stripes
    for (let x = 0; x < 512; x += 64) {
      ctx.fillStyle = (x / 64) % 2 === 0 ? 'rgba(134, 212, 106, 0.25)' : 'rgba(42, 118, 44, 0.16)';
      ctx.fillRect(x, 0, 64, 512);
    }
  } else {
    // Warm sunlit Australian grass patches
    for (let i = 0; i < 65; i += 1) {
      const x = (i * 97) % 512;
      const y = (i * 181) % 512;
      const rad = 22 + (i % 28);
      const grad = ctx.createRadialGradient(x, y, 2, x, y, rad);
      grad.addColorStop(0, i % 3 === 0 ? 'rgba(132, 178, 86, 0.28)' : 'rgba(72, 130, 54, 0.22)');
      grad.addColorStop(1, 'rgba(90, 150, 65, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Fine grass blades
  for (let i = 0; i < 4800; i += 1) {
    const x = (i * 139) % 512;
    const y = (i * 271) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(155, 206, 105, 0.28)' : 'rgba(48, 96, 38, 0.24)';
    ctx.fillRect(x, y, 2, 5);
  }

  return finalizeTexture(canvas, repeatX, repeatY, true);
}

export function createEucalyptusBarkTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 512);

  // Smooth cream-grey Sydney gum trunk base
  ctx.fillStyle = '#d4d0c5';
  ctx.fillRect(0, 0, 256, 512);

  // Mottled peeling strips
  const tones = ['#b9b3a6', '#9a968b', '#e2dfd5', '#877f72', '#c8beae'];
  for (let i = 0; i < 70; i += 1) {
    const x = (i * 47) % 240;
    const y = (i * 89) % 480;
    const w = 14 + (i % 26);
    const h = 48 + (i % 90);
    ctx.fillStyle = tones[i % tones.length];
    ctx.globalAlpha = 0.58;
    ctx.beginPath();
    ctx.ellipse(x, y, w * 0.5, h * 0.5, ((i % 5) - 2) * 0.08, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Scribbly gum horizontal insect marks
  ctx.strokeStyle = 'rgba(85, 72, 60, 0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 24; i += 1) {
    const y = 20 + i * 20;
    ctx.beginPath();
    ctx.moveTo(20 + (i % 4) * 30, y);
    ctx.bezierCurveTo(60, y - 6, 120, y + 8, 170 + (i % 3) * 20, y);
    ctx.stroke();
  }

  return finalizeTexture(canvas, 1, 2, true);
}

export function createRoadLookTextTexture(label: 'LOOK RIGHT' | 'LOOK LEFT'): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 160);
  ctx.clearRect(0, 0, 512, 160);

  ctx.fillStyle = 'rgba(248, 250, 252, 0.94)';
  ctx.font = '900 66px "Arial Black", "Impact", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 62);

  // Directional arrow underneath
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.94)';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (label === 'LOOK RIGHT') {
    ctx.moveTo(140, 122);
    ctx.lineTo(368, 122);
    ctx.moveTo(334, 98);
    ctx.lineTo(368, 122);
    ctx.lineTo(334, 146);
  } else {
    ctx.moveTo(372, 122);
    ctx.lineTo(144, 122);
    ctx.moveTo(178, 98);
    ctx.lineTo(144, 122);
    ctx.lineTo(178, 146);
  }
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export interface SignSpec {
  title: string;
  subtitle?: string;
  bg: string;
  fg: string;
  border?: string;
  accent?: string;
  width?: number;
  height?: number;
}

export function createSignTexture(spec: SignSpec): THREE.CanvasTexture {
  const w = spec.width ?? 512;
  const h = spec.height ?? 192;
  const [canvas, ctx] = makeCanvas(w, h);

  ctx.fillStyle = spec.bg;
  ctx.fillRect(0, 0, w, h);

  if (spec.border) {
    ctx.strokeStyle = spec.border;
    ctx.lineWidth = 12;
    ctx.strokeRect(10, 10, w - 20, h - 20);
  }

  if (spec.accent) {
    ctx.fillStyle = spec.accent;
    ctx.fillRect(16, 16, w - 32, 14);
  }

  ctx.fillStyle = spec.fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (spec.subtitle) {
    ctx.font = `900 ${Math.floor(h * 0.28)}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(spec.title, w / 2, h * 0.42);
    ctx.font = `700 ${Math.floor(h * 0.16)}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(spec.subtitle, w / 2, h * 0.74);
  } else {
    ctx.font = `900 ${Math.floor(h * 0.36)}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(spec.title, w / 2, h * 0.52);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createNswSchoolZone40Texture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 384);

  // Iconic NSW fluorescent yellow-green backing plate
  ctx.fillStyle = '#d9f932';
  ctx.fillRect(0, 0, 256, 384);

  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 10;
  ctx.strokeRect(6, 6, 244, 372);

  // Top "SCHOOL ZONE" banner
  ctx.fillStyle = '#111827';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SCHOOL', 128, 48);
  ctx.fillText('ZONE', 128, 80);

  // Red 40 Speed Ring
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(128, 178, 72, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(128, 178, 63, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#111827';
  ctx.font = '900 72px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('40', 128, 182);

  // School zone hours panel
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(24, 270, 208, 92);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 270, 208, 92);

  ctx.fillStyle = '#111827';
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.fillText('8:00 - 9:30 AM', 128, 298);
  ctx.fillText('2:30 - 4:00 PM', 128, 326);
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText('SCHOOL DAYS', 128, 350);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createFlagTexture(kind: 'australia' | 'nsw'): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(320, 160);

  // Deep Australian navy blue base
  ctx.fillStyle = '#012169';
  ctx.fillRect(0, 0, 320, 160);

  // Simplified crisp Union Jack in canton (top-left quarter)
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 30, 160, 20);
  ctx.fillRect(70, 0, 20, 80);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(160, 80);
  ctx.moveTo(160, 0);
  ctx.lineTo(0, 80);
  ctx.stroke();

  ctx.strokeStyle = '#e4002b';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(160, 80);
  ctx.moveTo(160, 0);
  ctx.lineTo(0, 80);
  ctx.stroke();

  ctx.fillStyle = '#e4002b';
  ctx.fillRect(0, 34, 160, 12);
  ctx.fillRect(74, 0, 12, 80);

  if (kind === 'australia') {
    // Commonwealth Star + Southern Cross
    const drawStar = (cx: number, cy: number, r: number): void => {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      for (let i = 0; i < 14; i += 1) {
        const rad = i % 2 === 0 ? r : r * 0.45;
        const a = (i * Math.PI) / 7 - Math.PI / 2;
        const x = cx + Math.cos(a) * rad;
        const y = cy + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
    };

    drawStar(80, 122, 18);
    drawStar(240, 32, 9);
    drawStar(210, 74, 9);
    drawStar(272, 66, 9);
    drawStar(240, 128, 10);
    drawStar(256, 92, 6);
  } else {
    // NSW State Badge (gold disc with St George Cross & gold stars)
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(240, 86, 36, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#dc2626';
    ctx.fillRect(204, 78, 72, 16);
    ctx.fillRect(232, 50, 16, 72);

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(240, 86, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
