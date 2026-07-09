import type { Owner, UnitKind } from '../types';
import { OWNER_COLORS } from '../types';
import { isSameFaction } from './Base';

let nextId = 1;

export interface UnitSquad {
  id: number;
  owner: Owner;
  enemyColorIndex: number;
  kind: UnitKind;
  count: number;
  power: number;
  speed: number;
  x: number;
  y: number;
  path: { x: number; y: number }[];
  pathIndex: number;
  progress: number;
  targetBaseId: number;
  sourceBaseId: number;
  goldCargo: number;
  alive: boolean;
}

export function createSquad(params: {
  owner: Owner;
  enemyColorIndex?: number;
  kind: UnitKind;
  count: number;
  power: number;
  speed: number;
  x: number;
  y: number;
  path: { x: number; y: number }[];
  targetBaseId: number;
  sourceBaseId: number;
  goldCargo?: number;
}): UnitSquad {
  return {
    id: nextId++,
    owner: params.owner,
    enemyColorIndex: params.enemyColorIndex ?? 0,
    kind: params.kind,
    count: 1,
    power: params.power,
    speed: params.speed,
    x: params.x,
    y: params.y,
    path: params.path,
    pathIndex: 0,
    progress: 0,
    targetBaseId: params.targetBaseId,
    sourceBaseId: params.sourceBaseId,
    goldCargo: params.goldCargo ?? 0,
    alive: true,
  };
}

export function squadColor(squad: UnitSquad): string {
  if (squad.owner === 'enemy') {
    return ['#ff6b6b', '#6bff8b', '#ffe66b'][squad.enemyColorIndex % 3];
  }
  return OWNER_COLORS[squad.owner].unit;
}

/** Shared range for lane block + mid-path combat (must match PathCombat). */
export const LANE_COMBAT_RANGE = 32;

export function squadsOnOpposingLane(a: UnitSquad, b: UnitSquad): boolean {
  return a.sourceBaseId === b.targetBaseId && a.targetBaseId === b.sourceBaseId;
}

export function moveSquad(squad: UnitSquad, dt: number, others: UnitSquad[] = []): boolean {
  if (!squad.alive || squad.path.length === 0) return false;

  const target = squad.path[squad.pathIndex];
  const dx = target.x - squad.x;
  const dy = target.y - squad.y;
  const dist = Math.hypot(dx, dy);

  if (dist < 2) {
    squad.pathIndex++;
    if (squad.pathIndex >= squad.path.length) {
      return true;
    }
    return false;
  }

  const step = squad.speed * dt;
  const ratio = Math.min(1, step / dist);
  let nextX = squad.x + dx * ratio;
  let nextY = squad.y + dy * ratio;

  for (const other of others) {
    if (other.id === squad.id || !other.alive || other.count <= 0) continue;
    if (isSameFaction(squad.owner, squad.enemyColorIndex, other.owner, other.enemyColorIndex)) {
      continue;
    }
    if (!squadsOnOpposingLane(squad, other)) continue;

    const ox = other.x - squad.x;
    const oy = other.y - squad.y;
    const sep = Math.hypot(ox, oy);
    if (sep < 0.001) continue;

    const ux = ox / sep;
    const uy = oy / sep;

    if (sep <= LANE_COMBAT_RANGE) {
      return false;
    }

    const mvx = nextX - squad.x;
    const mvy = nextY - squad.y;
    const mvLen = Math.hypot(mvx, mvy);
    if (mvLen < 0.001) continue;

    const closing = (mvx / mvLen) * ux + (mvy / mvLen) * uy > 0.05;
    if (!closing) continue;

    const newSep = Math.hypot(other.x - nextX, other.y - nextY);
    if (newSep < LANE_COMBAT_RANGE || newSep > sep) {
      nextX = other.x - ux * LANE_COMBAT_RANGE;
      nextY = other.y - uy * LANE_COMBAT_RANGE;
    }
  }

  squad.x = nextX;
  squad.y = nextY;
  return false;
}

export function segmentBetween(
  squad: UnitSquad,
): { x1: number; y1: number; x2: number; y2: number } | null {
  if (squad.pathIndex >= squad.path.length) return null;
  const target = squad.path[squad.pathIndex];
  return { x1: squad.x, y1: squad.y, x2: target.x, y2: target.y };
}
