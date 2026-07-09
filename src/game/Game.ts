import { Camera } from './Camera';
import { Input } from './Input';
import { Renderer } from './Renderer';
import type { Base } from './entities/Base';
import { squadMatchesBase } from './entities/Base';
import type { UnitSquad } from './entities/UnitSquad';
import { moveSquad } from './entities/UnitSquad';
import { AIController } from './systems/AI';
import { ConnectionManager } from './systems/Connections';
import {
  arriveAtBase,
  handleGoldArrival,
  resolveArcherStrike,
  resolveMissileStrike,
} from './systems/Combat';
import {
  checkLevelVictory,
  generateLevel,
  mapBounds,
} from './systems/LevelGenerator';
import { resolveSquadCollisions } from './systems/PathCombat';

export class Game {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private camera = new Camera();
  private input: Input;
  private renderer = new Renderer();
  private ai = new AIController();
  private connections = new ConnectionManager();

  private bases: Base[] = [];
  private squads: UnitSquad[] = [];
  private currentLevel = 1;
  private lastTime = 0;
  private running = false;
  private gameOver = false;
  private levelComplete = false;
  private statsEl: HTMLElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D not supported');
    this.ctx = ctx;
    this.input = new Input(canvas);
    this.statsEl = document.getElementById('stats')!;

    const resetBtn = document.getElementById('reset-btn');
    resetBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.restartLevel();
    });

    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.reset();
  }

  private logicalSize(): { w: number; h: number } {
    return { w: window.innerWidth, h: window.innerHeight };
  }

  reset(): void {
    this.loadLevel(1);
  }

  restartLevel(): void {
    this.input.clearMenuTap();
    this.loadLevel(this.currentLevel);
  }

  private loadLevel(level: number): void {
    this.currentLevel = level;
    this.bases = generateLevel(level);
    this.squads = [];
    this.gameOver = false;
    this.levelComplete = false;
    this.connections.reset();
    this.ai.reset();

    const { w, h } = this.logicalSize();
    const bounds = mapBounds(this.bases);
    this.camera.fitToBounds(bounds, w, h);
  }

  private advanceLevel(): void {
    this.loadLevel(this.currentLevel + 1);
    this.renderer.flashLevelComplete();
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  private resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const { w, h } = this.logicalSize();
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in this.ctx) {
      this.ctx.imageSmoothingQuality = 'high';
    }
  }

  private loop(now: number): void {
    if (!this.running) return;
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    if (!this.gameOver && !this.levelComplete) {
      this.update(dt);
    } else {
      this.handlePausedInput();
      this.updateStats();
    }

    this.render(dt);
    requestAnimationFrame((t) => this.loop(t));
  }

  private handlePausedInput(): void {
    if (!this.input.consumeMenuTap()) return;
    if (this.levelComplete) {
      this.advanceLevel();
    } else if (this.gameOver) {
      this.loadLevel(this.currentLevel);
    }
  }

  private update(dt: number): void {
    const { w: sw, h: sh } = this.logicalSize();

    this.input.applyCameraPan(this.camera, dt);

    const swipe = this.input.consumeSwipe(this.bases, this.camera, sw, sh, this.connections);
    if (swipe) {
      if (swipe.kind === 'cut') {
        this.connections.removePlayerConnection(swipe.from, swipe.to);
      } else {
        const result = this.connections.togglePlayerConnection(swipe.from, swipe.to, this.bases);
        if (result === 'added') {
          this.input.hideHint();
        }
      }
    }

    this.connections.prune(this.bases);
    const flowSquads = this.connections.tick(this.bases, dt);
    this.squads.push(...flowSquads);

    for (const base of this.bases) {
      if (!base.alive) continue;

      if (base.type === 'missile' && base.owner !== 'neutral') {
        base.missileCooldown -= dt;
        if (base.missileCooldown <= 0) {
          const hit = resolveMissileStrike(base, this.squads, this.bases);
          if (hit) {
            this.renderer.addMissileEffect(hit.x, hit.y);
            base.missileCooldown = 2.5;
          } else {
            base.missileCooldown = 0.5;
          }
        }
      }

      if (base.type === 'archer' && base.owner !== 'neutral') {
        base.archerCooldown -= dt;
        if (base.archerCooldown <= 0) {
          const hit = resolveArcherStrike(base, this.squads);
          if (hit) {
            this.renderer.addArrowEffect(hit.x, hit.y, hit.targetX, hit.targetY);
            base.archerCooldown = 1.2;
          } else {
            base.archerCooldown = 0.4;
          }
        }
      }
    }

    this.ai.update(this.bases, this.bases, dt, this.connections, this.currentLevel);

    let clashes = resolveSquadCollisions(this.squads);
    if (clashes.length > 0) {
      this.renderer.addClashEffects(clashes);
    }

    const arrived: UnitSquad[] = [];
    for (const squad of this.squads) {
      if (!squad.alive) continue;
      const done = moveSquad(squad, dt, this.squads);
      if (done) arrived.push(squad);
    }

    clashes = resolveSquadCollisions(this.squads);
    if (clashes.length > 0) {
      this.renderer.addClashEffects(clashes);
    }

    for (const squad of arrived) {
      if (!squad.alive) continue;
      const target = this.bases.find((b) => b.id === squad.targetBaseId);
      if (!target) continue;

      if (target.type === 'gold') {
        const { returnSquad, pickup } = handleGoldArrival(squad, target, this.bases);
        if (returnSquad) {
          this.squads.push(returnSquad);
          if (pickup > 0 && squad.owner === 'player') {
            this.renderer.addGoldBurst(target.x, target.y, pickup);
          }
        }
        continue;
      }

      if (squadMatchesBase(squad, target)) {
        const relayed = this.connections.handleFriendlyArrival(squad, target, this.bases);
        this.squads.push(...relayed);
        continue;
      }

      const { captured } = arriveAtBase(squad, target);
      if (captured) this.connections.markPathsDirty();
    }

    this.connections.refreshPathsIfDirty(this.bases);
    this.squads = this.squads.filter((s) => s.alive && s.count > 0);

    const playerBases = this.bases.filter(
      (b) => b.alive && b.owner === 'player' && b.type !== 'gold',
    );
    if (playerBases.length === 0) {
      this.gameOver = true;
      this.input.clearMenuTap();
    } else if (checkLevelVictory(this.bases)) {
      this.levelComplete = true;
      this.input.clearMenuTap();
      this.renderer.flashLevelComplete();
    }

    this.updateStats();
  }

  private updateStats(): void {
    const player = this.bases.filter(
      (b) => b.alive && b.owner === 'player' && b.type !== 'gold',
    ).length;
    const total = this.bases.filter((b) => b.alive && b.type !== 'gold').length;
    const troops = this.bases
      .filter((b) => b.alive && b.owner === 'player')
      .reduce((sum, b) => sum + b.units, 0);

    if (this.gameOver) {
      this.statsEl.textContent = `Level ${this.currentLevel}  |  Defeated — tap to retry`;
      return;
    }

    if (this.levelComplete) {
      this.statsEl.textContent = `Level ${this.currentLevel} complete — tap for Level ${this.currentLevel + 1}`;
      return;
    }

    this.statsEl.textContent = `Level ${this.currentLevel}  |  Bases: ${player}/${total}  |  Troops: ${troops}`;
  }

  private render(dt: number): void {
    const { w: sw, h: sh } = this.logicalSize();
    const overlay = this.levelComplete ? 'win' : this.gameOver ? 'lose' : 'none';

    this.renderer.render(
      this.ctx,
      this.bases,
      this.squads,
      this.connections,
      this.camera,
      this.input.swipe,
      sw,
      sh,
      this.currentLevel,
      dt,
      overlay,
    );
  }
}
