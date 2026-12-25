import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  buildRoadGridMask,
  buildStaticColliders,
  DRIFT_SPAWN_POINTS,
  FOUNTAIN_POS,
  SNOW_GRID_SIZE,
  SNOW_MAP_WORLD_HALF,
  SNOWMAN_SPECS,
  STREETLAMP_POSITIONS,
  TOWN_CABINS,
  TOWN_HALF,
} from './townLayout';
import {
  createChevronTexture,
  createContactShadowTexture,
  createRoadBaseTexture,
  createSnowSparkleBump,
  createSoftParticleTexture,
} from './textures';
import {
  applyTruckUpgrades,
  createAlpineTerrain,
  createCabin,
  createDriftMound,
  createFountain,
  createPineForestInstanced,
  createPlowTruck,
  createSnowman,
  createStreetLamp,
  createTownArch,
  PlowTruckRig,
} from './models';
import { PlowAudio } from './audio';
import {
  FloatingCallout,
  GamePhase,
  getShiftConfig,
  HudSnapshot,
  loadProgress,
  PAINT_CATALOG,
  PaintId,
  saveProgress,
  SavedProgress,
  UPGRADE_CATALOG,
  UpgradeKey,
} from './types';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  kind: 'snow' | 'smoke' | 'gold' | 'salt';
}

interface DriftMoundState {
  active: boolean;
  x: number;
  z: number;
  mesh: THREE.Group;
  phase: number;
}

interface SnowmanState {
  x: number;
  z: number;
  mesh: THREE.Group;
  bonkTimer: number;
  respawnTimer: number;
  wobbleVel: number;
  wobbleAngle: number;
  dirX: number;
  dirZ: number;
}

// Pre-allocated scratch helpers (zero GC inside animation loop)
const _tmpVec = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _colorTmp = new THREE.Color();

export type TouchControlKey = 'up' | 'down' | 'left' | 'right' | 'drift' | 'turbo';

const TOUCH_TO_CODE: Record<TouchControlKey, string> = {
  up: 'KeyW',
  down: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  drift: 'Space',
  turbo: 'ShiftLeft',
};

export class PinehollowEngine {
  private container: HTMLElement;
  private onSnapshot: (snap: HudSnapshot) => void;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private audio = new PlowAudio();

  private truck: PlowTruckRig;
  private roadMask: Uint8Array;
  private snowHeight: Float32Array;
  private snowRgba: Uint8Array;
  private snowTexture: THREE.DataTexture;
  private totalRoadCells = 0;
  private clearedRoadCells = 0;

  // Skid marks on cleared asphalt
  private skidMesh: THREE.InstancedMesh;
  private skidIndex = 0;
  private readonly MAX_SKIDS = 260;

  // Pooled particle system (snow spray, chimney smoke, golden sparks, salt mist)
  private particles: Particle[] = [];
  private particleInst: THREE.InstancedMesh;
  private readonly MAX_PARTICLES = 420;
  private chimneyAnchors: THREE.Vector3[] = [];
  private chimneyTimer = 0;

  // Ambient falling snow points
  private snowfallPoints: THREE.Points;
  private snowfallPos: Float32Array;
  private readonly SNOWFLAKE_COUNT = 650;

  // Interactive world actors
  private driftMounds: DriftMoundState[] = [];
  private snowmen: SnowmanState[] = [];
  private colliders = buildStaticColliders();

  // Persistent save & live simulation state
  private progress: SavedProgress;
  private phase: GamePhase = 'title';
  private shopOpen = false;
  private day = 1;
  private score = 0;
  private sessionCoins = 0;
  private timeLeft = 90;
  private shiftDuration = 90;
  private targetPct = 70;
  private snowfallRate = 0.002;
  private timeBonus = 0;
  private snowballsBonked = 0;
  private driftsCleared = 0;
  private bestCombo = 1;

  // Truck kinematics
  private tx = 0;
  private tz = 24;
  private vx = 0;
  private vz = 0;
  private heading = 0; // 0 faces -Z
  private steerAngle = 0;
  private wheelSpin = 0;
  private bladeSnowLoad = 0;
  private turboCharge = 1;
  private hitstopTimer = 0;
  private shakeIntensity = 0;

  // Drift & combo tracking
  private isDrifting = false;
  private driftDuration = 0;
  private driftPointsPending = 0;
  private comboCount = 0;
  private comboMultiplier = 1;
  private comboTimer = 0; // 0..1
  private coinAccumulator = 0;
  private lastCallout: FloatingCallout | null = null;
  private calloutId = 1;
  private calloutClearTimer = 0;
  private bumpCooldown = 0;
  private saltAccum = 0;
  private skidAccum = 0;

  // Input state
  private held = new Set<string>();
  private titleAngle = 0.55;
  private elapsed = 0;
  private lastFrameTs = 0;
  private snapshotAccum = 0;
  private frameId = 0;
  private disposed = false;
  private currentCamLook = new THREE.Vector3(0, 0, 10);

  // Reusable textures/resources for cleanup
  private disposableTextures: THREE.Texture[] = [];
  private handleKeyDownBound: (e: KeyboardEvent) => void;
  private handleKeyUpBound: (e: KeyboardEvent) => void;
  private handleBlurBound: () => void;
  private handleResizeBound: () => void;
  private handleContextLostBound: (e: Event) => void;
  private handleContextRestoredBound: () => void;

  constructor(container: HTMLElement, onSnapshot: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.progress = loadProgress();
    this.day = this.progress.day;

    // Software WebGL guard (strictly rendering cost only; identical scene content!)
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return false;
      }
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color(0xd2e3f2);
    this.scene.background = skyColor;
    this.scene.fog = new THREE.FogExp2(0xd2e3f2, 0.0085);

    // Studio RoomEnvironment reflection map on every device
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Narrow FOV perspective gives authentic isometric depth + tactile parallax
    this.camera = new THREE.PerspectiveCamera(32, width / height, 1, 320);
    this.camera.position.set(34, 34, 46);
    this.camera.lookAt(0, 0, 8);

    // Warm golden-hour key light + cool alpine sky hemisphere fill
    const hemi = new THREE.HemisphereLight(0xaad0f5, 0x736357, 0.85);
    hemi.position.set(0, 60, 0);
    this.scene.add(hemi);

    const isCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const sun = new THREE.DirectionalLight(0xffe9c2, 2.15);
    sun.position.set(42, 54, 32);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.width = isCoarsePointer ? 1024 : 2048;
    sun.shadow.mapSize.height = isCoarsePointer ? 1024 : 2048;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 165;
    sun.shadow.camera.left = -52;
    sun.shadow.camera.right = 52;
    sun.shadow.camera.top = 52;
    sun.shadow.camera.bottom = -52;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    this.scene.add(sun);

    // Soft cool rim backlight to separate dark silhouettes & snow roofs
    const rim = new THREE.DirectionalLight(0x9bc4f0, 0.55);
    rim.position.set(-40, 22, -38);
    this.scene.add(rim);

    // Shared procedural textures
    const roadBaseTex = createRoadBaseTexture(maxAniso);
    const chevronTex = createChevronTexture(maxAniso);
    const shadowTex = createContactShadowTexture();
    const sparkleBump = createSnowSparkleBump();
    const particleTex = createSoftParticleTexture();
    this.disposableTextures.push(roadBaseTex, chevronTex, shadowTex, sparkleBump, particleTex);

    // Rolling terrain bowl & distant mountain peaks
    this.scene.add(createAlpineTerrain());

    // Flat village asphalt/cobble road plane (base)
    const span = SNOW_MAP_WORLD_HALF * 2;
    const roadPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(span, span),
      new THREE.MeshStandardMaterial({
        map: roadBaseTex,
        roughness: 0.72,
        metalness: 0.06,
      }),
    );
    roadPlane.rotation.x = -Math.PI / 2;
    roadPlane.position.y = 0;
    roadPlane.receiveShadow = true;
    this.scene.add(roadPlane);

    // Dynamic deformable snow blanket overlaid smoothly at y = 0.03
    this.roadMask = buildRoadGridMask();
    this.snowHeight = new Float32Array(SNOW_GRID_SIZE * SNOW_GRID_SIZE);
    this.snowRgba = new Uint8Array(SNOW_GRID_SIZE * SNOW_GRID_SIZE * 4);
    for (let i = 0; i < this.roadMask.length; i++) {
      if (this.roadMask[i] === 1) this.totalRoadCells++;
    }

    this.snowTexture = new THREE.DataTexture(
      this.snowRgba,
      SNOW_GRID_SIZE,
      SNOW_GRID_SIZE,
      THREE.RGBAFormat,
    );
    this.snowTexture.colorSpace = THREE.SRGBColorSpace;
    this.snowTexture.magFilter = THREE.LinearFilter;
    this.snowTexture.minFilter = THREE.LinearFilter;
    // Keep native DataTexture flipY=false and flip row index in writeSnowPixel for universal mobile/desktop GPU parity.
    this.snowTexture.flipY = false;
    this.disposableTextures.push(this.snowTexture);

    const snowOverlay = new THREE.Mesh(
      new THREE.PlaneGeometry(span, span),
      new THREE.MeshStandardMaterial({
        map: this.snowTexture,
        bumpMap: sparkleBump,
        bumpScale: 0.04,
        transparent: true,
        depthWrite: false,
        roughness: 0.86,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    snowOverlay.rotation.x = -Math.PI / 2;
    snowOverlay.position.y = 0.035;
    snowOverlay.receiveShadow = true;
    this.scene.add(snowOverlay);

    // Tire drift skid mark pool
    const skidGeo = new THREE.PlaneGeometry(0.46, 0.92);
    skidGeo.rotateX(-Math.PI / 2);
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x1e242c,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.skidMesh = new THREE.InstancedMesh(skidGeo, skidMat, this.MAX_SKIDS);
    this.skidMesh.frustumCulled = false;
    _dummy.position.set(0, -100, 0);
    _dummy.scale.set(0.001, 0.001, 0.001);
    _dummy.updateMatrix();
    for (let i = 0; i < this.MAX_SKIDS; i++) {
      this.skidMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.skidMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.skidMesh);

    // Populate cozy village cabins, fountain, lamps, welcome arch, pine forests
    for (const c of TOWN_CABINS) {
      this.scene.add(createCabin(c, maxAniso, this.chimneyAnchors));
    }

    const fountain = createFountain();
    fountain.position.set(FOUNTAIN_POS.x, 0, FOUNTAIN_POS.z);
    this.scene.add(fountain);

    this.scene.add(createTownArch(maxAniso));

    for (const lp of STREETLAMP_POSITIONS) {
      const lamp = createStreetLamp();
      lamp.position.set(lp.x, 0, lp.z);
      this.scene.add(lamp);
    }

    this.scene.add(createPineForestInstanced());

    // Festive bumpable snowmen
    for (const s of SNOWMAN_SPECS) {
      const mesh = createSnowman();
      mesh.position.set(s.x, 0, s.z);
      mesh.rotation.y = s.rotY;
      this.scene.add(mesh);
      this.snowmen.push({
        x: s.x,
        z: s.z,
        mesh,
        bonkTimer: 0,
        respawnTimer: 0,
        wobbleVel: 0,
        wobbleAngle: 0,
        dirX: 1,
        dirZ: 0,
      });
    }

    // Pool of golden deep snowdrift mounds
    for (let i = 0; i < 12; i++) {
      const mesh = createDriftMound();
      mesh.visible = false;
      this.scene.add(mesh);
      this.driftMounds.push({
        active: false,
        x: 0,
        z: 0,
        mesh,
        phase: Math.random() * Math.PI * 2,
      });
    }

    // Hero snow-plow truck
    this.truck = createPlowTruck(chevronTex, shadowTex);
    applyTruckUpgrades(this.truck, this.progress.upgrades, this.progress.activePaint);
    this.scene.add(this.truck.root);

    // Pooled instanced 3D particles (snow puffs, smoke rings, golden sparkles, salt mist)
    const pGeo = new THREE.SphereGeometry(0.24, 6, 5);
    const pMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.75,
      metalness: 0.05,
    });
    this.particleInst = new THREE.InstancedMesh(pGeo, pMat, this.MAX_PARTICLES);
    this.particleInst.frustumCulled = false;
    for (let i = 0; i < this.MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -20,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 0.2,
        kind: 'snow',
      });
      _dummy.position.set(0, -100, 0);
      _dummy.scale.set(0.001, 0.001, 0.001);
      _dummy.updateMatrix();
      this.particleInst.setMatrixAt(i, _dummy.matrix);
      _colorTmp.setHex(0xffffff);
      this.particleInst.setColorAt(i, _colorTmp);
    }
    this.particleInst.instanceMatrix.needsUpdate = true;
    if (this.particleInst.instanceColor) this.particleInst.instanceColor.needsUpdate = true;
    this.scene.add(this.particleInst);

    // Ambient falling alpine snowfall
    this.snowfallPos = new Float32Array(this.SNOWFLAKE_COUNT * 3);
    for (let i = 0; i < this.SNOWFLAKE_COUNT; i++) {
      this.snowfallPos[i * 3] = (Math.random() - 0.5) * 96;
      this.snowfallPos[i * 3 + 1] = Math.random() * 28;
      this.snowfallPos[i * 3 + 2] = (Math.random() - 0.5) * 96;
    }
    const sfGeo = new THREE.BufferGeometry();
    sfGeo.setAttribute('position', new THREE.BufferAttribute(this.snowfallPos, 3));
    const sfMat = new THREE.PointsMaterial({
      map: particleTex,
      color: 0xffffff,
      size: 0.58,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.snowfallPoints = new THREE.Points(sfGeo, sfMat);
    this.scene.add(this.snowfallPoints);

    // Prepare initial sunlit snow blanket so the title screen looks inviting & lush
    this.setupShift(this.day, true);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    this.handleKeyDownBound = this.onKeyDown.bind(this);
    this.handleKeyUpBound = this.onKeyUp.bind(this);
    this.handleBlurBound = () => this.held.clear();
    this.handleResizeBound = this.onResize.bind(this);
    this.handleContextLostBound = (e: Event) => {
      e.preventDefault();
    };
    this.handleContextRestoredBound = () => {
      this.snowTexture.needsUpdate = true;
    };

    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    window.addEventListener('blur', this.handleBlurBound);
    window.addEventListener('resize', this.handleResizeBound);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestoredBound);

    this.emitSnapshot();
    this.lastFrameTs = performance.now();
    this.scheduleNext();
  }

  private scheduleNext(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(() => this.tick(performance.now()), 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame((ts) => this.tick(ts));
    }
  }

  private onResize(): void {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  }

  private onKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space' ||
      code === 'Tab'
    ) {
      e.preventDefault();
    }

    this.audio.unlock();

    if (this.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        this.startShift(this.progress.day);
      }
      return;
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (code === 'KeyH' && this.phase === 'playing' && !this.shopOpen) {
      this.audio.playHorn();
      this.spawnBurst(this.tx, 2.2, this.tz, 6, 'gold');
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.12);
      return;
    }

    if (code === 'KeyB' || code === 'Tab') {
      if (this.phase === 'playing' || this.phase === 'shiftComplete' || this.phase === 'timeUp') {
        this.setShopOpen(!this.shopOpen);
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.shopOpen) {
        this.setShopOpen(false);
        return;
      }
      if (this.phase === 'playing') {
        this.setPhase('paused');
      } else if (this.phase === 'paused') {
        this.setPhase('playing');
      }
      return;
    }

    if (code === 'Enter' && this.phase === 'shiftComplete' && !this.shopOpen) {
      this.startShift(this.day + 1);
      return;
    }

    if (code === 'Enter' && this.phase === 'timeUp' && !this.shopOpen) {
      this.startShift(this.day);
      return;
    }

    this.held.add(code);
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.held.delete(e.code);
  }

  public setTouchControl(control: TouchControlKey, active: boolean): void {
    this.audio.unlock();
    const code = TOUCH_TO_CODE[control];
    if (active) {
      this.held.add(code);
    } else {
      this.held.delete(code);
    }
  }

  public honkHorn(): void {
    this.audio.unlock();
    if (this.phase === 'playing' && !this.shopOpen) {
      this.audio.playHorn();
      this.spawnBurst(this.tx, 2.2, this.tz, 6, 'gold');
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.12);
    }
  }

  // Public UI actions
  public startShift(dayNumber?: number): void {
    this.audio.unlock();
    const nextDay = dayNumber ?? this.day;
    this.day = nextDay;
    this.progress.day = Math.max(1, nextDay);
    saveProgress(this.progress);
    this.shopOpen = false;
    this.setupShift(nextDay, false);
    this.setPhase('playing');
  }

  public resume(): void {
    this.audio.unlock();
    this.shopOpen = false;
    if (this.phase === 'paused') {
      this.setPhase('playing');
    }
  }

  public restartShift(): void {
    this.audio.unlock();
    this.shopOpen = false;
    this.setupShift(this.day, false);
    this.setPhase('playing');
  }

  public returnToTitle(): void {
    this.shopOpen = false;
    this.held.clear();
    this.audio.updateLoops(false, 0, 0, 0, false);
    this.setPhase('title');
  }

  public setPhase(phase: GamePhase): void {
    this.phase = phase;
    if (phase !== 'playing') {
      this.held.clear();
      this.audio.updateLoops(false, 0, 0, 0, false);
    }
    this.emitSnapshot();
  }

  public setShopOpen(open: boolean): void {
    this.shopOpen = open;
    if (open) {
      this.held.clear();
      this.audio.updateLoops(false, 0, 0, 0, false);
    }
    this.emitSnapshot();
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.toggleMute();
    this.emitSnapshot();
  }

  public buyUpgrade(key: UpgradeKey): boolean {
    const def = UPGRADE_CATALOG.find((u) => u.key === key);
    if (!def) return false;
    const current = this.progress.upgrades[key];
    if (current >= def.maxLevel) return false;
    const cost = def.costs[current];
    if (this.progress.coins < cost) return false;

    this.progress.coins -= cost;
    this.progress.upgrades[key] = current + 1;
    saveProgress(this.progress);
    applyTruckUpgrades(this.truck, this.progress.upgrades, this.progress.activePaint);
    this.audio.unlock();
    this.audio.playUpgradeBuy();
    this.spawnBurst(this.tx, 1.4, this.tz, 18, 'gold');
    this.emitSnapshot();
    return true;
  }

  public selectOrBuyPaint(paintId: PaintId): boolean {
    const paint = PAINT_CATALOG.find((p) => p.id === paintId);
    if (!paint) return false;

    if (this.progress.ownedPaints.includes(paintId)) {
      this.progress.activePaint = paintId;
      saveProgress(this.progress);
      applyTruckUpgrades(this.truck, this.progress.upgrades, paintId);
      this.audio.unlock();
      this.audio.playCoinPlink(4);
      this.emitSnapshot();
      return true;
    }

    if (this.progress.coins < paint.cost) return false;
    this.progress.coins -= paint.cost;
    this.progress.ownedPaints.push(paintId);
    this.progress.activePaint = paintId;
    saveProgress(this.progress);
    applyTruckUpgrades(this.truck, this.progress.upgrades, paintId);
    this.audio.unlock();
    this.audio.playUpgradeBuy();
    this.spawnBurst(this.tx, 1.5, this.tz, 16, 'gold');
    this.emitSnapshot();
    return true;
  }

  private setupShift(dayNumber: number, previewMode: boolean): void {
    const cfg = getShiftConfig(dayNumber);
    this.shiftDuration = cfg.duration;
    this.timeLeft = cfg.duration;
    this.targetPct = cfg.targetPct;
    this.snowfallRate = cfg.snowfallRate;

    this.score = 0;
    this.sessionCoins = 0;
    this.timeBonus = 0;
    this.snowballsBonked = 0;
    this.driftsCleared = 0;
    this.bestCombo = 1;
    this.comboCount = 0;
    this.comboMultiplier = 1;
    this.comboTimer = 0;
    this.driftPointsPending = 0;
    this.driftDuration = 0;
    this.isDrifting = false;
    this.bladeSnowLoad = 0;
    this.turboCharge = 1;
    this.lastCallout = null;
    this.calloutClearTimer = 0;

    // Position truck proudly on South Lodge Entry facing town square
    this.tx = 0;
    this.tz = 26;
    this.vx = 0;
    this.vz = 0;
    this.heading = 0;
    this.steerAngle = 0;
    this.truck.root.position.set(this.tx, 0, this.tz);
    this.truck.root.rotation.y = this.heading;
    this.truck.bodyGroup.rotation.set(0, 0, 0);

    // Fill all driveable roads with fluffy fresh snow
    this.clearedRoadCells = 0;
    for (let i = 0; i < this.snowHeight.length; i++) {
      if (this.roadMask[i] === 1) {
        // Gentle natural snowdrift thickness variation
        const gx = i % SNOW_GRID_SIZE;
        const gz = Math.floor(i / SNOW_GRID_SIZE);
        const ripple = Math.sin(gx * 0.25) * Math.cos(gz * 0.23) * 0.14;
        const h = Math.min(1, 0.86 + ripple);
        this.snowHeight[i] = h;
      } else {
        this.snowHeight[i] = 0;
      }
      this.writeSnowPixel(i);
    }

    // Carve a tiny welcoming starter path right behind the truck so player sees instant contrast!
    this.carveCircle(0, 29.5, 2.5, false);
    this.snowTexture.needsUpdate = true;

    // Clear skid marks with tiny non-zero scale to avoid degenerate normal matrices
    _dummy.position.set(0, -100, 0);
    _dummy.scale.set(0.001, 0.001, 0.001);
    _dummy.updateMatrix();
    for (let i = 0; i < this.MAX_SKIDS; i++) {
      this.skidMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.skidMesh.instanceMatrix.needsUpdate = true;

    // Reset snowmen upright
    for (let i = 0; i < this.snowmen.length; i++) {
      const s = this.snowmen[i];
      s.bonkTimer = 0;
      s.respawnTimer = 0;
      s.wobbleAngle = 0;
      s.wobbleVel = 0;
      s.mesh.visible = true;
      s.mesh.rotation.set(0, SNOWMAN_SPECS[i].rotY, 0);
      s.mesh.position.set(s.x, 0, s.z);
    }

    // Spawn glittering golden deep drifts randomly along roads
    const shuffled = [...DRIFT_SPAWN_POINTS].sort(() => Math.random() - 0.5);
    for (let i = 0; i < this.driftMounds.length; i++) {
      const d = this.driftMounds[i];
      if (i < cfg.deepDrifts && i < shuffled.length) {
        d.active = true;
        d.x = shuffled[i].x;
        d.z = shuffled[i].z;
        d.mesh.position.set(d.x, 0, d.z);
        d.mesh.visible = true;
      } else {
        d.active = false;
        d.mesh.visible = false;
      }
    }

    if (!previewMode) {
      this.emitSnapshot();
    }
  }

  private writeSnowPixel(idx: number): void {
    const gx = idx % SNOW_GRID_SIZE;
    const gz = Math.floor(idx / SNOW_GRID_SIZE);
    // Invert row index for native DataTexture (flipY=false) so gz=0 (-Z North) maps to v=1 (North).
    const texRow = SNOW_GRID_SIZE - 1 - gz;
    const p = (texRow * SNOW_GRID_SIZE + gx) * 4;
    if (this.roadMask[idx] === 0) {
      this.snowRgba[p] = 240;
      this.snowRgba[p + 1] = 246;
      this.snowRgba[p + 2] = 252;
      this.snowRgba[p + 3] = 0;
      return;
    }
    const h = this.snowHeight[idx];
    if (h <= 0.04) {
      this.snowRgba[p] = 225;
      this.snowRgba[p + 1] = 236;
      this.snowRgba[p + 2] = 248;
      this.snowRgba[p + 3] = 0;
      return;
    }
    // Slightly translucent luminous snow so dashed road lines subtly peek through for clear navigation
    const brightness = 0.9 + h * 0.1;
    this.snowRgba[p] = Math.min(255, Math.floor(236 * brightness + 16));
    this.snowRgba[p + 1] = Math.min(255, Math.floor(243 * brightness + 12));
    this.snowRgba[p + 2] = Math.min(255, Math.floor(252 * brightness + 3));
    this.snowRgba[p + 3] = Math.min(218, Math.floor(Math.pow(h, 0.65) * 218));
  }

  private carveCircle(wx: number, wz: number, radius: number, awardScore: boolean): number {
    const span = SNOW_MAP_WORLD_HALF * 2;
    const minGx = Math.max(0, Math.floor(((wx - radius + SNOW_MAP_WORLD_HALF) / span) * (SNOW_GRID_SIZE - 1)));
    const maxGx = Math.min(SNOW_GRID_SIZE - 1, Math.ceil(((wx + radius + SNOW_MAP_WORLD_HALF) / span) * (SNOW_GRID_SIZE - 1)));
    const minGz = Math.max(0, Math.floor(((wz - radius + SNOW_MAP_WORLD_HALF) / span) * (SNOW_GRID_SIZE - 1)));
    const maxGz = Math.min(SNOW_GRID_SIZE - 1, Math.ceil(((wz + radius + SNOW_MAP_WORLD_HALF) / span) * (SNOW_GRID_SIZE - 1)));

    const rSq = radius * radius;
    let clearedVol = 0;
    let dirty = false;

    for (let gz = minGz; gz <= maxGz; gz++) {
      const cz = (gz / (SNOW_GRID_SIZE - 1) - 0.5) * span;
      const dz = cz - wz;
      for (let gx = minGx; gx <= maxGx; gx++) {
        const cx = (gx / (SNOW_GRID_SIZE - 1) - 0.5) * span;
        const dx = cx - wx;
        if (dx * dx + dz * dz > rSq) continue;

        const idx = gz * SNOW_GRID_SIZE + gx;
        if (this.roadMask[idx] === 0) continue;

        const prev = this.snowHeight[idx];
        if (prev > 0.04) {
          this.snowHeight[idx] = 0;
          this.clearedRoadCells++;
          clearedVol += prev;
          this.writeSnowPixel(idx);
          dirty = true;
        }
      }
    }

    if (dirty) {
      this.snowTexture.needsUpdate = true;
    }

    if (awardScore && clearedVol > 0) {
      this.processSnowPayout(clearedVol);
    }
    return clearedVol;
  }

  private processSnowPayout(volume: number): void {
    const mult = this.comboMultiplier;
    const rawPts = volume * 14;
    this.score += Math.floor(rawPts * mult);

    if (this.isDrifting) {
      this.driftPointsPending += rawPts * 1.4;
    }

    this.coinAccumulator += volume * (0.48 + this.progress.upgrades.blade * 0.08) * mult;
    if (this.coinAccumulator >= 1) {
      const gained = Math.floor(this.coinAccumulator);
      this.coinAccumulator -= gained;
      this.progress.coins += gained;
      this.sessionCoins += gained;
      this.audio.playCoinPlink(this.comboCount);
    }
  }

  private setCallout(text: string, tone: FloatingCallout['tone'], subtext?: string): void {
    this.lastCallout = {
      id: this.calloutId++,
      text,
      subtext,
      tone,
      x: 50 + (Math.random() - 0.5) * 8,
      y: 32,
    };
    this.calloutClearTimer = 0.9;
  }

  private spawnParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    maxLife: number,
    kind: Particle['kind'],
  ): void {
    for (let i = 0; i < this.MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.x = x;
        p.y = y;
        p.z = z;
        p.vx = vx;
        p.vy = vy;
        p.vz = vz;
        p.size = size;
        p.life = maxLife;
        p.maxLife = maxLife;
        p.kind = kind;
        return;
      }
    }
  }

  private spawnBurst(x: number, y: number, z: number, count: number, kind: Particle['kind']): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 5.5;
      this.spawnParticle(
        x + (Math.random() - 0.5) * 0.8,
        y + Math.random() * 0.5,
        z + (Math.random() - 0.5) * 0.8,
        Math.cos(a) * spd,
        2.5 + Math.random() * 4.5,
        Math.sin(a) * spd,
        kind === 'gold' ? 0.34 : 0.45,
        0.45 + Math.random() * 0.4,
        kind,
      );
    }
  }

  private addSkidMark(x: number, z: number, heading: number): void {
    _dummy.position.set(x, 0.048, z);
    _dummy.rotation.set(0, heading, 0);
    _dummy.scale.set(1, 1, 1);
    _dummy.updateMatrix();
    this.skidMesh.setMatrixAt(this.skidIndex, _dummy.matrix);
    this.skidIndex = (this.skidIndex + 1) % this.MAX_SKIDS;
    this.skidMesh.instanceMatrix.needsUpdate = true;
  }

  private tick(now: number): void {
    if (this.disposed) return;

    const rawDt = Math.max(0, (now - this.lastFrameTs) * 0.001);
    this.lastFrameTs = now;
    const dt = Math.min(rawDt, 0.05);
    this.elapsed += dt;

    // Hitstop micro-freeze on juicy deep drift smashes
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateCamera(dt);
      this.renderer.render(this.scene, this.camera);
      this.scheduleNext();
      return;
    }

    // Update ambient world polish always (snowfall, chimney smoke, spinning beacon, drift markers)
    this.updateAmbientWorld(dt);
    this.updateParticles(dt);

    if (this.phase === 'playing' && !this.shopOpen) {
      this.updateGameplay(dt);
    }

    if (this.calloutClearTimer > 0) {
      this.calloutClearTimer -= dt;
      if (this.calloutClearTimer <= 0) {
        this.lastCallout = null;
      }
    }

    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);

    this.snapshotAccum += dt;
    if (this.snapshotAccum >= 0.075) {
      this.snapshotAccum = 0;
      this.emitSnapshot();
    }

    this.scheduleNext();
  }

  private updateAmbientWorld(dt: number): void {
    // Rotating amber roof beacon
    this.truck.beaconGroup.rotation.y += dt * 7.5;

    // Bobbing golden drift crystals
    for (const d of this.driftMounds) {
      if (!d.active) continue;
      const marker = d.mesh.getObjectByName('driftMarker');
      if (marker) {
        marker.rotation.y += dt * 1.9;
        marker.position.y = 1.62 + Math.sin(this.elapsed * 3.0 + d.phase) * 0.22;
      }
    }

    // Cozy chimney smoke puffs drifting gently upward
    this.chimneyTimer += dt;
    if (this.chimneyTimer >= 0.28 && this.chimneyAnchors.length > 0) {
      this.chimneyTimer = 0;
      const idx = Math.floor(Math.random() * this.chimneyAnchors.length);
      const a = this.chimneyAnchors[idx];
      this.spawnParticle(
        a.x,
        a.y,
        a.z,
        0.45 + Math.random() * 0.25,
        1.55 + Math.random() * 0.4,
        -0.25 + (Math.random() - 0.5) * 0.2,
        0.45,
        2.3,
        'smoke',
      );
    }

    // Falling alpine snowflakes
    const pos = this.snowfallPos;
    const fallSpeed = 3.2 + (this.day - 1) * 0.45;
    for (let i = 0; i < this.SNOWFLAKE_COUNT; i++) {
      const i3 = i * 3;
      pos[i3] += Math.sin(this.elapsed * 0.8 + i) * 0.8 * dt;
      pos[i3 + 1] -= fallSpeed * dt;
      pos[i3 + 2] += 0.9 * dt;
      if (pos[i3 + 1] < 0) {
        pos[i3] = (Math.random() - 0.5) * 96;
        pos[i3 + 1] = 24 + Math.random() * 6;
        pos[i3 + 2] = (Math.random() - 0.5) * 96;
      }
    }
    this.snowfallPoints.geometry.attributes.position.needsUpdate = true;

    // Gentle snowmen wobble/respawn animation
    for (const s of this.snowmen) {
      if (s.bonkTimer > 0) {
        s.bonkTimer -= dt;
        s.mesh.position.x += s.dirX * dt * 2.2 * Math.max(0, s.bonkTimer);
        s.mesh.position.z += s.dirZ * dt * 2.2 * Math.max(0, s.bonkTimer);
        s.mesh.rotation.x += s.wobbleVel * dt;
        if (s.bonkTimer <= 0) {
          s.mesh.visible = false;
          s.respawnTimer = 4.0;
        }
      } else if (s.respawnTimer > 0) {
        s.respawnTimer -= dt;
        if (s.respawnTimer <= 0) {
          const idx = this.snowmen.indexOf(s);
          s.mesh.visible = true;
          s.mesh.position.set(s.x, 0, s.z);
          s.mesh.rotation.set(0, idx >= 0 ? SNOWMAN_SPECS[idx].rotY : 0, 0);
        }
      }
    }
  }

  private updateParticles(dt: number): void {
    let anyChange = false;
    for (let i = 0; i < this.MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyChange = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _dummy.position.set(0, -100, 0);
        _dummy.scale.set(0.001, 0.001, 0.001);
        _dummy.updateMatrix();
        this.particleInst.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.kind === 'smoke') {
        p.vx += 0.25 * dt;
      } else {
        p.vy -= 11.5 * dt;
        if (p.y < 0.08) {
          p.y = 0.08;
          p.vy = Math.abs(p.vy) * 0.25;
          p.vx *= 0.72;
          p.vz *= 0.72;
        }
      }
      const lifeRatio = Math.max(0, p.life / p.maxLife);
      const scale = p.kind === 'smoke' ? p.size * (1.2 + (1 - lifeRatio) * 1.9) : p.size * lifeRatio;
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(scale * 3.1);
      _dummy.updateMatrix();
      this.particleInst.setMatrixAt(i, _dummy.matrix);

      if (p.kind === 'gold') _colorTmp.setHex(0xffcb47);
      else if (p.kind === 'smoke') _colorTmp.setHex(0xe2e8ee);
      else if (p.kind === 'salt') _colorTmp.setHex(0xf2d99b);
      else _colorTmp.setHex(0xf7fbff);
      this.particleInst.setColorAt(i, _colorTmp);
    }
    if (anyChange) {
      this.particleInst.instanceMatrix.needsUpdate = true;
      if (this.particleInst.instanceColor) this.particleInst.instanceColor.needsUpdate = true;
    }
  }

  private updateGameplay(dt: number): void {
    // Shift countdown timer
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.bumpCooldown > 0) this.bumpCooldown -= dt;

    // Gentle snow dusting over time during heavier storm shifts
    if (this.snowfallRate > 0 && Math.random() < this.snowfallRate * 60 * dt) {
      const idx = Math.floor(Math.random() * this.snowHeight.length);
      if (this.roadMask[idx] === 1 && this.snowHeight[idx] === 0 && this.clearedRoadCells > 120) {
        this.snowHeight[idx] = 0.55;
        this.clearedRoadCells = Math.max(0, this.clearedRoadCells - 1);
        this.writeSnowPixel(idx);
        this.snowTexture.needsUpdate = true;
      }
    }

    // Driving inputs
    const throttle =
      (this.held.has('KeyW') || this.held.has('ArrowUp') ? 1 : 0) -
      (this.held.has('KeyS') || this.held.has('ArrowDown') ? 1 : 0);
    const steerInput =
      (this.held.has('KeyA') || this.held.has('ArrowLeft') ? 1 : 0) -
      (this.held.has('KeyD') || this.held.has('ArrowRight') ? 1 : 0);
    const handbrake = this.held.has('Space');
    const wantsBoost = (this.held.has('ShiftLeft') || this.held.has('ShiftRight')) && this.progress.upgrades.turbo > 0;

    let boosting = false;
    if (wantsBoost && this.turboCharge > 0.05 && throttle > 0) {
      boosting = true;
      this.turboCharge = Math.max(0, this.turboCharge - dt * 0.42);
    } else {
      this.turboCharge = Math.min(1, this.turboCharge + dt * 0.22);
    }

    // Upgrade stats
    const maxSpeed = [14.0, 17.0, 20.0, 23.5][this.progress.upgrades.engine] ?? 14.0;
    const boostMult = [1.0, 1.35, 1.5, 1.68][this.progress.upgrades.turbo] ?? 1.0;
    const effMaxSpeed = maxSpeed * (boosting ? boostMult : 1.0);
    const accel = [26, 32, 38, 46][this.progress.upgrades.engine] ?? 26;
    const steerRate = [2.45, 2.75, 3.0, 3.3][this.progress.upgrades.tires] ?? 2.45;
    const bladeRadius = [1.65, 2.15, 2.7, 3.35][this.progress.upgrades.blade] ?? 1.65;
    const saltRadius = [0, 0.95, 1.45, 2.05][this.progress.upgrades.salt] ?? 0;

    // Forward & right unit vectors (heading 0 faces -Z)
    const fwdX = -Math.sin(this.heading);
    const fwdZ = -Math.cos(this.heading);
    const rightX = Math.cos(this.heading);
    const rightZ = -Math.sin(this.heading);

    // Project velocity onto truck axes
    let fwdSpeed = this.vx * fwdX + this.vz * fwdZ;
    let latSpeed = this.vx * rightX + this.vz * rightZ;

    // Smooth steering wheel visual angle
    this.steerAngle = THREE.MathUtils.damp(this.steerAngle, steerInput * 0.42, 10, dt);

    // Apply steering proportional to forward motion
    const speedFactor = Math.min(1, Math.hypot(this.vx, this.vz) / 4.2);
    const reverseSign = fwdSpeed < -0.5 ? -1 : 1;
    const driftTurnBoost = handbrake ? 1.35 : 1.0;
    this.heading += steerInput * steerRate * speedFactor * reverseSign * driftTurnBoost * dt;

    // Recompute basis after yaw
    const nfX = -Math.sin(this.heading);
    const nfZ = -Math.cos(this.heading);
    const nrX = Math.cos(this.heading);
    const nrZ = -Math.sin(this.heading);

    // Throttle / brake acceleration
    if (throttle !== 0) {
      fwdSpeed += throttle * accel * (boosting ? 1.45 : 1.0) * dt;
    } else {
      fwdSpeed *= Math.exp(-3.2 * dt);
    }
    if (handbrake) {
      fwdSpeed *= Math.exp(-1.1 * dt);
    }
    fwdSpeed = THREE.MathUtils.clamp(fwdSpeed, -effMaxSpeed * 0.55, effMaxSpeed);

    // Arcade lateral grip: low when handbraking so tail whips out cleanly for drifts!
    const grip = handbrake ? 1.35 : Math.abs(steerInput) > 0.2 ? 3.2 : 5.8;
    latSpeed *= Math.exp(-grip * dt);

    // Combine back into world velocity
    this.vx = nfX * fwdSpeed + nrX * latSpeed;
    this.vz = nfZ * fwdSpeed + nrZ * latSpeed;

    // Advance position & resolve smooth sliding collisions
    this.tx += this.vx * dt;
    this.tz += this.vz * dt;
    this.resolveCollisions();

    // Drift detection & combo bank mechanics
    const speed = Math.hypot(this.vx, this.vz);
    const absLat = Math.abs(latSpeed);
    const currentlyDrifting = speed > 5.0 && (absLat > 2.3 || (handbrake && Math.abs(steerInput) > 0.1));

    if (currentlyDrifting) {
      this.isDrifting = true;
      this.driftDuration += dt;
      // Steady style drift points even on already-cleared plaza asphalt around the fountain!
      this.driftPointsPending += 24 * dt;
      const tierStep = Math.floor(this.driftDuration / (1.05 - this.progress.upgrades.tires * 0.14));
      const newMult = Math.min(8, 1 + Math.max(1, tierStep + 1));
      if (newMult > this.comboMultiplier) {
        this.comboMultiplier = newMult;
        this.comboCount++;
        this.bestCombo = Math.max(this.bestCombo, this.comboMultiplier);
        this.audio.playCoinPlink(this.comboCount + 2);
        this.setCallout(`x${this.comboMultiplier} DRIFT`, 'drift', 'Keep sliding!');
      }
      this.comboTimer = 1.0;

      // Leave dark tire skid marks while drifting!
      this.skidAccum += dt;
      if (this.skidAccum >= 0.045) {
        this.skidAccum = 0;
        const backX = this.tx - nfX * 1.2;
        const backZ = this.tz - nfZ * 1.2;
        this.addSkidMark(backX - nrX * 0.9, backZ - nrZ * 0.9, this.heading);
        this.addSkidMark(backX + nrX * 0.9, backZ + nrZ * 0.9, this.heading);
      }
    } else {
      this.isDrifting = false;
      if (this.comboTimer > 0) {
        const decaySpeed = 0.55 - this.progress.upgrades.tires * 0.06;
        this.comboTimer = Math.max(0, this.comboTimer - dt * decaySpeed);
        if (this.comboTimer <= 0 && this.driftPointsPending > 0) {
          // Bank drift bonus!
          const bonusPts = Math.floor(this.driftPointsPending * this.comboMultiplier);
          const bonusCoins = Math.max(5, Math.floor(bonusPts / 28));
          this.score += bonusPts;
          this.progress.coins += bonusCoins;
          this.sessionCoins += bonusCoins;
          this.audio.playDriftBank(this.comboMultiplier);
          this.setCallout(`+${bonusCoins} coins`, 'combo', `x${this.comboMultiplier} combo banked`);
          this.spawnBurst(this.tx, 1.2, this.tz, 14, 'gold');
          this.driftPointsPending = 0;
          this.driftDuration = 0;
          this.comboMultiplier = 1;
          this.comboCount = 0;
        }
      }
    }

    // Carve deformable snow right along the front plow blade edge!
    const bladeX = this.tx + nfX * 2.25;
    const bladeZ = this.tz + nfZ * 2.25;
    const clearedNow = this.carveCircle(bladeX, bladeZ, bladeRadius, true);

    // Side snow cast particles & growing snow mound right on the blade face
    if (clearedNow > 0.05) {
      this.bladeSnowLoad = Math.min(1, this.bladeSnowLoad + clearedNow * 0.06);
      const sprayCount = Math.min(6, Math.ceil(clearedNow * 0.45));
      for (let i = 0; i < sprayCount; i++) {
        this.spawnParticle(
          bladeX + nrX * (0.9 + Math.random() * bladeRadius * 0.6),
          0.35 + Math.random() * 0.45,
          bladeZ + nrZ * (0.9 + Math.random() * bladeRadius * 0.6),
          nrX * (3.2 + Math.random() * 4.5) + nfX * (speed * 0.3),
          2.2 + Math.random() * 3.0,
          nrZ * (3.2 + Math.random() * 4.5) + nfZ * (speed * 0.3),
          0.35 + Math.random() * 0.25,
          0.42 + Math.random() * 0.3,
          'snow',
        );
      }
    } else {
      this.bladeSnowLoad = Math.max(0, this.bladeSnowLoad - dt * 1.1);
    }

    // Optional heated salt spreader bonus trail behind truck
    if (saltRadius > 0) {
      const tailX = this.tx - nfX * 2.2;
      const tailZ = this.tz - nfZ * 2.2;
      this.carveCircle(tailX, tailZ, saltRadius, true);
      this.saltAccum += dt;
      if (this.saltAccum >= 0.08 && speed > 1.5) {
        this.saltAccum = 0;
        this.spawnParticle(
          tailX + (Math.random() - 0.5) * 0.6,
          0.42,
          tailZ + (Math.random() - 0.5) * 0.6,
          (Math.random() - 0.5) * 2.5,
          0.8,
          (Math.random() - 0.5) * 2.5,
          0.22,
          0.35,
          'salt',
        );
      }
    }

    // Deep golden snowdrift pickups
    for (const d of this.driftMounds) {
      if (!d.active) continue;
      const dist = Math.hypot(this.tx - d.x, this.tz - d.z);
      if (dist < bladeRadius + 1.45) {
        d.active = false;
        d.mesh.visible = false;
        this.driftsCleared++;
        const rewardCoins = 45 * Math.max(1, Math.min(4, this.comboMultiplier));
        this.progress.coins += rewardCoins;
        this.sessionCoins += rewardCoins;
        this.score += 250 * this.comboMultiplier;
        this.hitstopTimer = 0.036;
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.42);
        this.audio.playDeepDriftCrunch();
        this.spawnBurst(d.x, 0.9, d.z, 26, 'gold');
        this.spawnBurst(d.x, 0.7, d.z, 22, 'snow');
        this.setCallout(`+${rewardCoins} GOLD DRIFT`, 'coin', 'Deep mound cleared!');
      }
    }

    // Playful bumpable snowmen
    for (const s of this.snowmen) {
      if (s.bonkTimer > 0 || s.respawnTimer > 0) continue;
      const dx = s.x - this.tx;
      const dz = s.z - this.tz;
      const dist = Math.hypot(dx, dz);
      if (dist < 2.25) {
        const inv = dist > 0.01 ? 1 / dist : 1;
        s.dirX = dx * inv;
        s.dirZ = dz * inv;
        s.bonkTimer = 0.7;
        s.wobbleVel = 10;
        this.snowballsBonked++;
        this.progress.coins += 12;
        this.sessionCoins += 12;
        this.score += 65;
        this.audio.playSnowmanBonk();
        this.spawnBurst(s.x, 1.3, s.z, 16, 'snow');
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
        this.setCallout('+12 BONK', 'bonk', 'Sorry, Frosty!');
      }
    }

    // Update 3D truck visual rig
    this.truck.root.position.set(this.tx, 0, this.tz);
    this.truck.root.rotation.y = this.heading;
    this.truck.bodyGroup.rotation.z = THREE.MathUtils.damp(
      this.truck.bodyGroup.rotation.z,
      -latSpeed * 0.015,
      10,
      dt,
    );
    this.truck.bodyGroup.rotation.x = THREE.MathUtils.damp(
      this.truck.bodyGroup.rotation.x,
      throttle * -0.025,
      10,
      dt,
    );
    this.truck.bladeSnowPile.visible = this.bladeSnowLoad > 0.08;
    const loadScale = 0.45 + this.bladeSnowLoad * 0.85;
    this.truck.bladeSnowPile.scale.set(
      2.4 * ([1, 1.3, 1.62, 1.98][this.progress.upgrades.blade] ?? 1) * (0.7 + this.bladeSnowLoad * 0.35),
      0.58 * loadScale,
      0.65 * loadScale,
    );

    this.truck.turboFlameLeft.visible = boosting;
    this.truck.turboFlameRight.visible = boosting;
    if (boosting) {
      const flick = 0.85 + Math.random() * 0.55;
      this.truck.turboFlameLeft.scale.set(1, 1, flick);
      this.truck.turboFlameRight.scale.set(1, 1, flick);
    }

    // Spin & steer wheels
    this.wheelSpin += fwdSpeed * dt * 2.1;
    for (const w of this.truck.wheels) {
      if (w.isFront) w.pivot.rotation.y = this.steerAngle;
      w.spin.rotation.x = -this.wheelSpin;
    }

    // Continuous Web Audio loops
    this.audio.updateLoops(
      true,
      Math.min(1, speed / maxSpeed),
      Math.min(1, clearedNow * 0.3),
      currentlyDrifting ? Math.min(1, absLat / 8) : 0,
      boosting,
    );

    // Check Shift Victory / Time Up conditions
    const pct = this.getClearedPct();
    if (pct >= this.targetPct) {
      this.timeBonus = Math.floor(this.timeLeft * 6);
      this.progress.coins += this.timeBonus;
      this.sessionCoins += this.timeBonus;
      this.score += this.timeBonus * 5;
      if (this.score > this.progress.bestScore) {
        this.progress.bestScore = this.score;
      }
      saveProgress(this.progress);
      this.audio.playShiftComplete();
      this.spawnBurst(this.tx, 2.2, this.tz, 40, 'gold');
      this.setPhase('shiftComplete');
    } else if (this.timeLeft <= 0) {
      if (this.score > this.progress.bestScore) {
        this.progress.bestScore = this.score;
      }
      saveProgress(this.progress);
      this.setPhase('timeUp');
    }
  }

  private resolveCollisions(): void {
    const truckR = 1.48;
    const limit = TOWN_HALF - 1.8;

    // Town outer natural boundary
    if (this.tx < -limit) {
      this.tx = -limit;
      this.vx = Math.max(0, this.vx);
    } else if (this.tx > limit) {
      this.tx = limit;
      this.vx = Math.min(0, this.vx);
    }
    if (this.tz < -limit) {
      this.tz = -limit;
      this.vz = Math.max(0, this.vz);
    } else if (this.tz > limit) {
      this.tz = limit;
      this.vz = Math.min(0, this.vz);
    }

    // Circle colliders (fountain, arch pillars, inner park pines)
    for (const c of this.colliders.circles) {
      const dx = this.tx - c.x;
      const dz = this.tz - c.z;
      const minD = truckR + c.r;
      const distSq = dx * dx + dz * dz;
      if (distSq < minD * minD && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const nz = dz / dist;
        this.tx = c.x + nx * minD;
        this.tz = c.z + nz * minD;
        const vn = this.vx * nx + this.vz * nz;
        if (vn < 0) {
          this.vx -= nx * vn * 1.25;
          this.vz -= nz * vn * 1.25;
          if (Math.abs(vn) > 3.5 && this.bumpCooldown <= 0) {
            this.bumpCooldown = 0.25;
            this.shakeIntensity = Math.max(this.shakeIntensity, 0.25);
            this.audio.playBump();
          }
        }
      }
    }

    // Box colliders (cabins & alpine shops)
    for (const b of this.colliders.boxes) {
      const cx = THREE.MathUtils.clamp(this.tx, b.x - b.halfW, b.x + b.halfW);
      const cz = THREE.MathUtils.clamp(this.tz, b.z - b.halfD, b.z + b.halfD);
      const dx = this.tx - cx;
      const dz = this.tz - cz;
      const distSq = dx * dx + dz * dz;
      if (distSq < truckR * truckR) {
        const dist = Math.sqrt(distSq);
        let nx = 0;
        let nz = 1;
        if (dist > 0.001) {
          nx = dx / dist;
          nz = dz / dist;
        }
        const push = truckR - dist;
        this.tx += nx * push;
        this.tz += nz * push;
        const vn = this.vx * nx + this.vz * nz;
        if (vn < 0) {
          this.vx -= nx * vn * 1.2;
          this.vz -= nz * vn * 1.2;
          if (Math.abs(vn) > 3.5 && this.bumpCooldown <= 0) {
            this.bumpCooldown = 0.25;
            this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
            this.audio.playBump();
          }
        }
      }
    }
  }

  private updateCamera(dt: number): void {
    if (this.phase === 'title') {
      // Gentle scenic orbit showing the entire glowing sunlit alpine town
      this.titleAngle += dt * 0.14;
      const dist = 62;
      _camDesired.set(Math.cos(this.titleAngle) * dist, 38, Math.sin(this.titleAngle) * dist);
      _camTarget.set(0, 2, 2);
    } else {
      // Crisp 3D isometric follow camera with subtle speed lead
      const leadX = this.vx * 0.32;
      const leadZ = this.vz * 0.32;
      const speedZoom = Math.min(8, Math.hypot(this.vx, this.vz) * 0.35);
      _camTarget.set(this.tx + leadX, 0.5, this.tz + leadZ);
      _camDesired.set(
        this.tx + leadX + 26 + speedZoom * 0.65,
        29 + speedZoom * 0.85,
        this.tz + leadZ + 28 + speedZoom * 0.65,
      );
    }

    const damp = 1 - Math.exp(-5.2 * dt);
    this.camera.position.lerp(_camDesired, damp);
    this.currentCamLook.lerp(_camTarget, damp);

    // Decaying tactile screen shake
    if (this.shakeIntensity > 0.005) {
      _tmpVec.set(
        (Math.random() - 0.5) * this.shakeIntensity,
        (Math.random() - 0.5) * this.shakeIntensity * 0.7,
        (Math.random() - 0.5) * this.shakeIntensity,
      );
      this.camera.position.add(_tmpVec);
      this.shakeIntensity *= Math.exp(-12 * dt);
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.lookAt(this.currentCamLook);
  }

  private getClearedPct(): number {
    if (this.totalRoadCells === 0) return 0;
    return Math.min(100, (this.clearedRoadCells / this.totalRoadCells) * 100);
  }

  private emitSnapshot(): void {
    this.onSnapshot({
      phase: this.phase,
      day: this.day,
      coins: this.progress.coins,
      sessionCoins: this.sessionCoins,
      score: this.score,
      bestScore: this.progress.bestScore,
      clearedPct: this.getClearedPct(),
      targetPct: this.targetPct,
      timeLeft: this.timeLeft,
      shiftDuration: this.shiftDuration,
      comboCount: this.comboCount,
      comboMultiplier: this.comboMultiplier,
      comboTimer: this.comboTimer,
      driftPointsPending: Math.floor(this.driftPointsPending),
      isDrifting: this.isDrifting,
      speedKmh: Math.round(Math.hypot(this.vx, this.vz) * 3.1),
      turboCharge: this.turboCharge,
      muted: this.audio.isMuted(),
      shopOpen: this.shopOpen,
      upgrades: { ...this.progress.upgrades },
      ownedPaints: [...this.progress.ownedPaints],
      activePaint: this.progress.activePaint,
      timeBonus: this.timeBonus,
      snowballsBonked: this.snowballsBonked,
      driftsCleared: this.driftsCleared,
      bestCombo: this.bestCombo,
      callout: this.lastCallout,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    window.removeEventListener('blur', this.handleBlurBound);
    window.removeEventListener('resize', this.handleResizeBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestoredBound);

    this.audio.dispose();
    for (const t of this.disposableTextures) t.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
