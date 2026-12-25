import * as THREE from 'three';
import { FOUNTAIN_POS, ROAD_ZONES, SNOW_MAP_WORLD_HALF } from './townLayout';

function configureColorTexture(canvas: HTMLCanvasElement, anisotropy: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates the high-contrast village ground & road network texture beneath the snow.
 * Clearing snow off roads reveals dark wet slate asphalt, warm dashed centerlines,
 * cobblestone town square plaza, and crisp stone curbs!
 */
export function createRoadBaseTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const span = SNOW_MAP_WORLD_HALF * 2;
  const toPx = (w: number) => ((w + SNOW_MAP_WORLD_HALF) / span) * size;
  const toSz = (w: number) => (w / span) * size;

  // Off-road base: crisp shaded meadow-snow ground so curbs pop
  ctx.fillStyle = '#dfe9f3';
  ctx.fillRect(0, 0, size, size);

  // Subtle speckled snow variation off-road
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 6500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 3.5;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.45)' : 'rgba(182,202,224,0.28)';
    ctx.fillRect(x, y, r, r);
  }

  // Stone curb border around every road zone
  ctx.fillStyle = '#8b95a2';
  for (const r of ROAD_ZONES) {
    const pad = 0.65;
    ctx.fillRect(
      toPx(r.x - r.w * 0.5 - pad),
      toPx(r.z - r.d * 0.5 - pad),
      toSz(r.w + pad * 2),
      toSz(r.d + pad * 2),
    );
  }

  // Asphalt surface
  ctx.fillStyle = '#333a44';
  for (const r of ROAD_ZONES) {
    ctx.fillRect(
      toPx(r.x - r.w * 0.5),
      toPx(r.z - r.d * 0.5),
      toSz(r.w),
      toSz(r.d),
    );
  }

  // Subtle wet asphalt grit & tire sheen variation
  for (let i = 0; i < 4000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const wx = (x / size) * span - SNOW_MAP_WORLD_HALF;
    const wz = (y / size) * span - SNOW_MAP_WORLD_HALF;
    let onRoad = false;
    for (const r of ROAD_ZONES) {
      if (Math.abs(wx - r.x) < r.w * 0.5 && Math.abs(wz - r.z) < r.d * 0.5) {
        onRoad = true;
        break;
      }
    }
    if (!onRoad) continue;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(10,14,18,0.16)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Warm town square cobblestone pattern
  const sqX = toPx(-10.8);
  const sqY = toPx(-10.8);
  const sqS = toSz(21.6);
  ctx.fillStyle = '#535b66';
  ctx.fillRect(sqX, sqY, sqS, sqS);
  ctx.strokeStyle = 'rgba(30, 36, 44, 0.45)';
  ctx.lineWidth = 2;
  const tile = 14;
  for (let y = sqY; y < sqY + sqS; y += tile) {
    const offset = Math.floor((y - sqY) / tile) % 2 === 0 ? 0 : tile * 0.5;
    for (let x = sqX; x < sqX + sqS; x += tile) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(130, 140, 152, 0.25)' : 'rgba(72, 80, 90, 0.25)';
      ctx.fillRect(x + offset * 0.5, y, tile - 2, tile - 2);
    }
  }

  // Concentric decorative ring around the town fountain
  const fx = toPx(FOUNTAIN_POS.x);
  const fz = toPx(FOUNTAIN_POS.z);
  ctx.strokeStyle = '#d8b97c';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(fx, fz, toSz(5.6), 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(235, 224, 198, 0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.arc(fx, fz, toSz(8.2), 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Warm yellow dashed centerlines on major ring roads
  ctx.strokeStyle = '#e5b84b';
  ctx.lineWidth = 4;
  ctx.setLineDash([16, 14]);
  const drawDashLine = (x1: number, z1: number, x2: number, z2: number) => {
    ctx.beginPath();
    ctx.moveTo(toPx(x1), toPx(z1));
    ctx.lineTo(toPx(x2), toPx(z2));
    ctx.stroke();
  };
  drawDashLine(-21, -26, 21, -26);
  drawDashLine(-21, 26, 21, 26);
  drawDashLine(-25, -22, -25, 22);
  drawDashLine(25, -22, 25, 22);
  // Cross streets up to town square
  drawDashLine(-20, 0, -11.8, 0);
  drawDashLine(11.8, 0, 20, 0);
  drawDashLine(0, -21, 0, -11.8);
  drawDashLine(0, 11.8, 0, 21);
  ctx.setLineDash([]);

  // Crisp crosswalk stripes near Town Square
  ctx.fillStyle = 'rgba(238, 242, 246, 0.8)';
  const drawCrosswalk = (cx: number, cz: number, horizontal: boolean) => {
    for (let i = -3; i <= 3; i++) {
      if (horizontal) {
        ctx.fillRect(toPx(cx - 1.1), toPx(cz + i * 1.1 - 0.3), toSz(2.2), toSz(0.55));
      } else {
        ctx.fillRect(toPx(cx + i * 1.1 - 0.3), toPx(cz - 1.1), toSz(0.55), toSz(2.2));
      }
    }
  };
  drawCrosswalk(-12.2, 0, true);
  drawCrosswalk(12.2, 0, true);
  drawCrosswalk(0, -12.2, false);
  drawCrosswalk(0, 12.2, false);

  return configureColorTexture(canvas, anisotropy);
}

/**
 * Generates crisp yellow/charcoal hazard chevron stripes for the plow blade front edge.
 */
export function createChevronTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f2b82e';
  ctx.fillRect(0, 0, 512, 128);

  ctx.fillStyle = '#242930';
  const stripeW = 36;
  for (let x = -128; x < 640; x += stripeW * 2) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + stripeW, 0);
    ctx.lineTo(x + stripeW + 58, 128);
    ctx.lineTo(x + 58, 128);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle metallic wear scratches
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(0, 108, 512, 20);

  const tex = configureColorTexture(canvas, anisotropy);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Soft radial ground contact shadow texture for vehicles, buildings, and snowmen.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(18, 28, 42, 0.55)');
  grad.addColorStop(0.55, 'rgba(18, 28, 42, 0.25)');
  grad.addColorStop(1, 'rgba(18, 28, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural warm striped shop awning texture.
 */
export function createAwningTexture(colorHex: string, anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const stripeW = 32;
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? colorHex : '#f5efe4';
    ctx.fillRect(i * stripeW, 0, stripeW, 128);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(0, 108, 256, 20);
  return configureColorTexture(canvas, anisotropy);
}

/**
 * Cozy wooden sign plaque texture for the Pinehollow welcome arch.
 */
export function createTownSignTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#3c2920';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#d9b574';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 492, 108);

  ctx.fillStyle = '#f8eedc';
  ctx.font = 'bold 50px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PINEHOLLOW', 256, 66);

  return configureColorTexture(canvas, anisotropy);
}

/**
 * Procedural glowing snow sparkle roughness/bump texture (linear space).
 */
export function createSnowSparkleBump(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  let s = 1337;
  const r = () => {
    s = (s * 48271) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = 0; i < 4200; i++) {
    const x = r() * size;
    const y = r() * size;
    const v = Math.floor(110 + r() * 90);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft circular snowflake sprite texture for ambient snowfall and plow spray.
 */
export function createSoftParticleTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.6, 'rgba(242,248,255,0.85)');
  grad.addColorStop(1, 'rgba(242,248,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
