import type { Base } from './entities/Base';
import { displayCount, isNonSendingBase, maxArmsForUnits } from './entities/Base';
import type { ConnectionManager } from './systems/Connections';
import { ENEMY_COLORS, OWNER_COLORS } from './types';

export interface TeamPalette {
  main: string;
  light: string;
  dark: string;
  edge: string;
  accent: string;
}

const STONE = {
  light: '#c8c4bc',
  mid: '#a8a49c',
  dark: '#7a7670',
  mortar: '#6a6660',
};

const CONCRETE = {
  light: '#b0aca6',
  mid: '#94908a',
  dark: '#6e6a64',
};

export function paletteForBase(base: Base): TeamPalette {
  if (base.owner === 'neutral') {
    return {
      main: STONE.mid,
      light: STONE.light,
      dark: STONE.dark,
      edge: STONE.mortar,
      accent: '#888480',
    };
  }
  if (base.owner === 'enemy') {
    const c = ENEMY_COLORS[base.enemyColorIndex % ENEMY_COLORS.length];
    return {
      main: c.fill,
      light: lighten(c.fill, 0.18),
      dark: darken(c.fill, 0.32),
      edge: c.stroke,
      accent: lighten(c.fill, 0.35),
    };
  }
  const c = OWNER_COLORS[base.owner];
  return {
    main: c.fill,
    light: lighten(c.fill, 0.18),
    dark: darken(c.fill, 0.32),
    edge: c.stroke,
    accent: lighten(c.fill, 0.35),
  };
}

function lighten(hex: string, amount: number): string {
  const m = hex.match(/#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i);
  if (!m) return hex;
  const mix = (v: string) => Math.min(255, Math.floor(parseInt(v, 16) + (255 - parseInt(v, 16)) * amount));
  return `rgb(${mix(m[1])},${mix(m[2])},${mix(m[3])})`;
}

function darken(hex: string, amount: number): string {
  const m = hex.match(/#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i);
  if (!m) return hex;
  const mix = (v: string) => Math.max(0, Math.floor(parseInt(v, 16) * (1 - amount)));
  return `rgb(${mix(m[1])},${mix(m[2])},${mix(m[3])})`;
}

function foundationPad(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
  g.addColorStop(0, 'rgba(90,85,78,0.35)');
  g.addColorStop(0.7, 'rgba(70,65,58,0.2)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(x, y + ry * 0.35, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function groundShadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number): void {
  foundationPad(ctx, x, y, rx * 1.05, ry * 1.1);
  const g = ctx.createRadialGradient(x, y + ry * 0.3, 0, x, y + ry * 0.3, rx);
  g.addColorStop(0, 'rgba(0,0,0,0.28)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(x, y + ry * 0.5, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function stoneFace(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  light: string,
  dark: string,
): void {
  const grad = ctx.createLinearGradient(x - w / 2, y, x + w / 2, y);
  grad.addColorStop(0, dark);
  grad.addColorStop(0.35, light);
  grad.addColorStop(1, dark);
  ctx.fillStyle = grad;
  ctx.fillRect(x - w / 2, y - h, w, h);
  ctx.strokeStyle = 'rgba(0,0,0,0.12)';
  ctx.lineWidth = 0.6;
  const rows = Math.max(2, Math.floor(h / (h * 0.22)));
  const cols = Math.max(2, Math.floor(w / (w * 0.2)));
  for (let r = 1; r < rows; r++) {
    const ly = y - h + (r * h) / rows;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, ly);
    ctx.lineTo(x + w / 2, ly);
    ctx.stroke();
  }
  for (let c = 1; c < cols; c++) {
    const lx = x - w / 2 + (c * w) / cols;
    ctx.beginPath();
    ctx.moveTo(lx, y - h);
    ctx.lineTo(lx, y);
    ctx.stroke();
  }
}

function teamFlag(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, pal: TeamPalette): void {
  ctx.strokeStyle = '#4a4038';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - s * 0.55);
  ctx.stroke();
  ctx.fillStyle = pal.main;
  ctx.beginPath();
  ctx.moveTo(x, y - s * 0.52);
  ctx.lineTo(x + s * 0.32, y - s * 0.42);
  ctx.lineTo(x, y - s * 0.32);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = pal.edge;
  ctx.lineWidth = 0.8;
  ctx.stroke();
}

export function buildingLabelOffset(base: Base, artScale: number, zoom: number): number {
  if (base.type === 'barracks') {
    const arms = maxArmsForUnits(base.units);
    return artScale * (0.95 + arms * 0.34) + 10 * zoom;
  }
  if (base.type === 'missile') return artScale * 1.75 + 12 * zoom;
  return artScale * 1.15 + 10 * zoom;
}

export function drawGoldPile(ctx: CanvasRenderingContext2D, base: Base, x: number, y: number, s: number): void {
  groundShadow(ctx, x, y, s * 1.15, s * 0.42);

  const layers = [
    { w: s * 2.0, h: s * 0.38, y: s * 0.14, hi: '#fff0a0', lo: '#c9a020' },
    { w: s * 1.6, h: s * 0.34, y: -s * 0.06, hi: '#ffe566', lo: '#b89018' },
    { w: s * 1.15, h: s * 0.3, y: -s * 0.26, hi: '#fff8c8', lo: '#a87810' },
  ];

  for (const layer of layers) {
    const ly = y + layer.y;
    const grad = ctx.createLinearGradient(x - layer.w / 2, ly - layer.h, x + layer.w / 2, ly + layer.h);
    grad.addColorStop(0, layer.hi);
    grad.addColorStop(0.5, layer.lo);
    grad.addColorStop(1, darken(layer.lo, 0.2));
    ctx.fillStyle = grad;
    ctx.fillRect(x - layer.w / 2, ly - layer.h / 2, layer.w, layer.h);
    ctx.strokeStyle = 'rgba(80,60,0,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x - layer.w / 2, ly - layer.h / 2, layer.w, layer.h);
  }

  const label = String(base.goldReserve);
  ctx.font = `bold ${Math.max(13, s * 0.88)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillText(label, x + 1, y - s * 0.04 + 1);
  ctx.fillStyle = '#fff8e0';
  ctx.fillText(label, x, y - s * 0.04);
}

export function drawBuilding(ctx: CanvasRenderingContext2D, base: Base, x: number, y: number, s: number): void {
  const pal = paletteForBase(base);
  const owned = base.owner !== 'neutral';

  switch (base.type) {
    case 'barracks':
      drawSoldierTower(ctx, base, x, y, s, pal, owned);
      break;
    case 'tank':
      drawTankFactory(ctx, x, y, s, pal, owned);
      break;
    case 'motorcycle':
      drawMotorDepot(ctx, x, y, s, pal, owned);
      break;
    case 'archer':
      drawWatchtower(ctx, x, y, s, pal, owned);
      break;
    case 'missile':
      drawRocketLauncher(ctx, x, y, s, pal, owned);
      break;
    default:
      drawSoldierTower(ctx, base, x, y, s, pal, owned);
  }
}

/** Grey stone foundation + team-colored tiers; height = unlocked arm count (1–3). */
function drawSoldierTower(
  ctx: CanvasRenderingContext2D,
  base: Base,
  x: number,
  y: number,
  s: number,
  pal: TeamPalette,
  owned: boolean,
): void {
  const arms = maxArmsForUnits(base.units);
  const coloredTiers = Math.max(0, arms - 1);
  const tierH = s * 0.36;
  const baseH = s * 0.5;
  groundShadow(ctx, x, y, s * (1.05 + coloredTiers * 0.12), s * 0.44);

  const footY = y + s * 0.2;
  drawTowerFoundation(ctx, x, footY, s * 1.55, baseH, owned);

  let topY = footY - baseH;
  for (let i = 0; i < coloredTiers; i++) {
    const shrink = 1 - i * 0.1;
    const w = s * 1.22 * shrink;
    drawTowerTier(ctx, x, topY, w, tierH, pal, owned);
    topY -= tierH;
  }

  if (owned) teamFlag(ctx, x + s * 0.42, topY - s * 0.08, s * 0.9, pal);
}

function drawTowerFoundation(
  ctx: CanvasRenderingContext2D,
  x: number,
  bottomY: number,
  w: number,
  h: number,
  owned: boolean,
): void {
  const hw = w / 2;
  const topY = bottomY - h;

  const faceGrad = ctx.createLinearGradient(x - hw, topY, x + hw, bottomY);
  faceGrad.addColorStop(0, STONE.light);
  faceGrad.addColorStop(0.45, STONE.mid);
  faceGrad.addColorStop(1, STONE.dark);
  ctx.fillStyle = faceGrad;
  ctx.beginPath();
  ctx.moveTo(x - hw, bottomY);
  ctx.lineTo(x - hw * 0.88, topY + h * 0.08);
  ctx.lineTo(x + hw * 0.88, topY + h * 0.08);
  ctx.lineTo(x + hw, bottomY);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = STONE.mortar;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(x - hw * 0.88, topY + h * 0.08, w * 0.88, h * 0.07);

  const doorW = w * 0.28;
  const doorH = h * 0.55;
  const doorTop = bottomY - doorH;
  const doorGrad = ctx.createLinearGradient(x, doorTop, x, bottomY);
  doorGrad.addColorStop(0, '#3a342e');
  doorGrad.addColorStop(1, '#181410');
  ctx.fillStyle = doorGrad;
  ctx.beginPath();
  ctx.moveTo(x - doorW / 2, bottomY);
  ctx.lineTo(x - doorW / 2, doorTop + doorW * 0.35);
  ctx.arc(x, doorTop + doorW * 0.35, doorW / 2, Math.PI, 0);
  ctx.lineTo(x + doorW / 2, bottomY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = owned ? 'rgba(0,0,0,0.35)' : 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawTowerTier(
  ctx: CanvasRenderingContext2D,
  x: number,
  bottomY: number,
  w: number,
  h: number,
  pal: TeamPalette,
  owned: boolean,
): void {
  const hw = w / 2;
  const topY = bottomY - h;

  const main = owned ? pal.main : STONE.mid;
  const light = owned ? pal.light : STONE.light;
  const dark = owned ? pal.dark : STONE.dark;

  const grad = ctx.createLinearGradient(x - hw, topY, x + hw, bottomY);
  grad.addColorStop(0, light);
  grad.addColorStop(0.5, main);
  grad.addColorStop(1, dark);
  ctx.fillStyle = grad;
  ctx.fillRect(x - hw, topY, w, h);

  ctx.strokeStyle = owned ? pal.edge : STONE.mortar;
  ctx.lineWidth = 1;
  ctx.strokeRect(x - hw, topY, w, h);

  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(x - hw + 2, topY, w - 4, Math.max(2, h * 0.12));

  ctx.strokeStyle = 'rgba(0,0,0,0.12)';
  ctx.lineWidth = 0.6;
  const rows = 2;
  for (let r = 1; r < rows; r++) {
    const ly = topY + (r * h) / rows;
    ctx.beginPath();
    ctx.moveTo(x - hw, ly);
    ctx.lineTo(x + hw, ly);
    ctx.stroke();
  }
}

function drawTankFactory(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  pal: TeamPalette,
  owned: boolean,
): void {
  groundShadow(ctx, x, y, s * 1.4, s * 0.5);

  const w = s * 2.1;
  const h = s * 1.2;
  const padGrad = ctx.createLinearGradient(x, y + h / 2, x, y - h / 2);
  padGrad.addColorStop(0, CONCRETE.dark);
  padGrad.addColorStop(1, CONCRETE.mid);
  ctx.fillStyle = padGrad;
  ctx.fillRect(x - w / 2 - s * 0.08, y - h / 2 + s * 0.08, w + s * 0.16, h + s * 0.08);

  stoneFace(ctx, x, y + h / 2 - s * 0.04, w - s * 0.2, h - s * 0.1, STONE.light, STONE.dark);

  if (owned) {
    ctx.fillStyle = pal.main;
    ctx.globalAlpha = 0.25;
    ctx.fillRect(x - w / 2 + s * 0.14, y - h / 2 + s * 0.06, w - s * 0.28, s * 0.18);
    ctx.globalAlpha = 1;
  }

  const doorGrad = ctx.createLinearGradient(x, y - s * 0.1, x, y + s * 0.45);
  doorGrad.addColorStop(0, '#3a3834');
  doorGrad.addColorStop(1, '#1e1c18');
  ctx.fillStyle = doorGrad;
  ctx.fillRect(x - s * 0.28, y + s * 0.02, s * 0.56, s * 0.44);
  for (let i = 0; i < 4; i++) {
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.moveTo(x - s * 0.28, y + s * 0.02 + i * s * 0.11);
    ctx.lineTo(x + s * 0.28, y + s * 0.02 + i * s * 0.11);
    ctx.stroke();
  }

  for (let i = -1; i <= 1; i++) {
    const sx = x + i * s * 0.58;
    const chimGrad = ctx.createLinearGradient(sx, y - h / 2 - s * 0.8, sx, y - h / 2);
    chimGrad.addColorStop(0, '#5a5a58');
    chimGrad.addColorStop(1, '#3a3a38');
    ctx.fillStyle = chimGrad;
    ctx.fillRect(sx - s * 0.09, y - h / 2 - s * 0.78, s * 0.18, s * 0.8);
    const smoke = ctx.createRadialGradient(sx, y - h / 2 - s * 0.85, 0, sx, y - h / 2 - s * 0.85, s * 0.2);
    smoke.addColorStop(0, 'rgba(220,220,220,0.65)');
    smoke.addColorStop(1, 'rgba(200,200,200,0)');
    ctx.fillStyle = smoke;
    ctx.beginPath();
    ctx.arc(sx, y - h / 2 - s * 0.85, s * 0.18, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMotorDepot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  pal: TeamPalette,
  owned: boolean,
): void {
  groundShadow(ctx, x, y, s * 1.1, s * 0.4);

  const w = s * 1.7;
  const h = s * 1.0;
  stoneFace(ctx, x, y + h / 2 - s * 0.04, w, h * 0.55, CONCRETE.light, CONCRETE.dark);

  const roofGrad = ctx.createLinearGradient(x, y - h / 2 - s * 0.5, x, y - h / 2);
  roofGrad.addColorStop(0, owned ? pal.light : STONE.light);
  roofGrad.addColorStop(1, owned ? pal.dark : STONE.dark);
  ctx.fillStyle = roofGrad;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y - h / 2 + s * 0.1);
  ctx.lineTo(x, y - h / 2 - s * 0.48);
  ctx.lineTo(x + w / 2, y - h / 2 + s * 0.1);
  ctx.lineTo(x + w / 2, y - h / 2 + s * 0.22);
  ctx.lineTo(x - w / 2, y - h / 2 + s * 0.22);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.fillRect(x - w * 0.3, y - h * 0.02, w * 0.6, h * 0.48);

  ctx.fillStyle = '#2a2a28';
  ctx.beginPath();
  ctx.arc(x - s * 0.22, y + s * 0.2, s * 0.15, 0, Math.PI * 2);
  ctx.arc(x + s * 0.22, y + s * 0.2, s * 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = owned ? pal.main : '#555';
  ctx.fillRect(x - s * 0.14, y + s * 0.06, s * 0.28, s * 0.1);

  if (owned) teamFlag(ctx, x - w / 2 + s * 0.15, y - h / 2 - s * 0.1, s * 0.85, pal);
}

function drawWatchtower(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  pal: TeamPalette,
  owned: boolean,
): void {
  groundShadow(ctx, x, y, s * 0.8, s * 0.34);

  const woodHi = '#8b6848';
  const woodLo = '#4a3420';

  for (const ox of [-s * 0.4, s * 0.4]) {
    const tg = ctx.createLinearGradient(x + ox - 3, y, x + ox + 3, y);
    tg.addColorStop(0, woodLo);
    tg.addColorStop(0.5, woodHi);
    tg.addColorStop(1, woodLo);
    ctx.strokeStyle = tg;
    ctx.lineWidth = s * 0.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + ox, y + s * 0.42);
    ctx.lineTo(x + ox * 0.82, y - s * 0.58);
    ctx.stroke();
  }

  stoneFace(ctx, x, y - s * 0.04, s * 1.05, s * 0.2, STONE.light, STONE.dark);
  stoneFace(ctx, x, y - s * 0.28, s * 0.88, s * 0.14, STONE.mid, STONE.dark);

  const roofGrad = ctx.createLinearGradient(x, y - s * 0.85, x, y - s * 0.3);
  roofGrad.addColorStop(0, owned ? pal.light : '#6a6058');
  roofGrad.addColorStop(1, owned ? pal.dark : '#4a4038');
  ctx.fillStyle = roofGrad;
  ctx.beginPath();
  ctx.moveTo(x - s * 0.58, y - s * 0.28);
  ctx.lineTo(x, y - s * 0.88);
  ctx.lineTo(x + s * 0.58, y - s * 0.28);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = woodLo;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(x + s * 0.36, y + s * 0.12, s * 0.17, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#888';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(x + s * 0.2, y + s * 0.12);
  ctx.lineTo(x + s * 0.52, y + s * 0.12);
  ctx.stroke();
}

function drawRocketLauncher(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  pal: TeamPalette,
  owned: boolean,
): void {
  groundShadow(ctx, x, y, s * 1.55, s * 0.55);

  const pad = s * 1.35;
  const footY = y + s * 0.18;

  const padGrad = ctx.createLinearGradient(x, footY - pad * 0.5, x, footY + pad * 0.2);
  padGrad.addColorStop(0, CONCRETE.light);
  padGrad.addColorStop(0.55, CONCRETE.mid);
  padGrad.addColorStop(1, CONCRETE.dark);
  ctx.fillStyle = padGrad;
  ctx.fillRect(x - pad / 2, footY - pad * 0.42, pad, pad * 0.55);
  ctx.strokeStyle = STONE.mortar;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x - pad / 2, footY - pad * 0.42, pad, pad * 0.55);

  if (owned) {
    ctx.fillStyle = pal.main;
    ctx.globalAlpha = 0.12;
    ctx.fillRect(x - pad / 2 + 4, footY - pad * 0.42 + 4, pad - 8, pad * 0.55 - 8);
    ctx.globalAlpha = 1;
  }

  const corners = [
    { ox: -pad * 0.42, oy: -pad * 0.18, angle: -Math.PI * 0.75 },
    { ox: pad * 0.42, oy: -pad * 0.18, angle: -Math.PI * 0.25 },
    { ox: -pad * 0.42, oy: pad * 0.12, angle: Math.PI * 0.75 },
    { ox: pad * 0.42, oy: pad * 0.12, angle: Math.PI * 0.25 },
  ];

  for (const c of corners) {
    drawFortressTurret(ctx, x + c.ox, footY + c.oy, s * 0.34, c.angle, owned, pal);
  }

  ctx.strokeStyle = '#5a5650';
  ctx.lineWidth = s * 0.1;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - pad * 0.42, footY - pad * 0.18);
  ctx.lineTo(x + pad * 0.42, footY - pad * 0.18);
  ctx.moveTo(x - pad * 0.42, footY + pad * 0.12);
  ctx.lineTo(x + pad * 0.42, footY + pad * 0.12);
  ctx.moveTo(x - pad * 0.42, footY - pad * 0.18);
  ctx.lineTo(x - pad * 0.42, footY + pad * 0.12);
  ctx.moveTo(x + pad * 0.42, footY - pad * 0.18);
  ctx.lineTo(x + pad * 0.42, footY + pad * 0.12);
  ctx.stroke();

  const poleTop = footY - pad * 0.72;
  ctx.strokeStyle = '#4a4844';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, footY - pad * 0.35);
  ctx.lineTo(x, poleTop);
  ctx.stroke();

  ctx.fillStyle = owned ? pal.main : '#1a1a1a';
  ctx.beginPath();
  ctx.moveTo(x, poleTop);
  ctx.lineTo(x + s * 0.38, poleTop + s * 0.1);
  ctx.lineTo(x, poleTop + s * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
}

function drawFortressTurret(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  barrelAngle: number,
  owned: boolean,
  pal: TeamPalette,
): void {
  const platGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  platGrad.addColorStop(0, CONCRETE.light);
  platGrad.addColorStop(0.65, CONCRETE.mid);
  platGrad.addColorStop(1, CONCRETE.dark);
  ctx.fillStyle = platGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = STONE.mortar;
  ctx.lineWidth = 1;
  ctx.stroke();

  const bx = cx + Math.cos(barrelAngle) * r * 0.55;
  const by = cy + Math.sin(barrelAngle) * r * 0.55;
  const ex = cx + Math.cos(barrelAngle) * r * 1.35;
  const ey = cy + Math.sin(barrelAngle) * r * 1.35;

  ctx.strokeStyle = '#4a4a48';
  ctx.lineWidth = r * 0.42;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(ex, ey);
  ctx.stroke();

  ctx.fillStyle = owned ? pal.dark : '#3a3a38';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.38, 0, Math.PI * 2);
  ctx.fill();
}

function labelColor(base: Base): string {
  if (base.owner === 'neutral') return '#6a6a66';
  if (base.owner === 'enemy') return ENEMY_COLORS[base.enemyColorIndex % ENEMY_COLORS.length].fill;
  return OWNER_COLORS[base.owner].fill;
}

export function drawBuildingLabel(
  ctx: CanvasRenderingContext2D,
  base: Base,
  connections: ConnectionManager,
  x: number,
  y: number,
  zoom: number,
): void {
  if (base.type === 'gold') return;

  const text = displayCount(base);
  const fontSize = Math.max(11, 13 * zoom);
  ctx.font = `600 ${fontSize}px system-ui, sans-serif`;
  const metrics = ctx.measureText(text);
  const padX = 9 * zoom;
  const padY = 4 * zoom;
  const bw = metrics.width + padX * 2;
  const bh = fontSize + padY * 2;
  const pillY = y - bh / 2;
  const owned = base.owner !== 'neutral';
  const color = labelColor(base);

  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  roundRect(ctx, x - bw / 2 + 1, pillY + 2, bw, bh, 6 * zoom);
  ctx.fill();

  const pillGrad = ctx.createLinearGradient(x, pillY, x, pillY + bh);
  if (owned) {
    pillGrad.addColorStop(0, lighten(color, 0.1));
    pillGrad.addColorStop(1, color);
  } else {
    pillGrad.addColorStop(0, '#9a9690');
    pillGrad.addColorStop(1, '#6e6a64');
  }
  ctx.fillStyle = pillGrad;
  roundRect(ctx, x - bw / 2, pillY, bw, bh, 6 * zoom);
  ctx.fill();

  ctx.strokeStyle = owned ? 'rgba(255,255,255,0.3)' : 'rgba(0,0,0,0.2)';
  ctx.lineWidth = 1;
  roundRect(ctx, x - bw / 2, pillY, bw, bh, 6 * zoom);
  ctx.stroke();

  ctx.fillStyle = owned ? '#fff' : '#e8e6e0';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, pillY + bh / 2);

  if (owned && !isNonSendingBase(base)) {
    const maxArms = maxArmsForUnits(base.units);
    if (maxArms > 0) {
      const usedArms = connections.usedArmDots(base);
      const dotY = pillY + bh + 6 * zoom;
      const dotSpacing = 7 * zoom;
      const startX = x - ((maxArms - 1) * dotSpacing) / 2;

      for (let i = 0; i < maxArms; i++) {
        const inUse = i < usedArms;
        ctx.beginPath();
        ctx.arc(startX + i * dotSpacing, dotY, 2.8 * zoom, 0, Math.PI * 2);
        ctx.fillStyle = inUse ? 'rgba(110,110,118,0.92)' : 'rgba(255,255,255,0.95)';
        ctx.fill();
        ctx.strokeStyle = inUse ? 'rgba(40,40,48,0.55)' : 'rgba(0,0,0,0.3)';
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }
    }
  }

  ctx.restore();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.rect(x, y, w, h);
  }
}
