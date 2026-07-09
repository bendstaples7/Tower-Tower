import type { BaseType } from '../types';
import { createBase, type Base } from '../entities/Base';

const MIN_BASE_DISTANCE = 90;

export interface LevelConfig {
  level: number;
  mapRadius: number;
  combatBaseCount: number;
  enemyCount: number;
  enemyFactions: number;
  goldCount: number;
  hasFortress: boolean;
  unlockedTypes: BaseType[];
  playerStartUnits: number;
  enemyUnitsMin: number;
  enemyUnitsMax: number;
}

const COMBAT_UNLOCK_ORDER: BaseType[] = ['barracks', 'motorcycle', 'tank', 'archer', 'missile'];

export function getLevelConfig(level: number): LevelConfig {
  const lv = Math.max(1, level);

  let unlockedTypes: BaseType[] = ['barracks'];
  if (lv >= 4) unlockedTypes = ['barracks', 'motorcycle'];
  if (lv >= 7) unlockedTypes = ['barracks', 'motorcycle', 'tank'];
  if (lv >= 10) unlockedTypes = ['barracks', 'motorcycle', 'tank', 'archer'];
  if (lv >= 13) unlockedTypes = [...COMBAT_UNLOCK_ORDER];

  const combatBaseCount = Math.min(3 + lv * 2, 28);
  const enemyCount = Math.min(1 + Math.floor((lv - 1) / 2), 6);
  const enemyFactions = lv <= 2 ? 1 : lv <= 7 ? 2 : 3;
  const goldCount = lv >= 4 ? Math.min(1 + Math.floor(lv / 4), 3) : 0;

  return {
    level: lv,
    mapRadius: 160 + lv * 50,
    combatBaseCount,
    enemyCount,
    enemyFactions,
    goldCount,
    hasFortress: lv >= 12,
    unlockedTypes,
    playerStartUnits: lv <= 3 ? 15 : 12,
    enemyUnitsMin: lv <= 3 ? 4 : 6 + Math.floor(lv / 3),
    enemyUnitsMax: lv <= 3 ? 8 : 10 + Math.floor(lv / 2),
  };
}

export function worldRadiusForLevel(level: number): number {
  return getLevelConfig(level).mapRadius + 120;
}

export function mapBounds(bases: Base[]): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const b of bases) {
    if (!b.alive) continue;
    minX = Math.min(minX, b.x - 60);
    minY = Math.min(minY, b.y - 60);
    maxX = Math.max(maxX, b.x + 60);
    maxY = Math.max(maxY, b.y + 60);
  }
  return { minX, minY, maxX, maxY };
}

function isTooClose(x: number, y: number, bases: Base[], extra: { x: number; y: number }[] = []): boolean {
  for (const b of bases) {
    if (Math.hypot(b.x - x, b.y - y) < MIN_BASE_DISTANCE) return true;
  }
  for (const p of extra) {
    if (Math.hypot(p.x - x, p.y - y) < MIN_BASE_DISTANCE) return true;
  }
  return false;
}

function pickWeightedType(types: BaseType[]): BaseType {
  const weights = types.map((_, i) => types.length - i);
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = Math.random() * total;
  for (let i = 0; i < types.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return types[i];
  }
  return types[0];
}

function randomPosition(mapRadius: number, existing: Base[], pending: { x: number; y: number }[]): { x: number; y: number } | null {
  for (let attempt = 0; attempt < 80; attempt++) {
    const angle = Math.random() * Math.PI * 2;
    const r = mapRadius * (0.32 + Math.random() * 0.58);
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (!isTooClose(x, y, existing, pending)) {
      return { x, y };
    }
  }
  return null;
}

export function generateLevel(level: number): Base[] {
  const config = getLevelConfig(level);
  const bases: Base[] = [];
  const pending: { x: number; y: number }[] = [];

  const player = createBase(0, 0, 'barracks', 'player', config.level);
  player.units = config.playerStartUnits;
  bases.push(player);

  const slots: { x: number; y: number; dist: number }[] = [];
  const needed = config.combatBaseCount - 1;

  for (let i = 0; i < needed + 8; i++) {
    const pos = randomPosition(config.mapRadius, bases, pending);
    if (!pos) continue;
    const dist = Math.hypot(pos.x, pos.y);
    slots.push({ x: pos.x, y: pos.y, dist });
    pending.push(pos);
  }

  slots.sort((a, b) => b.dist - a.dist);
  const chosen = slots.slice(0, needed);

  let enemyPlaced = 0;
  for (let i = 0; i < chosen.length; i++) {
    const { x, y } = chosen[i];
    const type = pickWeightedType(config.unlockedTypes);

    let owner: 'player' | 'enemy' | 'neutral' = 'neutral';
    let enemyIdx = 0;

    if (enemyPlaced < config.enemyCount && i < config.enemyCount + 1) {
      owner = 'enemy';
      enemyIdx = enemyPlaced % config.enemyFactions;
      enemyPlaced++;
    }

    const base = createBase(x, y, type, owner, config.level, enemyIdx);
    if (owner === 'enemy') {
      base.units =
        config.enemyUnitsMin + Math.floor(Math.random() * (config.enemyUnitsMax - config.enemyUnitsMin + 1));
    }
    bases.push(base);
  }

  for (let g = 0; g < config.goldCount; g++) {
    const pos = randomPosition(config.mapRadius * 0.85, bases, []);
    if (pos) {
      bases.push(createBase(pos.x, pos.y, 'gold', 'neutral', config.level));
    }
  }

  if (config.hasFortress) {
    const fx = config.mapRadius * 0.72;
    const fy = -config.mapRadius * 0.72;
    if (!isTooClose(fx, fy, bases)) {
      bases.push(createBase(fx, fy, 'missile', 'neutral', config.level));
    }
  }

  return bases;
}

/** Player owns every combat base on the map. */
export function checkLevelVictory(bases: Base[]): boolean {
  const combat = bases.filter((b) => b.alive && b.type !== 'gold');
  if (combat.length === 0) return false;
  return combat.every((b) => b.owner === 'player');
}
