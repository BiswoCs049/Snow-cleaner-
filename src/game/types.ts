export type GamePhase = 'title' | 'playing' | 'paused' | 'shiftComplete' | 'timeUp';

export type UpgradeKey = 'blade' | 'engine' | 'tires' | 'salt' | 'turbo';

export type PaintId = 'vermilion' | 'teal' | 'goldenrod' | 'glacier';

export interface UpgradeLevels {
  blade: number;
  engine: number;
  tires: number;
  salt: number;
  turbo: number;
}

export interface UpgradeDef {
  key: UpgradeKey;
  name: string;
  description: string;
  maxLevel: number;
  costs: number[];
  tierLabels: string[];
  effectSummary: string[];
}

export interface PaintDef {
  id: PaintId;
  name: string;
  hex: string;
  accentHex: string;
  cost: number;
}

export const UPGRADE_CATALOG: UpgradeDef[] = [
  {
    key: 'blade',
    name: 'Plow Blade',
    description: 'Wider steel blade clears more road per pass.',
    maxLevel: 3,
    costs: [120, 280, 520],
    tierLabels: ['Standard', 'Wide', 'V-Plow', 'Alpine Dozer'],
    effectSummary: ['3.2m swath', '4.2m swath', '5.3m swath', '6.6m swath'],
  },
  {
    key: 'engine',
    name: 'Engine',
    description: 'Higher speed and deeper drift pushing torque.',
    maxLevel: 3,
    costs: [100, 240, 460],
    tierLabels: ['Stock', 'Tuned', 'Twin-Cam', 'Summit V8'],
    effectSummary: ['14 m/s', '17 m/s', '20 m/s', '23.5 m/s'],
  },
  {
    key: 'tires',
    name: 'Winter Tires',
    description: 'Crisper steering and longer drift combos.',
    maxLevel: 3,
    costs: [90, 220, 420],
    tierLabels: ['All-Season', 'Studded', 'Snow Chains', 'Rally Spike'],
    effectSummary: ['Base grip', '+20% drift', '+40% drift', '+65% drift'],
  },
  {
    key: 'salt',
    name: 'Heated Salt Rig',
    description: 'Melts a warm bonus strip behind the truck.',
    maxLevel: 3,
    costs: [150, 320, 580],
    tierLabels: ['None', 'Rear Spreader', 'Twin Jets', 'Thermal Melt'],
    effectSummary: ['Off', '1.8m trail', '2.8m trail', '4.0m trail'],
  },
  {
    key: 'turbo',
    name: 'Snow Turbo',
    description: 'Hold Shift for warm exhaust boost bursts.',
    maxLevel: 3,
    costs: [140, 300, 540],
    tierLabels: ['Locked', 'Boost Mk I', 'Boost Mk II', 'Jet Plow'],
    effectSummary: ['Shift locked', '1.35x boost', '1.50x boost', '1.68x boost'],
  },
];

export const PAINT_CATALOG: PaintDef[] = [
  { id: 'vermilion', name: 'Rescue Red', hex: '#d94e28', accentHex: '#f5b041', cost: 0 },
  { id: 'teal', name: 'Pine Teal', hex: '#1e7a7a', accentHex: '#f2d06b', cost: 110 },
  { id: 'goldenrod', name: 'Sunburst', hex: '#d48d1c', accentHex: '#2f3d4c', cost: 160 },
  { id: 'glacier', name: 'Glacier Blue', hex: '#2e6fa8', accentHex: '#f7fafc', cost: 220 },
];

export interface SavedProgress {
  coins: number;
  bestScore: number;
  day: number;
  upgrades: UpgradeLevels;
  ownedPaints: PaintId[];
  activePaint: PaintId;
}

export interface FloatingCallout {
  id: number;
  text: string;
  subtext?: string;
  tone: 'coin' | 'combo' | 'drift' | 'bonk';
  x: number;
  y: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  day: number;
  coins: number;
  sessionCoins: number;
  score: number;
  bestScore: number;
  clearedPct: number;
  targetPct: number;
  timeLeft: number;
  shiftDuration: number;
  comboCount: number;
  comboMultiplier: number;
  comboTimer: number; // 0..1
  driftPointsPending: number;
  isDrifting: boolean;
  speedKmh: number;
  turboCharge: number; // 0..1
  muted: boolean;
  shopOpen: boolean;
  upgrades: UpgradeLevels;
  ownedPaints: PaintId[];
  activePaint: PaintId;
  timeBonus: number;
  snowballsBonked: number;
  driftsCleared: number;
  bestCombo: number;
  callout: FloatingCallout | null;
}

export interface ShiftConfig {
  day: number;
  targetPct: number;
  duration: number;
  snowfallRate: number;
  deepDrifts: number;
}

export function getShiftConfig(day: number): ShiftConfig {
  const clamped = Math.max(1, day);
  return {
    day: clamped,
    targetPct: Math.min(88, 70 + (clamped - 1) * 4),
    duration: Math.max(70, 96 - (clamped - 1) * 4),
    snowfallRate: 0.002 + Math.min(0.012, (clamped - 1) * 0.0024),
    deepDrifts: Math.min(12, 5 + clamped),
  };
}

export const STORAGE_KEY = 'pinehollow_plow_save_v1';

export function getDefaultProgress(): SavedProgress {
  return {
    coins: 0,
    bestScore: 0,
    day: 1,
    upgrades: { blade: 0, engine: 0, tires: 0, salt: 0, turbo: 0 },
    ownedPaints: ['vermilion'],
    activePaint: 'vermilion',
  };
}

export function loadProgress(): SavedProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultProgress();
    const parsed = JSON.parse(raw) as Partial<SavedProgress>;
    const defaults = getDefaultProgress();
    return {
      coins: typeof parsed.coins === 'number' && Number.isFinite(parsed.coins) ? Math.max(0, Math.floor(parsed.coins)) : 0,
      bestScore: typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore) ? Math.max(0, Math.floor(parsed.bestScore)) : 0,
      day: typeof parsed.day === 'number' && Number.isFinite(parsed.day) ? Math.max(1, Math.floor(parsed.day)) : 1,
      upgrades: {
        blade: Math.min(3, Math.max(0, parsed.upgrades?.blade ?? 0)),
        engine: Math.min(3, Math.max(0, parsed.upgrades?.engine ?? 0)),
        tires: Math.min(3, Math.max(0, parsed.upgrades?.tires ?? 0)),
        salt: Math.min(3, Math.max(0, parsed.upgrades?.salt ?? 0)),
        turbo: Math.min(3, Math.max(0, parsed.upgrades?.turbo ?? 0)),
      },
      ownedPaints: Array.isArray(parsed.ownedPaints) && parsed.ownedPaints.length > 0
        ? (parsed.ownedPaints.filter((p) => PAINT_CATALOG.some((c) => c.id === p)) as PaintId[])
        : ['vermilion'],
      activePaint: PAINT_CATALOG.some((c) => c.id === parsed.activePaint)
        ? (parsed.activePaint as PaintId)
        : 'vermilion',
    };
  } catch {
    return getDefaultProgress();
  }
}

export function saveProgress(progress: SavedProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors in restricted iframes.
  }
}

export interface RectZone {
  x: number;
  z: number;
  w: number;
  d: number;
  radius?: number;
}

export interface CircleCollider {
  x: number;
  z: number;
  r: number;
  kind: 'building' | 'fountain' | 'tree' | 'arch';
}

export interface BoxCollider {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
}

export interface CabinSpec {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  rotY: number;
  wallColor: string;
  roofColor: string;
  trimColor: string;
  hasChimney: boolean;
  isShop?: boolean;
  awningColor?: string;
}

export interface SnowmanSpec {
  x: number;
  z: number;
  rotY: number;
}
