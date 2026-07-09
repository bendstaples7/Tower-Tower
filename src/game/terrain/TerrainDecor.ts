import { biomeAtWorld, type BiomeType } from './Biomes';

export interface TerrainDecor {
  x: number;
  y: number;
  size: number;
  biome: BiomeType;
  variant: number;
}

export function generateDecorForRadius(maxWorldRadius: number): TerrainDecor[] {
  const decors: TerrainDecor[] = [];
  const step = maxWorldRadius > 1400 ? 300 : maxWorldRadius > 700 ? 240 : 180;

  for (let x = -maxWorldRadius; x <= maxWorldRadius; x += step) {
    for (let y = -maxWorldRadius; y <= maxWorldRadius; y += step) {
      if (Math.hypot(x, y) > maxWorldRadius) continue;

      const jx = ((Math.sin(x * 0.07 + y * 0.11) + 1) / 2 - 0.5) * step * 0.75;
      const jy = ((Math.cos(x * 0.13 - y * 0.09) + 1) / 2 - 0.5) * step * 0.75;
      const px = x + jx;
      const py = y + jy;

      const hash = Math.abs(Math.sin(px * 12.9898 + py * 78.233) * 43758.5453) % 1;
      if (hash < 0.48) continue;

      decors.push({
        x: px,
        y: py,
        size: 9 + hash * 14,
        biome: biomeAtWorld(px, py),
        variant: Math.floor(hash * 10),
      });
    }
  }

  return decors;
}
