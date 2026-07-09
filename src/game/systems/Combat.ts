import type { Base } from '../entities/Base';
import {
  baseConfig,
  baseRadius,
  basesAreSameFaction,
  isNonSendingBase,
  squadMatchesBase,
} from '../entities/Base';
import type { UnitSquad } from '../entities/UnitSquad';
import { createSquad } from '../entities/UnitSquad';

export function resolveArcherStrike(
  base: Base,
  squads: UnitSquad[],
): { x: number; y: number; targetX: number; targetY: number } | null {
  if (base.type !== 'archer' || base.owner === 'neutral') return null;

  let best: UnitSquad | null = null;
  let bestDist = 200;

  for (const squad of squads) {
    if (!squad.alive) continue;
    if (squadMatchesBase(squad, base)) continue;
    if (squad.owner === 'neutral') continue;
    const dist = Math.hypot(squad.x - base.x, squad.y - base.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = squad;
    }
  }

  if (!best) return null;

  const damage = 2;
  best.count = Math.max(0, best.count - damage);
  if (best.count <= 0) best.alive = false;
  return { x: base.x, y: base.y, targetX: best.x, targetY: best.y };
}

export function resolveMissileStrike(
  base: Base,
  squads: UnitSquad[],
  bases: Base[],
): { x: number; y: number } | null {
  if (base.type !== 'missile' || base.owner === 'neutral') return null;

  let best: UnitSquad | null = null;
  let bestDist = 350;

  for (const squad of squads) {
    if (!squad.alive) continue;
    if (squadMatchesBase(squad, base)) continue;
    if (squad.owner === 'neutral') continue;
    const dist = Math.hypot(squad.x - base.x, squad.y - base.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = squad;
    }
  }

  if (!best) {
    for (const b of bases) {
      if (!b.alive || basesAreSameFaction(base, b) || b.owner === 'neutral') continue;
      const dist = Math.hypot(b.x - base.x, b.y - base.y);
      if (dist < bestDist) {
        bestDist = dist;
        return { x: b.x, y: b.y };
      }
    }
    return null;
  }

  const damage = 4;
  best.count = Math.max(0, best.count - damage);
  if (best.count <= 0) best.alive = false;
  return { x: best.x, y: best.y };
}

export function sendUnits(
  source: Base,
  target: Base,
  bases: Base[],
): UnitSquad | null {
  const config = baseConfig(source);
  if (!config.unitKind) return null;

  const sendCount = config.unitsPerPulse;
  if (sendCount < 1) return null;
  if (!canLinkBases(source, target, bases)) return null;
  const path = buildPath(source, target, bases);
  return sendUnitsAlongPath(source, target, path, sendCount);
}

/** Direct line only — troops never route through other buildings. */
export function buildPath(
  _source: Base,
  target: Base,
  _bases: Base[],
): { x: number; y: number }[] {
  void _bases;
  void _source;
  return [{ x: target.x, y: target.y }];
}

export function isDirectPathBlocked(source: Base, target: Base, bases: Base[]): boolean {
  for (const b of bases) {
    if (!b.alive) continue;
    if (b.id === source.id || b.id === target.id) continue;
    const blockR = baseRadius(b) + 14;
    if (pointSegDist(b.x, b.y, source.x, source.y, target.x, target.y) < blockR) {
      return true;
    }
  }
  return false;
}

function pointSegDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function canLinkBases(from: Base, to: Base, bases: Base[]): boolean {
  if (from.id === to.id) return false;
  return !isDirectPathBlocked(from, to, bases);
}

export function sendUnitsAlongPath(
  source: Base,
  target: Base,
  path: { x: number; y: number }[],
  sendCount: number,
): UnitSquad | null {
  void sendCount;
  const config = baseConfig(source);
  if (!config.unitKind || source.units < 1) return null;

  return createSquad({
    owner: source.owner,
    enemyColorIndex: source.enemyColorIndex,
    kind: config.unitKind,
    count: 1,
    power: config.unitPower,
    speed: config.unitSpeed,
    x: source.x,
    y: source.y,
    path,
    targetBaseId: target.id,
    sourceBaseId: source.id,
  });
}

export function createRelaySquad(params: {
  relay: Base;
  target: Base;
  path: { x: number; y: number }[];
  count: number;
  kind: UnitSquad['kind'];
  power: number;
  speed: number;
  owner: UnitSquad['owner'];
  enemyColorIndex: number;
}): UnitSquad {
  return createSquad({
    owner: params.owner,
    enemyColorIndex: params.enemyColorIndex,
    kind: params.kind,
    count: params.count,
    power: params.power,
    speed: params.speed,
    x: params.relay.x,
    y: params.relay.y,
    path: params.path,
    targetBaseId: params.target.id,
    sourceBaseId: params.relay.id,
  });
}

export function handleGoldArrival(
  squad: UnitSquad,
  gold: Base,
  bases: Base[],
): { returnSquad: UnitSquad | null; pickup: number } {
  if (!squad.alive || squad.count <= 0 || gold.type !== 'gold') {
    return { returnSquad: null, pickup: 0 };
  }

  if (!gold.alive || gold.goldReserve <= 0) {
    squad.alive = false;
    return { returnSquad: null, pickup: 0 };
  }

  const source = bases.find((b) => b.id === squad.sourceBaseId);
  if (!source || source.owner !== squad.owner || isNonSendingBase(source)) {
    squad.alive = false;
    return { returnSquad: null, pickup: 0 };
  }

  const pickup = Math.min(gold.goldReserve, squad.count);
  if (pickup <= 0) {
    squad.alive = false;
    return { returnSquad: null, pickup: 0 };
  }

  gold.goldReserve -= pickup;
  if (gold.goldReserve <= 0) {
    gold.goldReserve = 0;
    gold.alive = false;
  }

  squad.alive = false;

  const returnPath = [{ x: source.x, y: source.y }];

  const returnSquad = createSquad({
    owner: squad.owner,
    enemyColorIndex: squad.enemyColorIndex,
    kind: squad.kind,
    count: squad.count,
    power: squad.power,
    speed: squad.speed,
    x: gold.x,
    y: gold.y,
    path: returnPath,
    targetBaseId: source.id,
    sourceBaseId: gold.id,
    goldCargo: pickup,
  });

  return { returnSquad, pickup };
}

export function arriveAtBase(
  squad: UnitSquad,
  target: Base,
): { goldAwarded: number; captured: boolean } {
  if (!squad.alive || squad.count <= 0) return { goldAwarded: 0, captured: false };

  if (target.type === 'gold') {
    squad.alive = false;
    return { goldAwarded: 0, captured: false };
  }

  if (squadMatchesBase(squad, target)) {
    squad.alive = false;
    return { goldAwarded: 0, captured: false };
  }

  const defense = target.units;
  const attack = squad.count * squad.power;
  const remaining = Math.ceil(attack - defense);

  if (remaining > 0) {
    target.units = remaining;
    target.owner = squad.owner;
    target.enemyColorIndex = squad.enemyColorIndex;
    target.spawnTimer = 0;
    squad.alive = false;
    return { goldAwarded: 0, captured: true };
  }

  target.units = Math.max(0, defense - Math.ceil(attack / squad.power));
  squad.alive = false;
  return { goldAwarded: 0, captured: false };
}
