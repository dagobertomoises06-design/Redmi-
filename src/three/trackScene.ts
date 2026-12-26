import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CAR_BLUEPRINTS,
  createDefaultTuning,
  createDefaultVisual,
  createPartsMap,
} from '../data/catalog';
import { ComputedCarStats, OwnedCar, RaceResult, TrackMode } from '../types/game';
import { audio } from '../utils/audio';
import { CarBuildRig, buildClassicCar } from './carBuilder';
import { createRoadTexture } from './textures';

export interface RaceTelemetry {
  mode: TrackMode;
  phase: 'countdown' | 'racing' | 'finished';
  countdownText: string;
  speedKmh: number;
  rpm: number;
  redline: number;
  gear: number;
  boostBar: number;
  elapsedSec: number;
  progressPct: number; // 0..100
  score: number; // drift score or rally gates hit
  driftCombo: number;
  driftActive: boolean;
  shiftHint: boolean;
  rivalProgressPct: number;
  timeRemainingSec: number;
}

export interface TrackSceneCallbacks {
  onTelemetry: (t: RaceTelemetry) => void;
  onFinish: (result: RaceResult) => void;
}

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export class TrackSceneManager {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private maxAniso: number;
  private frameId = 0;
  private disposed = false;

  private mode: TrackMode;
  private car: OwnedCar;
  private stats: ComputedCarStats;
  private callbacks: TrackSceneCallbacks;

  private playerRig!: CarBuildRig;
  private rivalRig: CarBuildRig | null = null;
  private rivalZ = 0;
  private rivalSpeed = 0;
  private rivalTargetEt = 14.2;

  private keys: Record<string, boolean> = {};
  private touchControls = { throttle: false, brake: false, left: false, right: false };

  // Physics state
  private pos = new THREE.Vector3(0, 0, 0);
  private heading = 0; // radians, 0 = +Z
  private vel = new THREE.Vector2(0, 0); // x, z
  private speedMs = 0;
  private rpm = 1000;
  private gear = 1;
  private steerAngle = 0;
  private driftScore = 0;
  private driftCombo = 1;
  private driftComboTimer = 0;
  private driftAngleDeg = 0;
  private gatesCleared = 0;
  private checkpointAngle = 0;
  private flameTimer = 0;

  // Race state
  private phase: 'countdown' | 'racing' | 'finished' = 'countdown';
  private countdownTimer = 3.2;
  private lastBeep = 4;
  private elapsedSec = 0;
  private lastTime = performance.now();
  private lastHudPush = 0;

  // Gantry lights for drag
  private treeLights: THREE.Mesh[] = [];
  private circuitGates: Array<{ x: number; z: number; passed: boolean; mesh: THREE.Mesh }> = [];
  private particles: Particle[] = [];
  private smokeGeo: THREE.SphereGeometry;
  private smokeMat: THREE.MeshBasicMaterial;
  private dustMat: THREE.MeshBasicMaterial;

  private resizeObserver: ResizeObserver;
  private static _camTarget = new THREE.Vector3();
  private static _camDesired = new THREE.Vector3();

  constructor(
    container: HTMLElement,
    mode: TrackMode,
    car: OwnedCar,
    stats: ComputedCarStats,
    callbacks: TrackSceneCallbacks
  ) {
    this.container = container;
    this.mode = mode;
    this.car = car;
    this.stats = stats;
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
    const skyHex = mode === 'rally' ? '#8c7258' : mode === 'drift' ? '#1e2532' : '#587496';
    this.scene.background = new THREE.Color(skyHex);
    this.scene.fog = new THREE.Fog(skyHex, 45, 220);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(58, w / h, 0.2, 320);

    this.smokeGeo = new THREE.SphereGeometry(0.28, 7, 7);
    this.smokeMat = new THREE.MeshBasicMaterial({ color: 0xe6e8ec, transparent: true, opacity: 0.42, depthWrite: false });
    this.dustMat = new THREE.MeshBasicMaterial({ color: 0xa8825a, transparent: true, opacity: 0.44, depthWrite: false });

    this.setupLighting();
    this.buildWorld();
    this.spawnCars();

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    audio.startEngine(this.stats.soundType);

    this.lastTime = performance.now();
    this.animate();
  }

  private setupLighting() {
    const isNight = this.mode === 'drift';
    const hemi = new THREE.HemisphereLight(isNight ? 0x6b85b3 : 0xdcebff, isNight ? 0x22201d : 0x554b3e, isNight ? 0.55 : 0.85);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(isNight ? 0xffd599 : 0xfff0d4, isNight ? 1.8 : 2.5);
    sun.position.set(35, 55, 25);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -40;
    sun.shadow.camera.right = 40;
    sun.shadow.camera.top = 40;
    sun.shadow.camera.bottom = -40;
    this.scene.add(sun);
  }

  private buildWorld() {
    const isDirt = this.mode === 'rally';
    const groundColor = isDirt ? 0x6e5438 : this.mode === 'drift' ? 0x20242a : 0x3b4d37;
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(600, 600),
      new THREE.MeshStandardMaterial({ color: groundColor, roughness: 0.94 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const roadTex = createRoadTexture(isDirt, this.maxAniso);

    if (this.mode === 'drag') {
      roadTex.repeat.set(1, 28);
      const track = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 480),
        new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.86 })
      );
      track.rotation.x = -Math.PI / 2;
      track.position.set(0, 0.02, 220);
      track.receiveShadow = true;
      this.scene.add(track);

      // Guardrails & distance boards
      const railMat = new THREE.MeshStandardMaterial({ color: 0xbac0c9, metalness: 0.65, roughness: 0.42 });
      [-7.4, 7.4].forEach((x) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.85, 480), railMat);
        rail.position.set(x, 0.425, 220);
        this.scene.add(rail);
      });

      // Start Gantry + Christmas Tree lights
      const postMat = new THREE.MeshStandardMaterial({ color: 0x22262d, metalness: 0.6, roughness: 0.4 });
      const treeBox = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.5, 0.4), postMat);
      treeBox.position.set(0, 1.35, 10);
      this.scene.add(treeBox);

      const colors = [0xf59e0b, 0xf59e0b, 0xf59e0b, 0x22c55e];
      colors.forEach((col, i) => {
        const bulb = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 12, 12),
          new THREE.MeshStandardMaterial({ color: 0x2a2d32, emissive: col, emissiveIntensity: 0.05 })
        );
        bulb.position.set(0, 2.2 - i * 0.42, 9.75);
        this.scene.add(bulb);
        this.treeLights.push(bulb);
      });

      // Finish arch at 402m
      const finishMat = new THREE.MeshStandardMaterial({ color: 0xd49428, roughness: 0.45 });
      const fBar = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.8, 0.8), finishMat);
      fBar.position.set(0, 5.2, 402);
      const fL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.4, 0.5), postMat);
      fL.position.set(-7.3, 2.7, 402);
      const fR = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.4, 0.5), postMat);
      fR.position.set(7.3, 2.7, 402);
      this.scene.add(fBar, fL, fR);

      // Trees/poles alongside strip for rich speed sense
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x454952, metalness: 0.6, roughness: 0.4 });
      for (let z = 0; z <= 420; z += 30) {
        [-10, 10].forEach((x) => {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 6.2, 6), poleMat);
          pole.position.set(x, 3.1, z);
          this.scene.add(pole);
        });
      }
    } else if (this.mode === 'circuit' || this.mode === 'rally') {
      // Ring track radius 65m
      const R = 65;
      const trackW = isDirt ? 14 : 15;
      const ringGeo = new THREE.RingGeometry(R - trackW / 2, R + trackW / 2, 72);
      ringGeo.rotateX(-Math.PI / 2);
      roadTex.repeat.set(1, 1);
      const ringMat = new THREE.MeshStandardMaterial({
        color: isDirt ? 0x85603e : 0x262930,
        roughness: 0.9,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 0.03;
      ring.receiveShadow = true;
      this.scene.add(ring);

      // Curbs / rally markers around ring
      const count = 48;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const cMat = new THREE.MeshStandardMaterial({
          color: isDirt
            ? i % 2 === 0 ? 0xd97706 : 0xf4f4f0
            : i % 2 === 0 ? 0xb92d25 : 0xeef0f3,
          roughness: 0.75,
        });
        [R - trackW / 2 - 0.6, R + trackW / 2 + 0.6].forEach((rad) => {
          const m = new THREE.Mesh(new THREE.BoxGeometry(1.1, isDirt ? 0.55 : 0.25, 3.2), cMat);
          m.position.set(Math.cos(a) * rad, isDirt ? 0.28 : 0.12, Math.sin(a) * rad);
          m.rotation.y = -a;
          this.scene.add(m);
        });
      }

      // 8 Checkpoint / Slalom Gates
      const gateCount = 8;
      for (let i = 1; i <= gateCount; i++) {
        const a = (i / gateCount) * Math.PI * 2;
        const gx = Math.cos(a) * R;
        const gz = Math.sin(a) * R;
        const gMat = new THREE.MeshStandardMaterial({
          color: i === gateCount ? 0x22c55e : 0xe59a2b,
          emissive: i === gateCount ? 0x16a34a : 0x996314,
          emissiveIntensity: 0.55,
          transparent: true,
          opacity: 0.45,
        });
        const gMesh = new THREE.Mesh(new THREE.BoxGeometry(trackW, 4.2, 0.4), gMat);
        gMesh.position.set(gx, 2.1, gz);
        gMesh.rotation.y = -a;
        this.scene.add(gMesh);
        this.circuitGates.push({ x: gx, z: gz, passed: false, mesh: gMesh });
      }

      // Scenery trees around track
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4d3a27, roughness: 0.95 });
      const leafMat = new THREE.MeshStandardMaterial({ color: isDirt ? 0x5c6838 : 0x2d4c32, roughness: 0.9 });
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        const rad = i % 2 === 0 ? R + 22 : R - 22;
        const tx = Math.cos(a) * rad;
        const tz = Math.sin(a) * rad;
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 3.2, 6), trunkMat);
        trunk.position.set(tx, 1.6, tz);
        const crown = new THREE.Mesh(new THREE.ConeGeometry(2.6, 5.5, 7), leafMat);
        crown.position.set(tx, 5.2, tz);
        this.scene.add(trunk, crown);
      }
    } else {
      // Drift arena
      const pad = new THREE.Mesh(
        new THREE.CircleGeometry(78, 64),
        new THREE.MeshStandardMaterial({ color: 0x262a31, roughness: 0.78 })
      );
      pad.rotation.x = -Math.PI / 2;
      pad.position.y = 0.02;
      pad.receiveShadow = true;
      this.scene.add(pad);

      // Painted drift rings
      [18, 36, 56].forEach((r, idx) => {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(r - 0.35, r + 0.35, 64),
          new THREE.MeshBasicMaterial({ color: idx === 1 ? 0xe59a2b : 0xd4d7dc, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.03;
        this.scene.add(ring);
      });

      // Drift cones & barrier pylons
      const coneMat = new THREE.MeshStandardMaterial({ color: 0xe8590c, roughness: 0.65 });
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.1, 8), coneMat);
        cone.position.set(Math.cos(a) * 26, 0.55, Math.sin(a) * 26);
        this.scene.add(cone);
      }
      const lampMat = new THREE.MeshStandardMaterial({ color: 0x3b4048, metalness: 0.6, roughness: 0.4 });
      const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd580 });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 10, 6), lampMat);
        p.position.set(Math.cos(a) * 74, 5, Math.sin(a) * 74);
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 8), bulbMat);
        b.position.set(Math.cos(a) * 74, 10.2, Math.sin(a) * 74);
        this.scene.add(p, b);
      }
    }
  }

  private spawnCars() {
    this.playerRig = buildClassicCar(this.car, this.maxAniso, this.isSoftwareGl);
    this.scene.add(this.playerRig.root);

    if (this.mode === 'drag') {
      this.pos.set(-3.2, 0, 0);
      this.heading = 0;

      // Pick a competitive rival blueprint
      const rivalBp = CAR_BLUEPRINTS[Math.floor(Math.random() * CAR_BLUEPRINTS.length)];
      const rivalCar: OwnedCar = {
        uid: 'rival_ai',
        blueprintId: rivalBp.id,
        mileageKm: 50000,
        purchasePrice: 0,
        parts: createPartsMap(78, 95),
        tuning: createDefaultTuning(),
        visual: {
          ...createDefaultVisual(rivalBp),
          paintColor: '#d97706',
          livery: 'stripes',
          secondaryColor: '#15171b',
        },
      };
      this.rivalRig = buildClassicCar(rivalCar, this.maxAniso, this.isSoftwareGl);
      this.rivalRig.root.position.set(3.2, 0, 0);
      this.scene.add(this.rivalRig.root);
      this.rivalTargetEt = Math.max(9.2, this.stats.quarterMileEt + (Math.random() * 1.4 - 0.55));
    } else if (this.mode === 'circuit' || this.mode === 'rally') {
      this.pos.set(65, 0, 0);
      this.heading = 0; // tangent facing +Z along ring
    } else {
      this.pos.set(0, 0, -24);
      this.heading = 0;
    }

    this.playerRig.root.position.copy(this.pos);
    this.playerRig.root.rotation.y = this.heading;
  }

  public setTouchInput(key: 'throttle' | 'brake' | 'left' | 'right', active: boolean) {
    this.touchControls[key] = active;
  }

  public shiftUp() {
    if (this.phase !== 'racing') return;
    if (this.gear < 5) {
      this.gear += 1;
      this.rpm = Math.max(this.stats.redline * 0.55, this.rpm * 0.68);
      this.flameTimer = 0.22;
      audio.playShiftPop();
    }
  }

  public restart() {
    this.phase = 'countdown';
    this.countdownTimer = 3.2;
    this.lastBeep = 4;
    this.elapsedSec = 0;
    this.speedMs = 0;
    this.vel.set(0, 0);
    this.rpm = 1000;
    this.gear = 1;
    this.driftScore = 0;
    this.driftCombo = 1;
    this.driftComboTimer = 0;
    this.gatesCleared = 0;
    this.checkpointAngle = 0;
    this.rivalZ = 0;
    this.rivalSpeed = 0;
    this.circuitGates.forEach((g) => {
      g.passed = false;
      (g.mesh.material as THREE.MeshStandardMaterial).opacity = 0.45;
    });
    if (this.mode === 'drag') {
      this.pos.set(-3.2, 0, 0);
      this.heading = 0;
      if (this.rivalRig) this.rivalRig.root.position.set(3.2, 0, 0);
    } else if (this.mode === 'circuit' || this.mode === 'rally') {
      this.pos.set(65, 0, 0);
      this.heading = 0;
    } else {
      this.pos.set(0, 0, -24);
      this.heading = 0;
    }
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    this.keys[e.code] = true;
    if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'KeyE') {
      if (this.mode === 'drag') {
        e.preventDefault();
        this.shiftUp();
      }
    }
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

  private spawnSmoke(x: number, z: number, isDirt: boolean) {
    if (this.particles.length > 42) return;
    const mat = (isDirt ? this.dustMat : this.smokeMat).clone();
    const mesh = new THREE.Mesh(this.smokeGeo, mat);
    mesh.position.set(x + (Math.random() - 0.5) * 0.4, 0.22, z + (Math.random() - 0.5) * 0.4);
    mesh.scale.setScalar(0.6 + Math.random() * 0.6);
    this.scene.add(mesh);
    this.particles.push({
      mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * 1.6, 0.9 + Math.random() * 0.8, (Math.random() - 0.5) * 1.6),
      life: 0,
      maxLife: 0.75 + Math.random() * 0.45,
    });
  }

  private finishRace(won: boolean, medal: RaceResult['medal'], primaryLabel: string, primaryValue: string, secondaryLabel: string, secondaryValue: string, rewardCash: number, rewardXp: number) {
    this.phase = 'finished';
    audio.playSuccessChime();
    this.callbacks.onFinish({
      mode: this.mode,
      won,
      medal,
      primaryLabel,
      primaryValue,
      secondaryLabel,
      secondaryValue,
      rewardCash,
      rewardXp,
      isNewRecord: false,
    });
  }

  private updateDragLights() {
    if (this.treeLights.length < 4) return;
    const setBulb = (i: number, on: boolean) => {
      const m = this.treeLights[i].material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = on ? 3.5 : 0.05;
    };
    if (this.phase === 'countdown') {
      setBulb(0, this.countdownTimer < 2.6);
      setBulb(1, this.countdownTimer < 1.8);
      setBulb(2, this.countdownTimer < 1.0);
      setBulb(3, false);
    } else if (this.phase === 'racing') {
      setBulb(0, false);
      setBulb(1, false);
      setBulb(2, false);
      setBulb(3, true);
    }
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

    if (this.phase === 'countdown') {
      this.countdownTimer -= dt;
      const b = Math.ceil(this.countdownTimer);
      if (b < this.lastBeep && b >= 1 && b <= 3) {
        this.lastBeep = b;
        audio.playBeep(520, 0.14);
      }
      if (throttle) {
        this.rpm = THREE.MathUtils.damp(this.rpm, this.stats.redline * 0.72, 6, dt);
      } else {
        this.rpm = THREE.MathUtils.damp(this.rpm, 1100, 6, dt);
      }
      if (this.countdownTimer <= 0) {
        this.phase = 'racing';
        audio.playBeep(880, 0.25);
        this.flameTimer = 0.18;
      }
    } else if (this.phase === 'racing') {
      this.elapsedSec += dt;

      const maxSpeedMs = this.stats.topSpeed / 3.6;
      const powerAccel = (this.stats.hp / Math.max(700, this.stats.weight)) * 34.0 * (this.mode === 'rally' ? (0.85 + this.stats.rallyRating / 250) : 1);

      if (this.mode === 'drag') {
        const gearMult = [1.35, 1.05, 0.85, 0.7, 0.58][this.gear - 1] ?? 0.58;
        const speedPerGear = maxSpeedMs * ([0.22, 0.42, 0.62, 0.82, 1.08][this.gear - 1] ?? 1.0);
        const effThrottle = throttle || true; // In drag mode auto-help or player W/Up
        const actualThrottle = this.keys['KeyS'] || this.keys['ArrowDown'] ? false : (throttle || effThrottle);
        if (actualThrottle) {
          const rpmRatio = this.speedMs / Math.max(10, speedPerGear);
          const overRevPenalty = rpmRatio > 1.02 ? 0.28 : 1.0;
          this.speedMs = Math.min(maxSpeedMs, this.speedMs + powerAccel * gearMult * overRevPenalty * dt);
          this.rpm = THREE.MathUtils.clamp(rpmRatio * this.stats.redline, 1200, this.stats.redline * 1.02);
          // Soft auto-shift warning or auto-shift slightly late if player doesn't press Space
          if (rpmRatio >= 1.06 && this.gear < 5) {
            this.shiftUp();
          }
        }
        this.pos.z += this.speedMs * dt;
        if (this.speedMs > 4 && this.speedMs < 24 && Math.random() < 0.45) {
          this.spawnSmoke(this.pos.x - 0.6, this.pos.z - 1.7, false);
          this.spawnSmoke(this.pos.x + 0.6, this.pos.z - 1.7, false);
        }

        // Rival AI acceleration profile
        const rivalMaxMs = 402 / (this.rivalTargetEt * 0.68);
        const rivalAccel = rivalMaxMs / (this.rivalTargetEt * 0.46);
        this.rivalSpeed = Math.min(rivalMaxMs, this.rivalSpeed + rivalAccel * dt);
        this.rivalZ += this.rivalSpeed * dt;
        if (this.rivalRig) {
          this.rivalRig.root.position.z = this.rivalZ;
          this.rivalRig.wheelGroups.forEach((wg) => (wg.spinGroup.rotation.x += this.rivalSpeed * dt * 3));
        }

        if (this.pos.z >= 402) {
          const won = this.pos.z >= this.rivalZ;
          const et = this.elapsedSec.toFixed(2);
          const trap = Math.round(this.speedMs * 3.6);
          const medal: RaceResult['medal'] =
            this.elapsedSec <= 11.2 ? 'Ouro' : this.elapsedSec <= 13.5 ? 'Prata' : 'Bronze';
          this.finishRace(
            won,
            won ? (medal === 'Bronze' ? 'Prata' : medal) : 'Bronze',
            'Tempo 402m',
            `${et}s`,
            'Velocidade Final',
            `${trap} km/h`,
            won ? 3200 + (medal === 'Ouro' ? 1800 : 0) : 950,
            won ? 210 : 90
          );
        }
      } else {
        // Free-steering physics for Circuit / Drift / Rally
        const steerInput = (left ? 1 : 0) - (right ? 1 : 0);
        this.steerAngle = THREE.MathUtils.damp(this.steerAngle, steerInput * 0.55, 8, dt);

        const forwardX = Math.sin(this.heading);
        const forwardZ = Math.cos(this.heading);

        const accel = throttle ? powerAccel * 0.72 : brake ? -16 : 0;
        this.vel.x += forwardX * accel * dt;
        this.vel.y += forwardZ * accel * dt;

        // Lateral grip vs drift slip
        const rightX = Math.cos(this.heading);
        const rightZ = -Math.sin(this.heading);
        const fwdSpeed = this.vel.x * forwardX + this.vel.y * forwardZ;
        const latSpeed = this.vel.x * rightX + this.vel.y * rightZ;

        const baseGrip =
          this.mode === 'drift'
            ? Math.max(1.8, 3.6 - this.stats.driftRating * 0.015)
            : this.mode === 'rally'
            ? 2.8 + this.stats.rallyRating * 0.025
            : 4.5 + this.stats.handling * 0.032;

        const newLat = latSpeed * Math.exp(-baseGrip * dt);
        const drag = Math.exp(-0.42 * dt);
        const newFwd = THREE.MathUtils.clamp(fwdSpeed * drag, -14, maxSpeedMs * 0.9);

        this.vel.x = forwardX * newFwd + rightX * newLat;
        this.vel.y = forwardZ * newFwd + rightZ * newLat;

        // Steering rotation scaled by speed
        const speedNorm = Math.min(1, Math.abs(newFwd) / 10);
        const turnRate = (this.mode === 'drift' ? 2.15 : 1.75) * (newFwd >= 0 ? 1 : -1);
        this.heading += this.steerAngle * turnRate * speedNorm * dt;

        this.pos.x += this.vel.x * dt;
        this.pos.z += this.vel.y * dt;
        this.speedMs = Math.hypot(this.vel.x, this.vel.y);
        this.rpm = THREE.MathUtils.clamp(1200 + (this.speedMs / maxSpeedMs) * this.stats.redline * 0.96, 1100, this.stats.redline);
        this.gear = Math.min(5, Math.max(1, Math.floor((this.speedMs / maxSpeedMs) * 5) + 1));

        // Slip angle & smoke
        this.driftAngleDeg =
          this.speedMs > 5
            ? Math.abs(THREE.MathUtils.radToDeg(Math.atan2(latSpeed, Math.max(2, Math.abs(fwdSpeed)))))
            : 0;

        if ((this.driftAngleDeg > 11 || this.mode === 'rally') && this.speedMs > 6 && Math.random() < 0.5) {
          this.spawnSmoke(this.pos.x - forwardX * 1.4, this.pos.z - forwardZ * 1.4, this.mode === 'rally');
        }

        if (this.mode === 'drift') {
          // Keep inside arena
          const dist = Math.hypot(this.pos.x, this.pos.z);
          if (dist > 72) {
            const ang = Math.atan2(this.pos.z, this.pos.x);
            this.pos.x = Math.cos(ang) * 72;
            this.pos.z = Math.sin(ang) * 72;
            this.vel.multiplyScalar(0.6);
          }
          if (this.driftAngleDeg > 12 && this.speedMs > 7) {
            this.driftComboTimer = 2.0;
            const mult = 1 + this.stats.driftRating / 95;
            this.driftScore += this.driftAngleDeg * this.speedMs * 0.48 * mult * this.driftCombo * dt;
            if (this.driftScore > 1800 && this.driftCombo < 2) this.driftCombo = 2;
            if (this.driftScore > 5500 && this.driftCombo < 3) this.driftCombo = 3;
            if (this.driftScore > 11000 && this.driftCombo < 4) this.driftCombo = 4;
          } else {
            this.driftComboTimer -= dt;
            if (this.driftComboTimer <= 0) this.driftCombo = 1;
          }

          if (this.elapsedSec >= 40) {
            const finalScore = Math.round(this.driftScore);
            const medal: RaceResult['medal'] =
              finalScore >= 9000 ? 'Ouro' : finalScore >= 4500 ? 'Prata' : 'Bronze';
            this.finishRace(
              finalScore >= 2000,
              medal,
              'Pontuação Drift',
              `${finalScore.toLocaleString('pt-BR')} pts`,
              'Combo Máximo',
              `${this.driftCombo}x`,
              medal === 'Ouro' ? 4500 : medal === 'Prata' ? 2800 : 1200,
              medal === 'Ouro' ? 260 : 150
            );
          }
        } else {
          // Circuit / Rally ring boundary + checkpoint gates
          const d = Math.hypot(this.pos.x, this.pos.z);
          if (d < 50 || d > 80) {
            const ang = Math.atan2(this.pos.z, this.pos.x);
            const clamped = THREE.MathUtils.clamp(d, 50, 80);
            this.pos.x = Math.cos(ang) * clamped;
            this.pos.z = Math.sin(ang) * clamped;
            this.vel.multiplyScalar(0.75);
          }
          // Check gates sequentially
          const nextGate = this.circuitGates[this.gatesCleared];
          if (nextGate) {
            const gd = Math.hypot(this.pos.x - nextGate.x, this.pos.z - nextGate.z);
            if (gd < 12) {
              nextGate.passed = true;
              (nextGate.mesh.material as THREE.MeshStandardMaterial).opacity = 0.08;
              this.gatesCleared += 1;
              audio.playBeep(760, 0.09);
            }
          }
          if (this.gatesCleared >= this.circuitGates.length) {
            const t = this.elapsedSec.toFixed(2);
            const goldTarget = this.mode === 'rally' ? 24 : 20;
            const silverTarget = this.mode === 'rally' ? 32 : 27;
            const medal: RaceResult['medal'] =
              this.elapsedSec <= goldTarget ? 'Ouro' : this.elapsedSec <= silverTarget ? 'Prata' : 'Bronze';
            this.finishRace(
              true,
              medal,
              this.mode === 'rally' ? 'Tempo Rali' : 'Tempo Volta',
              `${t}s`,
              'Velocidade Média',
              `${Math.round((408 / this.elapsedSec) * 3.6)} km/h`,
              medal === 'Ouro' ? 4600 : medal === 'Prata' ? 2900 : 1400,
              medal === 'Ouro' ? 260 : 140
            );
          }
        }
      }
    }

    // Update drag tree bulbs
    if (this.mode === 'drag') this.updateDragLights();

    // Update player car transform & animated wheels/flames
    this.playerRig.root.position.copy(this.pos);
    if (this.mode === 'rally' && this.speedMs > 2) {
      // subtle suspension bounce on dirt
      this.playerRig.root.position.y = Math.abs(Math.sin(now * 0.018)) * 0.07;
    }
    this.playerRig.root.rotation.y = this.heading;
    this.playerRig.wheelGroups.forEach((wg) => {
      wg.spinGroup.rotation.x += this.speedMs * dt * 3.2;
      if (wg.isFront) wg.anchor.rotation.y = this.steerAngle * 0.85;
    });

    if (this.flameTimer > 0) {
      this.flameTimer -= dt;
      this.playerRig.exhaustFlames.forEach((fl) => {
        (fl.material as THREE.MeshBasicMaterial).opacity = 0.9;
      });
    } else {
      this.playerRig.exhaustFlames.forEach((fl) => {
        (fl.material as THREE.MeshBasicMaterial).opacity = 0;
      });
    }

    // Update smoke/dust particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
      } else {
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.scale.addScalar(dt * 1.4);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = 0.42 * (1 - p.life / p.maxLife);
      }
    }

    // Chase camera with dynamic FOV widening at speed
    const backX = -Math.sin(this.heading);
    const backZ = -Math.cos(this.heading);
    TrackSceneManager._camDesired.set(
      this.pos.x + backX * 7.8,
      this.pos.y + 3.05,
      this.pos.z + backZ * 7.8
    );
    TrackSceneManager._camTarget.set(
      this.pos.x - backX * 3.5,
      this.pos.y + 1.0,
      this.pos.z - backZ * 3.5
    );
    this.camera.position.lerp(TrackSceneManager._camDesired, 1 - Math.exp(-6.5 * dt));
    this.camera.lookAt(TrackSceneManager._camTarget);
    const desiredFov = 56 + Math.min(16, this.speedMs * 0.25);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, desiredFov, 4, dt);
    this.camera.updateProjectionMatrix();

    // Web Audio engine pitch
    audio.updateEngine(this.rpm / this.stats.redline, this.stats.soundType, this.stats.boostBar);

    // Push telemetry to HUD ~18fps to avoid React thrashing
    if (now - this.lastHudPush > 55) {
      this.lastHudPush = now;
      const cdText =
        this.countdownTimer > 0.2 ? String(Math.ceil(this.countdownTimer)) : 'VAI!';
      const progressPct =
        this.mode === 'drag'
          ? Math.min(100, Math.round((this.pos.z / 402) * 100))
          : this.mode === 'drift'
          ? Math.min(100, Math.round((this.elapsedSec / 40) * 100))
          : Math.min(100, Math.round((this.gatesCleared / Math.max(1, this.circuitGates.length)) * 100));

      this.callbacks.onTelemetry({
        mode: this.mode,
        phase: this.phase,
        countdownText: cdText,
        speedKmh: Math.round(this.speedMs * 3.6),
        rpm: Math.round(this.rpm),
        redline: this.stats.redline,
        gear: this.gear,
        boostBar: Number(((this.rpm / this.stats.redline) * this.stats.boostBar).toFixed(2)),
        elapsedSec: Number(this.elapsedSec.toFixed(2)),
        progressPct,
        score: Math.round(this.driftScore),
        driftCombo: this.driftCombo,
        driftActive: this.driftAngleDeg > 12 && this.speedMs > 6,
        shiftHint: this.mode === 'drag' && this.rpm / this.stats.redline > 0.85 && this.gear < 5,
        rivalProgressPct: Math.min(100, Math.round((this.rivalZ / 402) * 100)),
        timeRemainingSec: Math.max(0, Number((40 - this.elapsedSec).toFixed(1))),
      });
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.animate);
    } else {
      this.frameId = requestAnimationFrame(this.animate);
    }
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
    this.rivalRig?.dispose();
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
