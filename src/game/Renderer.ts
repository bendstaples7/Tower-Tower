import type { Base } from './entities/Base';
import { baseRadius } from './entities/Base';
import type { UnitSquad } from './entities/UnitSquad';
import type { Camera } from './Camera';
import type { SwipeState } from './Input';
import type { ConnectionManager } from './systems/Connections';
import { drawBuilding, drawBuildingLabel, drawGoldPile, buildingLabelOffset } from './BuildingArt';
import { drawSquad } from './UnitSprites';
import { worldRadiusForLevel } from './systems/LevelGenerator';
import { generateDecorForRadius, type TerrainDecor } from './terrain/TerrainDecor';
import { TerrainCache } from './terrain/TerrainCache';

interface MissileEffect {
  x: number;
  y: number;
  life: number;
}

interface ArrowEffect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
}

interface GoldBurst {
  x: number;
  y: number;
  amount: number;
  life: number;
}

interface ClashEffect {
  x: number;
  y: number;
  life: number;
}

export class Renderer {
  private missileEffects: MissileEffect[] = [];
  private arrowEffects: ArrowEffect[] = [];
  private goldBursts: GoldBurst[] = [];
  private clashEffects: ClashEffect[] = [];
  private expandFlash = 0;
  private decors: TerrainDecor[] = [];
  private terrainRadius = 0;
  private terrainCache = new TerrainCache();
  private skyGradient: CanvasGradient | null = null;
  private skySize = { w: 0, h: 0 };

  addMissileEffect(x: number, y: number): void {
    this.missileEffects.push({ x, y, life: 0.6 });
  }

  addArrowEffect(x1: number, y1: number, x2: number, y2: number): void {
    this.arrowEffects.push({ x1, y1, x2, y2, life: 0.35 });
  }

  addGoldBurst(x: number, y: number, amount: number): void {
    this.goldBursts.push({ x, y, amount, life: 1.2 });
  }

  addClashEffects(clashes: { x: number; y: number; life: number }[]): void {
    this.clashEffects.push(...clashes);
  }

  flashLevelComplete(): void {
    this.expandFlash = 1.2;
  }

  private ensureTerrain(level: number): void {
    const needed = worldRadiusForLevel(level);
    if (needed <= this.terrainRadius) return;
    this.terrainRadius = needed;
    this.terrainCache.rebuild(needed);
    this.decors = generateDecorForRadius(needed);
  }

  render(
    ctx: CanvasRenderingContext2D,
    bases: Base[],
    squads: UnitSquad[],
    connections: ConnectionManager,
    camera: Camera,
    swipe: SwipeState,
    screenW: number,
    screenH: number,
    level: number,
    dt: number,
    overlay: 'none' | 'win' | 'lose' = 'none',
  ): void {
    this.expandFlash = Math.max(0, this.expandFlash - dt);
    for (const fx of this.missileEffects) fx.life -= dt;
    for (const fx of this.arrowEffects) fx.life -= dt;
    for (const fx of this.goldBursts) fx.life -= dt;
    for (const fx of this.clashEffects) fx.life -= dt;
    this.missileEffects = this.missileEffects.filter((fx) => fx.life > 0);
    this.arrowEffects = this.arrowEffects.filter((fx) => fx.life > 0);
    this.goldBursts = this.goldBursts.filter((fx) => fx.life > 0);
    this.clashEffects = this.clashEffects.filter((fx) => fx.life > 0);

    this.ensureTerrain(level);

    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) {
      ctx.imageSmoothingQuality = 'high';
    }

    this.drawBackground(ctx, screenW, screenH);
    this.drawTerrainGround(ctx, camera, screenW, screenH);
    this.drawTerrainDecor(ctx, camera, screenW, screenH);
    this.drawConnections(ctx, bases, connections, camera, screenW, screenH);

    if (this.expandFlash > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(180, 220, 255, ${this.expandFlash * 0.2})`;
      ctx.fillRect(0, 0, screenW, screenH);
      ctx.restore();
    }

    this.drawSquads(ctx, squads, camera, screenW, screenH);
    this.drawBases(ctx, bases, connections, camera, screenW, screenH);
    this.drawEffects(ctx, camera, screenW, screenH);
    this.drawSwipe(ctx, bases, connections, swipe, camera, screenW, screenH);
    this.drawLevelIndicator(ctx, screenW, screenH, level);
    if (overlay !== 'none') {
      this.drawMenuOverlay(ctx, screenW, screenH, overlay, level);
    }
  }

  private drawBackground(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    if (!this.skyGradient || this.skySize.w !== w || this.skySize.h !== h) {
      this.skyGradient = ctx.createLinearGradient(0, 0, 0, h);
      this.skyGradient.addColorStop(0, '#7aafd0');
      this.skyGradient.addColorStop(0.4, '#9ec4dc');
      this.skyGradient.addColorStop(0.75, '#b8d4e4');
      this.skyGradient.addColorStop(1, '#c8ddd0');
      this.skySize = { w, h };
    }
    ctx.fillStyle = this.skyGradient;
    ctx.fillRect(0, 0, w, h);
  }

  private drawTerrainGround(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    sw: number,
    sh: number,
  ): void {
    const topLeft = camera.screenToWorld(0, 0, sw, sh);
    const bottomRight = camera.screenToWorld(sw, sh, sw, sh);
    const margin = 80;
    const worldLeft = topLeft.x - margin;
    const worldTop = topLeft.y - margin;
    const worldRight = bottomRight.x + margin;
    const worldBottom = bottomRight.y + margin;

    const destTL = camera.worldToScreen(worldLeft, worldTop, sw, sh);
    const destBR = camera.worldToScreen(worldRight, worldBottom, sw, sh);

    this.terrainCache.draw(
      ctx,
      worldLeft,
      worldTop,
      worldRight,
      worldBottom,
      destTL.x,
      destTL.y,
      destBR.x,
      destBR.y,
    );
  }

  private drawTerrainDecor(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    sw: number,
    sh: number,
  ): void {
    const topLeft = camera.screenToWorld(0, 0, sw, sh);
    const bottomRight = camera.screenToWorld(sw, sh, sw, sh);
    const margin = 100;

    for (const decor of this.decors) {
      if (
        decor.x < topLeft.x - margin ||
        decor.x > bottomRight.x + margin ||
        decor.y < topLeft.y - margin ||
        decor.y > bottomRight.y + margin
      ) {
        continue;
      }

      const s = camera.worldToScreen(decor.x, decor.y, sw, sh);
      const sz = decor.size * camera.zoom;

      switch (decor.biome) {
        case 'snow':
          this.drawSnowTree(ctx, s.x, s.y, sz);
          break;
        case 'desert':
          this.drawCactus(ctx, s.x, s.y, sz, decor.variant);
          break;
        case 'savanna':
          this.drawSavannaTree(ctx, s.x, s.y, sz);
          break;
        default:
          this.drawGrassTree(ctx, s.x, s.y, sz);
      }
    }
  }

  private drawGrassTree(ctx: CanvasRenderingContext2D, x: number, y: number, sz: number): void {
    ctx.save();
    const trunk = ctx.createLinearGradient(x - 2, y, x + 2, y);
    trunk.addColorStop(0, '#4a3828');
    trunk.addColorStop(0.5, '#6b5038');
    trunk.addColorStop(1, '#3a2818');
    ctx.fillStyle = trunk;
    ctx.fillRect(x - sz * 0.06, y - sz * 0.15, sz * 0.12, sz * 0.85);
    const canopy = ctx.createRadialGradient(x - sz * 0.1, y - sz * 0.45, 0, x, y - sz * 0.4, sz * 0.6);
    canopy.addColorStop(0, '#5a9a4a');
    canopy.addColorStop(0.6, '#3d7a35');
    canopy.addColorStop(1, '#2d5a28');
    ctx.fillStyle = canopy;
    ctx.beginPath();
    ctx.arc(x, y - sz * 0.48, sz * 0.52, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawSnowTree(ctx: CanvasRenderingContext2D, x: number, y: number, sz: number): void {
    ctx.save();
    ctx.fillStyle = '#5a4a38';
    ctx.fillRect(x - sz * 0.06, y - sz * 0.05, sz * 0.12, sz * 0.75);
    for (let tier = 0; tier < 3; tier++) {
      const ty = y - sz * (0.35 + tier * 0.38);
      const tw = sz * (0.9 - tier * 0.18);
      ctx.fillStyle = tier === 0 ? '#2d5a38' : '#3a6a42';
      ctx.beginPath();
      ctx.moveTo(x, ty - sz * 0.42);
      ctx.lineTo(x - tw / 2, ty + sz * 0.08);
      ctx.lineTo(x + tw / 2, ty + sz * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(240,248,255,0.75)';
      ctx.beginPath();
      ctx.moveTo(x, ty - sz * 0.35);
      ctx.lineTo(x - tw * 0.38, ty);
      ctx.lineTo(x + tw * 0.38, ty);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawCactus(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    sz: number,
    variant: number,
  ): void {
    ctx.save();
    ctx.fillStyle = '#3a8a4a';
    const tall = variant % 2 === 0;
    ctx.fillRect(x - sz * 0.12, y - sz * (tall ? 1.2 : 0.9), sz * 0.24, sz * (tall ? 1.2 : 0.9));
    if (variant % 3 !== 0) {
      ctx.fillRect(x + sz * 0.1, y - sz * 0.7, sz * 0.35, sz * 0.12);
      ctx.fillRect(x + sz * 0.35, y - sz * 0.95, sz * 0.12, sz * 0.35);
    }
    ctx.restore();
  }

  private drawSavannaTree(ctx: CanvasRenderingContext2D, x: number, y: number, sz: number): void {
    ctx.save();
    ctx.fillStyle = '#6a5a3a';
    ctx.fillRect(x - sz * 0.06, y - sz * 0.15, sz * 0.12, sz * 0.7);
    ctx.fillStyle = '#8a9a42';
    ctx.beginPath();
    ctx.ellipse(x, y - sz * 0.45, sz * 0.7, sz * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawConnections(
    ctx: CanvasRenderingContext2D,
    bases: Base[],
    connections: ConnectionManager,
    camera: Camera,
    sw: number,
    sh: number,
  ): void {
    const baseMap = new Map(bases.map((b) => [b.id, b]));

    for (const conn of connections.getAll()) {
      const from = baseMap.get(conn.fromBaseId);
      const to = baseMap.get(conn.toBaseId);
      if (!from || !to || !from.alive || !to.alive) continue;

      const worldPoints =
        conn.path.length === 1 &&
        Math.hypot(conn.path[0].x - to.x, conn.path[0].y - to.y) < 2
          ? this.trimConnectionEnds(from, to)
          : [{ x: from.x, y: from.y }, ...conn.path, { x: to.x, y: to.y }];
      if (worldPoints.length < 2) continue;

      const screenPoints = worldPoints.map((p) => camera.worldToScreen(p.x, p.y, sw, sh));
      const lineW = Math.max(10, 16 * camera.zoom);

      if (connections.shouldBlendAtMidpoint(conn, from, to)) {
        const split = this.splitPolyline(screenPoints, 0.5);
        this.strokePolyline(ctx, split.first, connections.sourcePathColor(conn), lineW);
        this.strokePolyline(ctx, split.second, connections.targetPathColor(conn, to), lineW);
        this.strokePolyline(ctx, split.first, connections.sourcePathStroke(conn), 3 * camera.zoom, [
          8 * camera.zoom,
          6 * camera.zoom,
        ]);
        this.strokePolyline(ctx, split.second, connections.targetPathStroke(conn, to), 3 * camera.zoom, [
          8 * camera.zoom,
          6 * camera.zoom,
        ]);
      } else {
        const color = connections.sourcePathColor(conn);
        this.strokePolyline(ctx, screenPoints, color, lineW);
        this.strokePolyline(ctx, screenPoints, connections.sourcePathStroke(conn), 3 * camera.zoom, [
          8 * camera.zoom,
          6 * camera.zoom,
        ]);
      }
    }
  }

  private trimConnectionEnds(
    from: Base,
    to: Base,
  ): { x: number; y: number }[] {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return [{ x: from.x, y: from.y }, { x: to.x, y: to.y }];
    const ux = dx / dist;
    const uy = dy / dist;
    const fromR = baseRadius(from) * 0.85;
    const toR = baseRadius(to) * 0.85;
    return [
      { x: from.x + ux * fromR, y: from.y + uy * fromR },
      { x: to.x - ux * toR, y: to.y - uy * toR },
    ];
  }

  private polylineLength(points: { x: number; y: number }[]): number {
    let len = 0;
    for (let i = 1; i < points.length; i++) {
      len += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    }
    return len;
  }

  private splitPolyline(
    points: { x: number; y: number }[],
    ratio: number,
  ): { first: { x: number; y: number }[]; second: { x: number; y: number }[] } {
    if (points.length < 2) return { first: points, second: points };
    const total = this.polylineLength(points);
    const target = total * ratio;
    let walked = 0;

    for (let i = 1; i < points.length; i++) {
      const segLen = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
      if (walked + segLen >= target) {
        const t = (target - walked) / segLen;
        const mid = {
          x: points[i - 1].x + (points[i].x - points[i - 1].x) * t,
          y: points[i - 1].y + (points[i].y - points[i - 1].y) * t,
        };
        return {
          first: [...points.slice(0, i), mid],
          second: [mid, ...points.slice(i)],
        };
      }
      walked += segLen;
    }

    const mid = points[points.length - 1];
    return { first: [...points], second: [mid] };
  }

  private strokePolyline(
    ctx: CanvasRenderingContext2D,
    points: { x: number; y: number }[],
    color: string,
    width: number,
    dash?: number[],
  ): void {
    if (points.length < 2) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  private drawBases(
    ctx: CanvasRenderingContext2D,
    bases: Base[],
    connections: ConnectionManager,
    camera: Camera,
    sw: number,
    sh: number,
  ): void {
    const sorted = [...bases].filter((b) => b.alive).sort((a, b) => a.y - b.y);
    for (const base of sorted) {
      const screen = camera.worldToScreen(base.x, base.y, sw, sh);
      const sx = Math.round(screen.x);
      const sy = Math.round(screen.y);
      const r = baseRadius(base) * camera.zoom;
      const artScale = r * 0.92;

      ctx.save();

      if (base.type === 'gold') {
        drawGoldPile(ctx, base, sx, sy, artScale);
      } else {
        drawBuilding(ctx, base, sx, sy, artScale);
        const labelY = sy - buildingLabelOffset(base, artScale, camera.zoom);
        drawBuildingLabel(ctx, base, connections, sx, labelY, camera.zoom);
      }

      ctx.restore();
    }
  }

  private drawSquads(
    ctx: CanvasRenderingContext2D,
    squads: UnitSquad[],
    camera: Camera,
    sw: number,
    sh: number,
  ): void {
    const margin = 40;
    for (const squad of squads) {
      if (!squad.alive || squad.count <= 0) continue;
      const screen = camera.worldToScreen(squad.x, squad.y, sw, sh);
      if (screen.x < -margin || screen.x > sw + margin || screen.y < -margin || screen.y > sh + margin) {
        continue;
      }
      drawSquad(ctx, squad, screen.x, screen.y, camera.zoom);
    }
  }

  private drawEffects(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    sw: number,
    sh: number,
  ): void {
    for (const fx of this.missileEffects) {
      const screen = camera.worldToScreen(fx.x, fx.y, sw, sh);
      const alpha = fx.life / 0.6;
      ctx.save();
      ctx.beginPath();
      ctx.arc(screen.x, screen.y, 24 * (1 - alpha) + 6, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 100, 30, ${alpha * 0.75})`;
      ctx.fill();
      ctx.restore();
    }

    for (const fx of this.arrowEffects) {
      const a = camera.worldToScreen(fx.x1, fx.y1, sw, sh);
      const b = camera.worldToScreen(fx.x2, fx.y2, sw, sh);
      const alpha = fx.life / 0.35;
      ctx.save();
      ctx.strokeStyle = `rgba(80, 50, 20, ${alpha})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.fillStyle = `rgba(200, 160, 80, ${alpha})`;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x - 6, b.y - 4);
      ctx.lineTo(b.x - 6, b.y + 4);
      ctx.fill();
      ctx.restore();
    }

    for (const fx of this.clashEffects) {
      const screen = camera.worldToScreen(fx.x, fx.y, sw, sh);
      const alpha = fx.life / 0.35;
      const r = 10 + (1 - alpha) * 14;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.95})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(screen.x, screen.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `rgba(255, 200, 80, ${alpha * 0.55})`;
      ctx.beginPath();
      ctx.arc(screen.x, screen.y, r * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const fx of this.goldBursts) {
      const screen = camera.worldToScreen(fx.x, fx.y, sw, sh);
      const alpha = fx.life / 1.2;
      ctx.save();
      ctx.font = `bold ${16 + (1 - alpha) * 10}px sans-serif`;
      ctx.fillStyle = `rgba(255, 215, 0, ${alpha})`;
      ctx.textAlign = 'center';
      ctx.fillText(`+${fx.amount}`, screen.x, screen.y - 30 * (1 - alpha));
      ctx.restore();
    }
  }

  private drawSwipe(
    ctx: CanvasRenderingContext2D,
    bases: Base[],
    connections: ConnectionManager,
    swipe: SwipeState,
    camera: Camera,
    sw: number,
    sh: number,
  ): void {
    if (!swipe.active) return;

    const cutFrom =
      swipe.cutFromId !== null ? bases.find((b) => b.id === swipe.cutFromId) : null;
    const cutTo = swipe.cutToId !== null ? bases.find((b) => b.id === swipe.cutToId) : null;

    if (cutFrom && cutTo) {
      const fromScreen = camera.worldToScreen(cutFrom.x, cutFrom.y, sw, sh);
      const toScreen = camera.worldToScreen(cutTo.x, cutTo.y, sw, sh);
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 70, 70, 0.95)';
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(fromScreen.x, fromScreen.y);
      ctx.lineTo(toScreen.x, toScreen.y);
      ctx.stroke();
      ctx.restore();
    }

    const slashLen = Math.hypot(swipe.currentX - swipe.startX, swipe.currentY - swipe.startY);
    if (slashLen >= 18 && swipe.cutFromId !== null) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 90, 90, 0.85)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(swipe.startX, swipe.startY);
      ctx.lineTo(swipe.currentX, swipe.currentY);
      ctx.stroke();
      ctx.restore();
    }

    if (swipe.startBaseId === null) return;

    const from = bases.find((b) => b.id === swipe.startBaseId);
    if (!from || from.owner !== 'player' || from.type === 'archer' || from.type === 'missile') return;

    const fromScreen = camera.worldToScreen(from.x, from.y, sw, sh);
    const to = swipe.hoverBaseId !== null ? bases.find((b) => b.id === swipe.hoverBaseId) : null;
    const state = connections.swipeTargetState(from, to ?? null, bases);

    const grey = 'rgba(140, 145, 155, 0.7)';
    const greyFaint = 'rgba(140, 145, 155, 0.35)';
    const blue = 'rgba(59, 139, 235, 0.75)';
    const blueFaint = 'rgba(59, 139, 235, 0.38)';
    const red = 'rgba(220, 60, 60, 0.8)';
    const redFaint = 'rgba(220, 60, 60, 0.4)';

    const isValid = state === 'valid';
    const isRemove = state === 'remove';
    const strokeMain = isRemove ? red : isValid ? blue : grey;
    const strokeGhost = isRemove ? redFaint : isValid ? blueFaint : greyFaint;

    ctx.save();
    ctx.strokeStyle = strokeMain;
    ctx.lineWidth = isValid || isRemove ? 14 : 11;
    ctx.lineCap = 'round';
    ctx.setLineDash(isValid || isRemove ? [] : [7, 5]);
    ctx.beginPath();
    ctx.moveTo(fromScreen.x, fromScreen.y);
    ctx.lineTo(swipe.currentX, swipe.currentY);
    ctx.stroke();
    ctx.setLineDash([]);

    if (to) {
      const toScreen = camera.worldToScreen(to.x, to.y, sw, sh);
      ctx.strokeStyle = strokeGhost;
      ctx.lineWidth = isValid || isRemove ? 10 : 8;
      ctx.setLineDash(isValid || isRemove ? [] : [7, 5]);
      ctx.beginPath();
      ctx.moveTo(fromScreen.x, fromScreen.y);
      ctx.lineTo(toScreen.x, toScreen.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  private drawLevelIndicator(ctx: CanvasRenderingContext2D, sw: number, sh: number, level: number): void {
    ctx.save();
    ctx.fillStyle = 'rgba(50,80,110,0.85)';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`Level ${level}`, sw - 16, sh - 20);
    ctx.restore();
  }

  private drawMenuOverlay(
    ctx: CanvasRenderingContext2D,
    sw: number,
    sh: number,
    kind: 'win' | 'lose',
    level: number,
  ): void {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(0, 0, sw, sh);

    const title = kind === 'win' ? `Level ${level} Complete!` : `Defeated`;
    const subtitle =
      kind === 'win' ? `Tap to start Level ${level + 1}` : `Tap to retry Level ${level}`;

    ctx.textAlign = 'center';
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.fillStyle = kind === 'win' ? '#5cb3ff' : '#ff6b6b';
    ctx.fillText(title, sw / 2, sh / 2 - 16);

    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillText(subtitle, sw / 2, sh / 2 + 18);
    ctx.restore();
  }
}
