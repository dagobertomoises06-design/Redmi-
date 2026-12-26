import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { InspectionMode, LightingPreset, OwnedCar } from '../types/game';
import { CarBuildRig, buildClassicCar } from './carBuilder';
import {
  createBayStripeTexture,
  createBrickWallTexture,
  createConcreteFloorTextures,
  createContactShadowTexture,
  createWallPosterTexture,
  createWorkshopSignTexture,
} from './textures';

export interface GarageSceneCallbacks {
  onSelectZone?: (zone: 'engine' | 'chassis' | 'body') => void;
}

export class GarageSceneManager {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private isSoftwareGl: boolean;
  private maxAniso: number;
  private frameId = 0;
  private disposed = false;

  private carRig: CarBuildRig | null = null;
  private carContainer = new THREE.Group();
  private contactShadow: THREE.Mesh;
  private liftGroup = new THREE.Group();
  private liftArmsGroup = new THREE.Group();

  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private rectLights: THREE.RectAreaLight[] = [];

  private mode: InspectionMode = 'showroom';
  private explodeFactor = 0;
  private liftHeight = 0;
  private hoodAngle = 0;
  private revEnergy = 0;
  private camGoalPos: THREE.Vector3 | null = null;
  private camGoalTarget: THREE.Vector3 | null = null;
  private lastTime = performance.now();

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };
  private callbacks: GarageSceneCallbacks;
  private resizeObserver: ResizeObserver;

  private static _tmpVec = new THREE.Vector3();

  constructor(container: HTMLElement, callbacks: GarageSceneCallbacks = {}) {
    this.container = container;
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
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.renderer.setSize(w, h);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#14171c');
    this.scene.fog = new THREE.Fog('#14171c', 12, 28);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 80);
    this.camera.position.set(4.9, 2.15, 5.2);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 2.6;
    this.controls.maxDistance = 11.2;
    this.controls.minPolarAngle = 0.15;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.target.set(0, 0.85, 0);
    this.controls.addEventListener('start', () => {
      this.camGoalPos = null;
      this.camGoalTarget = null;
    });

    this.setupLighting();
    this.contactShadow = this.buildGarageEnvironment();
    this.scene.add(this.carContainer);

    this.applyLightingPreset('workshop');

    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTime = performance.now();
    this.animate();
  }

  private setupLighting() {
    this.hemiLight = new THREE.HemisphereLight(0xbcd4f5, 0x3b3129, 0.65);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffe1b5, 2.4);
    this.keyLight.position.set(5.5, 7.5, 6.0);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 22;
    this.keyLight.shadow.camera.left = -6;
    this.keyLight.shadow.camera.right = 6;
    this.keyLight.shadow.camera.top = 6;
    this.keyLight.shadow.camera.bottom = -6;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x9ac4f8, 1.0);
    this.rimLight.position.set(-6, 4.5, -5.5);
    this.scene.add(this.rimLight);

    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const topPanel = new THREE.RectAreaLight(0xfff1dc, 3.2, 5.5, 2.4);
      topPanel.position.set(0, 4.6, 0.2);
      topPanel.lookAt(0, 0, 0);
      this.scene.add(topPanel);

      const sidePanel = new THREE.RectAreaLight(0xdceaff, 2.0, 4.0, 1.6);
      sidePanel.position.set(-5.2, 2.6, 1.5);
      sidePanel.lookAt(0, 0.8, 0);
      this.scene.add(sidePanel);

      this.rectLights.push(topPanel, sidePanel);
    }
  }

  private buildGarageEnvironment(): THREE.Mesh {
    // Concrete floor
    const { map: floorMap, roughnessMap: floorRough } = createConcreteFloorTextures(this.maxAniso);
    const floorGeo = new THREE.PlaneGeometry(24, 24);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorMap,
      roughnessMap: floorRough,
      roughness: 0.72,
      metalness: 0.14,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Checkered safety bay mat beneath car
    const bayTex = createBayStripeTexture(this.maxAniso);
    const bayGeo = new THREE.PlaneGeometry(4.0, 6.2);
    const bayMat = new THREE.MeshStandardMaterial({
      map: bayTex,
      roughness: 0.65,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const bay = new THREE.Mesh(bayGeo, bayMat);
    bay.rotation.x = -Math.PI / 2;
    bay.position.y = 0.008;
    bay.receiveShadow = true;
    this.scene.add(bay);

    // Contact shadow plane
    const csTex = createContactShadowTexture();
    const csGeo = new THREE.PlaneGeometry(3.2, 6.0);
    const csMat = new THREE.MeshBasicMaterial({
      map: csTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.68,
    });
    const csMesh = new THREE.Mesh(csGeo, csMat);
    csMesh.rotation.x = -Math.PI / 2;
    csMesh.position.y = 0.015;
    this.scene.add(csMesh);

    // Brick workshop walls
    const brickTex = createBrickWallTexture(this.maxAniso);
    const wallMat = new THREE.MeshStandardMaterial({
      map: brickTex,
      roughness: 0.88,
      metalness: 0.04,
    });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(16, 6.2, 0.3), wallMat);
    backWall.position.set(0, 3.1, -6.5);
    backWall.receiveShadow = true;
    this.scene.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 6.2, 16), wallMat);
    leftWall.position.set(-7.8, 3.1, 0);
    leftWall.receiveShadow = true;
    this.scene.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 6.2, 16), wallMat);
    rightWall.position.set(7.8, 3.1, 0);
    rightWall.receiveShadow = true;
    this.scene.add(rightWall);

    // Workshop main sign on back wall
    const signTex = createWorkshopSignTexture(this.maxAniso);
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      emissive: 0x332410,
      emissiveMap: signTex,
      emissiveIntensity: 0.45,
      roughness: 0.35,
    });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.1, 0.12), signMat);
    sign.position.set(0, 4.15, -6.28);
    this.scene.add(sign);

    // Vintage wall posters
    const posters = [
      { title: 'TURBO LAB', sub: 'PRESSÃO & MAPA', accent: '#d96226', x: -4.2 },
      { title: 'CLÁSSICOS', sub: 'PEÇAS ORIGINAIS', accent: '#d49428', x: 4.2 },
    ];
    posters.forEach((p) => {
      const pt = createWallPosterTexture(p.title, p.sub, p.accent, this.maxAniso);
      const pm = new THREE.Mesh(
        new THREE.PlaneGeometry(1.4, 1.75),
        new THREE.MeshStandardMaterial({ map: pt, roughness: 0.55 })
      );
      pm.position.set(p.x, 2.7, -6.32);
      this.scene.add(pm);
    });

    // Overhead steel trusses + fluorescent shop light tubes
    const beamMat = new THREE.MeshStandardMaterial({ color: 0x22262d, metalness: 0.65, roughness: 0.48 });
    const tubeMat = new THREE.MeshStandardMaterial({
      color: 0xfff3dc,
      emissive: 0xffe4b5,
      emissiveIntensity: 2.0,
      roughness: 0.2,
    });
    [-3.5, 0, 3.5].forEach((z) => {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(15.6, 0.18, 0.2), beamMat);
      beam.position.set(0, 5.1, z);
      this.scene.add(beam);

      [-2.2, 2.2].forEach((x) => {
        const fixture = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.28), beamMat);
        fixture.position.set(x, 4.82, z);
        const tube = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.04, 0.12), tubeMat);
        tube.position.set(x, 4.76, z);
        this.scene.add(fixture, tube);
      });
    });

    // Hydraulic two-post lift
    const postMat = new THREE.MeshStandardMaterial({ color: 0x25496e, metalness: 0.52, roughness: 0.38 });
    const armMat = new THREE.MeshStandardMaterial({ color: 0x1b1e24, metalness: 0.7, roughness: 0.42 });
    [-1.75, 1.75].forEach((x) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.4, 0.24), postMat);
      post.position.set(x, 1.7, 0);
      post.castShadow = true;
      post.receiveShadow = true;
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.56), armMat);
      base.position.set(x, 0.03, 0);
      this.liftGroup.add(post, base);
    });
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.16, 0.22), postMat);
    topBar.position.set(0, 3.35, 0);
    this.liftGroup.add(topBar);

    // Lift arms (rise vertically with car)
    [-1, 1].forEach((sx) => {
      [-0.85, 0.85].forEach((sz) => {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.08, 0.14), armMat);
        arm.position.set(sx * 1.18, 0.06, sz * 0.72);
        arm.rotation.y = sx * sz * -0.42;
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.04, 12), new THREE.MeshStandardMaterial({ color: 0xd49428, roughness: 0.6 }));
        pad.position.set(sx * 0.78, 0.11, sz * 0.92);
        this.liftArmsGroup.add(arm, pad);
      });
    });
    this.liftGroup.add(this.liftArmsGroup);
    this.scene.add(this.liftGroup);

    // Back-wall workbench & red tool chest
    const redChestMat = new THREE.MeshStandardMaterial({ color: 0x9e2320, metalness: 0.45, roughness: 0.34 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4d32, roughness: 0.78, metalness: 0.02 });
    const chest = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.05, 0.56), redChestMat);
    chest.position.set(-4.6, 0.525, -5.85);
    chest.castShadow = true;
    chest.receiveShadow = true;
    this.scene.add(chest);
    for (let i = 0; i < 4; i++) {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.025, 0.04), new THREE.MeshStandardMaterial({ color: 0xd5d8de, metalness: 0.9, roughness: 0.2 }));
      handle.position.set(-4.6, 0.25 + i * 0.22, -5.55);
      this.scene.add(handle);
    }

    const benchTop = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, 0.78), woodMat);
    benchTop.position.set(0, 0.94, -5.9);
    const benchLegs = [
      [-1.5, -5.6],
      [1.5, -5.6],
      [-1.5, -6.2],
      [1.5, -6.2],
    ];
    benchLegs.forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.92, 0.08), armMat);
      leg.position.set(lx, 0.46, lz);
      this.scene.add(leg);
    });
    this.scene.add(benchTop);

    // Oil drums (right back corner)
    const drumMatA = new THREE.MeshStandardMaterial({ color: 0x2c4b66, metalness: 0.42, roughness: 0.46 });
    const drumMatB = new THREE.MeshStandardMaterial({ color: 0xb87a24, metalness: 0.4, roughness: 0.48 });
    [
      { x: 5.2, z: -5.4, mat: drumMatA },
      { x: 5.95, z: -5.65, mat: drumMatB },
    ].forEach((d) => {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.92, 18), d.mat);
      drum.position.set(d.x, 0.46, d.z);
      drum.castShadow = true;
      this.scene.add(drum);
    });

    // Stack of spare tires (left back corner)
    const spareTireMat = new THREE.MeshStandardMaterial({ color: 0x1b1c20, roughness: 0.88, metalness: 0.05 });
    for (let i = 0; i < 4; i++) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.10, 10, 20), spareTireMat);
      t.rotation.x = Math.PI / 2;
      t.position.set(-5.85, 0.10 + i * 0.20, -4.6);
      t.castShadow = true;
      this.scene.add(t);
    }

    return csMesh;
  }

  public applyLightingPreset(preset: LightingPreset) {
    if (preset === 'workshop') {
      this.scene.background = new THREE.Color('#14171c');
      this.scene.fog = new THREE.Fog('#14171c', 12, 28);
      this.keyLight.color.setHex(0xffe1b5);
      this.keyLight.intensity = 2.4;
      this.keyLight.position.set(5.5, 7.5, 6.0);
      this.hemiLight.color.setHex(0xbcd4f5);
      this.hemiLight.groundColor.setHex(0x3b3129);
      this.hemiLight.intensity = 0.65;
      this.rimLight.color.setHex(0x9ac4f8);
      this.rimLight.intensity = 1.0;
      this.renderer.toneMappingExposure = 1.12;
      this.rectLights.forEach((l, i) => (l.intensity = i === 0 ? 3.2 : 2.0));
    } else if (preset === 'golden') {
      this.scene.background = new THREE.Color('#211a14');
      this.scene.fog = new THREE.Fog('#211a14', 11, 26);
      this.keyLight.color.setHex(0xffb86b);
      this.keyLight.intensity = 2.9;
      this.keyLight.position.set(7.5, 4.2, 4.5);
      this.hemiLight.color.setHex(0xffdfc2);
      this.hemiLight.groundColor.setHex(0x332216);
      this.hemiLight.intensity = 0.58;
      this.rimLight.color.setHex(0x8bb6e8);
      this.rimLight.intensity = 0.9;
      this.renderer.toneMappingExposure = 1.16;
      this.rectLights.forEach((l, i) => (l.intensity = i === 0 ? 2.4 : 1.6));
    } else {
      // Night moody garage
      this.scene.background = new THREE.Color('#0c0f15');
      this.scene.fog = new THREE.Fog('#0c0f15', 10, 24);
      this.keyLight.color.setHex(0xffd08a);
      this.keyLight.intensity = 1.7;
      this.keyLight.position.set(4.5, 6.5, 4.5);
      this.hemiLight.color.setHex(0x6c88b8);
      this.hemiLight.groundColor.setHex(0x1b1c20);
      this.hemiLight.intensity = 0.36;
      this.rimLight.color.setHex(0x7ab4ff);
      this.rimLight.intensity = 1.35;
      this.renderer.toneMappingExposure = 1.04;
      this.rectLights.forEach((l, i) => (l.intensity = i === 0 ? 2.6 : 1.8));
    }
  }

  public setCar(car: OwnedCar) {
    if (this.carRig) {
      this.carContainer.remove(this.carRig.root);
      this.carRig.dispose();
      this.carRig = null;
    }
    this.carRig = buildClassicCar(car, this.maxAniso, this.isSoftwareGl);
    this.carContainer.add(this.carRig.root);
  }

  public setInspectionMode(mode: InspectionMode) {
    this.mode = mode;
    const isRear = this.carRig?.isRearEngine ?? false;
    if (mode === 'showroom') {
      this.camGoalPos = new THREE.Vector3(5.2, 2.0, 5.5);
      this.camGoalTarget = new THREE.Vector3(0, 0.25, 0);
    } else if (mode === 'engine') {
      this.camGoalPos = isRear ? new THREE.Vector3(2.3, 2.15, -4.3) : new THREE.Vector3(2.3, 2.15, 4.3);
      this.camGoalTarget = isRear ? new THREE.Vector3(0, 0.55, -1.1) : new THREE.Vector3(0, 0.55, 1.1);
    } else if (mode === 'lift') {
      this.camGoalPos = new THREE.Vector3(4.8, 1.05, 4.1);
      this.camGoalTarget = new THREE.Vector3(0, 0.95, 0);
    } else if (mode === 'exploded') {
      this.camGoalPos = new THREE.Vector3(6.6, 2.9, 6.6);
      this.camGoalTarget = new THREE.Vector3(0, 0.72, 0);
    }
  }

  public setCameraPreset(preset: 'front34' | 'rear34' | 'side' | 'top') {
    if (preset === 'front34') {
      this.camGoalPos = new THREE.Vector3(5.2, 2.0, 5.5);
      this.camGoalTarget = new THREE.Vector3(0, 0.25, 0);
    } else if (preset === 'rear34') {
      this.camGoalPos = new THREE.Vector3(-5.2, 2.0, -5.4);
      this.camGoalTarget = new THREE.Vector3(0, 0.25, 0);
    } else if (preset === 'side') {
      this.camGoalPos = new THREE.Vector3(6.8, 1.35, 0.05);
      this.camGoalTarget = new THREE.Vector3(0, 0.25, 0);
    } else {
      this.camGoalPos = new THREE.Vector3(0.1, 7.2, 2.6);
      this.camGoalTarget = new THREE.Vector3(0, 0.2, 0);
    }
  }

  public triggerRevBurst(intensity = 1.0) {
    this.revEnergy = Math.max(this.revEnergy, intensity);
  }

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (!this.carRig || !this.callbacks.onSelectZone) return;
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (Math.hypot(dx, dy) > 6) return; // Dragged camera, not a click

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const hits = this.raycaster.intersectObjects(this.carRig.clickableMeshes, false);
    if (hits.length > 0) {
      const zone = hits[0].object.userData.partZone as 'engine' | 'chassis' | 'body' | undefined;
      if (zone) this.callbacks.onSelectZone(zone);
    }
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

    // Smoothly interpolate inspection animations
    const targetLift = this.mode === 'lift' ? 1.18 : 0;
    const targetExplode = this.mode === 'exploded' ? 1 : 0;
    const targetHood = this.mode === 'engine' ? 1 : 0;

    this.liftHeight = THREE.MathUtils.damp(this.liftHeight, targetLift, 5, dt);
    this.explodeFactor = THREE.MathUtils.damp(this.explodeFactor, targetExplode, 5, dt);
    this.hoodAngle = THREE.MathUtils.damp(this.hoodAngle, targetHood, 5.5, dt);

    this.carContainer.position.y = this.liftHeight;
    this.liftArmsGroup.position.y = this.liftHeight;

    // Contact shadow softens as car rises on hydraulic lift
    const csMat = this.contactShadow.material as THREE.MeshBasicMaterial;
    csMat.opacity = THREE.MathUtils.clamp(0.68 - this.liftHeight * 0.34, 0.22, 0.68);
    const csScale = 1 + this.liftHeight * 0.14;
    this.contactShadow.scale.set(csScale, csScale, 1);

    // Update car parts (hood/trunk open, explode offsets, rev shake & exhaust flames)
    if (this.carRig) {
      if (this.carRig.isRearEngine) {
        this.carRig.trunkPivot.rotation.x = this.hoodAngle * 0.92;
        this.carRig.hoodPivot.rotation.x = 0;
      } else {
        this.carRig.hoodPivot.rotation.x = -this.hoodAngle * 0.92;
        this.carRig.trunkPivot.rotation.x = 0;
      }

      // Exploded view damping
      this.carRig.explodeOffsets.forEach(({ base, offset }, obj) => {
        GarageSceneManager._tmpVec.copy(base).addScaledVector(offset, this.explodeFactor);
        obj.position.lerp(GarageSceneManager._tmpVec, 1 - Math.exp(-8 * dt));
      });

      // Dyno rev torque shake + spinning rear wheels + exhaust pop flames
      if (this.revEnergy > 0.01) {
        this.revEnergy = Math.max(0, this.revEnergy - dt * 0.72);
        const shake = Math.sin(now * 0.065) * 0.018 * this.revEnergy;
        this.carRig.chassisGroup.rotation.z = shake;
        this.carRig.wheelGroups.forEach((wg) => {
          if (!wg.isFront) wg.spinGroup.rotation.x += dt * 28 * this.revEnergy;
        });
        this.carRig.exhaustFlames.forEach((fl) => {
          const m = fl.material as THREE.MeshBasicMaterial;
          const flicker = Math.random() > 0.35 ? this.revEnergy : this.revEnergy * 0.2;
          m.opacity = this.revEnergy > 0.45 ? flicker * 0.85 : 0;
          fl.scale.set(0.8 + Math.random() * 0.4, 0.8 + Math.random() * 0.4, 0.7 + flicker * 0.9);
        });
      } else {
        this.carRig.chassisGroup.rotation.z = THREE.MathUtils.damp(this.carRig.chassisGroup.rotation.z, 0, 8, dt);
        this.carRig.exhaustFlames.forEach((fl) => {
          (fl.material as THREE.MeshBasicMaterial).opacity = 0;
        });
      }
    }

    // Smooth camera preset transitions
    if (this.camGoalPos && this.camGoalTarget) {
      const alpha = 1 - Math.exp(-5 * dt);
      this.camera.position.lerp(this.camGoalPos, alpha);
      this.controls.target.lerp(this.camGoalTarget, alpha);
      if (
        this.camera.position.distanceTo(this.camGoalPos) < 0.04 &&
        this.controls.target.distanceTo(this.camGoalTarget) < 0.04
      ) {
        this.camGoalPos = null;
        this.camGoalTarget = null;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.animate);
    } else {
      this.frameId = requestAnimationFrame(this.animate);
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.carRig?.dispose();
    this.controls.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
