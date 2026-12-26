import * as THREE from 'three';
import { LiveryId, PaintFinish } from '../types/game';

function seededRand(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function createConcreteFloorTextures(maxAniso: number) {
  const size = 512;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext('2d')!;

  ctx.fillStyle = '#33363c';
  ctx.fillRect(0, 0, size, size);

  const rand = seededRand(42);
  // Subtle speckled aggregate
  for (let i = 0; i < 6500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = 38 + Math.floor(rand() * 34);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 5},${0.22 + rand() * 0.25})`;
    const s = 1 + rand() * 2.5;
    ctx.fillRect(x, y, s, s);
  }

  // Broad trowel variations
  for (let i = 0; i < 24; i++) {
    const g = ctx.createRadialGradient(
      rand() * size,
      rand() * size,
      10,
      rand() * size,
      rand() * size,
      90 + rand() * 80
    );
    const dark = rand() > 0.5;
    g.addColorStop(0, dark ? 'rgba(18,20,24,0.18)' : 'rgba(85,90,98,0.12)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  // Expansion joint grid
  ctx.strokeStyle = 'rgba(12,14,17,0.65)';
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, size, size);
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  // Roughness map (oil stains are glossier)
  const rough = document.createElement('canvas');
  rough.width = size;
  rough.height = size;
  const rctx = rough.getContext('2d')!;
  rctx.fillStyle = '#c4c4c4';
  rctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 40; i++) {
    const rx = rand() * size;
    const ry = rand() * size;
    const rr = 18 + rand() * 52;
    const rg = rctx.createRadialGradient(rx, ry, 4, rx, ry, rr);
    rg.addColorStop(0, 'rgba(90,90,90,0.55)');
    rg.addColorStop(1, 'rgba(196,196,196,0)');
    rctx.fillStyle = rg;
    rctx.beginPath();
    rctx.arc(rx, ry, rr, 0, Math.PI * 2);
    rctx.fill();
  }

  const map = new THREE.CanvasTexture(albedo);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(5, 5);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(5, 5);
  roughnessMap.anisotropy = maxAniso;

  return { map, roughnessMap };
}

export function createBrickWallTexture(maxAniso: number) {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(101);

  // Dark concrete mortar
  ctx.fillStyle = '#25262a';
  ctx.fillRect(0, 0, size, size);

  const rows = 16;
  const cols = 6;
  const bh = size / rows;
  const bw = size / cols;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : bw / 2;
    for (let col = -1; col <= cols; col++) {
      const x = col * bw + offset + 3;
      const y = r * bh + 3;
      // Lower half painted industrial slate-green, upper half warm aged brick
      if (r >= 9) {
        const g = 50 + Math.floor(rand() * 14);
        ctx.fillStyle = `rgb(${g - 4},${g + 4},${g + 2})`;
      } else {
        const red = 62 + Math.floor(rand() * 26);
        const green = 42 + Math.floor(rand() * 14);
        const blue = 35 + Math.floor(rand() * 12);
        ctx.fillStyle = `rgb(${red},${green},${blue})`;
      }
      ctx.fillRect(x, y, bw - 6, bh - 6);
    }
  }

  // Subtle grime strip along dado line
  ctx.fillStyle = '#d49a2a';
  ctx.fillRect(0, Math.round(size * 0.56), size, 8);
  ctx.fillStyle = '#1b1d21';
  ctx.fillRect(0, Math.round(size * 0.56) + 8, size, 4);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createContactShadowTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 18, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.82)');
  grad.addColorStop(0.58, 'rgba(0,0,0,0.48)');
  grad.addColorStop(0.84, 'rgba(0,0,0,0.14)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

export function createBayStripeTexture(maxAniso: number) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#24272c';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle dark rubber tile grid
  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Amber safety perimeter border
  ctx.strokeStyle = '#d49428';
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 18, 476, 476);

  // Hazard dashes in front corners
  ctx.save();
  ctx.fillStyle = 'rgba(212,148,40,0.85)';
  for (let x = 28; x < 484; x += 48) {
    ctx.fillRect(x, 32, 24, 6);
    ctx.fillRect(x, 474, 24, 6);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createTireTreadTexture(maxAniso: number) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1b1c1f';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#0e0f11';
  for (let y = 0; y < 256; y += 22) {
    ctx.fillRect(0, y, 256, 7);
    ctx.fillRect(72, y + 6, 12, 16);
    ctx.fillRect(172, y + 6, 12, 16);
  }
  ctx.fillStyle = '#25272b';
  for (let y = 0; y < 256; y += 22) {
    ctx.fillRect(122, y + 8, 12, 12);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createLicensePlateTexture(plateText: string, maxAniso: number) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 80;
  const ctx = c.getContext('2d')!;

  // Vintage collector black plate
  ctx.fillStyle = '#15171a';
  ctx.fillRect(0, 0, 256, 80);
  ctx.strokeStyle = '#c4c7ce';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 72);

  ctx.fillStyle = '#d49a2a';
  ctx.fillRect(14, 10, 228, 12);
  ctx.fillStyle = '#15171a';
  ctx.font = 'bold 9px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CLÁSSICO · GARAGEM RETRÔ', 128, 19);

  ctx.fillStyle = '#eef0f3';
  ctx.font = 'bold 34px monospace';
  ctx.textBaseline = 'middle';
  ctx.fillText(plateText.slice(0, 9), 128, 50);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createWallPosterTexture(title: string, subtitle: string, accent: string, maxAniso: number) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 320;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#1e2024';
  ctx.fillRect(0, 0, 256, 320);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 236, 300);

  // Vintage graphic emblem
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(128, 120, 56, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1e2024';
  ctx.beginPath();
  ctx.arc(128, 120, 44, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#eef0f3';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RGP', 128, 130);

  ctx.fillStyle = '#eef0f3';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(title, 128, 224);

  ctx.fillStyle = '#b4b8c2';
  ctx.font = '15px sans-serif';
  ctx.fillText(subtitle, 128, 256);

  ctx.fillStyle = accent;
  ctx.fillRect(42, 276, 172, 4);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createWorkshopSignTexture(maxAniso: number) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#17191d';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#d49428';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 116);

  ctx.fillStyle = '#d49428';
  ctx.font = 'bold 46px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GARAGEM RETRÔ PRO', 256, 54);

  ctx.fillStyle = '#cfd4dc';
  ctx.font = '600 18px sans-serif';
  ctx.fillText('RESTAURAÇÃO · PREPARAÇÃO · DINAMÔMETRO', 256, 94);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Generates dynamic albedo + roughness texture for car paint, livery, and rust patina.
 */
export function createCarPaintTextures(
  primaryHex: string,
  secondaryHex: string,
  finish: PaintFinish,
  livery: LiveryId,
  bodyCondition: number,
  maxAniso: number
) {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle metallic flake micro-shimmer
  if (finish === 'metallic' || finish === 'pearl') {
    const rand = seededRand(77);
    for (let i = 0; i < 4500; i++) {
      const a = 0.04 + rand() * 0.06;
      ctx.fillStyle = rand() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a * 0.7})`;
      ctx.fillRect(rand() * size, rand() * size, 2, 2);
    }
  }

  // Livery overlays
  if (livery === 'stripes') {
    ctx.fillStyle = secondaryHex;
    ctx.fillRect(size * 0.40, 0, size * 0.08, size);
    ctx.fillRect(size * 0.52, 0, size * 0.08, size);
  } else if (livery === 'side_stripe') {
    ctx.fillStyle = secondaryHex;
    ctx.fillRect(0, size * 0.48, size, size * 0.07);
    ctx.fillRect(0, size * 0.57, size, size * 0.025);
  } else if (livery === 'rally') {
    ctx.fillStyle = '#f2f2ef';
    ctx.fillRect(0, size * 0.35, size, size * 0.3);
    ctx.fillStyle = '#c92a2a';
    ctx.fillRect(0, size * 0.42, size, size * 0.08);
    ctx.fillStyle = '#1e50a2';
    ctx.fillRect(0, size * 0.52, size, size * 0.08);
  } else if (livery === 'two_tone') {
    ctx.fillStyle = secondaryHex;
    ctx.fillRect(0, size * 0.54, size, size * 0.46);
    ctx.fillStyle = 'rgba(235,238,242,0.75)';
    ctx.fillRect(0, size * 0.53, size, 5);
  }

  // Rust & patina wear when body condition < 75 or patina finish selected
  const rustStrength =
    finish === 'patina' ? 0.65 : bodyCondition < 75 ? Math.min(0.85, (75 - bodyCondition) / 68) : 0;

  if (rustStrength > 0.04) {
    const rand = seededRand(314);
    const patchCount = Math.floor(14 + rustStrength * 42);
    for (let i = 0; i < patchCount; i++) {
      const rx = rand() * size;
      const ry = rand() * size;
      const rr = 14 + rand() * (34 + rustStrength * 38);
      const rg = ctx.createRadialGradient(rx, ry, 2, rx, ry, rr);
      rg.addColorStop(0, `rgba(92,46,24,${0.55 + rustStrength * 0.35})`);
      rg.addColorStop(0.55, `rgba(128,62,28,${0.32 + rustStrength * 0.25})`);
      rg.addColorStop(1, 'rgba(128,62,28,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(rx, ry, rr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;
  return { map, rustStrength };
}

export function createRoadTexture(isDirt: boolean, maxAniso: number) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const rand = seededRand(isDirt ? 777 : 222);

  if (isDirt) {
    ctx.fillStyle = '#7c5c3e';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 8000; i++) {
      const v = Math.floor((rand() - 0.5) * 40);
      ctx.fillStyle = `rgba(${124 + v},${92 + v},${62 + v},0.45)`;
      ctx.fillRect(rand() * 512, rand() * 512, 2 + rand() * 3, 2 + rand() * 3);
    }
    // Tire ruts
    ctx.fillStyle = 'rgba(65,44,27,0.32)';
    ctx.fillRect(140, 0, 56, 512);
    ctx.fillRect(316, 0, 56, 512);
  } else {
    ctx.fillStyle = '#25282e';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 7000; i++) {
      const v = 26 + Math.floor(rand() * 32);
      ctx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.35)`;
      ctx.fillRect(rand() * 512, rand() * 512, 2, 2);
    }
    // Subtle shoulder & center dashes
    ctx.fillStyle = '#d4d7dc';
    ctx.fillRect(16, 0, 10, 512);
    ctx.fillRect(486, 0, 10, 512);
    ctx.fillStyle = '#e2b23b';
    for (let y = 0; y < 512; y += 96) {
      ctx.fillRect(250, y, 12, 52);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createNumberDecalTexture(num: number, maxAniso: number) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  ctx.fillStyle = '#f2f1ec';
  ctx.beginPath();
  ctx.arc(128, 128, 104, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1b1d22';
  ctx.lineWidth = 10;
  ctx.stroke();

  ctx.fillStyle = '#15171c';
  ctx.font = 'bold 118px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(num), 128, 134);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}
