import { terrainRgbAt } from './Biomes';

/** World units per baked terrain pixel — lower = sharper ground. */
const WORLD_PER_PX = 6;
const CACHE_QUALITY = 2;

export class TerrainCache {
  private canvas = document.createElement('canvas');
  private ctx = this.canvas.getContext('2d')!;
  private extent = 0;
  private quality = 0;

  rebuild(worldRadius: number): void {
    if (worldRadius <= this.extent && this.quality === CACHE_QUALITY) return;
    this.extent = worldRadius;
    this.quality = CACHE_QUALITY;

    const size = Math.ceil((worldRadius * 2) / WORLD_PER_PX);
    this.canvas.width = size;
    this.canvas.height = size;

    const image = this.ctx.createImageData(size, size);
    const data = image.data;

    for (let py = 0; py < size; py++) {
      const wy = -worldRadius + py * WORLD_PER_PX + WORLD_PER_PX * 0.5;
      for (let px = 0; px < size; px++) {
        const wx = -worldRadius + px * WORLD_PER_PX + WORLD_PER_PX * 0.5;
        const [r, g, b] = terrainRgbAt(wx, wy);
        const i = (py * size + px) * 4;
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
        data[i + 3] = 255;
      }
    }

    this.ctx.putImageData(image, 0, 0);
  }

  draw(
    ctx: CanvasRenderingContext2D,
    worldLeft: number,
    worldTop: number,
    worldRight: number,
    worldBottom: number,
    destLeft: number,
    destTop: number,
    destRight: number,
    destBottom: number,
  ): void {
    if (this.extent <= 0) return;

    const srcX = (worldLeft + this.extent) / WORLD_PER_PX;
    const srcY = (worldTop + this.extent) / WORLD_PER_PX;
    const srcW = (worldRight - worldLeft) / WORLD_PER_PX;
    const srcH = (worldBottom - worldTop) / WORLD_PER_PX;
    const destW = destRight - destLeft;
    const destH = destBottom - destTop;

    if (srcW <= 0 || srcH <= 0 || destW <= 0 || destH <= 0) return;

    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) {
      ctx.imageSmoothingQuality = 'high';
    }
    ctx.drawImage(this.canvas, srcX, srcY, srcW, srcH, destLeft, destTop, destW, destH);
  }
}
