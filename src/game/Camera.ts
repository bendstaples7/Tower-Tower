export class Camera {
  x = 0;
  y = 0;
  zoom = 1;
  targetZoom = 1;

  private static readonly MIN_ZOOM = 0.35;  private static readonly MAX_ZOOM = 1.4;

  private clampZoom(z: number): number {
    return Math.max(Camera.MIN_ZOOM, Math.min(Camera.MAX_ZOOM, z));
  }

  fitToBounds(
    bounds: { minX: number; minY: number; maxX: number; maxY: number },
    screenW: number,
    screenH: number,
    padding = 80,
  ): void {
    const mapW = Math.max(bounds.maxX - bounds.minX, 200);
    const mapH = Math.max(bounds.maxY - bounds.minY, 200);
    const cx = (bounds.minX + bounds.maxX) / 2;
    const cy = (bounds.minY + bounds.maxY) / 2;

    const zoomX = (screenW - padding * 2) / mapW;
    const zoomY = (screenH - padding * 2) / mapH;
    this.targetZoom = this.clampZoom(Math.min(zoomX, zoomY));
    this.zoom = this.targetZoom;

    this.x = cx;
    this.y = cy;
  }

  pan(dx: number, dy: number): void {
    this.x += dx;
    this.y += dy;
  }

  screenToWorld(sx: number, sy: number, screenW: number, screenH: number): { x: number; y: number } {
    return {
      x: (sx - screenW / 2) / this.zoom + this.x,
      y: (sy - screenH / 2) / this.zoom + this.y,
    };
  }

  worldToScreen(wx: number, wy: number, screenW: number, screenH: number): { x: number; y: number } {
    return {
      x: (wx - this.x) * this.zoom + screenW / 2,
      y: (wy - this.y) * this.zoom + screenH / 2,
    };
  }
}
