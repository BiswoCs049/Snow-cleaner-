import * as THREE from 'three';
import { CabinSpec, PAINT_CATALOG, PaintId, UpgradeLevels } from './types';
import { terrainHeightAt } from './townLayout';
import { createAwningTexture, createTownSignTexture } from './textures';

export interface PlowTruckRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  bladeGroup: THREE.Group;
  bladeMesh: THREE.Mesh;
  bladeSnowPile: THREE.Mesh;
  beaconGroup: THREE.Group;
  saltSpreaderGroup: THREE.Group;
  turboFlameLeft: THREE.Mesh;
  turboFlameRight: THREE.Mesh;
  wheels: Array<{ pivot: THREE.Group; spin: THREE.Mesh; isFront: boolean }>;
  paintMaterials: THREE.MeshPhysicalMaterial[];
  accentMaterials: THREE.MeshStandardMaterial[];
  contactShadow: THREE.Mesh;
}

/**
 * Composite 12+ part cozy alpine snow-plow truck with spinning amber beacon,
 * beveled curved front blade, chevron hazard strip, headlights, flatbed cargo,
 * exhaust stack, steering front knuckles, accumulated snow mound on blade,
 * and toggleable salt spreader / turbo flames.
 */
export function createPlowTruck(
  chevronTex: THREE.CanvasTexture,
  shadowTex: THREE.CanvasTexture,
): PlowTruckRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: 0xd94e28,
    roughness: 0.28,
    metalness: 0.15,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xf5b041,
    roughness: 0.4,
    metalness: 0.25,
  });
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x252b33,
    roughness: 0.72,
    metalness: 0.35,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd6dde5,
    roughness: 0.2,
    metalness: 0.9,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x7cb0d8,
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: 1.0,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x1e2228,
    roughness: 0.92,
    metalness: 0.05,
  });

  // Soft contact shadow directly beneath truck
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 5.2),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    }),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.04;
  root.add(contactShadow);

  // Chassis frame rails
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.36, 3.65), chassisMat);
  chassis.position.set(0, 0.62, 0);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  bodyGroup.add(chassis);

  // Front hood & radiator grille (faces -Z forward)
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.72, 1.25), paintMat);
  hood.position.set(0, 1.12, -1.18);
  hood.castShadow = true;
  hood.receiveShadow = true;
  bodyGroup.add(hood);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.44, 0.08), chromeMat);
  grille.position.set(0, 1.06, -1.81);
  bodyGroup.add(grille);

  // Rounded cab structure
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.78, 1.12, 1.38), paintMat);
  cab.position.set(0, 1.56, -0.02);
  cab.castShadow = true;
  cab.receiveShadow = true;
  bodyGroup.add(cab);

  // Cab roof overhang with accent trim
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 1.52), accentMat);
  roof.position.set(0, 2.15, -0.02);
  roof.castShadow = true;
  bodyGroup.add(roof);

  // Panoramic windshield + side windows
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.56, 0.09), glassMat);
  windshield.position.set(0, 1.72, -0.71);
  windshield.rotation.x = -0.14;
  bodyGroup.add(windshield);

  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.48, 0.94), glassMat);
  sideWin.position.set(0, 1.72, -0.04);
  bodyGroup.add(sideWin);

  // Rear flatbed & salt cargo bay
  const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.24, 1.62), chassisMat);
  bedFloor.position.set(0, 0.94, 1.38);
  bedFloor.castShadow = true;
  bodyGroup.add(bedFloor);

  const bedSideL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.58, 1.58), paintMat);
  bedSideL.position.set(-0.88, 1.3, 1.38);
  bedSideL.castShadow = true;
  bodyGroup.add(bedSideL);

  const bedSideR = bedSideL.clone();
  bedSideR.position.x = 0.88;
  bodyGroup.add(bedSideR);

  const bedBack = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.58, 0.14), paintMat);
  bedBack.position.set(0, 1.3, 2.12);
  bedBack.castShadow = true;
  bodyGroup.add(bedBack);

  // Mound of golden road salt / sand in cargo bay
  const cargoMound = new THREE.Mesh(
    new THREE.ConeGeometry(0.86, 0.58, 6),
    new THREE.MeshStandardMaterial({ color: 0xe6dcc6, roughness: 0.95 }),
  );
  cargoMound.position.set(0, 1.32, 1.42);
  cargoMound.scale.set(0.95, 0.85, 1.35);
  bodyGroup.add(cargoMound);

  // Chrome vertical exhaust stack
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.28, 10), chromeMat);
  exhaust.position.set(0.96, 1.78, 0.68);
  exhaust.castShadow = true;
  bodyGroup.add(exhaust);

  // Twin glowing LED headlights + warm amber tail lamps
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfff7dc,
    emissive: 0xffe4a1,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xff3b2f,
    emissive: 0xd9251d,
    emissiveIntensity: 1.5,
    roughness: 0.25,
  });
  [-0.58, 0.58].forEach((x) => {
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 12), headMat);
    hl.rotation.x = Math.PI / 2;
    hl.position.set(x, 1.12, -1.82);
    bodyGroup.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.08), tailMat);
    tl.position.set(x, 1.05, 2.2);
    bodyGroup.add(tl);
  });

  // Roof-mounted rotating amber beacon light bar
  const beaconGroup = new THREE.Group();
  beaconGroup.position.set(0, 2.32, 0.05);
  bodyGroup.add(beaconGroup);

  const beaconBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.14, 12), chassisMat);
  beaconGroup.add(beaconBase);

  const beaconBulbMat = new THREE.MeshStandardMaterial({
    color: 0xffad1a,
    emissive: 0xff8c00,
    emissiveIntensity: 2.4,
    roughness: 0.15,
  });
  const beaconDome = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 0.22, 12), beaconBulbMat);
  beaconDome.position.y = 0.16;
  beaconGroup.add(beaconDome);

  // Subtle spinning reflector fins inside beacon
  const reflector = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.07, 0.12),
    new THREE.MeshBasicMaterial({ color: 0xffe28a, transparent: true, opacity: 0.72 }),
  );
  reflector.position.y = 0.2;
  beaconGroup.add(reflector);

  // Heated salt spreader rig (shown when salt upgrade >= 1)
  const saltSpreaderGroup = new THREE.Group();
  saltSpreaderGroup.position.set(0, 0.72, 2.32);
  saltSpreaderGroup.visible = false;
  const hopper = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.36, 8), accentMat);
  hopper.rotation.x = Math.PI;
  hopper.position.y = 0.1;
  saltSpreaderGroup.add(hopper);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.06, 14), chromeMat);
  disc.position.y = -0.14;
  saltSpreaderGroup.add(disc);
  bodyGroup.add(saltSpreaderGroup);

  // Twin turbo exhaust flames (visible during Shift boost)
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xffae34,
    transparent: true,
    opacity: 0.9,
  });
  const flameGeo = new THREE.ConeGeometry(0.16, 0.75, 8);
  flameGeo.rotateX(Math.PI / 2);
  const turboFlameLeft = new THREE.Mesh(flameGeo, flameMat);
  turboFlameLeft.position.set(-0.52, 0.62, 2.46);
  turboFlameLeft.visible = false;
  bodyGroup.add(turboFlameLeft);

  const turboFlameRight = turboFlameLeft.clone();
  turboFlameRight.position.x = 0.52;
  bodyGroup.add(turboFlameRight);

  // 4 chunky treaded wheels with steering front pivots
  const wheelGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.36, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.39, 10);
  hubGeo.rotateZ(Math.PI / 2);

  const wheelPositions: Array<{ x: number; z: number; isFront: boolean }> = [
    { x: -0.96, z: -1.16, isFront: true },
    { x: 0.96, z: -1.16, isFront: true },
    { x: -0.96, z: 1.24, isFront: false },
    { x: 0.96, z: 1.24, isFront: false },
  ];

  const wheels: PlowTruckRig['wheels'] = [];
  for (const wp of wheelPositions) {
    const pivot = new THREE.Group();
    pivot.position.set(wp.x, 0.46, wp.z);
    const tire = new THREE.Mesh(wheelGeo, rubberMat);
    tire.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, chromeMat);
    tire.add(hub);
    pivot.add(tire);
    root.add(pivot);
    wheels.push({ pivot, spin: tire, isFront: wp.isFront });
  }

  // Hydraulic plow blade assembly (angled slightly for snow roll!)
  const bladeGroup = new THREE.Group();
  bladeGroup.position.set(0, 0.44, -2.26);
  root.add(bladeGroup);

  // Push arms connecting chassis to blade
  const armMat = chassisMat;
  [-0.56, 0.56].forEach((x) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.72), armMat);
    arm.position.set(x, 0.08, 0.34);
    bladeGroup.add(arm);
  });

  // Curved beveled plow blade built with ExtrudeGeometry
  const curveShape = new THREE.Shape();
  curveShape.moveTo(0, -0.36);
  curveShape.quadraticCurveTo(0.28, -0.02, 0.06, 0.46);
  curveShape.lineTo(-0.08, 0.42);
  curveShape.quadraticCurveTo(0.12, -0.02, -0.1, -0.36);
  curveShape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(curveShape, {
    depth: 3.1,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  bladeGeo.center();
  bladeGeo.rotateY(Math.PI / 2);

  const bladeMat = new THREE.MeshStandardMaterial({
    map: chevronTex,
    roughness: 0.45,
    metalness: 0.45,
  });
  const bladeMesh = new THREE.Mesh(bladeGeo, bladeMat);
  bladeMesh.position.y = 0.06;
  bladeMesh.rotation.y = 0.16; // Classic angled snow cast!
  bladeMesh.castShadow = true;
  bladeMesh.receiveShadow = true;
  bladeGroup.add(bladeMesh);

  // Dynamic snow pile pushed in front of the blade
  const bladeSnowPile = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.88, metalness: 0.02 }),
  );
  bladeSnowPile.scale.set(2.4, 0.55, 0.65);
  bladeSnowPile.position.set(0, 0.14, -0.38);
  bladeSnowPile.visible = false;
  bladeGroup.add(bladeSnowPile);

  return {
    root,
    bodyGroup,
    bladeGroup,
    bladeMesh,
    bladeSnowPile,
    beaconGroup,
    saltSpreaderGroup,
    turboFlameLeft,
    turboFlameRight,
    wheels,
    paintMaterials: [paintMat],
    accentMaterials: [accentMat],
    contactShadow,
  };
}

export function applyTruckUpgrades(
  rig: PlowTruckRig,
  upgrades: UpgradeLevels,
  paintId: PaintId,
): void {
  const paint = PAINT_CATALOG.find((p) => p.id === paintId) ?? PAINT_CATALOG[0];
  for (const m of rig.paintMaterials) m.color.set(paint.hex);
  for (const m of rig.accentMaterials) m.color.set(paint.accentHex);

  // Visually widen & beef up the plow blade per upgrade tier
  const bladeWidthScale = [1.0, 1.3, 1.62, 1.98][upgrades.blade] ?? 1.0;
  const bladeHeightScale = [1.0, 1.08, 1.18, 1.3][upgrades.blade] ?? 1.0;
  rig.bladeMesh.scale.set(bladeWidthScale, bladeHeightScale, 1 + upgrades.blade * 0.12);
  rig.bladeSnowPile.scale.x = 2.4 * bladeWidthScale;

  // Toggle heated salt spreader visibility
  rig.saltSpreaderGroup.visible = upgrades.salt > 0;
}

/**
 * Composite cozy alpine chalet/shop with stone base, timber body, glowing amber windows,
 * gabled roof with thick snow cap, porch awning (for shops), and smoking brick chimney.
 */
export function createCabin(
  spec: CabinSpec,
  anisotropy: number,
  chimneyAnchors: THREE.Vector3[],
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(spec.x, 0, spec.z);
  group.rotation.y = spec.rotY;

  const foundationMat = new THREE.MeshStandardMaterial({ color: 0x6f757e, roughness: 0.92, metalness: 0.04 });
  const wallMat = new THREE.MeshStandardMaterial({ color: spec.wallColor, roughness: 0.85, metalness: 0.02 });
  const trimMat = new THREE.MeshStandardMaterial({ color: spec.trimColor, roughness: 0.72, metalness: 0.05 });
  const roofMat = new THREE.MeshStandardMaterial({ color: spec.roofColor, roughness: 0.76, metalness: 0.08 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.88, metalness: 0.02 });
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0xffd17a,
    emissive: 0xffaa3b,
    emissiveIntensity: 1.45,
    roughness: 0.2,
  });

  // Stone foundation
  const found = new THREE.Mesh(new THREE.BoxGeometry(spec.w + 0.35, 0.55, spec.d + 0.35), foundationMat);
  found.position.y = 0.275;
  found.castShadow = true;
  found.receiveShadow = true;
  group.add(found);

  // Main timber cabin box
  const body = new THREE.Mesh(new THREE.BoxGeometry(spec.w, spec.h, spec.d), wallMat);
  body.position.y = 0.55 + spec.h * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Corner timber posts for crisp architectural silhouette
  const postGeo = new THREE.BoxGeometry(0.26, spec.h + 0.1, 0.26);
  const corners = [
    [-spec.w * 0.5, -spec.d * 0.5],
    [spec.w * 0.5, -spec.d * 0.5],
    [-spec.w * 0.5, spec.d * 0.5],
    [spec.w * 0.5, spec.d * 0.5],
  ];
  for (const [cx, cz] of corners) {
    const p = new THREE.Mesh(postGeo, trimMat);
    p.position.set(cx, 0.55 + spec.h * 0.5, cz);
    group.add(p);
  }

  // Gabled alpine roof using ExtrudeGeometry
  const roofH = spec.d * 0.42 + 0.65;
  const overhang = 0.65;
  const shape = new THREE.Shape();
  shape.moveTo(-spec.d * 0.5 - overhang, 0);
  shape.lineTo(0, roofH);
  shape.lineTo(spec.d * 0.5 + overhang, 0);
  shape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(shape, {
    depth: spec.w + overhang * 2,
    bevelEnabled: false,
  });
  roofGeo.translate(0, 0, -(spec.w + overhang * 2) * 0.5);
  roofGeo.rotateY(Math.PI / 2);

  const roofMesh = new THREE.Mesh(roofGeo, roofMat);
  roofMesh.position.y = 0.5 + spec.h;
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  group.add(roofMesh);

  // Thick cozy snow blanket resting on both pitched roof slopes
  const slopeLen = Math.hypot(spec.d * 0.5 + overhang, roofH);
  const slopeAngle = Math.atan2(roofH, spec.d * 0.5 + overhang);
  const capGeo = new THREE.BoxGeometry(spec.w + overhang * 1.95, 0.28, slopeLen + 0.12);
  [-1, 1].forEach((side) => {
    const cap = new THREE.Mesh(capGeo, snowMat);
    cap.position.set(
      0,
      0.5 + spec.h + roofH * 0.5 + 0.12,
      side * (spec.d * 0.25 + overhang * 0.5),
    );
    cap.rotation.x = side * slopeAngle;
    cap.castShadow = true;
    cap.receiveShadow = true;
    group.add(cap);
  });

  // Glowing front & back windows
  const winCount = Math.max(2, Math.floor(spec.w / 2.2));
  for (let i = 0; i < winCount; i++) {
    const wx = ((i + 0.5) / winCount - 0.5) * (spec.w - 1.2);
    [-1, 1].forEach((side) => {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.1), trimMat);
      frame.position.set(wx, 0.55 + spec.h * 0.58, side * (spec.d * 0.5 + 0.03));
      group.add(frame);

      const pane = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.76, 0.12), windowMat);
      pane.position.set(wx, 0.55 + spec.h * 0.58, side * (spec.d * 0.5 + 0.04));
      group.add(pane);
    });
  }

  // Front wooden door
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.96, 1.55, 0.14), trimMat);
  door.position.set(0, 1.32, spec.d * 0.5 + 0.03);
  group.add(door);

  // Striped shop awning
  if (spec.isShop && spec.awningColor) {
    const awningMat = new THREE.MeshStandardMaterial({
      map: createAwningTexture(spec.awningColor, anisotropy),
      roughness: 0.78,
    });
    const awning = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.76, 0.12, 1.3), awningMat);
    awning.position.set(0, 2.38, spec.d * 0.5 + 0.58);
    awning.rotation.x = 0.28;
    awning.castShadow = true;
    group.add(awning);
  }

  // Brick chimney with snow crown & smoke spawn point
  if (spec.hasChimney) {
    const chimMat = new THREE.MeshStandardMaterial({ color: 0x7c453a, roughness: 0.92 });
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.78, 1.9, 0.78), chimMat);
    chim.position.set(spec.w * 0.24, 0.55 + spec.h + roofH * 0.72, -spec.d * 0.18);
    chim.castShadow = true;
    group.add(chim);

    const chimLip = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.18, 0.96), foundationMat);
    chimLip.position.copy(chim.position);
    chimLip.position.y += 0.96;
    group.add(chimLip);

    // Record world-space anchor for gentle chimney smoke puffs
    const localTop = new THREE.Vector3(chim.position.x, chim.position.y + 1.15, chim.position.z);
    localTop.applyAxisAngle(new THREE.Vector3(0, 1, 0), spec.rotY);
    localTop.x += spec.x;
    localTop.z += spec.z;
    chimneyAnchors.push(localTop);
  }

  return group;
}

/**
 * Town square centerpiece stone fountain with frozen blue-ice basin and brass finial.
 */
export function createFountain(): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8b929a, roughness: 0.88, metalness: 0.05 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.9 });
  const iceMat = new THREE.MeshPhysicalMaterial({
    color: 0x7ebce0,
    roughness: 0.12,
    metalness: 0.1,
    clearcoat: 1.0,
  });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd0a24c, roughness: 0.28, metalness: 0.82 });

  const basinOuter = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.05, 0.85, 16), stoneMat);
  basinOuter.position.y = 0.425;
  basinOuter.castShadow = true;
  basinOuter.receiveShadow = true;
  g.add(basinOuter);

  const ice = new THREE.Mesh(new THREE.CylinderGeometry(2.38, 2.38, 0.16, 16), iceMat);
  ice.position.y = 0.82;
  g.add(ice);

  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.86, 1.9, 12), stoneMat);
  pedestal.position.y = 1.65;
  pedestal.castShadow = true;
  g.add(pedestal);

  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 0.65, 0.48, 12), stoneMat);
  bowl.position.y = 2.45;
  bowl.castShadow = true;
  g.add(bowl);

  const snowCap = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.32, 0.14, 12), snowMat);
  snowCap.position.y = 2.74;
  g.add(snowCap);

  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), brassMat);
  finial.position.y = 3.25;
  finial.castShadow = true;
  g.add(finial);

  return g;
}

/**
 * Vintage alpine iron streetlamp with warm amber lantern glow.
 */
export function createStreetLamp(): THREE.Group {
  const g = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x26313a, roughness: 0.55, metalness: 0.65 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xffdf99,
    emissive: 0xffaa33,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.55, 8), ironMat);
  base.position.y = 0.275;
  g.add(base);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 3.6, 8), ironMat);
  pole.position.y = 2.1;
  pole.castShadow = true;
  g.add(pole);

  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 0.58, 6), glowMat);
  lantern.position.y = 4.05;
  g.add(lantern);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.32, 6), ironMat);
  cap.position.y = 4.46;
  g.add(cap);

  return g;
}

/**
 * Cozy wooden Pinehollow entrance archway spanning South Lodge Entry.
 */
export function createTownArch(anisotropy: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(0, 0, 32.0);
  const logMat = new THREE.MeshStandardMaterial({ color: 0x5d3c2b, roughness: 0.88 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.9 });

  [-6.4, 6.4].forEach((x) => {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 6.4, 10), logMat);
    pillar.position.set(x, 3.2, 0);
    pillar.castShadow = true;
    g.add(pillar);
  });

  const beam = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.72, 0.72), logMat);
  beam.position.set(0, 6.2, 0);
  beam.castShadow = true;
  g.add(beam);

  const beamSnow = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.22, 0.76), snowMat);
  beamSnow.position.set(0, 6.66, 0);
  g.add(beamSnow);

  const signMat = new THREE.MeshStandardMaterial({
    map: createTownSignTexture(anisotropy),
    roughness: 0.7,
  });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.45, 0.24), signMat);
  sign.position.set(0, 5.35, 0.2);
  sign.castShadow = true;
  g.add(sign);

  return g;
}

/**
 * Playful bumpable snowman with carrot nose, scarf, coal eyes, and top hat.
 */
export function createSnowman(): THREE.Group {
  const g = new THREE.Group();
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.86 });
  const coalMat = new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.65 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0xc93b2e, roughness: 0.85 });
  const carrotMat = new THREE.MeshStandardMaterial({ color: 0xee7b22, roughness: 0.65 });

  const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), snowMat);
  b1.position.y = 0.56;
  b1.castShadow = true;
  g.add(b1);

  const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), snowMat);
  b2.position.y = 1.32;
  b2.castShadow = true;
  g.add(b2);

  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.08, 8, 14), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.68;
  g.add(scarf);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), snowMat);
  head.position.y = 1.94;
  head.castShadow = true;
  g.add(head);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.34, 8), carrotMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.93, 0.42);
  g.add(nose);

  [-0.1, 0.1].forEach((x) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), coalMat);
    eye.position.set(x, 2.02, 0.28);
    g.add(eye);
  });

  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 10), coalMat);
  brim.position.y = 2.22;
  g.add(brim);

  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.38, 10), coalMat);
  hat.position.y = 2.42;
  g.add(hat);

  return g;
}

/**
 * Glittering deep snowdrift mound (worth 3x coins when smashed through!).
 */
export function createDriftMound(): THREE.Group {
  const g = new THREE.Group();
  const moundMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffe4a1,
    emissiveIntensity: 0.24,
    roughness: 0.72,
    metalness: 0.05,
  });
  const main = new THREE.Mesh(new THREE.SphereGeometry(1.55, 12, 8), moundMat);
  main.scale.set(1.35, 0.58, 1.05);
  main.position.y = 0.22;
  main.castShadow = true;
  main.receiveShadow = true;
  g.add(main);

  const gemMat = new THREE.MeshStandardMaterial({
    color: 0xffc847,
    emissive: 0xffa81c,
    emissiveIntensity: 1.15,
    roughness: 0.18,
    metalness: 0.55,
  });
  const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), gemMat);
  marker.position.y = 1.65;
  marker.name = 'driftMarker';
  g.add(marker);

  return g;
}

/**
 * Builds instanced snow-laden pine forests surrounding the village bowl
 * plus 8 inner-corner park pines. Uses InstancedMesh for rock-solid 60fps.
 */
export function createPineForestInstanced(): THREE.Group {
  const group = new THREE.Group();

  const positions: Array<{ x: number; z: number; scale: number }> = [
    // Inner-block park pines
    { x: -19.8, z: -10.5, scale: 0.85 },
    { x: -9.8, z: -19.5, scale: 0.92 },
    { x: 19.8, z: -10.5, scale: 0.88 },
    { x: 9.8, z: -19.5, scale: 0.9 },
    { x: -19.8, z: 10.5, scale: 0.85 },
    { x: -9.8, z: 19.5, scale: 0.88 },
    { x: 19.8, z: 10.5, scale: 0.92 },
    { x: 9.8, z: 19.5, scale: 0.85 },
  ];

  // Outer dense natural alpine forest perimeter
  let seed = 8081;
  const rand = () => {
    seed = (seed * 48271) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 165; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = 48 + rand() * 38;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    // Keep southern approach slightly open for scenic entry framing
    if (Math.abs(x) < 9 && z > 32 && z < 60) continue;
    positions.push({ x, z, scale: 0.85 + rand() * 0.72 });
  }

  const count = positions.length;
  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.36, 1.8, 7);
  const cone1Geo = new THREE.ConeGeometry(2.1, 2.8, 8);
  const cone2Geo = new THREE.ConeGeometry(1.55, 2.5, 8);
  const snowCapGeo = new THREE.ConeGeometry(1.15, 1.45, 8);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3c28, roughness: 0.92 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.88 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const tier1 = new THREE.InstancedMesh(cone1Geo, leafMat, count);
  const tier2 = new THREE.InstancedMesh(cone2Geo, leafMat, count);
  const snowCap = new THREE.InstancedMesh(snowCapGeo, snowMat, count);

  trunks.castShadow = true;
  tier1.castShadow = true;
  tier2.castShadow = true;
  snowCap.castShadow = true;
  tier1.receiveShadow = true;
  tier2.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const greens = [0x2a5c47, 0x24523f, 0x336950, 0x1f4b3a];

  for (let i = 0; i < count; i++) {
    const p = positions[i];
    const y = terrainHeightAt(p.x, p.z);
    const s = p.scale;

    dummy.position.set(p.x, y + 0.9 * s, p.z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(p.x, y + 2.75 * s, p.z);
    dummy.updateMatrix();
    tier1.setMatrixAt(i, dummy.matrix);

    dummy.position.set(p.x, y + 4.35 * s, p.z);
    dummy.updateMatrix();
    tier2.setMatrixAt(i, dummy.matrix);

    dummy.position.set(p.x, y + 5.25 * s, p.z);
    dummy.updateMatrix();
    snowCap.setMatrixAt(i, dummy.matrix);

    color.setHex(greens[Math.floor(rand() * greens.length)]);
    tier1.setColorAt(i, color);
    tier2.setColorAt(i, color);
  }

  trunks.instanceMatrix.needsUpdate = true;
  tier1.instanceMatrix.needsUpdate = true;
  tier2.instanceMatrix.needsUpdate = true;
  snowCap.instanceMatrix.needsUpdate = true;
  if (tier1.instanceColor) tier1.instanceColor.needsUpdate = true;
  if (tier2.instanceColor) tier2.instanceColor.needsUpdate = true;

  trunks.computeBoundingSphere();
  tier1.computeBoundingSphere();
  tier2.computeBoundingSphere();
  snowCap.computeBoundingSphere();

  group.add(trunks, tier1, tier2, snowCap);
  return group;
}

/**
 * Rolling natural alpine terrain bowl + distant snow-capped peaks fading into horizon fog.
 */
export function createAlpineTerrain(): THREE.Group {
  const g = new THREE.Group();

  // Outer snow bowl terrain mesh extending far beyond the town
  const geo = new THREE.PlaneGeometry(240, 240, 64, 64);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = terrainHeightAt(x, z);
    // Drop slightly inside town so road base canvas sits cleanly above with no Z-fighting
    const dist = Math.max(Math.abs(x), Math.abs(z));
    pos.setY(i, dist < 46.2 ? -0.18 : h);
  }
  geo.computeVertexNormals();

  const snowGroundMat = new THREE.MeshStandardMaterial({
    color: 0xe6eff8,
    roughness: 0.9,
    metalness: 0.02,
  });
  const terrain = new THREE.Mesh(geo, snowGroundMat);
  terrain.receiveShadow = true;
  g.add(terrain);

  // Distant monumental alpine peaks framing the horizon
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6f8396, roughness: 0.9 });
  const peakSnowMat = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.85 });
  const peakCount = 16;
  for (let i = 0; i < peakCount; i++) {
    const angle = (i / peakCount) * Math.PI * 2 + 0.14;
    const dist = 108 + (i % 3) * 14;
    const h = 34 + (i % 4) * 9;
    const r = 24 + (i % 3) * 7;

    const peak = new THREE.Group();
    peak.position.set(Math.cos(angle) * dist, -2, Math.sin(angle) * dist);
    const base = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), rockMat);
    base.position.y = h * 0.5;
    peak.add(base);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.44, h * 0.44, 7), peakSnowMat);
    cap.position.y = h * 0.78;
    peak.add(cap);

    g.add(peak);
  }

  return g;
}
