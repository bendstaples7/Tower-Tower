export type Owner = 'player' | 'enemy' | 'neutral';

export type BaseType = 'barracks' | 'tank' | 'motorcycle' | 'missile' | 'archer' | 'gold';

export type UnitKind = 'soldier' | 'tank' | 'motorcycle';

export interface Vec2 {
  x: number;
  y: number;
}

export interface BaseConfig {
  type: BaseType;
  label: string;
  spawnRate: number;
  maxUnits: number;
  unitKind: UnitKind | null;
  unitPower: number;
  unitSpeed: number;
  unitsPerPulse: number;
  radius: number;
  color: string;
}

export const BASE_CONFIGS: Record<BaseType, BaseConfig> = {
  barracks: {
    type: 'barracks',
    label: 'Soldier Tower',
    spawnRate: 1.2,
    maxUnits: 50,
    unitKind: 'soldier',
    unitPower: 1,
    unitSpeed: 80,
    unitsPerPulse: 1,
    radius: 28,
    color: '#4a90d9',
  },
  tank: {
    type: 'tank',
    label: 'Tank Factory',
    spawnRate: 0.5,
    maxUnits: 30,
    unitKind: 'tank',
    unitPower: 2.5,
    unitSpeed: 45,
    unitsPerPulse: 1,
    radius: 34,
    color: '#6b5b3e',
  },
  motorcycle: {
    type: 'motorcycle',
    label: 'Motor Garage',
    spawnRate: 1.8,
    maxUnits: 40,
    unitKind: 'motorcycle',
    unitPower: 0.7,
    unitSpeed: 130,
    unitsPerPulse: 1,
    radius: 26,
    color: '#5a8f5a',
  },
  missile: {
    type: 'missile',
    label: 'Missile Silo',
    spawnRate: 0,
    maxUnits: 0,
    unitKind: null,
    unitPower: 0,
    unitSpeed: 0,
    unitsPerPulse: 0,
    radius: 40,
    color: '#8b3a3a',
  },
  archer: {
    type: 'archer',
    label: 'Archer Hut',
    spawnRate: 0,
    maxUnits: 0,
    unitKind: null,
    unitPower: 0,
    unitSpeed: 0,
    unitsPerPulse: 0,
    radius: 26,
    color: '#7a5c3a',
  },
  gold: {
    type: 'gold',
    label: 'Gold Stack',
    spawnRate: 0,
    maxUnits: 99,
    unitKind: null,
    unitPower: 0,
    unitSpeed: 0,
    unitsPerPulse: 0,
    radius: 32,
    color: '#d4a520',
  },
};

export const OWNER_COLORS: Record<Owner, { fill: string; stroke: string; unit: string }> = {
  player: { fill: '#3b8beb', stroke: '#1a5fb4', unit: '#5cb3ff' },
  enemy: { fill: '#eb4a4a', stroke: '#b41a1a', unit: '#ff6b6b' },
  neutral: { fill: '#8a8a8a', stroke: '#5a5a5a', unit: '#aaaaaa' },
};

export const ENEMY_COLORS = [
  { fill: '#eb4a4a', stroke: '#b41a1a', unit: '#ff6b6b' },
  { fill: '#4aeb6b', stroke: '#1ab44a', unit: '#6bff8b' },
  { fill: '#ebd44a', stroke: '#b4a01a', unit: '#ffe66b' },
];

export function factionPathColor(owner: Owner, enemyColorIndex = 0, alpha = 0.5): string {
  if (owner === 'player') return `rgba(59, 139, 235, ${alpha})`;
  if (owner === 'neutral') return `rgba(130, 130, 130, ${alpha})`;
  const colors = [
    `rgba(235, 74, 74, ${alpha})`,
    `rgba(74, 200, 100, ${alpha})`,
    `rgba(235, 200, 74, ${alpha})`,
  ];
  return colors[enemyColorIndex % 3];
}

export function factionPathStroke(owner: Owner, enemyColorIndex = 0, alpha = 0.6): string {
  if (owner === 'player') return `rgba(30, 90, 180, ${alpha})`;
  if (owner === 'neutral') return `rgba(80, 80, 80, ${alpha})`;
  const colors = [
    `rgba(180, 40, 40, ${alpha})`,
    `rgba(40, 150, 60, ${alpha})`,
    `rgba(180, 150, 40, ${alpha})`,
  ];
  return colors[enemyColorIndex % 3];
}

export const BASE_TYPES: BaseType[] = ['barracks', 'tank', 'motorcycle', 'missile', 'archer', 'gold'];
