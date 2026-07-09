import type { Base } from './entities/Base';
import { baseRadius, isNonSendingBase } from './entities/Base';
import type { Camera } from './Camera';
import type { ConnectionManager } from './systems/Connections';

export interface SwipeState {
  active: boolean;
  startBaseId: number | null;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  hoverBaseId: number | null;
  cutFromId: number | null;
  cutToId: number | null;
}

export class Input {
  swipe: SwipeState = {
    active: false,
    startBaseId: null,
    startX: 0,
    startY: 0,
    currentX: 0,
    currentY: 0,
    hoverBaseId: null,
    cutFromId: null,
    cutToId: null,
  };

  private canvas: HTMLCanvasElement;
  private hintHidden = false;
  private keysHeld = new Set<string>();
  private swipePending = false;
  private menuTapPending = false;

  private static readonly PAN_KEYS = new Set([
    'KeyW',
    'KeyA',
    'KeyS',
    'KeyD',
    'ArrowUp',
    'ArrowLeft',
    'ArrowDown',
    'ArrowRight',
  ]);

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onUp);

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!Input.PAN_KEYS.has(e.code)) return;
    e.preventDefault();
    this.keysHeld.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private onBlur = (): void => {
    this.keysHeld.clear();
  };

  applyCameraPan(camera: Camera, dt: number): void {
    let px = 0;
    let py = 0;
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) px -= 1;
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) px += 1;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) py -= 1;
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) py += 1;
    if (px === 0 && py === 0) return;

    const len = Math.hypot(px, py);
    const speed = 520 / camera.zoom;
    camera.pan((px / len) * speed * dt, (py / len) * speed * dt);
  }

  private getPos(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }

  private onDown = (e: PointerEvent): void => {
    e.preventDefault();
    this.canvas.setPointerCapture(e.pointerId);
    const pos = this.getPos(e);
    this.swipe.active = true;
    this.swipe.startX = pos.x;
    this.swipe.startY = pos.y;
    this.swipe.currentX = pos.x;
    this.swipe.currentY = pos.y;
    this.swipe.startBaseId = null;
    this.swipe.hoverBaseId = null;
    this.swipe.cutFromId = null;
    this.swipe.cutToId = null;
    this.swipePending = false;
    this.menuTapPending = false;
  };

  private onMove = (e: PointerEvent): void => {
    if (!this.swipe.active) return;
    const pos = this.getPos(e);
    this.swipe.currentX = pos.x;
    this.swipe.currentY = pos.y;
  };

  private onUp = (e: PointerEvent): void => {
    if (!this.swipe.active) return;
    const pos = this.getPos(e);
    this.swipe.currentX = pos.x;
    this.swipe.currentY = pos.y;
    this.swipe.active = false;
    this.swipePending = true;
    const len = Math.hypot(
      this.swipe.currentX - this.swipe.startX,
      this.swipe.currentY - this.swipe.startY,
    );
    if (len < 24) this.menuTapPending = true;
    try {
      this.canvas.releasePointerCapture(e.pointerId);
    } catch {
      /* already released */
    }
  };

  findBaseAt(
    screenX: number,
    screenY: number,
    bases: Base[],
    camera: Camera,
    screenW: number,
    screenH: number,
  ): Base | null {
    const world = camera.screenToWorld(screenX, screenY, screenW, screenH);
    let closest: Base | null = null;
    let closestDist = Infinity;

    for (const base of bases) {
      if (!base.alive) continue;
      const r = baseRadius(base) + 10;
      const dist = Math.hypot(base.x - world.x, base.y - world.y);
      if (dist < r && dist < closestDist) {
        closest = base;
        closestDist = dist;
      }
    }
    return closest;
  }

  hideHint(): void {
    if (this.hintHidden) return;
    this.hintHidden = true;
    document.getElementById('hint')?.classList.add('hidden');
  }

  /** Short tap (not a drag/swipe) — used for level complete / retry. */
  consumeMenuTap(): boolean {
    if (!this.menuTapPending) return false;
    this.menuTapPending = false;
    return true;
  }

  clearMenuTap(): void {
    this.menuTapPending = false;
  }

  private swipeLength(): number {
    return Math.hypot(
      this.swipe.currentX - this.swipe.startX,
      this.swipe.currentY - this.swipe.startY,
    );
  }

  /** Swipes from a player barracks/etc. are connect/disconnect — not line cuts. */
  private isPlayerConnectionSwipeStart(
    startBase: Base | null,
  ): startBase is Base {
    return (
      startBase !== null &&
      startBase.owner === 'player' &&
      !isNonSendingBase(startBase)
    );
  }

  consumeSwipe(
    bases: Base[],
    camera: Camera,
    screenW: number,
    screenH: number,
    connections: ConnectionManager,
  ): { kind: 'toggle' | 'cut'; from: Base; to: Base } | null {
    const minCutSwipe = 18;

    if (this.swipe.active) {
      const startBase = this.findBaseAt(
        this.swipe.startX,
        this.swipe.startY,
        bases,
        camera,
        screenW,
        screenH,
      );
      this.swipe.startBaseId = startBase?.id ?? null;

      const hover = this.findBaseAt(
        this.swipe.currentX,
        this.swipe.currentY,
        bases,
        camera,
        screenW,
        screenH,
      );
      this.swipe.hoverBaseId = hover?.id ?? null;

      const cut =
        !this.isPlayerConnectionSwipeStart(startBase) &&
        this.swipeLength() >= minCutSwipe
          ? connections.findConnectionCutBySwipe(
              this.swipe.startX,
              this.swipe.startY,
              this.swipe.currentX,
              this.swipe.currentY,
              bases,
              camera,
              screenW,
              screenH,
            )
          : null;
      this.swipe.cutFromId = cut?.from.id ?? null;
      this.swipe.cutToId = cut?.to.id ?? null;
      return null;
    }

    if (!this.swipePending) return null;
    this.swipePending = false;

    const x1 = this.swipe.startX;
    const y1 = this.swipe.startY;
    const x2 = this.swipe.currentX;
    const y2 = this.swipe.currentY;
    const len = Math.hypot(x2 - x1, y2 - y1);

    const from = this.findBaseAt(x1, y1, bases, camera, screenW, screenH);
    const to = this.findBaseAt(x2, y2, bases, camera, screenW, screenH);

    this.swipe.startBaseId = null;
    this.swipe.hoverBaseId = null;
    this.swipe.cutFromId = null;
    this.swipe.cutToId = null;

    if (
      from &&
      to &&
      from.id !== to.id &&
      from.owner === 'player' &&
      !isNonSendingBase(from) &&
      connections.canCompletePlayerSwipe(from, to, bases)
    ) {
      this.hideHint();
      return { kind: 'toggle', from, to };
    }

    if (
      len >= minCutSwipe &&
      !this.isPlayerConnectionSwipeStart(from)
    ) {
      const cut = connections.findConnectionCutBySwipe(
        x1,
        y1,
        x2,
        y2,
        bases,
        camera,
        screenW,
        screenH,
      );
      if (cut) {
        this.hideHint();
        return { kind: 'cut', from: cut.from, to: cut.to };
      }
    }

    return null;
  }
}
