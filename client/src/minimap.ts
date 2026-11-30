import { CROSSINGS, ROUTE_WAYPOINTS, SCHOOL_GATE_POS } from './mapData';
import type { MinimapSnapshot } from './types';

/**
 * Live Google-Maps-style 2D Canvas Epping NSW 2121 Minimap HUD (210x210 CSS px).
 * North = up (-Z), East = right (+X).
 */
export class EppingMinimap {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly size = 210;

  // World bounding box framed cleanly in the minimap
  private readonly minX = -38;
  private readonly maxX = 104;
  private readonly minZ = -164;
  private readonly maxZ = 88;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Minimap 2D context unavailable.');
    }
    this.ctx = ctx;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = this.size * dpr;
    this.canvas.height = this.size * dpr;
    this.canvas.style.width = `${this.size}px`;
    this.canvas.style.height = `${this.size}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private toMap(x: number, z: number): { mx: number; my: number } {
    const pad = 12;
    const usable = this.size - pad * 2;
    const spanX = this.maxX - this.minX;
    const spanZ = this.maxZ - this.minZ;
    const scale = Math.min(usable / spanX, usable / spanZ);

    const mapW = spanX * scale;
    const mapH = spanZ * scale;
    const offsetX = (this.size - mapW) * 0.5;
    const offsetY = (this.size - mapH) * 0.5;

    return {
      mx: offsetX + (x - this.minX) * scale,
      my: offsetY + (z - this.minZ) * scale
    };
  }

  public render(snap: MinimapSnapshot): void {
    const ctx = this.ctx;
    const s = this.size;

    // 1. Clean Google-Maps dark-glass base
    ctx.clearRect(0, 0, s, s);
    ctx.fillStyle = '#141d2b';
    ctx.fillRect(0, 0, s, s);

    // Subtle suburban block tint
    ctx.fillStyle = '#1b2738';
    ctx.fillRect(6, 6, s - 12, s - 12);

    // 2. Green Parklands: Epping Oval (East) & Devlins Creek Bushland (West)
    const ovalCenter = this.toMap(80, -56);
    ctx.fillStyle = 'rgba(52, 168, 83, 0.36)';
    ctx.strokeStyle = 'rgba(110, 231, 130, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(ovalCenter.mx, ovalCenter.my, 15, 21, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const creekTL = this.toMap(18, -86);
    const creekBR = this.toMap(46, -34);
    ctx.fillStyle = 'rgba(34, 139, 78, 0.30)';
    ctx.fillRect(
      creekTL.mx,
      creekTL.my,
      creekBR.mx - creekTL.mx,
      creekBR.my - creekTL.my
    );

    // Epping Public School campus block
    const schTL = this.toMap(14, -154);
    const schBR = this.toMap(34, -120);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.6)';
    ctx.lineWidth = 1.2;
    ctx.fillRect(schTL.mx, schTL.my, schBR.mx - schTL.mx, schBR.my - schTL.my);
    ctx.strokeRect(schTL.mx, schTL.my, schBR.mx - schTL.mx, schBR.my - schTL.my);

    // 3. Epping Station Rail Line (T9 & Metro M1) at x = -26
    const railTop = this.toMap(-26, -155);
    const railBot = this.toMap(-26, 84);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(railTop.mx, railTop.my);
    ctx.lineTo(railBot.mx, railBot.my);
    ctx.stroke();
    ctx.setLineDash([]);

    // Station platform block
    const stnTop = this.toMap(-26, 15);
    const stnBot = this.toMap(-26, 52);
    ctx.strokeStyle = '#0ea5e9';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(stnTop.mx, stnTop.my);
    ctx.lineTo(stnBot.mx, stnBot.my);
    ctx.stroke();

    // Live moving Sydney Metro train dot on minimap
    const trainPt = this.toMap(-26, snap.trainZ);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(trainPt.mx - 2, trainPt.my - 7, 4, 14);

    // 4. Actual Epping Street Network
    const drawStreet = (x1: number, z1: number, x2: number, z2: number, width = 5): void => {
      const p1 = this.toMap(x1, z1);
      const p2 = this.toMap(x2, z2);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p1.mx, p1.my);
      ctx.lineTo(p2.mx, p2.my);
      ctx.stroke();
    };

    // Oxford St
    drawStreet(-6, 55.5, 76, 55.5, 5.5);
    // Oxford Side St (Unmarked crossing)
    drawStreet(24, 36, 24, 86, 4.5);
    // Pembroke St North-South & Crossing
    drawStreet(-7.5, -29, -7.5, 58, 4.5);
    drawStreet(-18, 20, 44, 20, 4.5);
    // Pembroke St East-West
    drawStreet(-7.5, -29, 56, -29, 4.8);
    // Norfolk Rd 40 km/h School Zone
    drawStreet(44, -162, 44, -82, 5.8);

    // 5. Golden Walking Route Polyline (Home -> Epping Public School)
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ROUTE_WAYPOINTS.forEach((pt, i) => {
      const mp = this.toMap(pt.x, pt.z);
      if (i === 0) ctx.moveTo(mp.mx, mp.my);
      else ctx.lineTo(mp.mx, mp.my);
    });
    ctx.stroke();

    // 6. Crossing Markers (Zebra & Unmarked)
    for (const c of CROSSINGS) {
      const cp = this.toMap(c.x, c.z);
      if (c.type === 'unmarked') {
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.arc(cp.mx, cp.my, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(cp.mx - 3.5, cp.my - 2, 7, 4);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(cp.mx - 1.5, cp.my - 2, 1.5, 4);
        ctx.fillRect(cp.mx + 1, cp.my - 2, 1.5, 4);
      }
    }

    // 7. Live Traffic Dots
    for (const v of snap.vehicles) {
      const vp = this.toMap(v.x, v.z);
      ctx.fillStyle = v.isBus ? '#38bdf8' : v.braking ? '#ef4444' : '#fca5a5';
      ctx.beginPath();
      ctx.arc(vp.mx, vp.my, v.isBus ? 2.6 : 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // 7.5 Remaining Collectibles (stars, purple gems, Sonic rings) + Uncollected Photo Spots (cyan pins)
    for (const st of snap.stars) {
      const sp = this.toMap(st.x, st.z);
      ctx.fillStyle =
        st.kind === 'gem'
          ? 'rgba(192, 132, 252, 0.82)'
          : st.kind === 'ring'
            ? 'rgba(250, 204, 21, 0.72)'
            : 'rgba(253, 224, 71, 0.45)';
      ctx.beginPath();
      ctx.arc(sp.mx, sp.my, st.kind === 'gem' ? 2.1 : 1.45, 0, Math.PI * 2);
      ctx.fill();
    }

    const pulse = 0.5 + 0.5 * Math.sin(snap.elapsedSec * 5.2);
    for (const ph of snap.photoSpots) {
      if (ph.snapped) continue;
      const php = this.toMap(ph.x, ph.z);
      ctx.fillStyle = `rgba(56, 189, 248, ${0.32 + pulse * 0.35})`;
      ctx.beginPath();
      ctx.arc(php.mx, php.my, 4.4 + pulse * 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(php.mx, php.my, 2.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 8. Quest Pins (Golden pulsing remaining vs Green completed checks)
    for (const q of snap.activeQuests) {
      const qp = this.toMap(q.scenario.triggerPos.x, q.scenario.triggerPos.z);
      if (q.completed) {
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.arc(qp.mx, qp.my, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(qp.mx - 2, qp.my);
        ctx.lineTo(qp.mx - 0.5, qp.my + 1.8);
        ctx.lineTo(qp.mx + 2.3, qp.my - 1.8);
        ctx.stroke();
      } else {
        ctx.fillStyle = `rgba(250, 204, 21, ${0.28 + pulse * 0.35})`;
        ctx.beginPath();
        ctx.arc(qp.mx, qp.my, 5 + pulse * 3, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(qp.mx, qp.my, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Home marker & School flag marker
    const homePt = this.toMap(68, 70);
    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.arc(homePt.mx, homePt.my, 3.5, 0, Math.PI * 2);
    ctx.fill();

    const schoolPt = this.toMap(SCHOOL_GATE_POS.x, SCHOOL_GATE_POS.z);
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#854d0e';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(schoolPt.mx, schoolPt.my, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 9. Crisp Real Epping Street & Landmark Labels
    ctx.font = '700 8.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const drawLabel = (text: string, wx: number, wz: number, color = '#e2e8f0'): void => {
      const p = this.toMap(wx, wz);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      const w = ctx.measureText(text).width + 6;
      ctx.fillRect(p.mx - w / 2, p.my - 5.5, w, 11);
      ctx.fillStyle = color;
      ctx.fillText(text, p.mx, p.my);
    };

    drawLabel('Oxford St', 40, 74, '#f8fafc');
    drawLabel('Epping Stn (M1/T9)', -6, 36, '#7dd3fc');
    drawLabel('Pembroke St', 18, -38, '#e9d5ff');
    drawLabel('Epping Oval', 80, -56, '#86efac');
    drawLabel('Norfolk Rd', 74, -112, '#fde047');
    drawLabel('Epping Public School', 22, -157, '#fcd34d');

    // 10. Bright Pulsing Player Arrow (position + facing heading)
    const pp = this.toMap(snap.playerPos.x, snap.playerPos.z);
    ctx.save();
    ctx.translate(pp.mx, pp.my);

    // Outer sonar ring
    ctx.strokeStyle = `rgba(56, 189, 248, ${0.4 + pulse * 0.45})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, 6.5 + pulse * 2.5, 0, Math.PI * 2);
    ctx.stroke();

    // Directional chevron arrow (Three.js heading: 0 = +Z South, PI = -Z North, +PI/2 = +X East)
    // In 2D canvas: +Y is South, +X is East. Forward vector in 3D is (sin(h), cos(h)).
    const angle = Math.atan2(Math.sin(snap.playerHeading), -Math.cos(snap.playerHeading));
    ctx.rotate(angle);
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.6, 4.8);
    ctx.lineTo(0, 2.2);
    ctx.lineTo(-4.6, 4.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
