import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { CarModelId, UpgradeLevels } from '../shared/types';

THREE.Cache.enabled = true;

export interface CarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Group[]; // [FL, FR, RL, RR]
  frontPivots: THREE.Group[]; // [FL, FR]
  shieldMesh: THREE.Mesh;
  nitroFlames: THREE.Mesh[];
  brakeLights: THREE.Mesh[];
  paintMaterial: THREE.MeshPhysicalMaterial;
  accentMaterial: THREE.MeshStandardMaterial;
  updateVisuals: (opts: {
    dt: number;
    speed: number;
    steerAngle: number;
    pitch: number;
    roll: number;
    bounceY: number;
    nitroActive: boolean;
    shieldActive: boolean;
    braking: boolean;
    spinning: boolean;
  }) => void;
  setPaint: (hex: string) => void;
  dispose: () => void;
}

interface PublicCarAssetSpec {
  url: string;
  scale: number;
  paintCell: [number, number]; // [col (0..7), row (0..3)] in 512x512 colormap.png
  width: number;
  length: number;
  wheelRadius: number;
  wheelPositions: {
    fl: [number, number, number];
    fr: [number, number, number];
    rl: [number, number, number];
    rr: [number, number, number];
  };
  exhaustPositions: Array<[number, number, number]>;
  brakeLightPositions: Array<[number, number, number, number]>; // [x, y, z, width]
  flameColor: number;
  accentHex: number;
}

const COLORMAP_URL = './assets/models/cars/Textures/colormap.png';

const CAR_ASSET_SPECS: Record<CarModelId, PublicCarAssetSpec> = {
  viper: {
    url: './assets/models/cars/sedan-sports.glb',
    scale: 1.78,
    paintCell: [6, 1],
    width: 2.31,
    length: 4.52,
    wheelRadius: 0.534,
    wheelPositions: {
      fl: [-0.534, 0.534, -1.175],
      fr: [0.534, 0.534, -1.175],
      rl: [-0.534, 0.534, 1.175],
      rr: [0.534, 0.534, 1.175],
    },
    exhaustPositions: [
      [-0.4, 0.36, 2.26],
      [0.4, 0.36, 2.26],
    ],
    brakeLightPositions: [
      [-0.74, 0.68, 2.31, 0.42],
      [0.74, 0.68, 2.31, 0.42],
    ],
    flameColor: 0x38f9ff,
    accentHex: 0xff3b1f,
  },
  interceptor: {
    url: './assets/models/cars/police.glb',
    scale: 1.66,
    paintCell: [6, 2],
    width: 2.49,
    length: 4.81,
    wheelRadius: 0.498,
    wheelPositions: {
      fl: [-0.498, 0.498, -1.345],
      fr: [0.498, 0.498, -1.345],
      rl: [-0.498, 0.498, 1.345],
      rr: [0.498, 0.498, 1.345],
    },
    exhaustPositions: [
      [-0.42, 0.38, 2.52],
      [0.42, 0.38, 2.52],
    ],
    brakeLightPositions: [
      [-0.8, 0.72, 2.57, 0.44],
      [0.8, 0.72, 2.57, 0.44],
    ],
    flameColor: 0x38f9ff,
    accentHex: 0x22d3ee,
  },
  titan: {
    url: './assets/models/cars/truck.glb',
    scale: 1.62,
    paintCell: [3, 1],
    width: 2.43,
    length: 4.76,
    wheelRadius: 0.486,
    wheelPositions: {
      fl: [-0.486, 0.486, -1.393],
      fr: [0.486, 0.486, -1.393],
      rl: [-0.486, 0.486, 1.231],
      rr: [0.486, 0.486, 1.231],
    },
    exhaustPositions: [
      [-0.46, 0.4, 2.38],
      [0.46, 0.4, 2.38],
    ],
    brakeLightPositions: [
      [-0.92, 0.8, 2.43, 0.34],
      [0.92, 0.8, 2.43, 0.34],
    ],
    flameColor: 0xfacc15,
    accentHex: 0xfacc15,
  },
  phantom: {
    url: './assets/models/cars/hatchback-sports.glb',
    scale: 1.68,
    paintCell: [3, 1],
    width: 2.18,
    length: 4.8,
    wheelRadius: 0.504,
    wheelPositions: {
      fl: [-0.504, 0.504, -1.361],
      fr: [0.504, 0.504, -1.361],
      rl: [-0.504, 0.504, 1.361],
      rr: [0.504, 0.504, 1.361],
    },
    exhaustPositions: [
      [-0.4, 0.36, 2.4],
      [0.4, 0.36, 2.4],
    ],
    brakeLightPositions: [
      [-0.76, 0.72, 2.45, 0.4],
      [0.76, 0.72, 2.45, 0.4],
    ],
    flameColor: 0xff9f1c,
    accentHex: 0xff9f1c,
  },
  volt: {
    url: './assets/models/cars/race-future.glb',
    scale: 1.76,
    paintCell: [7, 1],
    width: 2.11,
    length: 4.68,
    wheelRadius: 0.528,
    wheelPositions: {
      fl: [-0.528, 0.528, -1.038],
      fr: [0.528, 0.528, -1.038],
      rl: [-0.528, 0.528, 1.637],
      rr: [0.528, 0.528, 1.637],
    },
    exhaustPositions: [
      [-0.3, 0.42, 2.3],
      [0.3, 0.42, 2.3],
    ],
    brakeLightPositions: [[0, 0.62, 2.34, 1.12]],
    flameColor: 0x38f9ff,
    accentHex: 0x38bdf8,
  },
  valkyrie: {
    url: './assets/models/cars/race.glb',
    scale: 1.84,
    paintCell: [6, 1],
    width: 2.21,
    length: 4.71,
    wheelRadius: 0.552,
    wheelPositions: {
      fl: [-0.644, 0.552, -1.177],
      fr: [0.644, 0.552, -1.177],
      rl: [-0.644, 0.552, 1.619],
      rr: [0.644, 0.552, 1.619],
    },
    exhaustPositions: [[0, 0.44, 2.3]],
    brakeLightPositions: [[0, 0.42, 2.35, 0.24]],
    flameColor: 0xff5a36,
    accentHex: 0xff3b1f,
  },
};

const gltfLoader = new GLTFLoader();
const gltfPromises = new Map<string, Promise<GLTF>>();
const resolvedGltfs = new Map<string, GLTF>();

let colormapImagePromise: Promise<HTMLImageElement> | null = null;
let loadedColormapImage: HTMLImageElement | null = null;
let sharedBaseColormapTexture: THREE.Texture | null = null;

function loadColormapImage(): Promise<HTMLImageElement> {
  if (loadedColormapImage) return Promise.resolve(loadedColormapImage);
  if (!colormapImagePromise) {
    colormapImagePromise = new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        loadedColormapImage = img;
        resolve(img);
      };
      img.onerror = (err) => reject(err);
      img.src = COLORMAP_URL;
    });
  }
  return colormapImagePromise;
}

function getSharedBaseColormapTexture(): THREE.Texture {
  if (sharedBaseColormapTexture) return sharedBaseColormapTexture;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#38383d';
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  sharedBaseColormapTexture = tex;

  void loadColormapImage()
    .then((img) => {
      ctx.clearRect(0, 0, 512, 512);
      ctx.drawImage(img, 0, 0, 512, 512);
      tex.needsUpdate = true;
    })
    .catch(() => {
      // keep neutral fallback canvas
    });

  return tex;
}

function loadPublicGltf(url: string): Promise<GLTF> {
  const existing = resolvedGltfs.get(url);
  if (existing) return Promise.resolve(existing);

  let promise = gltfPromises.get(url);
  if (!promise) {
    promise = new Promise<GLTF>((resolve, reject) => {
      gltfLoader.load(
        url,
        (gltf) => {
          resolvedGltfs.set(url, gltf);
          resolve(gltf);
        },
        undefined,
        (err) => reject(err),
      );
    });
    gltfPromises.set(url, promise);
  }
  return promise;
}

let preloaded = false;
export function preloadPublicCarModels(): void {
  if (preloaded) return;
  preloaded = true;
  void loadColormapImage().catch(() => {});
  getSharedBaseColormapTexture();
  for (const spec of Object.values(CAR_ASSET_SPECS)) {
    void loadPublicGltf(spec.url).catch(() => {});
  }
}

export function buildCarRig(options: {
  carModel: CarModelId;
  paintColor: string;
  upgrades?: UpgradeLevels;
  isSoftwareGl: boolean;
  contactShadowMap?: THREE.Texture;
  onModelLoaded?: () => void;
}): CarRig {
  const { carModel, paintColor, isSoftwareGl, contactShadowMap, onModelLoaded } = options;
  const spec = CAR_ASSET_SPECS[carModel] ?? CAR_ASSET_SPECS.viper;

  preloadPublicCarModels();

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  // Per-rig canvas texture cloned from colormap.png with ONLY spec.paintCell tinted dynamically
  const paintCanvas = document.createElement('canvas');
  paintCanvas.width = 512;
  paintCanvas.height = 512;
  const paintCtx = paintCanvas.getContext('2d')!;
  paintCtx.fillStyle = '#38383d';
  paintCtx.fillRect(0, 0, 512, 512);

  const paintTex = trackTex(new THREE.CanvasTexture(paintCanvas));
  paintTex.flipY = false;
  paintTex.colorSpace = THREE.SRGBColorSpace;
  paintTex.generateMipmaps = false;
  paintTex.minFilter = THREE.LinearFilter;
  paintTex.magFilter = THREE.LinearFilter;

  let currentPaintHex = paintColor;
  let disposed = false;

  const paintMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: paintTex,
      metalness: 0.24,
      roughness: 0.26,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
    }),
  );

  const baseWheelTex = getSharedBaseColormapTexture();
  const trimAndWheelMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: baseWheelTex,
      metalness: 0.22,
      roughness: 0.45,
    }),
  );

  const accentMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: spec.accentHex,
      emissive: spec.accentHex,
      emissiveIntensity: 1.45,
      metalness: 0.25,
      roughness: 0.25,
    }),
  );

  const fallbackPaintMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paintColor),
      metalness: 0.45,
      roughness: 0.3,
      clearcoat: 0.8,
    }),
  );

  const fallbackDarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x161a24,
      metalness: 0.15,
      roughness: 0.8,
    }),
  );

  const redrawPaintAtlas = (hex: string) => {
    currentPaintHex = hex;
    fallbackPaintMat.color.set(hex);

    if (loadedColormapImage) {
      paintCtx.clearRect(0, 0, 512, 512);
      paintCtx.drawImage(loadedColormapImage, 0, 0, 512, 512);
    }

    const [col, row] = spec.paintCell;
    const cellX = col * 64;
    const cellY = row * 128;

    const baseCol = new THREE.Color(hex);
    const hsl = { h: 0, s: 0, l: 0 };
    baseCol.getHSL(hsl);
    const shadeCol = new THREE.Color().setHSL(
      hsl.h,
      Math.min(1, hsl.s * 1.04),
      hsl.l < 0.22 ? Math.min(1, hsl.l + 0.07) : Math.max(0.05, hsl.l * 0.84),
    );

    paintCtx.fillStyle = `#${baseCol.getHexString()}`;
    paintCtx.fillRect(cellX, cellY, 32, 128);
    paintCtx.fillStyle = `#${shadeCol.getHexString()}`;
    paintCtx.fillRect(cellX + 32, cellY, 32, 128);

    paintTex.needsUpdate = true;
  };

  redrawPaintAtlas(paintColor);
  if (!loadedColormapImage) {
    void loadColormapImage()
      .then(() => {
        if (!disposed) {
          redrawPaintAtlas(currentPaintHex);
          onModelLoaded?.();
        }
      })
      .catch(() => {});
  }

  // Wheel pivots and spin groups
  const wheelKeys: Array<{
    key: 'fl' | 'fr' | 'rl' | 'rr';
    gltfName: string;
    isFront: boolean;
  }> = [
    { key: 'fl', gltfName: 'wheel-front-left', isFront: true },
    { key: 'fr', gltfName: 'wheel-front-right', isFront: true },
    { key: 'rl', gltfName: 'wheel-back-left', isFront: false },
    { key: 'rr', gltfName: 'wheel-back-right', isFront: false },
  ];

  const wheels: THREE.Group[] = [];
  const frontPivots: THREE.Group[] = [];
  const wheelPivotsByName = new Map<string, { pivot: THREE.Group; spin: THREE.Group }>();

  // Fallback placeholder silhouette while GLB loads asynchronously on cold start
  const fallbackChassisGroup = new THREE.Group();
  const fbBodyGeo = trackGeo(new THREE.BoxGeometry(spec.width * 0.82, 0.55, spec.length * 0.88));
  const fbBodyMesh = new THREE.Mesh(fbBodyGeo, fallbackPaintMat);
  fbBodyMesh.position.y = 0.6;
  fbBodyMesh.castShadow = !isSoftwareGl;
  const fbCabinGeo = trackGeo(new THREE.BoxGeometry(spec.width * 0.62, 0.42, spec.length * 0.42));
  const fbCabinMesh = new THREE.Mesh(fbCabinGeo, fallbackDarkMat);
  fbCabinMesh.position.set(0, 1.04, 0.12);
  fallbackChassisGroup.add(fbBodyMesh, fbCabinMesh);
  bodyGroup.add(fallbackChassisGroup);

  const fbWheelGeo = trackGeo(new THREE.CylinderGeometry(spec.wheelRadius, spec.wheelRadius, 0.34, 16));
  fbWheelGeo.rotateZ(Math.PI / 2);
  const fallbackWheelMeshes: THREE.Mesh[] = [];

  for (const wk of wheelKeys) {
    const [wx, wy, wz] = spec.wheelPositions[wk.key];
    const pivot = new THREE.Group();
    pivot.position.set(wx, wy, wz);

    const spinGroup = new THREE.Group();
    const fbWheel = new THREE.Mesh(fbWheelGeo, fallbackDarkMat);
    spinGroup.add(fbWheel);
    fallbackWheelMeshes.push(fbWheel);

    pivot.add(spinGroup);
    root.add(pivot);
    wheels.push(spinGroup);
    if (wk.isFront) frontPivots.push(pivot);
    wheelPivotsByName.set(wk.gltfName, { pivot, spin: spinGroup });
  }

  // Subtle glowing brake lenses activated during braking
  const brakeLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff223d,
      emissive: 0xff1e38,
      emissiveIntensity: 1.8,
      roughness: 0.18,
      transparent: true,
      opacity: 0.9,
    }),
  );
  const brakeLights: THREE.Mesh[] = [];
  for (const [bx, by, bz, bw] of spec.brakeLightPositions) {
    const blGeo = trackGeo(new THREE.BoxGeometry(bw, 0.075, 0.045));
    const bl = new THREE.Mesh(blGeo, brakeLightMat);
    bl.position.set(bx, by, bz);
    bl.visible = false;
    bodyGroup.add(bl);
    brakeLights.push(bl);
  }

  // Nitro afterburner flames
  const flameMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: spec.flameColor,
      transparent: true,
      opacity: 0.92,
    }),
  );
  const flameGeo = trackGeo(new THREE.ConeGeometry(0.14, 1.35, 10));
  flameGeo.rotateX(Math.PI / 2);
  flameGeo.translate(0, 0, 0.65);

  const nitroFlames: THREE.Mesh[] = [];
  for (const [ex, ey, ez] of spec.exhaustPositions) {
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(ex, ey, ez);
    flame.visible = false;
    bodyGroup.add(flame);
    nitroFlames.push(flame);
  }

  // Energy Shield Dome
  const shieldGeo = trackGeo(new THREE.SphereGeometry(2.95, 24, 18));
  const shieldMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.28,
      wireframe: true,
      depthWrite: false,
    }),
  );
  const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
  shieldMesh.position.y = 0.78;
  shieldMesh.renderOrder = 10;
  shieldMesh.visible = false;
  root.add(shieldMesh);

  // Soft Ground Contact Shadow
  if (contactShadowMap) {
    const shadowGeo = trackGeo(new THREE.PlaneGeometry(spec.width * 1.48, spec.length * 1.24));
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: contactShadowMap,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      }),
    );
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.position.y = 0.02;
    shadowPlane.renderOrder = 1;
    root.add(shadowPlane);
  }

  let gltfAttached = false;
  const attachPublicGltf = (gltf: GLTF) => {
    if (disposed || gltfAttached) return;
    gltfAttached = true;

    // Remove fallback primitives
    bodyGroup.remove(fallbackChassisGroup);
    for (const fbWheel of fallbackWheelMeshes) {
      fbWheel.parent?.remove(fbWheel);
    }

    const clonedRoot = gltf.scene.clone(true);
    const chassisWrapper = new THREE.Group();
    chassisWrapper.rotation.y = Math.PI;
    chassisWrapper.scale.setScalar(spec.scale);

    // Extract wheel nodes into independent steering pivots & spin axles
    const wheelNodes: THREE.Object3D[] = [];
    clonedRoot.traverse((child) => {
      if (child.name.startsWith('wheel-')) {
        wheelNodes.push(child);
      }
    });

    for (const wNode of wheelNodes) {
      const slot = wheelPivotsByName.get(wNode.name);
      const localPos = wNode.position.clone();
      wNode.parent?.remove(wNode);

      if (!slot) continue;

      // Mirror GLB (+Z forward) into game car space (-Z forward)
      slot.pivot.position.set(-localPos.x * spec.scale, localPos.y * spec.scale, -localPos.z * spec.scale);
      wNode.position.set(0, 0, 0);
      wNode.rotation.y += Math.PI;
      wNode.scale.multiplyScalar(spec.scale);

      wNode.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.material = trimAndWheelMaterial;
          mesh.castShadow = !isSoftwareGl;
          mesh.receiveShadow = true;
        }
      });

      slot.spin.add(wNode);
    }

    // Assign dynamic paint material to body/spoiler, keep bull-bar grill neutral
    clonedRoot.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const isGrill = mesh.name === 'grill' || mesh.parent?.name === 'grill';
        mesh.material = isGrill ? trimAndWheelMaterial : paintMaterial;
        mesh.castShadow = !isSoftwareGl;
        mesh.receiveShadow = true;
      }
    });

    chassisWrapper.add(clonedRoot);
    bodyGroup.add(chassisWrapper);
    onModelLoaded?.();
  };

  const cachedGltf = resolvedGltfs.get(spec.url);
  if (cachedGltf) {
    attachPublicGltf(cachedGltf);
  } else {
    void loadPublicGltf(spec.url)
      .then((gltf) => attachPublicGltf(gltf))
      .catch(() => {});
  }

  let spinAngle = 0;

  return {
    root,
    bodyGroup,
    wheels,
    frontPivots,
    shieldMesh,
    nitroFlames,
    brakeLights,
    paintMaterial,
    accentMaterial,
    setPaint: (hex: string) => {
      redrawPaintAtlas(hex);
    },
    updateVisuals: ({
      dt,
      speed,
      steerAngle,
      pitch,
      roll,
      bounceY,
      nitroActive,
      shieldActive,
      braking,
      spinning,
    }) => {
      const wheelRotDelta = (speed / spec.wheelRadius) * dt;
      for (const w of wheels) {
        w.rotation.x -= wheelRotDelta;
      }
      for (const fp of frontPivots) {
        fp.rotation.y = THREE.MathUtils.damp(fp.rotation.y, steerAngle * 0.55, 14, dt);
      }

      if (spinning) {
        spinAngle = (spinAngle + dt * 13.5) % (Math.PI * 2);
      } else if (Math.abs(spinAngle) > 0.001) {
        if (spinAngle > Math.PI) spinAngle -= Math.PI * 2;
        if (spinAngle < -Math.PI) spinAngle += Math.PI * 2;
        spinAngle = THREE.MathUtils.damp(spinAngle, 0, 12, dt);
        if (Math.abs(spinAngle) < 0.002) spinAngle = 0;
      }

      bodyGroup.rotation.y = spinAngle;
      bodyGroup.rotation.x = THREE.MathUtils.damp(bodyGroup.rotation.x, pitch, 10, dt);
      bodyGroup.rotation.z = THREE.MathUtils.damp(bodyGroup.rotation.z, roll, 10, dt);
      bodyGroup.position.y = THREE.MathUtils.damp(bodyGroup.position.y, bounceY, 12, dt);

      brakeLightMat.emissiveIntensity = braking ? 3.5 : 0.0;
      for (const bl of brakeLights) {
        bl.visible = braking;
      }

      for (let i = 0; i < nitroFlames.length; i++) {
        const fl = nitroFlames[i];
        fl.visible = nitroActive;
        if (nitroActive) {
          const flicker = 0.85 + Math.random() * 0.45;
          fl.scale.set(1, 1, flicker * (i === 0 ? 1 : 0.95));
        }
      }

      shieldMesh.visible = shieldActive;
      if (shieldActive) {
        shieldMesh.rotation.y += dt * 1.6;
        shieldMesh.rotation.z += dt * 0.8;
      }
    },
    dispose: () => {
      disposed = true;
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
