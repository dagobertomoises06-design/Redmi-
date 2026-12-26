import * as THREE from 'three';
import { getBlueprint } from '../data/catalog';
import { CarGeometrySpec, OwnedCar, PaintFinish } from '../types/game';
import {
  createCarPaintTextures,
  createLicensePlateTexture,
  createNumberDecalTexture,
  createTireTreadTexture,
} from './textures';

export interface CarBuildRig {
  root: THREE.Group;
  chassisGroup: THREE.Group;
  bodyShell: THREE.Group;
  hoodPivot: THREE.Group;
  trunkPivot: THREE.Group;
  engineGroup: THREE.Group;
  frontBumperGroup: THREE.Group;
  rearBumperGroup: THREE.Group;
  spoilerGroup: THREE.Group;
  wheelGroups: Array<{
    anchor: THREE.Group;
    camberGroup: THREE.Group;
    spinGroup: THREE.Group;
    basePos: THREE.Vector3;
    isFront: boolean;
    side: number;
  }>;
  headlightMeshes: THREE.Mesh[];
  headlightSpots: THREE.PointLight[];
  brakeLightMeshes: THREE.Mesh[];
  exhaustFlames: THREE.Mesh[];
  clickableMeshes: THREE.Object3D[];
  baseGroundY: number;
  isRearEngine: boolean;
  explodeOffsets: Map<THREE.Object3D, { base: THREE.Vector3; offset: THREE.Vector3 }>;
  dispose: () => void;
}

function getFinishParams(finish: PaintFinish, rustStrength: number) {
  let metalness = 0.25;
  let roughness = 0.26;
  let clearcoat = 0.9;
  let clearcoatRoughness = 0.12;

  switch (finish) {
    case 'solid':
      metalness = 0.08;
      roughness = 0.28;
      clearcoat = 0.78;
      clearcoatRoughness = 0.14;
      break;
    case 'metallic':
      metalness = 0.62;
      roughness = 0.22;
      clearcoat = 1.0;
      clearcoatRoughness = 0.08;
      break;
    case 'pearl':
      metalness = 0.48;
      roughness = 0.18;
      clearcoat = 1.0;
      clearcoatRoughness = 0.05;
      break;
    case 'matte':
      metalness = 0.12;
      roughness = 0.68;
      clearcoat = 0.08;
      clearcoatRoughness = 0.6;
      break;
    case 'chrome':
      metalness = 0.98;
      roughness = 0.07;
      clearcoat = 1.0;
      clearcoatRoughness = 0.04;
      break;
    case 'patina':
      metalness = 0.18;
      roughness = 0.78;
      clearcoat = 0.05;
      clearcoatRoughness = 0.7;
      break;
  }

  // Blend roughness up & clearcoat down as rust increases
  if (rustStrength > 0.05) {
    roughness = THREE.MathUtils.lerp(roughness, 0.85, rustStrength * 0.75);
    clearcoat = THREE.MathUtils.lerp(clearcoat, 0.05, rustStrength * 0.85);
    metalness = THREE.MathUtils.lerp(metalness, 0.15, rustStrength * 0.6);
  }

  return { metalness, roughness, clearcoat, clearcoatRoughness };
}

function buildSilhouetteShape(spec: CarGeometrySpec): THREE.Shape {
  const halfL = spec.length * 0.5;
  const bodyH = spec.height * 0.48;
  const cStart = spec.cabinStart * halfL;
  const cEnd = spec.cabinEnd * halfL;
  const roofH = bodyH + spec.cabinHeight;
  const r = spec.wheelRadius + 0.06;

  const s = new THREE.Shape();

  // Start front bumper bottom (+X is front in local profile before rotate)
  // Using X = length (-Z is front after rotateY(Math.PI/2) or keep +Z = front)
  // Actually let profile X = Z coordinate (+X = front of car, -X = rear of car)
  const frontX = halfL;
  const rearX = -halfL;
  const lowerY = 0;

  if (spec.silhouette === 'beetle') {
    s.moveTo(rearX + 0.05, lowerY + 0.06);
    s.lineTo(frontX - 0.06, lowerY + 0.06);
    s.quadraticCurveTo(frontX + 0.08, lowerY + 0.18, frontX - 0.05, bodyH * 0.78);
    s.quadraticCurveTo(frontX - 0.48, bodyH * 1.15, frontX - 0.92, bodyH * 1.12);
    s.lineTo(cEnd + 0.04, roofH * 0.92);
    s.quadraticCurveTo(0, roofH + 0.10, cStart - 0.12, roofH * 0.90);
    s.quadraticCurveTo(rearX + 0.25, bodyH * 1.25, rearX + 0.02, bodyH * 0.66);
    s.quadraticCurveTo(rearX - 0.08, lowerY + 0.25, rearX + 0.05, lowerY + 0.06);
  } else if (spec.silhouette === 'fastback' || spec.silhouette === 'sports_euro') {
    const noseDrop = spec.silhouette === 'sports_euro' ? 0.66 : 0.84;
    s.moveTo(rearX, lowerY + 0.08);
    s.lineTo(frontX, lowerY + 0.04);
    s.lineTo(frontX + 0.04, bodyH * noseDrop);
    s.quadraticCurveTo(frontX - 0.18, bodyH * 1.02, cEnd + 0.28, bodyH * 1.05);
    s.lineTo(cEnd - 0.05, roofH);
    s.quadraticCurveTo(cStart + 0.15, roofH + 0.03, cStart - 0.25, roofH * 0.96);
    s.lineTo(rearX + 0.35, bodyH * 1.08);
    s.quadraticCurveTo(rearX - 0.04, bodyH * 1.02, rearX - 0.02, bodyH * 0.5);
    s.lineTo(rearX, lowerY + 0.08);
  } else {
    // Classic sedans / muscle / coupe
    const frontSlope = spec.silhouette === 'muscle_coupe' ? 0.98 : spec.silhouette === 'coupe_rear' ? 0.78 : 0.90;
    s.moveTo(rearX, lowerY + 0.06);
    s.lineTo(frontX, lowerY + 0.06);
    s.lineTo(frontX + 0.02, bodyH * frontSlope);
    s.lineTo(cEnd + 0.26, bodyH * 1.02);
    s.lineTo(cEnd - 0.14, roofH);
    s.lineTo(cStart + 0.12, roofH);
    s.lineTo(cStart - 0.26, bodyH * 1.04);
    s.lineTo(rearX - 0.02, bodyH * 0.90);
    s.lineTo(rearX, lowerY + 0.06);
  }

  // Note: subtle wheel arch indentations are done visually via dark arch wells + flares
  void r;
  return s;
}

function buildWheelMesh(
  radius: number,
  width: number,
  rimStyle: string,
  rimColor: string,
  caliperColor: string,
  tireTex: THREE.Texture,
  chromeMat: THREE.Material,
  darkMetalMat: THREE.Material
): { group: THREE.Group; spin: THREE.Group; disposables: Array<{ dispose: () => void }> } {
  const group = new THREE.Group();
  const spin = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // Tire (outer cylinder along X axis)
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 28, 1);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x202226,
    roughness: 0.86,
    metalness: 0.04,
    map: tireTex,
  });
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  spin.add(tire);
  disposables.push(tireGeo, tireMat);

  // Rounded sidewall torus for plush realistic tire profile
  const swGeo = new THREE.TorusGeometry(radius * 0.80, radius * 0.19, 10, 28);
  swGeo.rotateY(Math.PI / 2);
  const swOuter = new THREE.Mesh(swGeo, tireMat);
  swOuter.position.x = width * 0.29;
  const swInner = new THREE.Mesh(swGeo, tireMat);
  swInner.position.x = -width * 0.29;
  spin.add(swOuter, swInner);
  disposables.push(swGeo);

  // Rim barrel
  const rimRadius = radius * 0.62;
  const rimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(rimColor),
    metalness: rimStyle === 'hubcap' ? 0.9 : 0.78,
    roughness: rimStyle === 'hubcap' ? 0.18 : 0.28,
  });
  disposables.push(rimMat);

  const lipGeo = new THREE.CylinderGeometry(rimRadius, rimRadius, width + 0.014, 24);
  lipGeo.rotateZ(Math.PI / 2);
  const rimBarrel = new THREE.Mesh(lipGeo, darkMetalMat);
  spin.add(rimBarrel);
  disposables.push(lipGeo);

  // Deep dish outer ring
  const dishRingGeo = new THREE.TorusGeometry(rimRadius * 0.95, rimStyle === 'deep_dish' ? 0.032 : 0.02, 8, 24);
  dishRingGeo.rotateY(Math.PI / 2);
  const dishRing = new THREE.Mesh(dishRingGeo, rimStyle === 'deep_dish' ? chromeMat : rimMat);
  dishRing.position.x = width * 0.48;
  spin.add(dishRing);
  disposables.push(dishRingGeo);

  // Brake disc (rotates with wheel)
  const rotorGeo = new THREE.CylinderGeometry(rimRadius * 0.72, rimRadius * 0.72, 0.022, 20);
  rotorGeo.rotateZ(Math.PI / 2);
  const rotorMat = new THREE.MeshStandardMaterial({ color: 0x8f96a0, metalness: 0.88, roughness: 0.32 });
  const rotor = new THREE.Mesh(rotorGeo, rotorMat);
  rotor.position.x = width * 0.12;
  spin.add(rotor);
  disposables.push(rotorGeo, rotorMat);

  // Fixed brake caliper (does NOT spin)
  const calGeo = new THREE.BoxGeometry(0.055, rimRadius * 0.38, rimRadius * 0.28);
  const calMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(caliperColor),
    metalness: 0.45,
    roughness: 0.32,
  });
  const caliper = new THREE.Mesh(calGeo, calMat);
  caliper.position.set(width * 0.16, rimRadius * 0.35, -rimRadius * 0.26);
  group.add(caliper);
  disposables.push(calGeo, calMat);

  // Rim spoke styles
  const faceX = rimStyle === 'deep_dish' ? width * 0.34 : width * 0.46;
  if (rimStyle === 'hubcap') {
    const capGeo = new THREE.CylinderGeometry(rimRadius * 0.88, rimRadius * 0.92, 0.03, 24);
    capGeo.rotateZ(Math.PI / 2);
    const cap = new THREE.Mesh(capGeo, rimMat);
    cap.position.x = faceX;
    spin.add(cap);
    const domeGeo = new THREE.SphereGeometry(rimRadius * 0.42, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
    domeGeo.rotateZ(-Math.PI / 2);
    const dome = new THREE.Mesh(domeGeo, chromeMat);
    dome.position.x = faceX + 0.012;
    spin.add(dome);
    disposables.push(capGeo, domeGeo);
  } else if (rimStyle === 'rally_steel') {
    const plateGeo = new THREE.CylinderGeometry(rimRadius * 0.92, rimRadius * 0.92, 0.024, 24);
    plateGeo.rotateZ(Math.PI / 2);
    const plate = new THREE.Mesh(plateGeo, rimMat);
    plate.position.x = faceX;
    spin.add(plate);
    const holeGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.035, 8);
    holeGeo.rotateZ(Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const hole = new THREE.Mesh(holeGeo, darkMetalMat);
      hole.position.set(faceX + 0.008, Math.sin(a) * rimRadius * 0.56, Math.cos(a) * rimRadius * 0.56);
      spin.add(hole);
    }
    disposables.push(plateGeo, holeGeo);
  } else if (rimStyle === 'five_spoke' || rimStyle === 'deep_dish') {
    const spokeCount = rimStyle === 'deep_dish' ? 6 : 5;
    const spokeGeo = new THREE.BoxGeometry(0.026, rimRadius * 0.88, rimRadius * 0.22);
    for (let i = 0; i < spokeCount; i++) {
      const a = (i / spokeCount) * Math.PI * 2;
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.position.set(faceX, Math.sin(a) * rimRadius * 0.44, Math.cos(a) * rimRadius * 0.44);
      spoke.rotation.x = -a + Math.PI / 2;
      spin.add(spoke);
    }
    disposables.push(spokeGeo);
  } else {
    // BBS Mesh multi-spoke
    const spokeGeo = new THREE.BoxGeometry(0.02, rimRadius * 1.75, 0.022);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI;
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.position.x = faceX;
      spoke.rotation.x = a;
      spin.add(spoke);
    }
    const centerGeo = new THREE.CylinderGeometry(rimRadius * 0.28, rimRadius * 0.30, 0.05, 16);
    centerGeo.rotateZ(Math.PI / 2);
    const center = new THREE.Mesh(centerGeo, chromeMat);
    center.position.x = faceX + 0.01;
    spin.add(center);
    disposables.push(spokeGeo, centerGeo);
  }

  // Center lug nut cap
  const nutGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.05, 6);
  nutGeo.rotateZ(Math.PI / 2);
  const nut = new THREE.Mesh(nutGeo, chromeMat);
  nut.position.x = faceX + 0.022;
  spin.add(nut);
  disposables.push(nutGeo);

  group.add(spin);
  return { group, spin, disposables };
}

export function buildClassicCar(car: OwnedCar, maxAniso: number, isSoftwareGl: boolean): CarBuildRig {
  const bp = getBlueprint(car.blueprintId);
  const spec = bp.geometry;
  const bodyCondition = car.parts.bodywork?.condition ?? 75;
  const disposables: Array<{ dispose: () => void }> = [];
  const clickableMeshes: THREE.Object3D[] = [];
  const explodeOffsets = new Map<THREE.Object3D, { base: THREE.Vector3; offset: THREE.Vector3 }>();

  const registerExplode = (obj: THREE.Object3D, ox: number, oy: number, oz: number) => {
    explodeOffsets.set(obj, {
      base: obj.position.clone(),
      offset: new THREE.Vector3(ox, oy, oz),
    });
  };

  const tagClickable = (obj: THREE.Object3D, zone: string) => {
    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.userData.partZone = zone;
        clickableMeshes.push(child);
      }
    });
  };

  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  // Materials
  const { map: paintMap, rustStrength } = createCarPaintTextures(
    car.visual.paintColor,
    car.visual.secondaryColor,
    car.visual.paintFinish,
    car.visual.livery,
    bodyCondition,
    maxAniso
  );
  // Adjust UV scale so livery stripes wrap nicely along body width/length
  paintMap.repeat.set(0.28, 0.28);
  disposables.push(paintMap);

  const fp = getFinishParams(car.visual.paintFinish, rustStrength);
  const paintMat = new THREE.MeshPhysicalMaterial({
    map: paintMap,
    metalness: fp.metalness,
    roughness: fp.roughness,
    clearcoat: fp.clearcoat,
    clearcoatRoughness: fp.clearcoatRoughness,
  });
  const solidAccentMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(car.visual.paintColor),
    metalness: fp.metalness,
    roughness: fp.roughness,
    clearcoat: fp.clearcoat,
    clearcoatRoughness: fp.clearcoatRoughness,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe6eaf0,
    metalness: 0.96,
    roughness: 0.12,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1c1f24,
    metalness: 0.55,
    roughness: 0.48,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x16171a,
    metalness: 0.02,
    roughness: 0.88,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color().setRGB(
      0.10 + (1 - car.visual.windowTint) * 0.18,
      0.13 + (1 - car.visual.windowTint) * 0.22,
      0.16 + (1 - car.visual.windowTint) * 0.25
    ),
    metalness: 0.1,
    roughness: 0.06,
    transparent: true,
    opacity: Math.max(0.45, 0.55 + car.visual.windowTint * 0.42),
    transmission: isSoftwareGl ? 0 : Math.max(0, 0.28 - car.visual.windowTint * 0.28),
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });

  disposables.push(paintMat, solidAccentMat, chromeMat, darkMetalMat, rubberMat, glassMat);

  // Suspension offset moves chassis relative to grounded wheels
  const suspOffsetM = (car.tuning.suspensionHeight / 1000) * 1.15;
  const baseGroundY = spec.groundClearance + suspOffsetM;
  chassisGroup.position.y = Math.max(0.08, baseGroundY);

  // ==== 1. BODY SHELL ====
  const bodyShell = new THREE.Group();
  const bodyShape = buildSilhouetteShape(spec);
  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: spec.width - 0.12,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.04,
    bevelSegments: 4,
  });
  // Center along Z, then rotate so +Z is FRONT of car
  bodyGeo.translate(0, 0, -(spec.width - 0.12) / 2);
  bodyGeo.rotateY(-Math.PI / 2);
  bodyGeo.computeVertexNormals();

  const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyShell.add(bodyMesh);
  disposables.push(bodyGeo);

  // Dark underbody floorpan
  const floorGeo = new THREE.BoxGeometry(spec.width * 0.90, 0.08, spec.length * 0.92);
  const floorMesh = new THREE.Mesh(floorGeo, darkMetalMat);
  floorMesh.position.y = 0.04;
  floorMesh.receiveShadow = true;
  bodyShell.add(floorMesh);
  disposables.push(floorGeo);

  // Greenhouse / Windshield & Side Glass band
  const bodyH = spec.height * 0.48;
  const glassW = spec.width - 0.04;
  const cStartZ = spec.cabinStart * (spec.length * 0.5);
  const cEndZ = spec.cabinEnd * (spec.length * 0.5);
  const glassLen = Math.max(1.2, (cEndZ - cStartZ) * 0.86);
  const glassMidZ = (cStartZ + cEndZ) * 0.5;
  const glassH = spec.cabinHeight * 0.72;

  const sideGlassGeo = new THREE.BoxGeometry(glassW + 0.03, glassH, glassLen * 0.92);
  const sideGlass = new THREE.Mesh(sideGlassGeo, glassMat);
  sideGlass.position.set(0, bodyH + glassH * 0.56, glassMidZ);
  bodyShell.add(sideGlass);
  disposables.push(sideGlassGeo);

  // Window chrome trim frame
  const trimGeo = new THREE.BoxGeometry(glassW + 0.04, 0.03, glassLen * 0.96);
  const trimTop = new THREE.Mesh(trimGeo, chromeMat);
  trimTop.position.set(0, bodyH + glassH * 0.92, glassMidZ);
  const trimBot = new THREE.Mesh(trimGeo, chromeMat);
  trimBot.position.set(0, bodyH + 0.06, glassMidZ);
  bodyShell.add(trimTop, trimBot);
  disposables.push(trimGeo);

  // Front windshield angled slightly
  const wsGeo = new THREE.BoxGeometry(spec.width * 0.84, glassH * 0.98, 0.04);
  const wsMesh = new THREE.Mesh(wsGeo, glassMat);
  wsMesh.position.set(0, bodyH + glassH * 0.52, cEndZ + 0.04);
  wsMesh.rotation.x = -0.58;
  bodyShell.add(wsMesh);
  disposables.push(wsGeo);

  // Rear window
  const rwMesh = new THREE.Mesh(wsGeo, glassMat);
  rwMesh.position.set(0, bodyH + glassH * 0.50, cStartZ - 0.04);
  rwMesh.rotation.x = spec.silhouette === 'fastback' || spec.silhouette === 'sports_euro' ? 0.92 : 0.54;
  bodyShell.add(rwMesh);

  // Race number roundels on doors if livery selected
  if (car.visual.livery === 'race_number' || car.visual.livery === 'rally') {
    const numTex = createNumberDecalTexture(car.visual.raceNumber, maxAniso);
    const decalGeo = new THREE.PlaneGeometry(0.56, 0.56);
    const decalMat = new THREE.MeshStandardMaterial({
      map: numTex,
      transparent: true,
      roughness: 0.3,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const dLeft = new THREE.Mesh(decalGeo, decalMat);
    dLeft.rotation.y = -Math.PI / 2;
    dLeft.position.set(-spec.width / 2 - 0.015, bodyH * 0.62, 0.1);
    const dRight = new THREE.Mesh(decalGeo, decalMat);
    dRight.rotation.y = Math.PI / 2;
    dRight.position.set(spec.width / 2 + 0.015, bodyH * 0.62, 0.1);
    bodyShell.add(dLeft, dRight);
    disposables.push(numTex, decalGeo, decalMat);
  }

  // Side mirrors (classic round chrome)
  const mirrorStemGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.10, 6);
  const mirrorHeadGeo = new THREE.CylinderGeometry(0.055, 0.045, 0.04, 12);
  mirrorHeadGeo.rotateX(Math.PI / 2);
  [-1, 1].forEach((side) => {
    const stem = new THREE.Mesh(mirrorStemGeo, chromeMat);
    stem.position.set(side * (spec.width / 2 + 0.06), bodyH + 0.06, cEndZ - 0.18);
    stem.rotation.z = side * -0.5;
    const head = new THREE.Mesh(mirrorHeadGeo, chromeMat);
    head.position.set(side * (spec.width / 2 + 0.11), bodyH + 0.11, cEndZ - 0.18);
    bodyShell.add(stem, head);
  });
  disposables.push(mirrorStemGeo, mirrorHeadGeo);

  // Door handles
  const handleGeo = new THREE.BoxGeometry(0.03, 0.028, 0.14);
  [-1, 1].forEach((side) => {
    const h = new THREE.Mesh(handleGeo, chromeMat);
    h.position.set(side * (spec.width / 2 + 0.015), bodyH * 0.88, -0.05);
    bodyShell.add(h);
  });
  disposables.push(handleGeo);

  // Dark wheel arch wells (prevents see-through look)
  const wbHalf = spec.wheelbase * 0.5;
  const wellGeo = new THREE.CylinderGeometry(spec.wheelRadius + 0.075, spec.wheelRadius + 0.075, spec.wheelWidth + 0.16, 18);
  wellGeo.rotateZ(Math.PI / 2);
  [-1, 1].forEach((side) => {
    [-wbHalf, wbHalf].forEach((wz) => {
      const well = new THREE.Mesh(wellGeo, rubberMat);
      well.position.set(side * (spec.track * 0.5 - 0.04), spec.wheelRadius - baseGroundY + 0.04, wz);
      bodyShell.add(well);
    });
  });
  disposables.push(wellGeo);

  // Widebody fender flares & side skirts
  if (car.visual.widebody) {
    const flareGeo = new THREE.TorusGeometry(spec.wheelRadius + 0.085, 0.055, 8, 20, Math.PI);
    flareGeo.rotateY(Math.PI / 2);
    [-1, 1].forEach((side) => {
      [-wbHalf, wbHalf].forEach((wz) => {
        const flare = new THREE.Mesh(flareGeo, solidAccentMat);
        flare.position.set(side * (spec.width * 0.5 + 0.03), spec.wheelRadius - baseGroundY + 0.03, wz);
        bodyShell.add(flare);
      });
    });
    disposables.push(flareGeo);
  }
  if (car.visual.sideSkirts || car.visual.widebody) {
    const skirtGeo = new THREE.BoxGeometry(0.11, 0.11, spec.wheelbase - spec.wheelRadius * 1.65);
    [-1, 1].forEach((side) => {
      const sk = new THREE.Mesh(skirtGeo, darkMetalMat);
      sk.position.set(side * (spec.width * 0.5 + 0.015), 0.05, 0);
      bodyShell.add(sk);
    });
    disposables.push(skirtGeo);
  }

  // Front grille
  const frontZ = spec.length * 0.5 + 0.01;
  if (spec.grilleStyle !== 'none_front') {
    const grilleGeo = new THREE.BoxGeometry(spec.width * 0.62, 0.24, 0.05);
    const grille = new THREE.Mesh(grilleGeo, darkMetalMat);
    grille.position.set(0, bodyH * 0.56, frontZ + 0.01);
    bodyShell.add(grille);
    disposables.push(grilleGeo);

    const barCount = spec.grilleStyle === 'vertical' ? 9 : 4;
    const barGeo =
      spec.grilleStyle === 'vertical'
        ? new THREE.BoxGeometry(0.018, 0.22, 0.06)
        : new THREE.BoxGeometry(spec.width * 0.60, 0.018, 0.06);
    for (let i = 0; i < barCount; i++) {
      const bar = new THREE.Mesh(barGeo, chromeMat);
      if (spec.grilleStyle === 'vertical') {
        bar.position.set(-spec.width * 0.26 + (i / (barCount - 1)) * spec.width * 0.52, bodyH * 0.56, frontZ + 0.015);
      } else {
        bar.position.set(0, bodyH * 0.46 + (i / (barCount - 1)) * 0.19, frontZ + 0.015);
      }
      bodyShell.add(bar);
    }
    disposables.push(barGeo);
  }

  // Headlights
  const headlightMeshes: THREE.Mesh[] = [];
  const headlightSpots: THREE.PointLight[] = [];
  const hlColor =
    car.visual.headlightTint === 'warm'
      ? 0xffd27a
      : car.visual.headlightTint === 'xenon'
      ? 0xc4e8ff
      : 0xfff5e0;
  const hlMat = new THREE.MeshStandardMaterial({
    color: car.visual.headlightsOn ? hlColor : 0x8e959e,
    emissive: new THREE.Color(car.visual.headlightsOn ? hlColor : 0x000000),
    emissiveIntensity: car.visual.headlightsOn ? 2.1 : 0,
    roughness: 0.15,
    metalness: 0.2,
  });
  disposables.push(hlMat);

  const hlXOffsets =
    spec.headlightStyle === 'round_dual'
      ? [-spec.width * 0.37, -spec.width * 0.25, spec.width * 0.25, spec.width * 0.37]
      : [-spec.width * 0.34, spec.width * 0.34];
  const hlRadius = spec.headlightStyle === 'round_dual' ? 0.08 : 0.11;
  const hlGeo =
    spec.headlightStyle === 'square'
      ? new THREE.BoxGeometry(0.22, 0.15, 0.06)
      : new THREE.CylinderGeometry(hlRadius, hlRadius, 0.06, 16);
  if (spec.headlightStyle !== 'square') hlGeo.rotateX(Math.PI / 2);
  const hlRingGeo = new THREE.TorusGeometry(hlRadius + 0.012, 0.016, 8, 16);
  disposables.push(hlGeo, hlRingGeo);

  hlXOffsets.forEach((hx) => {
    const hl = new THREE.Mesh(hlGeo, hlMat);
    hl.position.set(hx, bodyH * 0.58, frontZ + 0.02);
    bodyShell.add(hl);
    headlightMeshes.push(hl);
    if (spec.headlightStyle !== 'square') {
      const ring = new THREE.Mesh(hlRingGeo, chromeMat);
      ring.position.set(hx, bodyH * 0.58, frontZ + 0.042);
      bodyShell.add(ring);
    }
  });

  if (car.visual.headlightsOn) {
    const beam = new THREE.PointLight(hlColor, 1.8, 7, 1.8);
    beam.position.set(0, bodyH * 0.55, frontZ + 0.5);
    bodyShell.add(beam);
    headlightSpots.push(beam);
  }

  // Tail lights
  const brakeLightMeshes: THREE.Mesh[] = [];
  const tlMat = new THREE.MeshStandardMaterial({
    color: 0xcc2222,
    emissive: 0xaa1111,
    emissiveIntensity: car.visual.headlightsOn ? 1.15 : 0.35,
    roughness: 0.25,
  });
  const tlGeo = new THREE.BoxGeometry(0.28, 0.11, 0.05);
  const rearZ = -spec.length * 0.5 - 0.01;
  [-1, 1].forEach((side) => {
    const tl = new THREE.Mesh(tlGeo, tlMat);
    tl.position.set(side * (spec.width * 0.34), bodyH * 0.58, rearZ - 0.015);
    bodyShell.add(tl);
    brakeLightMeshes.push(tl);
  });
  disposables.push(tlMat, tlGeo);

  // License plates
  const plateTex = createLicensePlateTexture(car.visual.licensePlate, maxAniso);
  const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.4, metalness: 0.3 });
  const plateGeo = new THREE.PlaneGeometry(0.42, 0.13);
  const rearPlate = new THREE.Mesh(plateGeo, plateMat);
  rearPlate.rotation.y = Math.PI;
  rearPlate.position.set(0, bodyH * 0.42, rearZ - 0.042);
  const frontPlate = new THREE.Mesh(plateGeo, plateMat);
  frontPlate.position.set(0, 0.18, frontZ + 0.068);
  bodyShell.add(rearPlate, frontPlate);
  disposables.push(plateTex, plateMat, plateGeo);

  const hasBlock = car.parts.block?.installed !== false;
  const hasHead = car.parts.head?.installed !== false;
  const hasRadiator = car.parts.radiator?.installed !== false;
  const hasExhaust = car.parts.exhaust?.installed !== false;
  const hasBumpers = car.parts.bumpers?.installed !== false;
  const hasTires = car.parts.tires?.installed !== false;
  const hasIgnition = car.parts.ignition?.installed !== false;

  // Exhaust pipes & dyno/race flames
  const exhaustFlames: THREE.Mesh[] = [];
  const flameGeo = new THREE.ConeGeometry(0.06, 0.36, 8);
  flameGeo.rotateX(-Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xff9a2e, transparent: true, opacity: 0 });
  disposables.push(flameGeo, flameMat);

  if (hasExhaust) {
    const pipeGeo = new THREE.CylinderGeometry(0.036, 0.040, 0.28, 12);
    pipeGeo.rotateX(Math.PI / 2);
    const pipePositions: Array<[number, number, number, number]> =
      car.visual.exhaustStyle === 'dual_chrome'
        ? [
            [-0.42, 0.07, rearZ - 0.10, 0],
            [0.42, 0.07, rearZ - 0.10, 0],
          ]
        : car.visual.exhaustStyle === 'side_pipe'
        ? [
            [-spec.width * 0.52, 0.06, -0.35, -Math.PI / 2],
            [spec.width * 0.52, 0.06, -0.35, Math.PI / 2],
          ]
        : [[-0.38, 0.07, rearZ - 0.10, 0]];

    pipePositions.forEach(([px, py, pz, ry]) => {
      const p = new THREE.Mesh(pipeGeo, chromeMat);
      p.position.set(px, py, pz);
      p.rotation.y = ry;
      bodyShell.add(p);

      const flame = new THREE.Mesh(flameGeo, flameMat.clone());
      flame.position.set(px, py, pz - (ry === 0 ? 0.22 : 0));
      flame.rotation.y = ry;
      bodyShell.add(flame);
      exhaustFlames.push(flame);
    });
    disposables.push(pipeGeo);
  }

  // Underbody exhaust muffler & driveshaft (visible when lifted!)
  const shaftGeo = new THREE.CylinderGeometry(0.042, 0.042, spec.wheelbase * 0.9, 10);
  shaftGeo.rotateX(Math.PI / 2);
  const shaft = new THREE.Mesh(shaftGeo, darkMetalMat);
  shaft.position.set(0, 0.02, 0);
  const mufflerGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.65, 12);
  mufflerGeo.rotateX(Math.PI / 2);
  const muffler = new THREE.Mesh(mufflerGeo, chromeMat);
  muffler.position.set(-0.28, 0.01, -spec.length * 0.25);
  bodyShell.add(shaft, muffler);
  disposables.push(shaftGeo, mufflerGeo);

  tagClickable(bodyShell, 'body');
  chassisGroup.add(bodyShell);
  registerExplode(bodyShell, 0, 0.42, 0);

  // ==== 2. HOOD & TRUNK (Hinged animated) ====
  const hoodLen = Math.max(0.75, spec.length * 0.5 - cEndZ - 0.08);
  const hoodGeo = new THREE.BoxGeometry(spec.width * 0.86, 0.045, hoodLen);
  const hoodPivot = new THREE.Group();
  hoodPivot.position.set(0, bodyH * 1.00, cEndZ + 0.06);
  const hoodMesh = new THREE.Mesh(hoodGeo, solidAccentMat);
  hoodMesh.position.set(0, 0.02, hoodLen * 0.5);
  hoodMesh.castShadow = true;
  hoodPivot.add(hoodMesh);
  disposables.push(hoodGeo);

  // Optional Hood Scoop or Blower Cutout
  if (car.visual.hoodStyle === 'scoop') {
    const scoopGeo = new THREE.BoxGeometry(0.46, 0.11, 0.52);
    const scoop = new THREE.Mesh(scoopGeo, darkMetalMat);
    scoop.position.set(0, 0.075, hoodLen * 0.44);
    hoodPivot.add(scoop);
    disposables.push(scoopGeo);
  }
  if (car.visual.hoodStyle === 'blower_cut' || car.tuning.aspiration === 'supercharger') {
    const blowerGeo = new THREE.BoxGeometry(0.36, 0.22, 0.34);
    const blower = new THREE.Mesh(blowerGeo, chromeMat);
    blower.position.set(0, 0.13, hoodLen * 0.42);
    const butterflyGeo = new THREE.BoxGeometry(0.30, 0.09, 0.06);
    const butterflyMat = new THREE.MeshStandardMaterial({ color: 0xc92a2a, metalness: 0.4, roughness: 0.35 });
    const bf = new THREE.Mesh(butterflyGeo, butterflyMat);
    bf.position.set(0, 0.16, hoodLen * 0.42 + 0.19);
    hoodPivot.add(blower, bf);
    disposables.push(blowerGeo, butterflyGeo, butterflyMat);
  }
  if (!hasBlock && !spec.rearEngine) {
    hoodPivot.visible = false;
  }
  chassisGroup.add(hoodPivot);
  tagClickable(hoodPivot, 'engine');
  registerExplode(hoodPivot, 0, 0.95, 0.45);

  const trunkLen = Math.max(0.55, cStartZ - -spec.length * 0.5 - 0.12);
  const trunkGeo = new THREE.BoxGeometry(spec.width * 0.84, 0.045, trunkLen);
  const trunkPivot = new THREE.Group();
  trunkPivot.position.set(0, bodyH * 0.99, cStartZ - 0.08);
  const trunkMesh = new THREE.Mesh(trunkGeo, solidAccentMat);
  trunkMesh.position.set(0, 0.015, -trunkLen * 0.5);
  trunkMesh.castShadow = true;
  trunkPivot.add(trunkMesh);
  if (!hasBlock && spec.rearEngine) {
    trunkPivot.visible = false;
  }
  chassisGroup.add(trunkPivot);
  disposables.push(trunkGeo);
  registerExplode(trunkPivot, 0, 0.88, -0.45);

  // ==== 3. DETAILED 3D ENGINE BAY ====
  const engineGroup = new THREE.Group();
  const engZ = spec.rearEngine ? -spec.length * 0.32 : spec.length * 0.31;
  engineGroup.position.set(0, bodyH * 0.72, engZ);

  const engTierColor =
    car.parts.block?.tier === 'race'
      ? 0xc92a2a
      : car.parts.block?.tier === 'sport'
      ? 0x2266b8
      : car.tuning.engineSwap === 'v8_57'
      ? 0xb85c1d
      : 0x6f757e;

  if (hasBlock) {
    const blockGeo = new THREE.BoxGeometry(0.46, 0.32, 0.62);
    const blockMat = new THREE.MeshStandardMaterial({ color: 0x454952, metalness: 0.72, roughness: 0.42 });
    const block = new THREE.Mesh(blockGeo, blockMat);
    engineGroup.add(block);
    disposables.push(blockGeo, blockMat);
  }

  const valveColorMat = new THREE.MeshStandardMaterial({
    color: engTierColor,
    metalness: 0.58,
    roughness: 0.28,
  });
  disposables.push(valveColorMat);

  if (hasBlock && hasHead) {
    if (car.tuning.engineSwap === 'v8_57') {
      const vcGeo = new THREE.BoxGeometry(0.18, 0.14, 0.58);
      [-1, 1].forEach((s) => {
        const vc = new THREE.Mesh(vcGeo, valveColorMat);
        vc.position.set(s * 0.22, 0.18, 0);
        vc.rotation.z = s * -0.45;
        engineGroup.add(vc);
      });
      disposables.push(vcGeo);
    } else {
      const vcGeo = new THREE.BoxGeometry(0.24, 0.13, 0.58);
      const vc = new THREE.Mesh(vcGeo, valveColorMat);
      vc.position.set(0, 0.20, 0);
      engineGroup.add(vc);
      disposables.push(vcGeo);
    }

    // Aspiration visual hardware
    if (car.tuning.aspiration === 'turbo') {
      const turboGeo = new THREE.TorusGeometry(0.10, 0.045, 10, 18);
      const turbo = new THREE.Mesh(turboGeo, chromeMat);
      turbo.position.set(0.32, 0.14, 0.12);
      const pipeTGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.44, 10);
      pipeTGeo.rotateZ(Math.PI / 2);
      const pipeT = new THREE.Mesh(pipeTGeo, chromeMat);
      pipeT.position.set(0.14, 0.23, 0.22);
      engineGroup.add(turbo, pipeT);
      disposables.push(turboGeo, pipeTGeo);
    } else if (car.tuning.aspiration === 'itb') {
      const stackGeo = new THREE.CylinderGeometry(0.042, 0.028, 0.14, 12);
      for (let i = 0; i < 4; i++) {
        const stack = new THREE.Mesh(stackGeo, chromeMat);
        stack.position.set(-0.20, 0.26, -0.21 + i * 0.14);
        engineGroup.add(stack);
      }
      disposables.push(stackGeo);
    } else if (car.parts.fuel?.installed !== false) {
      // Classic round air cleaner pan
      const filterGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.08, 18);
      const filterMat = new THREE.MeshStandardMaterial({ color: 0xd49428, metalness: 0.35, roughness: 0.42 });
      const filter = new THREE.Mesh(filterGeo, filterMat);
      filter.position.set(0, 0.28, 0);
      engineGroup.add(filter);
      disposables.push(filterGeo, filterMat);
    }
  }

  // Radiator
  if (hasRadiator) {
    const radGeo = new THREE.BoxGeometry(0.68, 0.30, 0.07);
    const rad = new THREE.Mesh(radGeo, darkMetalMat);
    rad.position.set(0, 0.04, spec.rearEngine ? -0.38 : 0.46);
    engineGroup.add(rad);
    disposables.push(radGeo);
  }

  // Battery
  if (hasIgnition) {
    const batGeo = new THREE.BoxGeometry(0.18, 0.16, 0.20);
    const bat = new THREE.Mesh(batGeo, darkMetalMat);
    bat.position.set(-0.44, 0.08, 0.22);
    engineGroup.add(bat);
    disposables.push(batGeo);
  }

  tagClickable(engineGroup, 'engine');
  chassisGroup.add(engineGroup);
  registerExplode(engineGroup, 0, 0.65, spec.rearEngine ? -0.75 : 0.75);

  // ==== 4. BUMPERS ====
  const frontBumperGroup = new THREE.Group();
  const rearBumperGroup = new THREE.Group();

  if (hasBumpers && car.visual.bumperFront !== 'race_delete') {
    const bGeo = new THREE.BoxGeometry(spec.width * 1.02, 0.11, 0.14);
    const fb = new THREE.Mesh(bGeo, chromeMat);
    fb.position.set(0, 0.16, frontZ + 0.05);
    fb.castShadow = true;
    frontBumperGroup.add(fb);
    disposables.push(bGeo);
  }
  if (hasBumpers && car.visual.bumperFront === 'sport_splitter') {
    const spGeo = new THREE.BoxGeometry(spec.width * 1.06, 0.04, 0.30);
    const sp = new THREE.Mesh(spGeo, darkMetalMat);
    sp.position.set(0, 0.02, frontZ + 0.12);
    frontBumperGroup.add(sp);
    disposables.push(spGeo);
  }
  if (hasBumpers) {
    const rbGeo = new THREE.BoxGeometry(spec.width * 1.02, 0.11, 0.14);
    const rb = new THREE.Mesh(rbGeo, chromeMat);
    rb.position.set(0, 0.16, rearZ - 0.05);
    rb.castShadow = true;
    rearBumperGroup.add(rb);
    disposables.push(rbGeo);
  }

  tagClickable(frontBumperGroup, 'body');
  tagClickable(rearBumperGroup, 'body');
  chassisGroup.add(frontBumperGroup, rearBumperGroup);
  registerExplode(frontBumperGroup, 0, 0, 0.85);
  registerExplode(rearBumperGroup, 0, 0, -0.85);

  // ==== 5. SPOILER ====
  const spoilerGroup = new THREE.Group();
  if (car.visual.spoiler === 'ducktail') {
    const dtGeo = new THREE.BoxGeometry(spec.width * 0.88, 0.14, 0.18);
    const dt = new THREE.Mesh(dtGeo, solidAccentMat);
    dt.position.set(0, bodyH * 1.05, rearZ + 0.10);
    dt.rotation.x = 0.45;
    spoilerGroup.add(dt);
    disposables.push(dtGeo);
  } else if (car.visual.spoiler === 'gt_low' || car.visual.spoiler === 'gt_high') {
    const h = car.visual.spoiler === 'gt_high' ? 0.34 : 0.18;
    const wingGeo = new THREE.BoxGeometry(spec.width * 0.98, 0.04, 0.24);
    const wing = new THREE.Mesh(wingGeo, darkMetalMat);
    wing.position.set(0, bodyH + h, rearZ + 0.12);
    wing.rotation.x = -0.10;
    const postGeo = new THREE.BoxGeometry(0.04, h, 0.12);
    const endGeo = new THREE.BoxGeometry(0.025, 0.15, 0.26);
    [-1, 1].forEach((side) => {
      const post = new THREE.Mesh(postGeo, darkMetalMat);
      post.position.set(side * (spec.width * 0.26), bodyH + h * 0.5, rearZ + 0.14);
      const end = new THREE.Mesh(endGeo, solidAccentMat);
      end.position.set(side * (spec.width * 0.49), bodyH + h, rearZ + 0.12);
      spoilerGroup.add(post, end);
    });
    spoilerGroup.add(wing);
    disposables.push(wingGeo, postGeo, endGeo);
  }
  chassisGroup.add(spoilerGroup);
  registerExplode(spoilerGroup, 0, 0.72, -0.55);

  // ==== 6. WHEELS & SUSPENSION ====
  const tireTex = createTireTreadTexture(maxAniso);
  disposables.push(tireTex);

  const wheelGroups: CarBuildRig['wheelGroups'] = [];
  const trackHalf = spec.track * 0.5 + (car.visual.widebody ? 0.075 : 0.0);
  const wheelCoords: Array<{ x: number; z: number; isFront: boolean; side: number }> = [
    { x: -trackHalf, z: wbHalf, isFront: true, side: -1 },
    { x: trackHalf, z: wbHalf, isFront: true, side: 1 },
    { x: -trackHalf, z: -wbHalf, isFront: false, side: -1 },
    { x: trackHalf, z: -wbHalf, isFront: false, side: 1 },
  ];

  const camberRad = THREE.MathUtils.degToRad(Math.abs(car.tuning.camber));
  wheelCoords.forEach((wc) => {
    const anchor = new THREE.Group();
    const camberGroup = new THREE.Group();
    anchor.position.set(wc.x, spec.wheelRadius, wc.z);
    // Negative camber tilts top of wheel inward
    camberGroup.rotation.z = wc.side * camberRad;

    const w = buildWheelMesh(
      spec.wheelRadius,
      spec.wheelWidth + (car.visual.widebody ? 0.04 : 0),
      car.visual.rimStyle,
      car.visual.rimColor,
      car.visual.caliperColor,
      tireTex,
      chromeMat,
      darkMetalMat
    );
    w.disposables.forEach((d) => disposables.push(d));
    if (wc.side < 0) w.group.rotation.y = Math.PI;
    camberGroup.add(w.group);
    anchor.add(camberGroup);
    tagClickable(anchor, 'chassis');
    if (hasTires) {
      root.add(anchor);
      registerExplode(anchor, wc.side * 0.55, 0, wc.isFront ? 0.25 : -0.25);
    }

    wheelGroups.push({
      anchor,
      camberGroup,
      spinGroup: w.spin,
      basePos: anchor.position.clone(),
      isFront: wc.isFront,
      side: wc.side,
    });
  });

  // Render 4 steel/amber jack stands (cavaletes) when wheels are stripped during rebuild!
  if (!hasTires) {
    const standH = Math.max(0.18, baseGroundY);
    const standMat = new THREE.MeshStandardMaterial({ color: 0xd48520, metalness: 0.45, roughness: 0.42 });
    const baseGeo = new THREE.CylinderGeometry(0.08, 0.14, standH, 4);
    const capGeo = new THREE.BoxGeometry(0.14, 0.035, 0.14);
    disposables.push(standMat, baseGeo, capGeo);
    const standPts: Array<[number, number]> = [
      [-spec.track * 0.44, wbHalf * 0.85],
      [spec.track * 0.44, wbHalf * 0.85],
      [-spec.track * 0.44, -wbHalf * 0.85],
      [spec.track * 0.44, -wbHalf * 0.85],
    ];
    standPts.forEach(([sx, sz]) => {
      const stand = new THREE.Mesh(baseGeo, standMat);
      stand.position.set(sx, standH * 0.5, sz);
      stand.rotation.y = Math.PI / 4;
      stand.castShadow = true;
      const cap = new THREE.Mesh(capGeo, darkMetalMat);
      cap.position.set(sx, standH + 0.015, sz);
      root.add(stand, cap);
      tagClickable(stand, 'chassis');
    });
  }

  // Dispose helper
  const dispose = () => {
    disposables.forEach((d) => d.dispose());
  };

  return {
    root,
    chassisGroup,
    bodyShell,
    hoodPivot,
    trunkPivot,
    engineGroup,
    frontBumperGroup,
    rearBumperGroup,
    spoilerGroup,
    wheelGroups,
    headlightMeshes,
    headlightSpots,
    brakeLightMeshes,
    exhaustFlames,
    clickableMeshes,
    baseGroundY,
    isRearEngine: spec.rearEngine,
    explodeOffsets,
    dispose,
  };
}
