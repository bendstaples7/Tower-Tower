import { isSameFaction } from '../entities/Base';
import type { UnitSquad } from '../entities/UnitSquad';
import { LANE_COMBAT_RANGE, squadsOnOpposingLane } from '../entities/UnitSquad';

export interface ClashEffect {
  x: number;
  y: number;
  life: number;
}

/** Hostile squads on opposing arms between the same two bases fight mid-path. */
export function resolveSquadCollisions(squads: UnitSquad[]): ClashEffect[] {
  const clashes: ClashEffect[] = [];

  for (let i = 0; i < squads.length; i++) {
    const a = squads[i];
    if (!a.alive || a.count <= 0) continue;

    for (let j = i + 1; j < squads.length; j++) {
      const b = squads[j];
      if (!b.alive || b.count <= 0) continue;
      if (isSameFaction(a.owner, a.enemyColorIndex, b.owner, b.enemyColorIndex)) continue;
      if (!squadsOnOpposingLane(a, b)) continue;

      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (dist > LANE_COMBAT_RANGE) continue;

      const fx = (a.x + b.x) / 2;
      const fy = (a.y + b.y) / 2;
      fightSquads(a, b);
      if (!a.alive || !b.alive) {
        clashes.push({ x: fx, y: fy, life: 0.35 });
      }
    }
  }

  return clashes;
}

function fightSquads(a: UnitSquad, b: UnitSquad): void {
  const attackA = a.count * a.power;
  const attackB = b.count * b.power;

  if (attackA > attackB) {
    b.alive = false;
    b.count = 0;
    return;
  }
  if (attackB > attackA) {
    a.alive = false;
    a.count = 0;
    return;
  }

  a.alive = false;
  a.count = 0;
  b.alive = false;
  b.count = 0;
}
