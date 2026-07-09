import type { UnitKind } from './types';
import type { UnitSquad } from './entities/UnitSquad';
import { squadColor } from './entities/UnitSquad';

function unitAngle(squad: UnitSquad): number {
  if (squad.pathIndex < squad.path.length) {
    const target = squad.path[squad.pathIndex];
    return Math.atan2(target.y - squad.y, target.x - squad.x);
  }
  return 0;
}

function darken(hex: string, amount = 0.25): string {
  const m = hex.match(/#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i);
  if (!m) return hex;
  const r = Math.floor(parseInt(m[1], 16) * (1 - amount));
  const g = Math.floor(parseInt(m[2], 16) * (1 - amount));
  const b = Math.floor(parseInt(m[3], 16) * (1 - amount));
  return `rgb(${r},${g},${b})`;
}

function drawSoldierIcon(ctx: CanvasRenderingContext2D, color: string, dark: string): void {
  const bodyGrad = ctx.createLinearGradient(-4, -4, 4, 10);
  bodyGrad.addColorStop(0, color);
  bodyGrad.addColorStop(1, dark);
  ctx.fillStyle = dark;
  ctx.fillRect(3, -1, 8, 3);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = bodyGrad;
  ctx.fillRect(-3, 2, 6, 8);
  ctx.fillStyle = dark;
  ctx.fillRect(-2, 9, 3, 5);
  ctx.fillRect(1, 9, 3, 5);
  ctx.fillStyle = '#4a4038';
  ctx.fillRect(4, 0, 7, 2);
}

function drawTankIcon(ctx: CanvasRenderingContext2D, color: string, dark: string): void {
  ctx.fillStyle = dark;
  ctx.fillRect(-12, 4, 24, 5);
  ctx.beginPath();
  ctx.arc(-8, 9, 4, 0, Math.PI * 2);
  ctx.arc(8, 9, 4, 0, Math.PI * 2);
  ctx.fill();
  const hull = ctx.createLinearGradient(-10, -2, -10, 8);
  hull.addColorStop(0, color);
  hull.addColorStop(1, dark);
  ctx.fillStyle = hull;
  ctx.fillRect(-10, -2, 20, 8);
  ctx.fillStyle = dark;
  ctx.fillRect(-4, -5, 10, 5);
  ctx.fillStyle = '#3a3834';
  ctx.fillRect(6, -3, 12, 3);
}

function drawMotorcycleIcon(ctx: CanvasRenderingContext2D, color: string, dark: string): void {
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.arc(-7, 4, 4.5, 0, Math.PI * 2);
  ctx.arc(7, 4, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2a2824';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-7, 4);
  ctx.lineTo(0, -2);
  ctx.lineTo(7, 4);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, -1, 5, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -6, 3.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawUnitIcon(
  ctx: CanvasRenderingContext2D,
  kind: UnitKind,
  x: number,
  y: number,
  scale: number,
  angle: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  const dark = darken(color);
  switch (kind) {
    case 'soldier':
      drawSoldierIcon(ctx, color, dark);
      break;
    case 'tank':
      drawTankIcon(ctx, color, dark);
      break;
    case 'motorcycle':
      drawMotorcycleIcon(ctx, color, dark);
      break;
  }
  ctx.restore();
}

export function drawSquad(
  ctx: CanvasRenderingContext2D,
  squad: UnitSquad,
  screenX: number,
  screenY: number,
  zoom: number,
): void {
  if (!squad.alive || squad.count <= 0) return;

  const color = squadColor(squad);
  const angle = unitAngle(squad);
  const scale = zoom * (zoom < 0.55 ? 0.85 : 1.05);

  drawUnitIcon(ctx, squad.kind, screenX, screenY, scale, angle, color);

  if (squad.goldCargo > 0) {
    ctx.save();
    ctx.fillStyle = '#ffd700';
    ctx.strokeStyle = '#a08010';
    ctx.lineWidth = 0.8;
    ctx.fillRect(screenX - 5 * zoom, screenY - 14 * zoom, 10 * zoom, 5 * zoom);
    ctx.strokeRect(screenX - 5 * zoom, screenY - 14 * zoom, 10 * zoom, 5 * zoom);
    ctx.restore();
  }
}

export function drawKindBadge(
  ctx: CanvasRenderingContext2D,
  kind: UnitKind,
  x: number,
  y: number,
  zoom: number,
): void {
  const labels: Record<UnitKind, string> = {
    soldier: 'INF',
    tank: 'TNK',
    motorcycle: 'BIKE',
  };
  ctx.font = `bold ${Math.max(7, 8 * zoom)}px sans-serif`;
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.textAlign = 'center';
  ctx.fillText(labels[kind], x, y);
}
