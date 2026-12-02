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
  const isVoxel = config.propTheme === 'voxel';

  // Road texture tailored per biome
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = 512;
  roadCanvas.height = 512;
  const rctx = roadCanvas.getContext('2d')!;
  rctx.fillStyle = config.roadHex;
  rctx.fillRect(0, 0, 512, 512);

  if (isVoxel) {
    // Crisp Minecraft-style cobblestone & stone-brick paver tiles (32px grid)
    const cobblePalette = ['#575d69', '#4c525e', '#656b78', '#414752', '#5f6673'];
    for (let y = 0; y < 512; y += 32) {
      for (let x = 0; x < 512; x += 32) {
        const hash = ((x * 13 + y * 29) >> 5) % cobblePalette.length;
        rctx.fillStyle = cobblePalette[Math.abs(hash)];
        rctx.fillRect(x, y, 32, 32);
        // Dark mortar outline + top-left bevel highlight
        rctx.fillStyle = '#313640';
        rctx.fillRect(x, y + 29, 32, 3);
        rctx.fillRect(x + 29, y, 3, 32);
        rctx.fillStyle = 'rgba(255,255,255,0.09)';
        rctx.fillRect(x, y, 30, 2);
        rctx.fillRect(x, y, 2, 30);
      }
    }

    // Oak plank / emerald grass block pixel curbs on shoulders
    for (let y = 0; y < 512; y += 64) {
      rctx.fillStyle = (y / 64) % 2 === 0 ? '#4ade80' : '#d97706';
      rctx.fillRect(0, y, 24, 64);
      rctx.fillStyle = (y / 64) % 2 === 0 ? '#16a34a' : '#92400e';
      rctx.fillRect(0, y + 56, 24, 8);

      rctx.fillStyle = (y / 64) % 2 === 0 ? '#d97706' : '#4ade80';
      rctx.fillRect(488, y, 24, 64);
      rctx.fillStyle = (y / 64) % 2 === 0 ? '#92400e' : '#16a34a';
      rctx.fillRect(488, y + 56, 24, 8);
    }

    // Crisp pixel lane borders & yellow wool dashes
    rctx.fillStyle = '#f8fafc';
    rctx.fillRect(28, 0, 6, 512);
    rctx.fillRect(478, 0, 6, 512);
    rctx.fillStyle = '#fde047';
    for (let y = 16; y < 512; y += 128) {
      rctx.fillRect(248, y, 16, 64);
    }
  } else if (config.propTheme === 'orbital') {
    // Sleek cosmic carbon-titanium deck panels with glowing cyan grid joints
    rctx.fillStyle = '#101628';
    rctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 64) {
      rctx.fillStyle = y % 128 === 0 ? '#131b31' : '#0d1324';
      rctx.fillRect(22, y, 468, 62);
      rctx.fillStyle = 'rgba(0, 240, 255, 0.16)';
      rctx.fillRect(22, y + 61, 468, 3);
    }
    // Glowing tech lane trim
    rctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
    rctx.fillRect(148, 0, 4, 512);
    rctx.fillRect(360, 0, 4, 512);

    for (let y = 0; y < 512; y += 64) {
      rctx.fillStyle = (y / 64) % 2 === 0 ? config.curbColorA : '#141c33';
      rctx.fillRect(0, y, 18, 64);
      rctx.fillStyle = (y / 64) % 2 === 0 ? config.curbColorB : '#141c33';
      rctx.fillRect(494, y, 18, 64);
    }
    rctx.fillStyle = '#38bdf8';
    rctx.fillRect(24, 0, 5, 512);
    rctx.fillRect(483, 0, 5, 512);
    rctx.fillStyle = config.centerLineColor;
    for (let y = 20; y < 512; y += 128) {
      rctx.fillRect(251, y, 10, 68);
    }
  } else if (config.propTheme === 'christmas') {
    // Festive winter night tarmac dusted with snow crystals + crimson/white candy-cane curbs + gold dashes
    for (let i = 0; i < 4800; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const frost = Math.random() > 0.72;
      rctx.fillStyle = frost ? 'rgba(241, 245, 249, 0.3)' : 'rgba(9, 14, 26, 0.3)';
      rctx.fillRect(x, y, frost ? 3 : 2, 2);
    }
    const leftSnow = rctx.createLinearGradient(22, 0, 108, 0);
    leftSnow.addColorStop(0, 'rgba(248, 250, 252, 0.56)');
    leftSnow.addColorStop(1, 'rgba(248, 250, 252, 0)');
    rctx.fillStyle = leftSnow;
    rctx.fillRect(22, 0, 86, 512);
    const rightSnow = rctx.createLinearGradient(490, 0, 404, 0);
    rightSnow.addColorStop(0, 'rgba(248, 250, 252, 0.56)');
    rightSnow.addColorStop(1, 'rgba(248, 250, 252, 0)');
    rctx.fillStyle = rightSnow;
    rctx.fillRect(404, 0, 86, 512);

    // Classic peppermint candy-cane curbs
    for (let y = 0; y < 512; y += 48) {
      rctx.fillStyle = (y / 48) % 2 === 0 ? config.curbColorA : config.curbColorB;
      rctx.fillRect(0, y, 20, 48);
      rctx.fillStyle = (y / 48) % 2 === 0 ? config.curbColorB : config.curbColorA;
      rctx.fillRect(492, y, 20, 48);
    }
    rctx.fillStyle = 'rgba(253, 224, 71, 0.75)';
    rctx.fillRect(24, 0, 4, 512);
    rctx.fillRect(484, 0, 4, 512);
    rctx.fillStyle = config.centerLineColor;
    for (let y = 20; y < 512; y += 128) {
      rctx.fillRect(251, y, 10, 68);
    }
  } else if (config.propTheme === 'glacier') {
    // Frosted alpine asphalt + icy shoulder rime + crisp snow-cyan curbs
    for (let i = 0; i < 4200; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const frost = Math.random() > 0.72;
      rctx.fillStyle = frost ? 'rgba(224, 242, 254, 0.28)' : 'rgba(15, 23, 42, 0.25)';
      rctx.fillRect(x, y, frost ? 3 : 2, frost ? 2 : 2);
    }
    // Frost rime along road edges
    const leftFrost = rctx.createLinearGradient(20, 0, 110, 0);
    leftFrost.addColorStop(0, 'rgba(186, 230, 253, 0.42)');
    leftFrost.addColorStop(1, 'rgba(186, 230, 253, 0)');
    rctx.fillStyle = leftFrost;
    rctx.fillRect(20, 0, 90, 512);
    const rightFrost = rctx.createLinearGradient(492, 0, 402, 0);
    rightFrost.addColorStop(0, 'rgba(186, 230, 253, 0.42)');
    rightFrost.addColorStop(1, 'rgba(186, 230, 253, 0)');
    rctx.fillStyle = rightFrost;
    rctx.fillRect(402, 0, 90, 512);

    for (let y = 0; y < 512; y += 64) {
      rctx.fillStyle = (y / 64) % 2 === 0 ? config.curbColorA : config.curbColorB;
      rctx.fillRect(0, y, 18, 64);
      rctx.fillStyle = (y / 64) % 2 === 0 ? config.curbColorB : config.curbColorA;
      rctx.fillRect(494, y, 18, 64);
    }
    rctx.fillStyle = 'rgba(224, 242, 254, 0.65)';
    rctx.fillRect(24, 0, 4, 512);
    rctx.fillRect(484, 0, 4, 512);
    rctx.fillStyle = config.centerLineColor;
    for (let y = 20; y < 512; y += 128) {
      rctx.fillRect(252, y, 8, 64);
    }
  } else if (config.propTheme === 'foundry') {
    // Scorched steel-deck industrial asphalt with expansion grates & magma hazard curbs
    rctx.fillStyle = '#18181b';
    rctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 64) {
      rctx.fillStyle = y % 128 === 0 ? '#1f1f24' : '#16161a';
      rctx.fillRect(22, y, 468, 61);
      rctx.fillStyle = 'rgba(249, 115, 22, 0.16)';
      rctx.fillRect(22, y + 61, 468, 3);
    }
    for (let i = 0; i < 3600; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      rctx.fillStyle = Math.random() > 0.88 ? 'rgba(249, 115, 22, 0.25)' : 'rgba(9, 9, 11, 0.35)';
      rctx.fillRect(x, y, 2, 2);
    }
    for (let y = 0; y < 512; y += 64) {
      rctx.fillStyle = (y / 64) % 2 === 0 ? config.curbColorA : '#18181b';
      rctx.fillRect(0, y, 18, 64);
      rctx.fillStyle = (y / 64) % 2 === 0 ? config.curbColorB : '#18181b';
      rctx.fillRect(494, y, 18, 64);
    }
    rctx.fillStyle = 'rgba(251, 146, 60, 0.55)';
    rctx.fillRect(24, 0, 4, 512);
    rctx.fillRect(484, 0, 4, 512);
    rctx.fillStyle = config.centerLineColor;
    for (let y = 20; y < 512; y += 128) {
      rctx.fillRect(252, y, 8, 64);
    }
  } else {
    // Canyon & Sakura asphalt grain + wear lanes + themed curbs
    for (let i = 0; i < 5500; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const v = 22 + Math.floor(Math.random() * 28);
      rctx.fillStyle =
        config.propTheme === 'sakura'
          ? `rgba(${v + 16}, ${v + 12}, ${v + 24}, 0.35)`
          : `rgba(${v + 12}, ${v + 6}, ${v + 6}, 0.32)`;
      rctx.fillRect(x, y, 2, 2);
    }

    rctx.fillStyle = 'rgba(8, 10, 16, 0.25)';
    rctx.fillRect(110, 0, 65, 512);
    rctx.fillRect(337, 0, 65, 512);

    // Fallen sakura petals along asphalt shoulders
    if (config.propTheme === 'sakura') {
      for (let i = 0; i < 160; i++) {
        const px = Math.random() > 0.5 ? 24 + Math.random() * 68 : 420 + Math.random() * 68;
        const py = Math.random() * 512;
        rctx.fillStyle = Math.random() > 0.4 ? 'rgba(249, 168, 212, 0.72)' : 'rgba(251, 207, 232, 0.78)';
        rctx.fillRect(px, py, 4, 3);
      }
    }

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
  }

  const roadMap = new THREE.CanvasTexture(roadCanvas);
  roadMap.colorSpace = THREE.SRGBColorSpace;
  roadMap.wrapS = THREE.ClampToEdgeWrapping;
  roadMap.wrapT = THREE.RepeatWrapping;
  if (isVoxel) {
    roadMap.magFilter = THREE.NearestFilter;
    roadMap.minFilter = THREE.LinearMipmapLinearFilter;
  }
  roadMap.anisotropy = aniso;

  // Ground terrain texture tailored per biome
  const groundCanvas = document.createElement('canvas');
  groundCanvas.width = 512;
  groundCanvas.height = 512;
  const gctx = groundCanvas.getContext('2d')!;
  gctx.fillStyle = config.groundBaseHex;
  gctx.fillRect(0, 0, 512, 512);

  if (isVoxel) {
    // Crisp Minecraft-style Overworld grass block checkerboard tiles (32px pixel blocks)
    const grassGreens = ['#4c9835', '#5aa83f', '#42872c', '#63b347', '#397725'];
    for (let y = 0; y < 512; y += 32) {
      for (let x = 0; x < 512; x += 32) {
        const idx = Math.abs((x * 19 + y * 37) >> 5) % grassGreens.length;
        gctx.fillStyle = grassGreens[idx];
        gctx.fillRect(x, y, 32, 32);
        // Subtle pixel highlights/flowers inside grass tiles
        if (((x + y) / 32) % 7 === 0) {
          gctx.fillStyle = '#fde047';
          gctx.fillRect(x + 12, y + 12, 8, 8);
        } else if (((x * 3 + y) / 32) % 11 === 0) {
          gctx.fillStyle = '#f43f5e';
          gctx.fillRect(x + 10, y + 14, 8, 8);
        }
      }
    }
  } else if (config.propTheme === 'orbital') {
    // Cosmic starfield & orbital coordinate grid
    gctx.fillStyle = '#040714';
    gctx.fillRect(0, 0, 512, 512);
    gctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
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
    for (let i = 0; i < 650; i++) {
      const sx = Math.random() * 512;
      const sy = Math.random() * 512;
      const sz = Math.random() > 0.86 ? 3 : 2;
      gctx.fillStyle = Math.random() > 0.5 ? '#e0f2fe' : '#a855f7';
      gctx.fillRect(sx, sy, sz, sz);
    }
  } else if (config.propTheme === 'christmas') {
    // Soft sparkling Christmas powder snowfield with subtle ice-blue wind drifts
    for (let i = 0; i < 4600; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const w = 6 + Math.random() * 16;
      const sparkle = Math.random() > 0.94;
      gctx.fillStyle = sparkle
        ? 'rgba(255, 255, 255, 0.85)'
        : Math.random() > 0.5
          ? config.groundAccentHex
          : config.groundShadowHex;
      gctx.fillRect(x, y, sparkle ? 3 : w, sparkle ? 3 : 2);
    }
  } else if (config.propTheme === 'glacier') {
    // Alpine snowfield + glacial slate & frost drift bands
    for (let i = 0; i < 4200; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const w = 6 + Math.random() * 18;
      gctx.fillStyle = Math.random() > 0.55 ? 'rgba(241, 245, 249, 0.45)' : 'rgba(148, 197, 232, 0.25)';
      gctx.fillRect(x, y, w, 3);
    }
  } else if (config.propTheme === 'foundry') {
    // Basalt volcanic ground threaded with glowing magma veins
    for (let i = 0; i < 3600; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      gctx.fillStyle = Math.random() > 0.9 ? 'rgba(249, 115, 22, 0.42)' : 'rgba(15, 10, 10, 0.35)';
      gctx.fillRect(x, y, 5 + Math.random() * 10, 2);
    }
    gctx.strokeStyle = 'rgba(234, 88, 12, 0.35)';
    gctx.lineWidth = 3;
    for (let v = 0; v < 8; v++) {
      gctx.beginPath();
      let vx = (v * 67) % 512;
      let vy = 0;
      gctx.moveTo(vx, vy);
      while (vy < 512) {
        vy += 48;
        vx += (Math.sin(vy * 0.04 + v) * 26);
        gctx.lineTo(vx, vy);
      }
      gctx.stroke();
    }
  } else if (config.propTheme === 'sakura') {
    // Lush twilight emerald moss + scattered pink cherry blossom petals
    for (let i = 0; i < 3800; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const w = 4 + Math.random() * 12;
      gctx.fillStyle = Math.random() > 0.88 ? 'rgba(244, 114, 182, 0.45)' : config.groundShadowHex;
      gctx.fillRect(x, y, w, 3);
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
  groundMap.repeat.set(isVoxel ? 48 : 36, isVoxel ? 48 : 36);
  if (isVoxel) {
    groundMap.magFilter = THREE.NearestFilter;
    groundMap.minFilter = THREE.LinearMipmapLinearFilter;
  }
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

  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 24 + Math.floor(Math.random() * 28);
    actx.fillStyle = `rgb(${v},${v + 2},${v + 7})`;
    actx.fillRect(x, y, 2, 2);
  }
  actx.fillStyle = 'rgba(10, 12, 18, 0.25)';
  actx.fillRect(110, 0, 65, 512);
  actx.fillRect(337, 0, 65, 512);

  for (let y = 0; y < 512; y += 64) {
    actx.fillStyle = (y / 64) % 2 === 0 ? '#00e5ff' : '#101622';
    actx.fillRect(0, y, 18, 64);
    actx.fillStyle = (y / 64) % 2 === 0 ? '#ff2e55' : '#101622';
    actx.fillRect(494, y, 18, 64);
  }
  actx.fillStyle = 'rgba(255,255,255,0.42)';
  actx.fillRect(26, 0, 4, 512);
  actx.fillRect(482, 0, 4, 512);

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
