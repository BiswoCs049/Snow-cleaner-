import { BoxCollider, CabinSpec, CircleCollider, RectZone, SnowmanSpec } from './types';

/**
 * Playable world bounds (square town centered at origin).
 * Terrain extends far beyond this out to alpine mountain ring.
 */
export const TOWN_HALF = 44; // -44 .. +44 playable drive zone (88m x 88m)
export const SNOW_MAP_WORLD_HALF = 46; // covers slightly wider than playable zone
export const SNOW_GRID_SIZE = 128;

/**
 * All driveable asphalt zones that accumulate plowable snow and count toward Cleared %.
 * Designed as a crisp, cozy alpine figure-eight / town-square road network with wide
 * driftable corners and side driveways leading right up to each chalet!
 */
export const ROAD_ZONES: RectZone[] = [
  // Outer ring loop
  { x: 0, z: -26, w: 60, d: 10.5 }, // North Avenue
  { x: 0, z: 26, w: 60, d: 10.5 },  // South Avenue
  { x: -25, z: 0, w: 10.5, d: 62 }, // West Pine Way
  { x: 25, z: 0, w: 10.5, d: 62 },  // East Summit Road

  // Central cross streets & Plaza Square
  { x: 0, z: 0, w: 50, d: 9.2 },    // Main Street E-W
  { x: 0, z: 0, w: 9.2, d: 52 },    // Market Street N-S
  { x: 0, z: 0, w: 22, d: 22 },     // Town Square Plaza

  // Cozy driveways & garage apron
  { x: -13, z: -34.5, w: 8.5, d: 7.5 },
  { x: 13, z: -34.5, w: 8.5, d: 7.5 },
  { x: -34.5, z: 12, w: 8.5, d: 8 },
  { x: 34.5, z: -12, w: 8.5, d: 8 },
  { x: 0, z: 34.5, w: 12, d: 7.5 }, // South Lodge Entry
];

/**
 * Rounded check for whether (x, z) lies on the driveable town road surface.
 */
export function isPointOnRoad(x: number, z: number): boolean {
  for (let i = 0; i < ROAD_ZONES.length; i++) {
    const r = ROAD_ZONES[i];
    if (
      Math.abs(x - r.x) <= r.w * 0.5 &&
      Math.abs(z - r.z) <= r.d * 0.5
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Smooth road mask factor (0..1) for crisp road rendering & anti-aliased snow edges.
 */
export function getRoadMaskFactor(x: number, z: number): number {
  let maxDist = -999;
  for (let i = 0; i < ROAD_ZONES.length; i++) {
    const r = ROAD_ZONES[i];
    const dx = Math.abs(x - r.x) - r.w * 0.5;
    const dz = Math.abs(z - r.z) - r.d * 0.5;
    const d = Math.max(dx, dz);
    if (d < 0) {
      return 1;
    }
    const neg = -d;
    if (neg > maxDist) maxDist = neg;
  }
  // Soft 0.7m feather along curb
  return Math.max(0, Math.min(1, 1 + maxDist / 0.7));
}

/**
 * Static cozy alpine village cabins & shops positioned neatly around the road blocks.
 */
export const TOWN_CABINS: CabinSpec[] = [
  // Inner quadrants (tucked cleanly so road square stays wide open for drifting)
  {
    x: -14.8, z: -14.8, w: 6.4, d: 5.4, h: 3.4, rotY: 0,
    wallColor: '#e8dcc8', roofColor: '#5b3c32', trimColor: '#5b4331',
    hasChimney: true, isShop: true, awningColor: '#b8432e',
  },
  {
    x: 14.8, z: -14.8, w: 6.2, d: 5.2, h: 3.3, rotY: 0,
    wallColor: '#c99364', roofColor: '#364d59', trimColor: '#f0e6d6',
    hasChimney: true, isShop: true, awningColor: '#2e6f63',
  },
  {
    x: -14.8, z: 14.8, w: 5.8, d: 5.0, h: 3.2, rotY: Math.PI,
    wallColor: '#d9c6ad', roofColor: '#6f3e34', trimColor: '#4c382a',
    hasChimney: true,
  },
  {
    x: 14.8, z: 14.8, w: 6.0, d: 5.2, h: 3.5, rotY: Math.PI,
    wallColor: '#b57b52', roofColor: '#3d4550', trimColor: '#ebe1cf',
    hasChimney: true, isShop: true, awningColor: '#c78c28',
  },

  // Outer perimeter chalets framing the cozy alpine streetscape
  {
    x: -24, z: -38.5, w: 7.4, d: 5.8, h: 3.8, rotY: 0,
    wallColor: '#a66d46', roofColor: '#4b3730', trimColor: '#f1e7d5',
    hasChimney: true,
  },
  {
    x: 0, z: -39.5, w: 8.6, d: 6.0, h: 4.3, rotY: 0,
    wallColor: '#e4d5be', roofColor: '#7a332a', trimColor: '#4c3a2c',
    hasChimney: true, isShop: true, awningColor: '#8d2f23',
  },
  {
    x: 24, z: -38.5, w: 7.0, d: 5.6, h: 3.6, rotY: 0,
    wallColor: '#c7a480', roofColor: '#324854', trimColor: '#efe6d8',
    hasChimney: true,
  },
  {
    x: -38.5, z: -14, w: 5.8, d: 7.4, h: 3.7, rotY: Math.PI * 0.5,
    wallColor: '#d7c5ad', roofColor: '#3f4b56', trimColor: '#5b4231',
    hasChimney: true,
  },
  {
    x: -38.5, z: 24, w: 6.2, d: 6.8, h: 3.5, rotY: Math.PI * 0.5,
    wallColor: '#b87f54', roofColor: '#693c33', trimColor: '#f0e7d8',
    hasChimney: true,
  },
  {
    x: 38.5, z: -24, w: 5.8, d: 7.2, h: 3.6, rotY: -Math.PI * 0.5,
    wallColor: '#dfd1ba', roofColor: '#42525c', trimColor: '#583f2e',
    hasChimney: true,
  },
  {
    x: 38.5, z: 14, w: 6.2, d: 7.8, h: 4.0, rotY: -Math.PI * 0.5,
    wallColor: '#a87049', roofColor: '#6c382f', trimColor: '#f2e8d7',
    hasChimney: true, isShop: true, awningColor: '#2c6b63',
  },
  {
    x: -22, z: 38.5, w: 7.2, d: 5.8, h: 3.6, rotY: Math.PI,
    wallColor: '#cdb597', roofColor: '#3a4b57', trimColor: '#563e2d',
    hasChimney: true,
  },
  {
    x: 22, z: 38.5, w: 7.6, d: 5.8, h: 3.9, rotY: Math.PI,
    wallColor: '#e0cfb7', roofColor: '#683930', trimColor: '#4e392b',
    hasChimney: true,
  },
];

/**
 * Town square fountain right at (0, 0) — makes a super fun drift donut centerpiece!
 */
export const FOUNTAIN_POS = { x: 0, z: 0, radius: 3.0 };

/**
 * Streetlamp positions lining the cozy plaza & intersections.
 */
export const STREETLAMP_POSITIONS: Array<{ x: number; z: number }> = [
  { x: -11.4, z: -11.4 },
  { x: 11.4, z: -11.4 },
  { x: -11.4, z: 11.4 },
  { x: 11.4, z: 11.4 },
  { x: -19.2, z: -20.0 },
  { x: 19.2, z: -20.0 },
  { x: -19.2, z: 20.0 },
  { x: 19.2, z: 20.0 },
  { x: -29.8, z: -31.8 },
  { x: 29.8, z: -31.8 },
  { x: -29.8, z: 31.8 },
  { x: 29.8, z: 31.8 },
  { x: -7.5, z: -31.8 },
  { x: 7.5, z: -31.8 },
  { x: -7.5, z: 31.8 },
  { x: 7.5, z: 31.8 },
];

/**
 * Festive bumpable snowmen placed playfully near sidewalks and corners.
 */
export const SNOWMAN_SPECS: SnowmanSpec[] = [
  { x: -12.6, z: -6.8, rotY: 0.4 },
  { x: 12.6, z: -6.8, rotY: -0.6 },
  { x: -12.6, z: 6.8, rotY: 2.3 },
  { x: 12.6, z: 6.8, rotY: -2.4 },
  { x: -18.5, z: -28.0, rotY: 0.1 },
  { x: 18.5, z: -28.0, rotY: -0.2 },
  { x: -28.0, z: 18.5, rotY: 1.5 },
  { x: 28.0, z: 18.5, rotY: -1.5 },
  { x: -6.8, z: 31.2, rotY: 0.2 },
  { x: 6.8, z: -31.2, rotY: 3.1 },
];

/**
 * Candidate locations for high-value Golden Deep Snowdrifts each shift.
 */
export const DRIFT_SPAWN_POINTS: Array<{ x: number; z: number }> = [
  { x: 0, z: -26 },
  { x: -15, z: -26 },
  { x: 15, z: -26 },
  { x: 0, z: 26 },
  { x: -15, z: 26 },
  { x: 15, z: 26 },
  { x: -25, z: -12 },
  { x: -25, z: 12 },
  { x: 25, z: -12 },
  { x: 25, z: 12 },
  { x: -14, z: 0 },
  { x: 14, z: 0 },
  { x: 0, z: -14 },
  { x: 0, z: 14 },
  { x: -25, z: -26 },
  { x: 25, z: -26 },
  { x: -25, z: 26 },
  { x: 25, z: 26 },
];

/**
 * Build static physics colliders so the truck slides cleanly around structures.
 */
export function buildStaticColliders(): {
  boxes: BoxCollider[];
  circles: CircleCollider[];
} {
  const boxes: BoxCollider[] = TOWN_CABINS.map((c) => {
    const rotated = Math.abs(Math.sin(c.rotY)) > 0.5;
    return {
      x: c.x,
      z: c.z,
      halfW: (rotated ? c.d : c.w) * 0.5 + 0.3,
      halfD: (rotated ? c.w : c.d) * 0.5 + 0.3,
    };
  });

  const circles: CircleCollider[] = [
    { x: FOUNTAIN_POS.x, z: FOUNTAIN_POS.z, r: FOUNTAIN_POS.radius, kind: 'fountain' },
    // Welcome arch pillars at South entry
    { x: -6.4, z: 32.0, r: 0.75, kind: 'arch' },
    { x: 6.4, z: 32.0, r: 0.75, kind: 'arch' },
  ];

  // Add inner-block pine tree colliders tucked in quiet corners
  const innerTrees = [
    { x: -19.8, z: -10.5 },
    { x: -9.8, z: -19.5 },
    { x: 19.8, z: -10.5 },
    { x: 9.8, z: -19.5 },
    { x: -19.8, z: 10.5 },
    { x: -9.8, z: 19.5 },
    { x: 19.8, z: 10.5 },
    { x: 9.8, z: 19.5 },
  ];
  for (const t of innerTrees) {
    circles.push({ x: t.x, z: t.z, r: 0.85, kind: 'tree' });
  }

  return { boxes, circles };
}

/**
 * Natural perimeter elevation outside the flat village bowl.
 */
export function terrainHeightAt(x: number, z: number): number {
  const distFromCenter = Math.max(Math.abs(x), Math.abs(z));
  if (distFromCenter <= 44.5) return 0;
  const t = Math.min(1, (distFromCenter - 44.5) / 55);
  const gentleRidge =
    Math.sin(x * 0.065) * Math.cos(z * 0.055) * 4.5 +
    Math.sin(x * 0.03 + z * 0.025) * 6.0;
  return Math.max(0, t * t * 18 + Math.max(0, gentleRidge) * t);
}

/**
 * Precompute the village road mask on the SNOW_GRID_SIZE x SNOW_GRID_SIZE grid.
 */
export function buildRoadGridMask(): Uint8Array {
  const mask = new Uint8Array(SNOW_GRID_SIZE * SNOW_GRID_SIZE);
  const span = SNOW_MAP_WORLD_HALF * 2;
  for (let gz = 0; gz < SNOW_GRID_SIZE; gz++) {
    const wz = (gz / (SNOW_GRID_SIZE - 1) - 0.5) * span;
    for (let gx = 0; gx < SNOW_GRID_SIZE; gx++) {
      const wx = (gx / (SNOW_GRID_SIZE - 1) - 0.5) * span;
      if (isPointOnRoad(wx, wz)) {
        mask[gz * SNOW_GRID_SIZE + gx] = 1;
      }
    }
  }
  return mask;
}
