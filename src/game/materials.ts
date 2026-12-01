import * as THREE from 'three';
import type { TrackMapConfig } from './maps';

export interface ProceduralTextureSet {
  asphaltMap: THREE.CanvasTexture;
  boostStripMap: THREE.CanvasTexture;
  oilSlickMap: THREE.CanvasTexture;
  canyonMap: THREE.CanvasTexture;
  startFinishMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

export interface MapSurfaceTextures {
  roadMap: THREE.CanvasTexture;
  groundMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createMapSurfaceTextures(
  config: TrackMapConfig,
  maxAnisotropy: number,
): MapSurfaceTextures {
  const aniso = Math.max(1, maxAnisotropy);

  // Road texture with themed asphalt, curbs, and centerline
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = 512;
  roadCanvas.height = 512;
  const rctx = roadCanvas.getContext('2d')!;
  rctx.fillStyle = config.roadHex;
  rctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 5500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 22 + Math.floor(Math.random() * 28);
    rctx.fillStyle =
      config.propTheme === 'glacier'
        ? `rgba(${v + 28}, ${v + 48}, ${v + 74}, 0.35)`
        : config.propTheme === 'city'
          ? `rgba(${v + 12}, ${v + 16}, ${v + 38}, 0.35)`
          : `rgba(${v + 12}, ${v + 6}, ${v + 6}, 0.32)`;
    rctx.fillRect(x, y, 2, 2);
  }

  rctx.fillStyle = 'rgba(8, 10, 16, 0.25)';
  rctx.fillRect(110, 0, 65, 512);
  rctx.fillRect(337, 0, 65, 512);

  for (let y = 0; y < 512; y += 64) {
    rctx.fillStyle = (y / 64) % 2 === 0 ? config.curbColorA : '#101622';
    rctx.fillRect(0, y, 18, 64);
    rctx.fillStyle = (y / 64) % 2 === 0 ? config.curbColorB : '#101622';
    rctx.fillRect(494, y, 18, 64);
  }

  rctx.fillStyle = 'rgba(255,255,255,0.42)';
  rctx.fillRect(26, 0, 4, 512);
  rctx.fillRect(482, 0, 4, 512);

  rctx.fillStyle = config.centerLineColor;
  for (let y = 20; y < 512; y += 128) {
    rctx.fillRect(252, y, 8, 64);
  }

  const roadMap = new THREE.CanvasTexture(roadCanvas);
  roadMap.colorSpace = THREE.SRGBColorSpace;
  roadMap.wrapS = THREE.ClampToEdgeWrapping;
  roadMap.wrapT = THREE.RepeatWrapping;
  roadMap.anisotropy = aniso;

  // Ground terrain texture tailored to the biome
  const groundCanvas = document.createElement('canvas');
  groundCanvas.width = 512;
  groundCanvas.height = 512;
  const gctx = groundCanvas.getContext('2d')!;
  gctx.fillStyle = config.groundBaseHex;
  gctx.fillRect(0, 0, 512, 512);

  if (config.propTheme === 'city') {
    gctx.strokeStyle = 'rgba(139, 92, 246, 0.24)';
    gctx.lineWidth = 2;
    for (let k = 0; k <= 512; k += 64) {
      gctx.beginPath();
      gctx.moveTo(k, 0);
      gctx.lineTo(k, 512);
      gctx.stroke();
      gctx.beginPath();
      gctx.moveTo(0, k);
      gctx.lineTo(512, k);
      gctx.stroke();
    }
    gctx.strokeStyle = 'rgba(0, 240, 255, 0.16)';
    gctx.lineWidth = 1;
    for (let k = 32; k < 512; k += 64) {
      gctx.beginPath();
      gctx.moveTo(k, 0);
      gctx.lineTo(k, 512);
      gctx.stroke();
    }
  } else if (config.propTheme === 'volcano') {
    for (let i = 0; i < 3600; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const w = 3 + Math.random() * 14;
      gctx.fillStyle = Math.random() > 0.78 ? config.groundAccentHex : config.groundShadowHex;
      gctx.fillRect(x, y, w, 2);
    }
    gctx.strokeStyle = 'rgba(249, 115, 22, 0.42)';
    gctx.lineWidth = 2.5;
    for (let v = 0; v < 14; v++) {
      let px = Math.random() * 512;
      let py = Math.random() * 512;
      gctx.beginPath();
      gctx.moveTo(px, py);
      for (let s = 0; s < 5; s++) {
        px += (Math.random() - 0.5) * 90;
        py += (Math.random() - 0.5) * 90;
        gctx.lineTo(px, py);
      }
      gctx.stroke();
    }
  } else {
    for (let i = 0; i < 4200; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const w = 4 + Math.random() * 14;
      const tone = Math.random();
      gctx.fillStyle = tone > 0.58 ? config.groundAccentHex : config.groundShadowHex;
      gctx.fillRect(x, y, w, 2);
    }
  }

  const groundMap = new THREE.CanvasTexture(groundCanvas);
  groundMap.colorSpace = THREE.SRGBColorSpace;
  groundMap.wrapS = THREE.RepeatWrapping;
  groundMap.wrapT = THREE.RepeatWrapping;
  groundMap.repeat.set(36, 36);
  groundMap.anisotropy = aniso;

  return {
    roadMap,
    groundMap,
    dispose: () => {
      roadMap.dispose();
      groundMap.dispose();
    },
  };
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.max(1, maxAnisotropy);

  // 1. Asphalt Road Texture (with neon side lines & dashed center)
  const asphaltCanvas = document.createElement('canvas');
  asphaltCanvas.width = 512;
  asphaltCanvas.height = 512;
  const actx = asphaltCanvas.getContext('2d')!;
  actx.fillStyle = '#1b1f2a';
  actx.fillRect(0, 0, 512, 512);

  // Fine aggregate grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 24 + Math.floor(Math.random() * 28);
    actx.fillStyle = `rgb(${v},${v + 2},${v + 7})`;
    actx.fillRect(x, y, 2, 2);
  }
  // Tire wear lanes
  actx.fillStyle = 'rgba(10, 12, 18, 0.25)';
  actx.fillRect(110, 0, 65, 512);
  actx.fillRect(337, 0, 65, 512);

  // Neon cyan & crimson edge curbing stripes
  for (let y = 0; y < 512; y += 64) {
    actx.fillStyle = (y / 64) % 2 === 0 ? '#00e5ff' : '#101622';
    actx.fillRect(0, y, 18, 64);
    actx.fillStyle = (y / 64) % 2 === 0 ? '#ff2e55' : '#101622';
    actx.fillRect(494, y, 18, 64);
  }
  // Subtle inner edge line
  actx.fillStyle = 'rgba(255,255,255,0.42)';
  actx.fillRect(26, 0, 4, 512);
  actx.fillRect(482, 0, 4, 512);

  // Dashed center line
  actx.fillStyle = 'rgba(255, 198, 64, 0.72)';
  for (let y = 20; y < 512; y += 128) {
    actx.fillRect(252, y, 8, 64);
  }

  const asphaltMap = new THREE.CanvasTexture(asphaltCanvas);
  asphaltMap.colorSpace = THREE.SRGBColorSpace;
  asphaltMap.wrapS = THREE.ClampToEdgeWrapping;
  asphaltMap.wrapT = THREE.RepeatWrapping;
  asphaltMap.anisotropy = aniso;

  // 2. Speed Boost Chevron Texture
  const boostCanvas = document.createElement('canvas');
  boostCanvas.width = 256;
  boostCanvas.height = 512;
  const bctx = boostCanvas.getContext('2d')!;
  bctx.fillStyle = '#071420';
  bctx.fillRect(0, 0, 256, 512);
  for (let y = 32; y < 512; y += 96) {
    bctx.fillStyle = '#00f0ff';
    bctx.beginPath();
    bctx.moveTo(28, y + 60);
    bctx.lineTo(128, y);
    bctx.lineTo(228, y + 60);
    bctx.lineTo(228, y + 84);
    bctx.lineTo(128, y + 26);
    bctx.lineTo(28, y + 84);
    bctx.closePath();
    bctx.fill();
  }
  bctx.strokeStyle = '#00f0ff';
  bctx.lineWidth = 8;
  bctx.strokeRect(4, 4, 248, 504);

  const boostStripMap = new THREE.CanvasTexture(boostCanvas);
  boostStripMap.colorSpace = THREE.SRGBColorSpace;
  boostStripMap.anisotropy = aniso;

  // 3. Oil Slick Iridescent Texture
  const oilCanvas = document.createElement('canvas');
  oilCanvas.width = 256;
  oilCanvas.height = 256;
  const octx = oilCanvas.getContext('2d')!;
  octx.clearRect(0, 0, 256, 256);
  const grad = octx.createRadialGradient(128, 128, 12, 128, 128, 120);
  grad.addColorStop(0, 'rgba(18, 14, 28, 0.96)');
  grad.addColorStop(0.55, 'rgba(46, 22, 68, 0.9)');
  grad.addColorStop(0.78, 'rgba(12, 80, 92, 0.72)');
  grad.addColorStop(1, 'rgba(12, 12, 16, 0)');
  octx.fillStyle = grad;
  octx.beginPath();
  octx.ellipse(128, 128, 118, 92, 0.3, 0, Math.PI * 2);
  octx.fill();

  const oilSlickMap = new THREE.CanvasTexture(oilCanvas);
  oilSlickMap.colorSpace = THREE.SRGBColorSpace;

  // 4. Stylized Desert/Canyon Terrain Texture
  const canyonCanvas = document.createElement('canvas');
  canyonCanvas.width = 512;
  canyonCanvas.height = 512;
  const cctx = canyonCanvas.getContext('2d')!;
  cctx.fillStyle = '#3b2420';
  cctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const w = 4 + Math.random() * 14;
    const tone = Math.random();
    cctx.fillStyle = tone > 0.6 ? 'rgba(148, 78, 52, 0.22)' : tone > 0.25 ? 'rgba(68, 40, 34, 0.25)' : 'rgba(28, 18, 26, 0.28)';
    cctx.fillRect(x, y, w, 2);
  }
  const canyonMap = new THREE.CanvasTexture(canyonCanvas);
  canyonMap.colorSpace = THREE.SRGBColorSpace;
  canyonMap.wrapS = THREE.RepeatWrapping;
  canyonMap.wrapT = THREE.RepeatWrapping;
  canyonMap.repeat.set(36, 36);
  canyonMap.anisotropy = aniso;

  // 5. Start/Finish Checkered Line
  const sfCanvas = document.createElement('canvas');
  sfCanvas.width = 512;
  sfCanvas.height = 128;
  const sctx = sfCanvas.getContext('2d')!;
  const cell = 32;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 16; col++) {
      sctx.fillStyle = (row + col) % 2 === 0 ? '#f8fafc' : '#0f172a';
      sctx.fillRect(col * cell, row * cell, cell, cell);
    }
  }
  const startFinishMap = new THREE.CanvasTexture(sfCanvas);
  startFinishMap.colorSpace = THREE.SRGBColorSpace;
  startFinishMap.anisotropy = aniso;

  // 6. Soft Radial Contact Shadow
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const shctx = shadowCanvas.getContext('2d')!;
  const shGrad = shctx.createRadialGradient(64, 64, 12, 64, 64, 62);
  shGrad.addColorStop(0, 'rgba(0,0,0,0.82)');
  shGrad.addColorStop(0.65, 'rgba(0,0,0,0.38)');
  shGrad.addColorStop(1, 'rgba(0,0,0,0)');
  shctx.fillStyle = shGrad;
  shctx.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(shadowCanvas);

  return {
    asphaltMap,
    boostStripMap,
    oilSlickMap,
    canyonMap,
    startFinishMap,
    contactShadowMap,
    dispose: () => {
      asphaltMap.dispose();
      boostStripMap.dispose();
      oilSlickMap.dispose();
      canyonMap.dispose();
      startFinishMap.dispose();
      contactShadowMap.dispose();
    },
  };
}
