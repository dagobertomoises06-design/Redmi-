import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BARN_FIND_SPOTS,
  createBareShellCar,
  getBlueprint,
} from '../data/catalog';
import { ComputedCarStats, OwnedCar } from '../types/game';
import { audio } from '../utils/audio';
import { CarBuildRig, buildClassicCar } from './carBuilder';
import { createRoadTexture } from './textures';

export type WorldTimeOfDay = 'day' | 'sunset' | 'night';
export type WorldCameraMode = 'chase' | 'close' | 'hood';

export interface OpenWorldTelemetry {
  x: number;
  z: number;
  heading: number; // radians
  speedKmh: number;
  topSpeedKmh: number;
  rpm: number;
  redline: number;
  gear: number;
  boostBar: number;
  fuelPct: number;
  distanceKm: number;
  zeroToHundredSec: number | null;
  zeroToHundredActive: boolean;
  driftScore: number;
  driftCombo: number;
  zoneName: string;
  nearGarage: boolean;
  nearGasStation: boolean;
  nearBarnFind: {
    id: string;
    name: string;
    carTitle: string;
    towFee: number;
  } | null;
  radarFlash: string | null;
  cameraMode: WorldCameraMode;
  timeOfDay: WorldTimeOfDay;
}

export interface OpenWorldCallbacks {
  onTelemetry: (t: OpenWorldTelemetry) => void;
  onEnterGarage: (distanceKm: number, topSpeed: number, zeroToHundred: number | null) => void;
  onRescueBarnFind: (spotId: string) => void;
  onRefuel: () => void;
}

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface CollidableBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface JumpRamp {
  x: number;
  z: number;
  halfW: number;
  halfL: number;
  maxH: number;
}

export class OpenWorldSceneManager {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private maxAniso: number;
  private frameId = 0;
  private disposed = false;

  private car: OwnedCar;
  private stats: ComputedCarStats;
  private callbacks: OpenWorldCallbacks;
  private discoveredBarnFinds: Set<string>;

  private playerRig!: CarBuildRig;
  private barnMeshes = new Map<string, THREE.Group>();
  private barnRigs = new Map<string, CarBuildRig>();
  private colliders: CollidableBox[] = [];
  private ramps: JumpRamp[] = [];
  private particles: Particle[] = [];
  private smokeGeo: THREE.SphereGeometry;
  private smokeMat: THREE.MeshBasicMaterial;
  private dustMat: THREE.MeshBasicMaterial;

  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private timeOfDay: WorldTimeOfDay = 'day';
  private cameraMode: WorldCameraMode = 'chase';

  // Physics state
  private pos = new THREE.Vector3(0, 0, 18);
  private vel = new THREE.Vector2(0, 0);
  private vy = 0;
  private heading = Math.PI; // facing -Z toward city or let's face +Z out from garage
  private steerAngle = 0;
  private speedMs = 0;
  private rpm = 1000;
  private gear = 1;
  private fuelPct = 100;
  private distanceM = 0;
  private topSpeedKmh = 0;
  private driftScore = 0;
  private driftCombo = 1;
  private driftComboTimer = 0;
  private flameTimer = 0;

  // 0-100 timer
  private zthStartTime: number | null = null;
  private zthBest: number | null = null;
  private zthDoneThisPull = false;

  // Radar flash
  private radarFlash: string | null = null;
  private radarTimer = 0;
  private radarCooldown = 0;

  private keys: Record<string, boolean> = {};
  private touchControls = { throttle: false, brake: false, left: false, right: false, handbrake: false };
  private lastTime = performance.now();
  private lastHudPush = 0;
  private resizeObserver: ResizeObserver;

  private static _camDesired = new THREE.Vector3();
  private static _camLook = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    car: OwnedCar,
    stats: ComputedCarStats,
    discoveredBarnFinds: string[],
    callbacks: OpenWorldCallbacks
  ) {
    this.container = container;
    this.car = car;
    this.stats = stats;
    this.discoveredBarnFinds = new Set(discoveredBarnFinds);
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.renderer.setSize(w, h);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(60, w / h, 0.2, 460);

    this.smokeGeo = new THREE.SphereGeometry(0.32, 7, 7);
    this.smokeMat = new THREE.MeshBasicMaterial({ color: 0xe6e8ec, transparent: true, opacity: 0.4, depthWrite: false });
    this.dustMat = new THREE.MeshBasicMaterial({ color: 0xb08a60, transparent: true, opacity: 0.42, depthWrite: false });

    this.setupLighting();
    this.applyTimeOfDay('day');
    this.buildWorld();

    this.playerRig = buildClassicCar(this.car, this.maxAniso, this.isSoftwareGl);
    this.scene.add(this.playerRig.root);
    this.pos.set(0, 0, 22);
    this.heading = 0; // facing +Z toward the open road

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    audio.startEngine(this.stats.soundType);

    this.lastTime = performance.now();
    this.animate();
  }

  private setupLighting() {
    this.hemiLight = new THREE.HemisphereLight(0xdcebff, 0x4c583e, 0.9);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 2.4);
    this.sunLight.position.set(80, 120, 60);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 320;
    this.sunLight.shadow.camera.left = -90;
    this.sunLight.shadow.camera.right = 90;
    this.sunLight.shadow.camera.top = 90;
    this.sunLight.shadow.camera.bottom = -90;
    this.scene.add(this.sunLight);
  }

  public applyTimeOfDay(tod: WorldTimeOfDay) {
    this.timeOfDay = tod;
    if (tod === 'day') {
      this.scene.background = new THREE.Color('#7ca3cc');
      this.scene.fog = new THREE.Fog('#7ca3cc', 95, 340);
      this.hemiLight.color.setHex(0xdcebff);
      this.hemiLight.groundColor.setHex(0x4c583e);
      this.hemiLight.intensity = 0.92;
      this.sunLight.color.setHex(0xfff3db);
      this.sunLight.intensity = 2.4;
      this.sunLight.position.set(80, 120, 60);
      this.renderer.toneMappingExposure = 1.08;
    } else if (tod === 'sunset') {
      this.scene.background = new THREE.Color('#d18252');
      this.scene.fog = new THREE.Fog('#d18252', 80, 320);
      this.hemiLight.color.setHex(0xffd0a6);
      this.hemiLight.groundColor.setHex(0x3a2a1e);
      this.hemiLight.intensity = 0.65;
      this.sunLight.color.setHex(0xffa452);
      this.sunLight.intensity = 2.6;
      this.sunLight.position.set(-140, 35, 80);
      this.renderer.toneMappingExposure = 1.12;
    } else {
      this.scene.background = new THREE.Color('#0f1522');
      this.scene.fog = new THREE.Fog('#0f1522', 65, 250);
      this.hemiLight.color.setHex(0x4b6391);
      this.hemiLight.groundColor.setHex(0x16181e);
      this.hemiLight.intensity = 0.42;
      this.sunLight.color.setHex(0xa8c6f0);
      this.sunLight.intensity = 0.85;
      this.sunLight.position.set(50, 90, -50);
      this.renderer.toneMappingExposure = 1.05;
    }
  }

  public cycleCamera() {
    this.cameraMode =
      this.cameraMode === 'chase' ? 'close' : this.cameraMode === 'close' ? 'hood' : 'chase';
  }

  public setTouchInput(
    key: 'throttle' | 'brake' | 'left' | 'right' | 'handbrake',
    active: boolean
  ) {
    this.touchControls[key] = active;
  }

  public resetToGarage() {
    this.pos.set(0, 0, 22);
    this.vel.set(0, 0);
    this.vy = 0;
    this.heading = 0;
    this.speedMs = 0;
  }

  public markBarnFindDiscovered(spotId: string) {
    this.discoveredBarnFinds.add(spotId);
    const mesh = this.barnMeshes.get(spotId);
    if (mesh) {
      this.scene.remove(mesh);
      this.barnMeshes.delete(spotId);
    }
    const rig = this.barnRigs.get(spotId);
    if (rig) {
      rig.dispose();
      this.barnRigs.delete(spotId);
    }
  }

  public triggerRefuel() {
    this.fuelPct = 100;
    audio.playSuccessChime();
    this.callbacks.onRefuel();
  }

  public triggerInteract() {
    if (this.isNearGarage()) {
      this.callbacks.onEnterGarage(this.distanceM / 1000, this.topSpeedKmh, this.zthBest);
      return;
    }
    if (this.isNearGasStation()) {
      this.triggerRefuel();
      return;
    }
    const bf = this.getNearbyBarnFind();
    if (bf) {
      this.callbacks.onRescueBarnFind(bf.id);
    }
  }

  private buildWorld() {
    // Huge rolling valley ground
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(760, 760),
      new THREE.MeshStandardMaterial({ color: 0x3b5234, roughness: 0.96 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const roadTex = createRoadTexture(false, this.maxAniso);
    const dirtTex = createRoadTexture(true, this.maxAniso);

    const makeRoad = (x: number, z: number, w: number, l: number, rotY = 0, isDirt = false) => {
      const t = (isDirt ? dirtTex : roadTex).clone();
      t.needsUpdate = true;
      t.repeat.set(1, Math.max(1, Math.round(l / 18)));
      const mat = new THREE.MeshStandardMaterial({
        map: t,
        roughness: isDirt ? 0.94 : 0.85,
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), mat);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = rotY;
      m.position.set(x, isDirt ? 0.03 : 0.04, z);
      m.receiveShadow = true;
      this.scene.add(m);
    };

    // Main North-South Avenue (City ↔ Garage ↔ Drift Port)
    makeRoad(0, 0, 18, 560, 0, false);
    // Main East-West Highway (Rally West ↔ Garage ↔ Top-Speed East)
    makeRoad(0, 0, 18, 580, Math.PI / 2, false);
    // Outer ring connector dirt road on West (Rally zone)
    makeRoad(-160, -100, 14, 220, 0, true);
    makeRoad(-160, -210, 14, 160, Math.PI / 2, true);
    makeRoad(-160, 10, 14, 160, Math.PI / 2, true);

    // ==== 1. HOME GARAGE (0, 0) ====
    const gMat = new THREE.MeshStandardMaterial({ color: 0x2a2e36, roughness: 0.8 });
    const gRoofMat = new THREE.MeshStandardMaterial({ color: 0x9e3226, roughness: 0.72 });
    const garageBuilding = new THREE.Mesh(new THREE.BoxGeometry(20, 7.5, 16), gMat);
    garageBuilding.position.set(0, 3.75, -16);
    garageBuilding.castShadow = true;
    garageBuilding.receiveShadow = true;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(22, 0.8, 18), gRoofMat);
    roof.position.set(0, 7.7, -16);
    this.scene.add(garageBuilding, roof);
    this.colliders.push({ minX: -10.5, maxX: 10.5, minZ: -24.5, maxZ: -7.5 });

    // Glowing amber bay pad right in front of garage
    const bayPad = new THREE.Mesh(
      new THREE.RingGeometry(4.2, 5.2, 32),
      new THREE.MeshBasicMaterial({ color: 0xe59a2b, side: THREE.DoubleSide })
    );
    bayPad.rotation.x = -Math.PI / 2;
    bayPad.position.set(0, 0.08, 2);
    this.scene.add(bayPad);

    // ==== 2. GAS STATION (36, -42) ====
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x2266b8, roughness: 0.45 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xe6e8ec, roughness: 0.6 });
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(16, 0.8, 12), canopyMat);
    canopy.position.set(36, 5.4, -42);
    canopy.castShadow = true;
    const gasPad = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 12),
      new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.88 })
    );
    gasPad.rotation.x = -Math.PI / 2;
    gasPad.position.set(36, 0.06, -42);
    const greenRing = new THREE.Mesh(
      new THREE.RingGeometry(3.2, 3.8, 28),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide })
    );
    greenRing.rotation.x = -Math.PI / 2;
    greenRing.position.set(36, 0.09, -42);
    this.scene.add(canopy, gasPad, greenRing);
    [
      [30, -38],
      [42, -38],
      [30, -46],
      [42, -46],
    ].forEach(([px, pz]) => {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 5.4, 8), whiteMat);
      p.position.set(px, 2.7, pz);
      this.scene.add(p);
    });

    // ==== 3. CITY BOULEVARD (NORTH) ====
    const bColors = [0x4c5360, 0x6b5c4d, 0x3c4c59, 0x5c4640, 0x454a54];
    for (let z = -70; z >= -240; z -= 42) {
      [-28, 28].forEach((x, sideIdx) => {
        const h = 11 + ((Math.abs(z) + sideIdx * 7) % 16);
        const w = 18;
        const d = 22;
        const mat = new THREE.MeshStandardMaterial({
          color: bColors[(Math.abs(z) + sideIdx) % bColors.length],
          roughness: 0.85,
        });
        const bldg = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        bldg.position.set(x, h / 2, z);
        bldg.castShadow = true;
        bldg.receiveShadow = true;
        this.scene.add(bldg);
        this.colliders.push({
          minX: x - w / 2 - 0.5,
          maxX: x + w / 2 + 0.5,
          minZ: z - d / 2 - 0.5,
          maxZ: z + d / 2 + 0.5,
        });
      });
    }

    // ==== 4. TOP-SPEED HIGHWAY ARCH / RADAR (EAST) ====
    const radarMat = new THREE.MeshStandardMaterial({ color: 0x252830, metalness: 0.7, roughness: 0.35 });
    const radarBar = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.2, 21), radarMat);
    radarBar.position.set(160, 6.2, 0);
    const rL = new THREE.Mesh(new THREE.BoxGeometry(0.8, 6.2, 0.8), radarMat);
    rL.position.set(160, 3.1, -10);
    const rR = new THREE.Mesh(new THREE.BoxGeometry(0.8, 6.2, 0.8), radarMat);
    rR.position.set(160, 3.1, 10);
    const rBeacon = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.8, 6),
      new THREE.MeshBasicMaterial({ color: 0xe59a2b })
    );
    rBeacon.position.set(160, 6.4, 0);
    this.scene.add(radarBar, rL, rR, rBeacon);

    // Distance markers along east straightaway
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xd49428, roughness: 0.5 });
    for (let x = 60; x <= 270; x += 42) {
      [-11, 11].forEach((z) => {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 4.5, 6), poleMat);
        p.position.set(x, 2.25, z);
        this.scene.add(p);
      });
    }

    // ==== 5. DRIFT PORT & CONTAINERS (SOUTH) ====
    const portPad = new THREE.Mesh(
      new THREE.CircleGeometry(68, 48),
      new THREE.MeshStandardMaterial({ color: 0x2a2e35, roughness: 0.82 })
    );
    portPad.rotation.x = -Math.PI / 2;
    portPad.position.set(0, 0.05, 165);
    portPad.receiveShadow = true;
    this.scene.add(portPad);

    [22, 42, 58].forEach((r, idx) => {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(r - 0.35, r + 0.35, 48),
        new THREE.MeshBasicMaterial({ color: idx === 1 ? 0xe59a2b : 0xd4d7dc, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(0, 0.07, 165);
      this.scene.add(ring);
    });

    const containerColors = [0xb9382c, 0x225c8f, 0xd48520, 0x2c6648];
    const contPlacements: Array<[number, number]> = [
      [82, 130],
      [96, 155],
      [112, 180],
      [-78, 140],
      [-92, 175],
    ];
    contPlacements.forEach(([cx, cz], i) => {
      const cMesh = new THREE.Mesh(
        new THREE.BoxGeometry(12, 3.8, 4.5),
        new THREE.MeshStandardMaterial({ color: containerColors[i % containerColors.length], roughness: 0.68 })
      );
      cMesh.position.set(cx, 1.9, cz);
      cMesh.castShadow = true;
      this.scene.add(cMesh);
      this.colliders.push({ minX: cx - 6.5, maxX: cx + 6.5, minZ: cz - 2.6, maxZ: cz + 2.6 });
    });

    // ==== 6. RALLY STUNT RAMPS (WEST) ====
    const rampMat = new THREE.MeshStandardMaterial({ color: 0x8f6b43, roughness: 0.88 });
    const rampCoords: Array<[number, number]> = [
      [-115, -36],
      [-160, -100],
    ];
    rampCoords.forEach(([rx, rz]) => {
      const rMesh = new THREE.Mesh(new THREE.BoxGeometry(10, 1.6, 12), rampMat);
      rMesh.position.set(rx, 0.35, rz);
      rMesh.rotation.x = -0.18;
      this.scene.add(rMesh);
      this.ramps.push({ x: rx, z: rz, halfW: 5.5, halfL: 6.5, maxH: 1.9 });
    });

    // ==== 7. SCENERY TREES & PERIMETER MOUNTAINS ====
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4d3a27, roughness: 0.95 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2a4a2d, roughness: 0.9 });
    for (let i = 0; i < 65; i++) {
      const ang = (i / 65) * Math.PI * 2;
      const rad = 110 + ((i * 53) % 190);
      const tx = Math.cos(ang) * rad;
      const tz = Math.sin(ang) * rad;
      // Avoid blocking main roads & pads
      if (Math.abs(tx) < 18 || Math.abs(tz) < 18) continue;
      if (Math.hypot(tx, tz - 165) < 76) continue;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 4.2, 6), trunkMat);
      trunk.position.set(tx, 2.1, tz);
      const crown = new THREE.Mesh(new THREE.ConeGeometry(3.5, 8.2, 6), leafMat);
      crown.position.set(tx, 7.6, tz);
      this.scene.add(trunk, crown);
    }

    // Distant mountain ridge ring (keeps world bounded naturally)
    const mtnMat = new THREE.MeshStandardMaterial({ color: 0x475447, roughness: 0.96 });
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      const dist = 335;
      const h = 38 + ((i * 29) % 45);
      const m = new THREE.Mesh(new THREE.ConeGeometry(52, h, 6), mtnMat);
      m.position.set(Math.cos(ang) * dist, h / 2 - 4, Math.sin(ang) * dist);
      this.scene.add(m);
    }

    // ==== 8. BARN FIND ABANDONED CLASSICS (4 spots!) ====
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0xe59a2b,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    BARN_FIND_SPOTS.forEach((spot) => {
      if (this.discoveredBarnFinds.has(spot.id)) return;
      const g = new THREE.Group();
      g.position.set(spot.x, 0, spot.z);

      const shellCar = createBareShellCar(spot.blueprintId, spot.color);
      const rig = buildClassicCar(shellCar, this.maxAniso, this.isSoftwareGl);
      rig.root.rotation.y = 0.6;
      g.add(rig.root);

      // Tall amber discovery beam
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 2.2, 26, 12, 1, true), beaconMat);
      beam.position.y = 13;
      g.add(beam);

      // Ground marker ring
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(4.0, 4.8, 24),
        new THREE.MeshBasicMaterial({ color: 0xe59a2b, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;
      g.add(ring);

      this.scene.add(g);
      this.barnMeshes.set(spot.id, g);
      this.barnRigs.set(spot.id, rig);
    });
  }

  private getZoneName(): string {
    const x = this.pos.x;
    const z = this.pos.z;
    if (Math.hypot(x, z) < 35) return 'Sua Oficina';
    if (Math.hypot(x - 36, z + 42) < 25) return 'Posto de Combustível';
    if (z < -55 && Math.abs(x) < 60) return 'Centro / Avenida Principal';
    if (x > 55 && Math.abs(z) < 40) return 'Reta de Teste (Top Speed)';
    if (Math.hypot(x, z - 165) < 76) return 'Porto / Arena de Drift';
    if (x < -55) return 'Serra de Terra / Rali';
    return 'Estrada Costeira';
  }

  private isNearGarage(): boolean {
    return Math.hypot(this.pos.x, this.pos.z - 2) < 12;
  }

  private isNearGasStation(): boolean {
    return Math.hypot(this.pos.x - 36, this.pos.z + 42) < 11;
  }

  private getNearbyBarnFind() {
    for (const spot of BARN_FIND_SPOTS) {
      if (this.discoveredBarnFinds.has(spot.id)) continue;
      if (Math.hypot(this.pos.x - spot.x, this.pos.z - spot.z) < 14) {
        const bp = getBlueprint(spot.blueprintId);
        return {
          id: spot.id,
          name: spot.name,
          carTitle: `${bp.brand} ${bp.model}`,
          towFee: spot.towFee,
        };
      }
    }
    return null;
  }

  private spawnSmoke(x: number, y: number, z: number, isDirt: boolean) {
    if (this.particles.length > 48) return;
    const mat = (isDirt ? this.dustMat : this.smokeMat).clone();
    const mesh = new THREE.Mesh(this.smokeGeo, mat);
    mesh.position.set(x + (Math.random() - 0.5) * 0.5, y + 0.2, z + (Math.random() - 0.5) * 0.5);
    mesh.scale.setScalar(0.6 + Math.random() * 0.6);
    this.scene.add(mesh);
    this.particles.push({
      mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * 1.4, 0.8 + Math.random() * 0.7, (Math.random() - 0.5) * 1.4),
      life: 0,
      maxLife: 0.75 + Math.random() * 0.45,
    });
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    this.keys[e.code] = true;
    if (e.code === 'KeyC') this.cycleCamera();
    if (e.code === 'KeyR') this.resetToGarage();
    if (e.code === 'KeyE') this.triggerInteract();
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
  };

  private handleResize() {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 6);
  }

  private animate = () => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    const throttle = this.keys['KeyW'] || this.keys['ArrowUp'] || this.touchControls.throttle;
    const brake = this.keys['KeyS'] || this.keys['ArrowDown'] || this.touchControls.brake;
    const left = this.keys['KeyA'] || this.keys['ArrowLeft'] || this.touchControls.left;
    const right = this.keys['KeyD'] || this.keys['ArrowRight'] || this.touchControls.right;
    const handbrake = this.keys['Space'] || this.touchControls.handbrake;

    const steerInput = (left ? 1 : 0) - (right ? 1 : 0);
    this.steerAngle = THREE.MathUtils.damp(this.steerAngle, steerInput * 0.52, 8.5, dt);

    const maxSpeedMs = this.stats.topSpeed / 3.6;
    const powerAccel = (this.stats.hp / Math.max(700, this.stats.weight)) * 28.0;
    const isDirtZone = this.pos.x < -55;

    const fwdX = Math.sin(this.heading);
    const fwdZ = Math.cos(this.heading);
    const rightX = Math.cos(this.heading);
    const rightZ = -Math.sin(this.heading);

    // Fuel slows down slightly if empty (never fully traps player!)
    const fuelFactor = this.fuelPct > 0.5 ? 1.0 : 0.45;
    const accel = throttle ? powerAccel * fuelFactor : brake ? -18 : 0;
    if (throttle && this.fuelPct > 0) {
      this.fuelPct = Math.max(0, this.fuelPct - dt * 0.22);
    }

    this.vel.x += fwdX * accel * dt;
    this.vel.y += fwdZ * accel * dt;

    const fwdSpeed = this.vel.x * fwdX + this.vel.y * fwdZ;
    const latSpeed = this.vel.x * rightX + this.vel.y * rightZ;

    const gripBase = handbrake
      ? 1.15
      : isDirtZone
      ? 2.6 + this.stats.rallyRating * 0.02
      : 4.2 + this.stats.handling * 0.03;
    const newLat = latSpeed * Math.exp(-gripBase * dt);
    const drag = handbrake ? Math.exp(-1.5 * dt) : Math.exp(-0.34 * dt);
    const newFwd = THREE.MathUtils.clamp(fwdSpeed * drag, -18, maxSpeedMs);

    this.vel.x = fwdX * newFwd + rightX * newLat;
    this.vel.y = fwdZ * newFwd + rightZ * newLat;

    const speedNorm = Math.min(1, Math.abs(newFwd) / 8);
    const turnRate = (handbrake ? 2.6 : 1.75) * (newFwd >= -0.2 ? 1 : -1);
    this.heading += this.steerAngle * turnRate * speedNorm * dt;

    const prevX = this.pos.x;
    const prevZ = this.pos.z;
    this.pos.x = THREE.MathUtils.clamp(this.pos.x + this.vel.x * dt, -295, 295);
    this.pos.z = THREE.MathUtils.clamp(this.pos.z + this.vel.y * dt, -295, 295);

    // Building collisions (gentle bounce back)
    for (const c of this.colliders) {
      if (this.pos.x > c.minX && this.pos.x < c.maxX && this.pos.z > c.minZ && this.pos.z < c.maxZ) {
        this.pos.x = prevX;
        this.pos.z = prevZ;
        this.vel.multiplyScalar(-0.35);
      }
    }

    // Ramp jump physics
    let groundY = 0;
    for (const r of this.ramps) {
      if (Math.abs(this.pos.x - r.x) < r.halfW && Math.abs(this.pos.z - r.z) < r.halfL) {
        const progress = (this.pos.z - (r.z - r.halfL)) / (r.halfL * 2);
        groundY = Math.max(groundY, progress * r.maxH);
      }
    }
    if (this.pos.y > groundY || this.vy > 0) {
      this.vy -= 18 * dt;
      this.pos.y += this.vy * dt;
      if (this.pos.y <= groundY) {
        this.pos.y = groundY;
        this.vy = 0;
      }
    } else {
      if (groundY > this.pos.y && Math.abs(newFwd) > 18) {
        this.vy = Math.min(9.5, Math.abs(newFwd) * 0.24);
      }
      this.pos.y = groundY;
    }

    this.speedMs = Math.hypot(this.vel.x, this.vel.y);
    const speedKmh = this.speedMs * 3.6;
    this.distanceM += this.speedMs * dt;
    if (speedKmh > this.topSpeedKmh) this.topSpeedKmh = Math.round(speedKmh);

    // Automatic 0-100 km/h stopwatch
    if (speedKmh < 3) {
      this.zthStartTime = null;
      this.zthDoneThisPull = false;
    } else if (throttle && !this.zthDoneThisPull && this.zthStartTime === null && speedKmh < 12) {
      this.zthStartTime = now;
    } else if (this.zthStartTime !== null && speedKmh >= 100) {
      const elapsed = (now - this.zthStartTime) / 1000;
      if (this.zthBest === null || elapsed < this.zthBest) this.zthBest = Number(elapsed.toFixed(2));
      this.zthStartTime = null;
      this.zthDoneThisPull = true;
      audio.playBeep(860, 0.14);
    }

    // Speed radar trap on East highway (x ~ 160)
    if (this.radarCooldown > 0) this.radarCooldown -= dt;
    if (this.radarTimer > 0) {
      this.radarTimer -= dt;
      if (this.radarTimer <= 0) this.radarFlash = null;
    }
    if (this.radarCooldown <= 0 && Math.abs(this.pos.x - 160) < 4 && Math.abs(this.pos.z) < 12 && speedKmh > 40) {
      this.radarFlash = `Radar: ${Math.round(speedKmh)} km/h!`;
      this.radarTimer = 2.6;
      this.radarCooldown = 6;
      audio.playBeep(940, 0.18);
    }

    // Gear & RPM
    this.gear = Math.min(5, Math.max(1, Math.floor((this.speedMs / maxSpeedMs) * 5) + 1));
    const prevGearRpm = ((this.speedMs / maxSpeedMs) * 5) % 1;
    this.rpm = THREE.MathUtils.clamp(
      this.speedMs < 2 ? (throttle ? 3600 : 1050) : this.stats.redline * (0.42 + prevGearRpm * 0.56),
      1000,
      this.stats.redline
    );

    // Slip angle drift scoring & tire smoke
    const driftDeg =
      this.speedMs > 5
        ? Math.abs(THREE.MathUtils.radToDeg(Math.atan2(latSpeed, Math.max(2, Math.abs(fwdSpeed)))))
        : 0;
    if ((driftDeg > 14 || handbrake) && this.speedMs > 6 && this.pos.y <= groundY + 0.15) {
      this.spawnSmoke(this.pos.x - fwdX * 1.4, this.pos.y, this.pos.z - fwdZ * 1.4, isDirtZone);
      this.driftComboTimer = 2.2;
      this.driftScore += driftDeg * this.speedMs * 0.35 * this.driftCombo * dt;
      if (this.driftScore > 1200 && this.driftCombo < 2) this.driftCombo = 2;
      if (this.driftScore > 4000 && this.driftCombo < 3) this.driftCombo = 3;
      if (this.driftScore > 9000 && this.driftCombo < 4) this.driftCombo = 4;
    } else {
      if (isDirtZone && this.speedMs > 8 && Math.random() < 0.45) {
        this.spawnSmoke(this.pos.x - fwdX * 1.4, this.pos.y, this.pos.z - fwdZ * 1.4, true);
      }
      this.driftComboTimer -= dt;
      if (this.driftComboTimer <= 0) this.driftCombo = 1;
    }

    // Update car transform
    this.playerRig.root.position.copy(this.pos);
    this.playerRig.root.rotation.y = this.heading;
    this.playerRig.wheelGroups.forEach((wg) => {
      wg.spinGroup.rotation.x += newFwd * dt * 3.1;
      if (wg.isFront) wg.anchor.rotation.y = this.steerAngle * 0.85;
    });

    if (this.flameTimer > 0) {
      this.flameTimer -= dt;
      this.playerRig.exhaustFlames.forEach((fl) => ((fl.material as THREE.MeshBasicMaterial).opacity = 0.85));
    } else {
      this.playerRig.exhaustFlames.forEach((fl) => ((fl.material as THREE.MeshBasicMaterial).opacity = 0));
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
      } else {
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.scale.addScalar(dt * 1.3);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = 0.42 * (1 - p.life / p.maxLife);
      }
    }

    // Camera modes
    if (this.cameraMode === 'hood') {
      OpenWorldSceneManager._camDesired.set(
        this.pos.x + fwdX * 0.65,
        this.pos.y + 1.36,
        this.pos.z + fwdZ * 0.65
      );
      OpenWorldSceneManager._camLook.set(
        this.pos.x + fwdX * 14,
        this.pos.y + 1.0,
        this.pos.z + fwdZ * 14
      );
      this.camera.position.copy(OpenWorldSceneManager._camDesired);
    } else {
      const dist = this.cameraMode === 'close' ? 5.6 : 8.2;
      const height = this.cameraMode === 'close' ? 2.25 : 3.25;
      OpenWorldSceneManager._camDesired.set(
        this.pos.x - fwdX * dist,
        this.pos.y + height,
        this.pos.z - fwdZ * dist
      );
      OpenWorldSceneManager._camLook.set(
        this.pos.x + fwdX * 3.5,
        this.pos.y + 1.05,
        this.pos.z + fwdZ * 3.5
      );
      this.camera.position.lerp(OpenWorldSceneManager._camDesired, 1 - Math.exp(-7 * dt));
    }
    this.camera.lookAt(OpenWorldSceneManager._camLook);

    const targetFov = 58 + Math.min(18, speedKmh * 0.085);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4, dt);
    this.camera.updateProjectionMatrix();

    audio.updateEngine(this.rpm / this.stats.redline, this.stats.soundType, this.stats.boostBar);

    if (now - this.lastHudPush > 65) {
      this.lastHudPush = now;
      this.callbacks.onTelemetry({
        x: Math.round(this.pos.x),
        z: Math.round(this.pos.z),
        heading: this.heading,
        speedKmh: Math.round(speedKmh),
        topSpeedKmh: this.topSpeedKmh,
        rpm: Math.round(this.rpm),
        redline: this.stats.redline,
        gear: this.gear,
        boostBar: Number(((this.rpm / this.stats.redline) * this.stats.boostBar).toFixed(2)),
        fuelPct: Math.round(this.fuelPct),
        distanceKm: Number((this.distanceM / 1000).toFixed(2)),
        zeroToHundredSec: this.zthStartTime !== null ? Number(((now - this.zthStartTime) / 1000).toFixed(2)) : this.zthBest,
        zeroToHundredActive: this.zthStartTime !== null,
        driftScore: Math.round(this.driftScore),
        driftCombo: this.driftCombo,
        zoneName: this.getZoneName(),
        nearGarage: this.isNearGarage(),
        nearGasStation: this.isNearGasStation(),
        nearBarnFind: this.getNearbyBarnFind(),
        radarFlash: this.radarFlash,
        cameraMode: this.cameraMode,
        timeOfDay: this.timeOfDay,
      });
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) this.afterDraw(this.animate);
    else this.frameId = requestAnimationFrame(this.animate);
  };

  public dispose() {
    this.disposed = true;
    audio.stopEngine();
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.resizeObserver.disconnect();
    this.playerRig?.dispose();
    this.barnRigs.forEach((rig) => rig.dispose());
    this.barnRigs.clear();
    this.smokeGeo.dispose();
    this.smokeMat.dispose();
    this.dustMat.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
