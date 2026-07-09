export type BiomeType = 'grass' | 'snow' | 'desert' | 'savanna';

export interface BiomeStyle {
  ground: string;
  groundDark: string;
}

export const BIOME_STYLES: Record<BiomeType, BiomeStyle> = {
  grass: { ground: '#5d8a4a', groundDark: '#456838' },
  snow: { ground: '#d8e2ea', groundDark: '#b0c4d4' },
  desert: { ground: '#c4a868', groundDark: '#9a8450' },
  savanna: { ground: '#8a9650', groundDark: '#6e7840' },
};

function fract(n: number): number {
  return n - Math.floor(n);
}

function hash2(x: number, y: number): number {
  return fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);
}

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function valueNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smoothstep(x - ix);
  const fy = smoothstep(y - iy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
}

function fbm(x: number, y: number, octaves = 3): number {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 1;
  for (let i = 0; i < octaves; i++) {
    value += valueNoise(x * frequency, y * frequency) * amplitude;
    frequency *= 2;
    amplitude *= 0.5;
  }
  return value;
}

function smoothBand(value: number, center: number, width: number): number {
  const d = Math.abs(value - center) / width;
  return Math.max(0, 1 - d * d);
}

interface BiomeWeights {
  grass: number;
  snow: number;
  desert: number;
  savanna: number;
}

function biomeWeightsAt(x: number, y: number): BiomeWeights {
  const scale = 0.0016;
  const n1 = fbm(x * scale, y * scale);
  const n2 = fbm(x * scale * 1.25 + 41, y * scale * 1.25 - 17);
  const n3 = fbm(x * scale * 0.7 + 90, y * scale * 0.7 + 55);

  const dist = Math.hypot(x, y);
  const startGrass = Math.exp(-(dist * dist) / (420 * 420));

  let grass = 0.32 + startGrass * 0.45 + smoothBand(n1, 0.55, 0.35) * 0.35;
  let snow = smoothBand(n1, 0.12, 0.22) + smoothBand(n2, 0.08, 0.18) * 0.5;
  let desert = smoothBand(n1, 0.82, 0.2) + smoothBand(n3, 0.75, 0.22) * 0.45;
  let savanna = smoothBand(n2, 0.62, 0.28) + smoothBand(n3, 0.45, 0.25) * 0.4;

  grass = Math.max(0.05, grass);
  snow = Math.max(0, snow);
  desert = Math.max(0, desert);
  savanna = Math.max(0, savanna);

  const total = grass + snow + desert + savanna;
  return {
    grass: grass / total,
    snow: snow / total,
    desert: desert / total,
    savanna: savanna / total,
  };
}

function parseHex(hex: string): [number, number, number] {
  const m = hex.match(/#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i);
  if (!m) return [128, 128, 128];
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

function blendStyleRgb(
  styles: Record<BiomeType, BiomeStyle>,
  weights: BiomeWeights,
  pick: 'ground' | 'groundDark',
): [number, number, number] {
  let r = 0;
  let g = 0;
  let b = 0;
  for (const biome of ['grass', 'snow', 'desert', 'savanna'] as BiomeType[]) {
    const [cr, cg, cb] = parseHex(styles[biome][pick]);
    const w = weights[biome];
    r += cr * w;
    g += cg * w;
    b += cb * w;
  }
  return [r, g, b];
}

/** Smooth terrain tint — no circular blobs. */
export function terrainRgbAt(x: number, y: number): [number, number, number] {
  const weights = biomeWeightsAt(x, y);
  const detail = (valueNoise(x * 0.04, y * 0.04) - 0.5) * 0.08;
  const base = blendStyleRgb(BIOME_STYLES, weights, 'ground');
  const dark = blendStyleRgb(BIOME_STYLES, weights, 'groundDark');
  const t = 0.45 + detail;
  return [
    Math.round(base[0] * (1 - t) + dark[0] * t),
    Math.round(base[1] * (1 - t) + dark[1] * t),
    Math.round(base[2] * (1 - t) + dark[2] * t),
  ];
}

export function terrainColorAt(x: number, y: number): string {
  const [r, g, b] = terrainRgbAt(x, y);
  return `rgb(${r},${g},${b})`;
}

export function biomeAtWorld(x: number, y: number): BiomeType {
  const w = biomeWeightsAt(x, y);
  let best: BiomeType = 'grass';
  let bestVal = w.grass;
  for (const biome of ['snow', 'desert', 'savanna'] as BiomeType[]) {
    if (w[biome] > bestVal) {
      bestVal = w[biome];
      best = biome;
    }
  }
  return best;
}

export function worldRadiusForRing(maxRing: number): number {
  return 220 + maxRing * 320;
}
