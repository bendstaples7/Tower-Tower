import type { Base } from '../entities/Base';

import { basesAreSameFaction, unitsPerArmPulse } from '../entities/Base';

import type { ConnectionManager } from './Connections';

import { canLinkBases } from './Combat';

import { getLevelConfig } from './LevelGenerator';



export class AIController {

  private timers = new Map<number, number>();



  reset(): void {

    this.timers.clear();

  }



  update(

    bases: Base[],

    allBases: Base[],

    dt: number,

    connections: ConnectionManager,

    level: number,

  ): void {

    const pauseMin = level <= 1 ? 5 : level <= 3 ? 3.5 : level <= 6 ? 2 : 0.9;

    const pauseMax = level <= 1 ? 10 : level <= 3 ? 7 : level <= 6 ? 4.5 : 2.2;

    const canAttackPlayer = this.canAttackPlayer(allBases, level);



    for (const base of bases) {

      if (!base.alive || base.owner !== 'enemy') continue;

      if (base.type === 'missile' || base.type === 'archer' || base.type === 'gold') continue;



      const minSend = unitsPerArmPulse(base);

      if (base.units < minSend) continue;



      let timer = this.timers.get(base.id) ?? pauseMax * 0.75 + Math.random() * pauseMax * 0.5;

      timer -= dt;



      if (timer > 0) {

        this.timers.set(base.id, timer);

        continue;

      }



      this.timers.set(base.id, pauseMin + Math.random() * (pauseMax - pauseMin));

      this.pursueDomination(base, allBases, connections, level, canAttackPlayer);

    }

  }



  private canAttackPlayer(allBases: Base[], level: number): boolean {

    if (level < 1) return false;



    const playerBases = allBases.filter(

      (b) => b.alive && b.owner === 'player' && b.type !== 'gold',

    ).length;



    if (level < 4 && playerBases < 2) return false;

    return true;

  }



  private pursueDomination(

    base: Base,

    allBases: Base[],

    connections: ConnectionManager,

    level: number,

    canAttackPlayer: boolean,

  ): void {

    const hostiles = this.hostileTargets(base, allBases, canAttackPlayer);

    if (hostiles.length === 0) return;



    const config = getLevelConfig(level);

    const maxDist = config.mapRadius * 2.5;

    const scored = hostiles

      .map((target) => ({

        target,

        score: this.targetScore(base, target, level, maxDist, canAttackPlayer),

      }))

      .filter((e) => e.score > -Infinity)

      .sort((a, b) => b.score - a.score);



    for (const { target } of scored) {

      if (!canLinkBases(base, target, allBases)) continue;

      if (connections.hasConnection(base.id, target.id)) return;

      if (this.tryAttackConnection(base, target, allBases, connections)) return;

    }

  }



  private hostileTargets(base: Base, allBases: Base[], canAttackPlayer: boolean): Base[] {

    return allBases.filter((b) => {

      if (!b.alive || b.type === 'gold') return false;

      if (b.id === base.id) return false;

      if (basesAreSameFaction(base, b)) return false;

      if (!canAttackPlayer && b.owner === 'player') return false;

      return true;

    });

  }



  private targetScore(

    base: Base,

    target: Base,

    level: number,

    maxDist: number,

    canAttackPlayer: boolean,

  ): number {

    const dist = Math.hypot(target.x - base.x, target.y - base.y);

    if (dist > maxDist) return -Infinity;



    let score = 100;



    if (target.owner === 'player') {

      if (!canAttackPlayer) return -Infinity;

      score += 80 + level * 15;

    } else if (target.owner === 'enemy') {

      score += 70;

    } else {

      score += 50;

    }



    score -= dist * 0.04;

    score -= target.units * 1.5;

    score += (base.units - target.units) * 0.8;



    const minSend = unitsPerArmPulse(base);

    if (base.units < minSend) return -Infinity;



    return score;

  }



  private tryAttackConnection(

    base: Base,

    target: Base,

    allBases: Base[],

    connections: ConnectionManager,

  ): boolean {

    if (connections.addAIConnection(base, target, allBases)) return true;

    if (!connections.canAddConnection(base)) {

      return connections.replaceAIConnection(base, target, allBases);

    }

    return false;

  }

}

