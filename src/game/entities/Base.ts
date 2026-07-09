import type { BaseType, Owner } from '../types';
import { BASE_CONFIGS } from '../types';
import type { UnitSquad } from './UnitSquad';

/** Player vs enemy, or same enemy color team — not other enemy factions. */
export function isSameFaction(
  ownerA: Owner,
  colorA: number,
  ownerB: Owner,
  colorB: number,
): boolean {
  if (ownerA !== ownerB) return false;
  if (ownerA === 'enemy' && colorA !== colorB) return false;
  return true;
}

export function squadMatchesBase(squad: UnitSquad, base: Base): boolean {
  return isSameFaction(squad.owner, squad.enemyColorIndex, base.owner, base.enemyColorIndex);
}

export function basesAreSameFaction(a: Base, b: Base): boolean {
  return isSameFaction(a.owner, a.enemyColorIndex, b.owner, b.enemyColorIndex);
}

let nextBaseId = 1;

export interface Base {
  id: number;
  x: number;
  y: number;
  type: BaseType;
  owner: Owner;
  enemyColorIndex: number;
  units: number;
  goldReserve: number;
  spawnTimer: number;
  missileCooldown: number;
  archerCooldown: number;
  ring: number;
  alive: boolean;
}

export function createBase(
  x: number,
  y: number,
  type: BaseType,
  owner: Owner,
  ring: number,
  enemyColorIndex = 0,
): Base {
  let startUnits = owner === 'neutral' ? Math.floor(5 + Math.random() * 15) : 10;
  if (owner === 'enemy') {
    if (ring <= 1) startUnits = 5 + Math.floor(Math.random() * 4);
    else if (ring <= 2) startUnits = 7 + Math.floor(Math.random() * 4);
    else if (ring <= 3) startUnits = 8 + Math.floor(Math.random() * 5);
  }
  if (owner === 'player' && ring <= 1) {
    startUnits = 15;
  }
  let goldReserve = 0;

  if (type === 'gold') {
    goldReserve = Math.floor(15 + Math.random() * 20);
    startUnits = 0;
    owner = 'neutral';
  }

  return {
    id: nextBaseId++,
    x,
    y,
    type,
    owner,
    enemyColorIndex,
    units: startUnits,
    goldReserve,
    spawnTimer: Math.random() * 2,
    missileCooldown: 0,
    archerCooldown: 0,
    ring,
    alive: true,
  };
}

export function baseConfig(base: Base) {
  return BASE_CONFIGS[base.type];
}

export function baseRadius(base: Base): number {
  return BASE_CONFIGS[base.type].radius;
}

export function spawnUnit(base: Base, dt: number): void {
  const config = BASE_CONFIGS[base.type];
  if (base.type === 'gold') return;
  if (base.owner === 'neutral' || config.spawnRate === 0) return;
  if (base.units >= config.maxUnits) return;

  base.spawnTimer += dt;
  const interval = 1 / config.spawnRate;
  while (base.spawnTimer >= interval && base.units < config.maxUnits) {
    base.spawnTimer -= interval;
    base.units += 1;
  }
}

export const MAX_ARM_SLOTS = 3;

export function maxArmsForUnits(units: number): number {
  if (units < 10) return 1;
  if (units < 30) return 2;
  return 3;
}

export function isAtCapacity(base: Base): boolean {
  if (isNonSendingBase(base)) return false;
  const config = BASE_CONFIGS[base.type];
  return base.units >= config.maxUnits;
}

export function capacityRoom(base: Base): number {
  if (isNonSendingBase(base)) return 0;
  const config = BASE_CONFIGS[base.type];
  return Math.max(0, config.maxUnits - base.units);
}

export function isNonSendingBase(base: Base): boolean {
  return base.type === 'missile' || base.type === 'archer' || base.type === 'gold';
}

export function canSendFromBase(base: Base): boolean {
  return !isNonSendingBase(base) && base.owner !== 'neutral';
}

export function unitsPerArmPulse(base: Base): number {
  return BASE_CONFIGS[base.type].unitsPerPulse;
}

export function displayCount(base: Base): string {
  const config = BASE_CONFIGS[base.type];
  if (base.type === 'gold') return String(base.goldReserve);
  if (base.type === 'missile' || base.type === 'archer') return 'Max';
  if (base.units >= config.maxUnits) return 'Max';
  return String(base.units);
}
