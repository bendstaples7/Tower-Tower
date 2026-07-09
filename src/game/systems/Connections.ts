import type { Base } from '../entities/Base';
import { baseRadius, basesAreSameFaction, isNonSendingBase, maxArmsForUnits, capacityRoom } from '../entities/Base';
import { createConnection, type Connection } from '../entities/Connection';
import type { UnitSquad } from '../entities/UnitSquad';
import { createRelaySquad } from './Combat';
import { factionPathColor, factionPathStroke } from '../types';
import { buildPath, canLinkBases, sendUnitsAlongPath } from './Combat';
import type { Camera } from '../Camera';

const SEND_INTERVAL = 0.85;

export class ConnectionManager {
  private connections: Connection[] = [];
  private pathsDirty = true;

  getAll(): Connection[] {
    return this.connections;
  }

  outgoingCount(from: Base): number {
    return this.connections.filter((c) => {
      if (c.fromBaseId !== from.id) return false;
      if (c.owner !== from.owner) return false;
      if (from.owner === 'enemy' && c.enemyColorIndex !== from.enemyColorIndex) return false;
      return true;
    }).length;
  }

  /** Lines that consume arm slots (supply to same-faction bases). */
  outgoingFriendlyCount(from: Base, bases: Base[]): number {
    const baseMap = new Map(bases.map((b) => [b.id, b]));
    return this.connections.filter((c) => {
      if (c.fromBaseId !== from.id) return false;
      if (c.owner !== from.owner) return false;
      if (from.owner === 'enemy' && c.enemyColorIndex !== from.enemyColorIndex) return false;
      const to = baseMap.get(c.toBaseId);
      if (!to || !to.alive) return false;
      return basesAreSameFaction(from, to);
    }).length;
  }

  /** Outgoing lines that should dim arm dots (any active arm, capped at max slots). */
  usedArmDots(from: Base): number {
    return Math.min(this.outgoingCount(from), this.maxArms(from));
  }

  private isPlayerAttack(from: Base, to: Base): boolean {
    return from.owner === 'player' && !basesAreSameFaction(from, to);
  }

  /** Attacks ignore arm slots; friendly supply is capped by maxArms. */
  canAddPlayerConnection(from: Base, to: Base, bases: Base[]): boolean {
    if (this.isPlayerAttack(from, to)) return true;
    return this.outgoingFriendlyCount(from, bases) < this.maxArms(from);
  }

  /** Friendly supply uses arm slots; attacks always send. */
  private sendingConnections(from: Base, bases: Base[]): Connection[] {
    const baseMap = new Map(bases.map((b) => [b.id, b]));
    const outgoing = this.connections.filter((c) => {
      if (c.fromBaseId !== from.id) return false;
      if (c.owner !== from.owner) return false;
      if (from.owner === 'enemy' && c.enemyColorIndex !== from.enemyColorIndex) return false;
      const to = baseMap.get(c.toBaseId);
      return to?.alive;
    });

    const max = this.maxArms(from);
    if (max <= 0) return [];

    const friendly: Connection[] = [];
    const attacks: Connection[] = [];
    for (const c of outgoing) {
      const to = baseMap.get(c.toBaseId)!;
      if (basesAreSameFaction(from, to)) friendly.push(c);
      else attacks.push(c);
    }

    return [...friendly.slice(0, max), ...attacks];
  }

  maxArms(from: Base): number {
    if (isNonSendingBase(from)) return 0;
    return maxArmsForUnits(from.units);
  }

  canAddConnection(from: Base): boolean {
    return this.outgoingCount(from) < this.maxArms(from);
  }

  /** Grey swipe until finger is over a valid target. */
  swipeTargetState(from: Base, to: Base | null, bases: Base[]): 'none' | 'remove' | 'valid' | 'invalid' {
    if (!to || to.id === from.id) return 'none';
    if (this.hasConnection(from.id, to.id)) return 'remove';
    if (from.owner === 'player' && !this.canAddPlayerConnection(from, to, bases)) return 'invalid';
    if (from.owner !== 'player' && !this.canAddConnection(from)) return 'invalid';
    if (!canLinkBases(from, to, bases)) return 'invalid';
    return 'valid';
  }

  canCompletePlayerSwipe(from: Base, to: Base, bases: Base[]): boolean {
    const state = this.swipeTargetState(from, to, bases);
    return state === 'valid' || state === 'remove';
  }

  private removeReverseSameFaction(from: Base, to: Base): void {
    const reverse = this.find(to.id, from.id);
    if (!reverse) return;
    if (reverse.owner !== from.owner) return;
    if (from.owner === 'enemy' && reverse.enemyColorIndex !== from.enemyColorIndex) return;
    this.removeConnection(reverse.id);
  }

  togglePlayerConnection(from: Base, to: Base, bases: Base[]): 'added' | 'removed' | 'blocked' | null {
    if (from.owner !== 'player' || isNonSendingBase(from)) return null;

    const existing = this.find(from.id, to.id);
    if (existing) {
      if (existing.owner === 'player') {
        this.connections = this.connections.filter((c) => c.id !== existing.id);
        return 'removed';
      }
      return null;
    }

    if (!this.canAddPlayerConnection(from, to, bases)) return 'blocked';

    if (!canLinkBases(from, to, bases)) return null;

    this.removeReverseSameFaction(from, to);

    const path = buildPath(from, to, bases);

    this.connections.push(
      createConnection({
        fromBaseId: from.id,
        toBaseId: to.id,
        owner: 'player',
        enemyColorIndex: 0,
        path,
      }),
    );
    this.pathsDirty = true;
    return 'added';
  }

  addAIConnection(from: Base, to: Base, bases: Base[]): boolean {
    if (from.owner !== 'enemy' || isNonSendingBase(from)) return false;
    if (this.find(from.id, to.id)) return false;
    if (!this.canAddConnection(from)) return false;
    if (!canLinkBases(from, to, bases)) return false;

    this.removeReverseSameFaction(from, to);

    const path = buildPath(from, to, bases);
    this.connections.push(
      createConnection({
        fromBaseId: from.id,
        toBaseId: to.id,
        owner: 'enemy',
        enemyColorIndex: from.enemyColorIndex,
        path,
      }),
    );
    this.pathsDirty = true;
    return true;
  }

  /** Drop a low-value line to open a slot for a new attack route. */
  replaceAIConnection(from: Base, to: Base, bases: Base[]): boolean {
    if (from.owner !== 'enemy' || isNonSendingBase(from)) return false;
    if (this.find(from.id, to.id)) return false;
    if (!canLinkBases(from, to, bases)) return false;

    const outgoing = this.getOutgoingFrom(from);
    const candidates = outgoing
      .map((conn) => {
        const target = bases.find((b) => b.id === conn.toBaseId);
        return { conn, target };
      })
      .filter((e) => e.target?.alive);

    const dropScore = (target: Base): number => {
      if (basesAreSameFaction(from, target)) return 0;
      if (target.owner === 'neutral') return 1;
      if (target.owner === 'enemy') return 2;
      return 3;
    };

    candidates.sort((a, b) => dropScore(a.target!) - dropScore(b.target!));

    const victim = candidates.find((e) => dropScore(e.target!) < dropScore(to));
    if (!victim) return false;

    this.removeConnection(victim.conn.id);
    return this.addAIConnection(from, to, bases);
  }

  private removeConnection(connectionId: number): void {
    const before = this.connections.length;
    this.connections = this.connections.filter((c) => c.id !== connectionId);
    if (this.connections.length !== before) this.pathsDirty = true;
  }

  getOutgoingFrom(base: Base): Connection[] {
    return this.connections.filter((c) => {
      if (c.fromBaseId !== base.id) return false;
      if (c.owner !== base.owner) return false;
      if (base.owner === 'enemy' && c.enemyColorIndex !== base.enemyColorIndex) return false;
      return true;
    });
  }

  forwardFromRelay(
    relay: Base,
    count: number,
    template: UnitSquad,
    bases: Base[],
  ): UnitSquad[] {
    const outgoing = this.getOutgoingFrom(relay);
    if (outgoing.length === 0 || count <= 0) return [];

    const relayed: UnitSquad[] = [];
    const perConn = Math.floor(count / outgoing.length);
    let extra = count % outgoing.length;

    for (const conn of outgoing) {
      let share = perConn;
      if (extra > 0) {
        share += 1;
        extra -= 1;
      }
      if (share <= 0) continue;

      const to = bases.find((b) => b.id === conn.toBaseId);
      if (!to) continue;

      for (let i = 0; i < share; i++) {
        relayed.push(
          createRelaySquad({
            relay,
            target: to,
            path: conn.path,
            count: 1,
            kind: template.kind,
            power: template.power,
            speed: template.speed,
            owner: template.owner,
            enemyColorIndex: template.enemyColorIndex,
          }),
        );
      }
    }

    return relayed;
  }

  handleFriendlyArrival(squad: UnitSquad, target: Base, bases: Base[]): UnitSquad[] {
    if (squad.goldCargo > 0) {
      target.units += squad.goldCargo;
    }

    const incoming = squad.count;
    squad.goldCargo = 0;
    squad.alive = false;

    if (incoming <= 0) return [];

    if (isNonSendingBase(target)) {
      return this.forwardFromRelay(target, incoming, squad, bases);
    }

    const absorbed = Math.min(incoming, capacityRoom(target));
    target.units += absorbed;

    const overflow = incoming - absorbed;
    if (overflow <= 0) return [];

    return this.forwardFromRelay(target, overflow, squad, bases);
  }

  findOpposing(conn: Connection): Connection | undefined {
    return this.connections.find(
      (c) =>
        c.id !== conn.id &&
        c.fromBaseId === conn.toBaseId &&
        c.toBaseId === conn.fromBaseId &&
        c.owner !== conn.owner,
    );
  }

  shouldBlendAtMidpoint(conn: Connection, _from: Base, to: Base): boolean {
    if (to.owner === 'neutral' || to.type === 'gold') return false;
    // Only split colors when both sides have drawn a line to each other.
    return this.findOpposing(conn) !== undefined;
  }

  sourcePathColor(conn: Connection): string {
    return factionPathColor(conn.owner, conn.enemyColorIndex, 0.48);
  }

  targetPathColor(conn: Connection, to: Base): string {
    const opposing = this.findOpposing(conn);
    if (opposing) {
      return factionPathColor(opposing.owner, opposing.enemyColorIndex, 0.48);
    }
    return factionPathColor(to.owner, to.enemyColorIndex, 0.48);
  }

  sourcePathStroke(conn: Connection): string {
    return factionPathStroke(conn.owner, conn.enemyColorIndex, 0.58);
  }

  targetPathStroke(conn: Connection, to: Base): string {
    const opposing = this.findOpposing(conn);
    if (opposing) {
      return factionPathStroke(opposing.owner, opposing.enemyColorIndex, 0.58);
    }
    return factionPathStroke(to.owner, to.enemyColorIndex, 0.58);
  }

  find(fromId: number, toId: number): Connection | undefined {
    return this.connections.find(
      (c) => c.fromBaseId === fromId && c.toBaseId === toId,
    );
  }

  prune(bases: Base[]): void {
    const baseMap = new Map(bases.filter((b) => b.alive).map((b) => [b.id, b]));
    this.connections = this.connections.filter((c) => {
      const from = baseMap.get(c.fromBaseId);
      const to = baseMap.get(c.toBaseId);
      if (!from || !to) return false;
      if (from.owner !== c.owner) return false;
      if (c.owner === 'enemy' && from.enemyColorIndex !== c.enemyColorIndex) return false;
      if (isNonSendingBase(from)) return false;
      return true;
    });
  }

  markPathsDirty(): void {
    this.pathsDirty = true;
  }

  refreshPathsIfDirty(bases: Base[]): void {
    if (!this.pathsDirty) return;
    this.refreshPaths(bases);
    this.pathsDirty = false;
  }

  refreshPaths(bases: Base[]): void {
    const baseMap = new Map(bases.map((b) => [b.id, b]));
    for (const conn of this.connections) {
      const from = baseMap.get(conn.fromBaseId);
      const to = baseMap.get(conn.toBaseId);
      if (from && to) {
        conn.path = buildPath(from, to, bases);
      }
    }
  }

  tick(bases: Base[], dt: number): UnitSquad[] {
    const squads: UnitSquad[] = [];
    const baseMap = new Map(bases.map((b) => [b.id, b]));
    const processed = new Set<number>();

    for (const from of bases) {
      if (!from.alive || isNonSendingBase(from)) continue;

      for (const conn of this.sendingConnections(from, bases)) {
        if (processed.has(conn.id)) continue;
        processed.add(conn.id);

        const to = baseMap.get(conn.toBaseId);
        if (!to || !to.alive) continue;

        conn.sendTimer -= dt;
        if (conn.sendTimer > 0) continue;
        conn.sendTimer = SEND_INTERVAL + Math.random() * 0.3;

        if (from.units < 1) continue;

        const squad = sendUnitsAlongPath(from, to, conn.path, 1);
        if (squad) squads.push(squad);
      }
    }

    return squads;
  }

  reset(): void {
    this.connections = [];
    this.pathsDirty = true;
  }

  hasConnection(fromId: number, toId: number): boolean {
    return this.connections.some(
      (c) => c.fromBaseId === fromId && c.toBaseId === toId,
    );
  }

  connectionColor(conn: Connection): string {
    return factionPathColor(conn.owner, conn.enemyColorIndex, 0.48);
  }

  connectionStroke(conn: Connection): string {
    return factionPathStroke(conn.owner, conn.enemyColorIndex, 0.58);
  }

  removePlayerConnection(from: Base, to: Base): boolean {
    if (from.owner !== 'player') return false;
    const existing = this.find(from.id, to.id);
    if (!existing || existing.owner !== 'player') return false;
    this.removeConnection(existing.id);
    return true;
  }

  findConnectionCutBySwipe(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    bases: Base[],
    camera: Camera,
    screenW: number,
    screenH: number,
    tolerance = 16,
  ): { from: Base; to: Base } | null {
    const baseMap = new Map(bases.map((b) => [b.id, b]));
    let best: { from: Base; to: Base; dist: number } | null = null;

    for (const conn of this.connections) {
      if (conn.owner !== 'player') continue;
      const from = baseMap.get(conn.fromBaseId);
      const to = baseMap.get(conn.toBaseId);
      if (!from || !to || !from.alive || !to.alive) continue;
      if (isNonSendingBase(from)) continue;

      const worldPoints = connectionWorldPoints(from, to, conn);
      const screenPoints = worldPoints.map((p) => camera.worldToScreen(p.x, p.y, screenW, screenH));

      for (let i = 1; i < screenPoints.length; i++) {
        const a = screenPoints[i - 1];
        const b = screenPoints[i];
        const dist = segmentToSegmentDist(x1, y1, x2, y2, a.x, a.y, b.x, b.y);
        if (dist > tolerance) continue;
        if (!best || dist < best.dist) {
          best = { from, to, dist };
        }
      }
    }

    return best ? { from: best.from, to: best.to } : null;
  }
}

function connectionWorldPoints(
  from: Base,
  to: Base,
  conn: Connection,
): { x: number; y: number }[] {
  if (
    conn.path.length === 1 &&
    Math.hypot(conn.path[0].x - to.x, conn.path[0].y - to.y) < 2
  ) {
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
  return [{ x: from.x, y: from.y }, ...conn.path, { x: to.x, y: to.y }];
}

function segmentToSegmentDist(
  ax1: number,
  ay1: number,
  ax2: number,
  ay2: number,
  bx1: number,
  by1: number,
  bx2: number,
  by2: number,
): number {
  if (segmentsIntersect(ax1, ay1, ax2, ay2, bx1, by1, bx2, by2)) return 0;

  return Math.min(
    pointSegDist(ax1, ay1, bx1, by1, bx2, by2),
    pointSegDist(ax2, ay2, bx1, by1, bx2, by2),
    pointSegDist(bx1, by1, ax1, ay1, ax2, ay2),
    pointSegDist(bx2, by2, ax1, ay1, ax2, ay2),
  );
}

function segmentsIntersect(
  ax1: number,
  ay1: number,
  ax2: number,
  ay2: number,
  bx1: number,
  by1: number,
  bx2: number,
  by2: number,
): boolean {
  const d1 = cross(ax1, ay1, ax2, ay2, bx1, by1);
  const d2 = cross(ax1, ay1, ax2, ay2, bx2, by2);
  const d3 = cross(bx1, by1, bx2, by2, ax1, ay1);
  const d4 = cross(bx1, by1, bx2, by2, ax2, ay2);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

function cross(
  ox: number,
  oy: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  return (ax - ox) * (by - oy) - (ay - oy) * (bx - ox);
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
