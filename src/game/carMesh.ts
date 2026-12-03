import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type {
  CarModelId,
  LiveryPattern,
  PlayerCustomization,
  RimFinish,
  UpgradeLevels,
} from '../shared/types';

THREE.Cache.enabled = true;

export interface CarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Group[]; // [FL, FR, RL, RR]
  frontPivots: THREE.Group[]; // [FL, FR]
  shieldMesh: THREE.Group;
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
    phaseWarpActive?: boolean;
  }) => void;
  setPaint: (hex: string) => void;
  setGhostMode: (isGhost: boolean) => void;
  dispose: () => void;
}

type WheelStyle = 'street5' | 'yspoke' | 'offroad' | 'deepdish' | 'aero' | 'f1slick';
type AeroPackage =
  | 'viper_gt'
  | 'interceptor_pursuit'
  | 'titan_baja'
  | 'kurogane_gtr'
  | 'phantom_lmp'
  | 'blockster_raid'
  | 'volt_hyper'
  | 'valkyrie_f1'
  | 'nebula_ion'
  | 'sleigh';

interface CarDesignSpec {
  width: number;
  length: number;
  wheelRadius: number;
  tireWidth: number;
  wheelStyle: WheelStyle;
  wheelPositions: {
    fl: [number, number, number];
    fr: [number, number, number];
    rl: [number, number, number];
    rr: [number, number, number];
  };
  exhaustPositions: Array<[number, number, number]>;
  brakeLightPositions: Array<[number, number, number, number]>; // [x, y, z, width]
  headlightPositions: Array<[number, number, number, number]>; // [x, y, z, width]
  frontSplitter: { z: number; y: number; width: number };
  rearDiffuser: { z: number; y: number; width: number };
  skirtRange: { x: number; y: number; zStart: number; zEnd: number };
  aeroPackage: AeroPackage;
  roofY: number;
  flameColor: number;
  accentHex: number;
  sleighUrl?: string;
  noWheels?: boolean;
  targetLength?: number;
}

const SHIELD_TEXTURE_URL = './assets/shield-emblem.png';
const SLEIGH_GLB_URL = './assets/models/cars/sleigh.glb';

const CAR_SPECS: Record<CarModelId, CarDesignSpec> = {
  viper: {
    width: 2.24,
    length: 4.54,
    wheelRadius: 0.49,
    tireWidth: 0.34,
    wheelStyle: 'yspoke',
    wheelPositions: {
      fl: [-0.94, 0.49, -1.36],
      fr: [0.94, 0.49, -1.36],
      rl: [-0.97, 0.49, 1.32],
      rr: [0.97, 0.49, 1.32],
    },
    exhaustPositions: [
      [-0.44, 0.29, 2.27],
      [-0.27, 0.29, 2.27],
      [0.27, 0.29, 2.27],
      [0.44, 0.29, 2.27],
    ],
    brakeLightPositions: [
      [-0.72, 0.78, 2.24, 0.48],
      [0.72, 0.78, 2.24, 0.48],
    ],
    headlightPositions: [
      [-0.76, 0.66, -2.18, 0.36],
      [0.76, 0.66, -2.18, 0.36],
    ],
    frontSplitter: { z: -2.26, y: 0.22, width: 2.16 },
    rearDiffuser: { z: 2.22, y: 0.24, width: 1.98 },
    skirtRange: { x: 1.07, y: 0.23, zStart: -0.78, zEnd: 0.78 },
    aeroPackage: 'viper_gt',
    roofY: 1.38,
    flameColor: 0x38f9ff,
    accentHex: 0xff3b1f,
  },
  interceptor: {
    width: 2.34,
    length: 4.78,
    wheelRadius: 0.51,
    tireWidth: 0.36,
    wheelStyle: 'street5',
    wheelPositions: {
      fl: [-0.98, 0.51, -1.42],
      fr: [0.98, 0.51, -1.42],
      rl: [-1.01, 0.51, 1.4],
      rr: [1.01, 0.51, 1.4],
    },
    exhaustPositions: [
      [-0.56, 0.31, 2.39],
      [0.56, 0.31, 2.39],
    ],
    brakeLightPositions: [[0, 0.84, 2.37, 1.72]],
    headlightPositions: [
      [-0.82, 0.74, -2.31, 0.42],
      [0.82, 0.74, -2.31, 0.42],
    ],
    frontSplitter: { z: -2.37, y: 0.24, width: 2.22 },
    rearDiffuser: { z: 2.34, y: 0.26, width: 2.06 },
    skirtRange: { x: 1.12, y: 0.25, zStart: -0.86, zEnd: 0.86 },
    aeroPackage: 'interceptor_pursuit',
    roofY: 1.48,
    flameColor: 0x38f9ff,
    accentHex: 0x22d3ee,
  },
  titan: {
    width: 2.42,
    length: 4.82,
    wheelRadius: 0.58,
    tireWidth: 0.44,
    wheelStyle: 'offroad',
    wheelPositions: {
      fl: [-1.03, 0.58, -1.44],
      fr: [1.03, 0.58, -1.44],
      rl: [-1.03, 0.58, 1.34],
      rr: [1.03, 0.58, 1.34],
    },
    exhaustPositions: [
      [-0.56, 0.38, 2.38],
      [0.56, 0.38, 2.38],
    ],
    brakeLightPositions: [
      [-0.94, 0.92, 2.38, 0.28],
      [0.94, 0.92, 2.38, 0.28],
    ],
    headlightPositions: [
      [-0.84, 0.96, -2.36, 0.36],
      [0.84, 0.96, -2.36, 0.36],
    ],
    frontSplitter: { z: -2.38, y: 0.34, width: 2.12 },
    rearDiffuser: { z: 2.35, y: 0.34, width: 2.08 },
    skirtRange: { x: 1.12, y: 0.36, zStart: -0.8, zEnd: 0.72 },
    aeroPackage: 'titan_baja',
    roofY: 1.78,
    flameColor: 0xfacc15,
    accentHex: 0xfacc15,
  },
  kurogane: {
    width: 2.32,
    length: 4.62,
    wheelRadius: 0.49,
    tireWidth: 0.37,
    wheelStyle: 'deepdish',
    wheelPositions: {
      fl: [-0.99, 0.49, -1.36],
      fr: [0.99, 0.49, -1.36],
      rl: [-1.02, 0.49, 1.34],
      rr: [1.02, 0.49, 1.34],
    },
    exhaustPositions: [
      [-0.54, 0.28, 2.31],
      [0.54, 0.28, 2.31],
    ],
    brakeLightPositions: [
      [-0.78, 0.8, 2.28, 0.24],
      [-0.5, 0.8, 2.28, 0.24],
      [0.5, 0.8, 2.28, 0.24],
      [0.78, 0.8, 2.28, 0.24],
    ],
    headlightPositions: [
      [-0.78, 0.68, -2.23, 0.36],
      [0.78, 0.68, -2.23, 0.36],
    ],
    frontSplitter: { z: -2.3, y: 0.21, width: 2.24 },
    rearDiffuser: { z: 2.28, y: 0.24, width: 2.04 },
    skirtRange: { x: 1.11, y: 0.23, zStart: -0.78, zEnd: 0.78 },
    aeroPackage: 'kurogane_gtr',
    roofY: 1.4,
    flameColor: 0xef4444,
    accentHex: 0xf59e0b,
  },
  phantom: {
    width: 2.24,
    length: 4.76,
    wheelRadius: 0.48,
    tireWidth: 0.38,
    wheelStyle: 'aero',
    wheelPositions: {
      fl: [-0.94, 0.48, -1.42],
      fr: [0.94, 0.48, -1.42],
      rl: [-0.96, 0.48, 1.44],
      rr: [0.96, 0.48, 1.44],
    },
    exhaustPositions: [
      [-0.24, 0.44, 2.35],
      [0.24, 0.44, 2.35],
    ],
    brakeLightPositions: [
      [-0.76, 0.74, 2.34, 0.46],
      [0.76, 0.74, 2.34, 0.46],
    ],
    headlightPositions: [
      [-0.78, 0.58, -2.26, 0.28],
      [0.78, 0.58, -2.26, 0.28],
    ],
    frontSplitter: { z: -2.38, y: 0.19, width: 2.2 },
    rearDiffuser: { z: 2.34, y: 0.21, width: 2.02 },
    skirtRange: { x: 1.07, y: 0.21, zStart: -0.84, zEnd: 0.86 },
    aeroPackage: 'phantom_lmp',
    roofY: 1.24,
    flameColor: 0xff9f1c,
    accentHex: 0xff9f1c,
  },
  blockster: {
    width: 2.38,
    length: 4.66,
    wheelRadius: 0.56,
    tireWidth: 0.42,
    wheelStyle: 'offroad',
    wheelPositions: {
      fl: [-1.02, 0.56, -1.4],
      fr: [1.02, 0.56, -1.4],
      rl: [-1.02, 0.56, 1.38],
      rr: [1.02, 0.56, 1.38],
    },
    exhaustPositions: [
      [-0.5, 0.42, 2.3],
      [0.5, 0.42, 2.3],
    ],
    brakeLightPositions: [
      [-0.84, 0.94, 2.29, 0.36],
      [0.84, 0.94, 2.29, 0.36],
    ],
    headlightPositions: [
      [-0.78, 0.88, -2.26, 0.34],
      [0.78, 0.88, -2.26, 0.34],
    ],
    frontSplitter: { z: -2.3, y: 0.32, width: 2.06 },
    rearDiffuser: { z: 2.26, y: 0.32, width: 2.04 },
    skirtRange: { x: 1.08, y: 0.34, zStart: -0.76, zEnd: 0.76 },
    aeroPackage: 'blockster_raid',
    roofY: 1.68,
    flameColor: 0x22c55e,
    accentHex: 0x22c55e,
  },
  volt: {
    width: 2.26,
    length: 4.68,
    wheelRadius: 0.49,
    tireWidth: 0.37,
    wheelStyle: 'aero',
    wheelPositions: {
      fl: [-0.95, 0.49, -1.36],
      fr: [0.95, 0.49, -1.36],
      rl: [-0.98, 0.49, 1.42],
      rr: [0.98, 0.49, 1.42],
    },
    exhaustPositions: [
      [-0.28, 0.42, 2.32],
      [0.28, 0.42, 2.32],
    ],
    brakeLightPositions: [[0, 0.7, 2.31, 1.78]],
    headlightPositions: [[0, 0.56, -2.28, 1.66]],
    frontSplitter: { z: -2.34, y: 0.19, width: 2.22 },
    rearDiffuser: { z: 2.3, y: 0.21, width: 2.02 },
    skirtRange: { x: 1.06, y: 0.21, zStart: -0.76, zEnd: 0.82 },
    aeroPackage: 'volt_hyper',
    roofY: 1.24,
    flameColor: 0x38f9ff,
    accentHex: 0x38bdf8,
  },
  valkyrie: {
    width: 2.28,
    length: 4.82,
    wheelRadius: 0.5,
    tireWidth: 0.42,
    wheelStyle: 'f1slick',
    wheelPositions: {
      fl: [-0.96, 0.5, -1.42],
      fr: [0.96, 0.5, -1.42],
      rl: [-0.98, 0.5, 1.48],
      rr: [0.98, 0.5, 1.48],
    },
    exhaustPositions: [[0, 0.46, 2.34]],
    brakeLightPositions: [[0, 0.44, 2.38, 0.2]],
    headlightPositions: [],
    frontSplitter: { z: -2.4, y: 0.18, width: 2.26 },
    rearDiffuser: { z: 2.34, y: 0.2, width: 1.68 },
    skirtRange: { x: 0.88, y: 0.2, zStart: -0.58, zEnd: 0.92 },
    aeroPackage: 'valkyrie_f1',
    roofY: 1.2,
    flameColor: 0xff5a36,
    accentHex: 0xff3b1f,
  },
  nebula: {
    width: 2.3,
    length: 4.76,
    wheelRadius: 0.5,
    tireWidth: 0.38,
    wheelStyle: 'yspoke',
    wheelPositions: {
      fl: [-0.97, 0.5, -1.36],
      fr: [0.97, 0.5, -1.36],
      rl: [-1.0, 0.5, 1.44],
      rr: [1.0, 0.5, 1.44],
    },
    exhaustPositions: [
      [-0.36, 0.46, 2.35],
      [0.36, 0.46, 2.35],
    ],
    brakeLightPositions: [
      [-0.68, 0.72, 2.34, 0.58],
      [0.68, 0.72, 2.34, 0.58],
    ],
    headlightPositions: [
      [-0.78, 0.56, -2.3, 0.38],
      [0.78, 0.56, -2.3, 0.38],
    ],
    frontSplitter: { z: -2.38, y: 0.19, width: 2.24 },
    rearDiffuser: { z: 2.32, y: 0.22, width: 2.02 },
    skirtRange: { x: 1.08, y: 0.21, zStart: -0.8, zEnd: 0.84 },
    aeroPackage: 'nebula_ion',
    roofY: 1.28,
    flameColor: 0xa855f7,
    accentHex: 0xc084fc,
  },
  sleigh: {
    width: 2.38,
    length: 4.45,
    wheelRadius: 0.52,
    tireWidth: 0.34,
    wheelStyle: 'street5',
    wheelPositions: {
      fl: [-0.72, 0.45, -1.25],
      fr: [0.72, 0.45, -1.25],
      rl: [-0.72, 0.45, 1.25],
      rr: [0.72, 0.45, 1.25],
    },
    exhaustPositions: [
      [-0.44, 0.38, 2.02],
      [0.44, 0.38, 2.02],
    ],
    brakeLightPositions: [
      [-0.7, 0.32, 2.05, 0.26],
      [0.7, 0.32, 2.05, 0.26],
    ],
    headlightPositions: [
      [-0.64, 0.68, -1.96, 0.22],
      [0.64, 0.68, -1.96, 0.22],
    ],
    frontSplitter: { z: -2.05, y: 0.2, width: 1.8 },
    rearDiffuser: { z: 2.05, y: 0.22, width: 1.8 },
    skirtRange: { x: 1.0, y: 0.25, zStart: -0.6, zEnd: 0.6 },
    aeroPackage: 'sleigh',
    roofY: 2.1,
    flameColor: 0xffd700,
    accentHex: 0xfbbf24,
    sleighUrl: SLEIGH_GLB_URL,
    noWheels: true,
    targetLength: 4.45,
  },
};

const gltfLoader = new GLTFLoader();
const gltfPromises = new Map<string, Promise<GLTF>>();
const resolvedGltfs = new Map<string, GLTF>();

let sharedCarbonTexture: THREE.CanvasTexture | null = null;
let sharedShieldTexture: THREE.Texture | null = null;

function getSharedCarbonTexture(): THREE.CanvasTexture {
  if (sharedCarbonTexture) return sharedCarbonTexture;

  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0f131b';
  ctx.fillRect(0, 0, 64, 64);

  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const diag = ((x + y) / 8) % 2 === 0;
      ctx.fillStyle = diag ? '#1e2636' : '#131822';
      ctx.fillRect(x, y, 4, 8);
      ctx.fillStyle = diag ? '#131822' : '#252f42';
      ctx.fillRect(x + 4, y, 4, 8);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  sharedCarbonTexture = tex;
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

function getSharedShieldTexture(): THREE.Texture {
  if (sharedShieldTexture) return sharedShieldTexture;
  const tex = new THREE.TextureLoader().load(SHIELD_TEXTURE_URL);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  sharedShieldTexture = tex;
  return tex;
}

let preloaded = false;
export function preloadPublicCarModels(): void {
  if (preloaded) return;
  preloaded = true;
  getSharedShieldTexture();
  getSharedCarbonTexture();
  void loadPublicGltf(SLEIGH_GLB_URL).catch(() => {});
}

/**
 * Helper: Build a centered ExtrudeGeometry from a side profile (X = Z_forward-to-rear, Y = Height)
 * rotated cleanly into Three.js car space (-Z = front, +Z = rear, +Y = up) and centered on X = 0.
 */
function createSideExtrusion(
  points: Array<[number, number]>,
  width: number,
  bevelThickness = 0.06,
  bevelSize = 0.045,
  bevelSegments = 3,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const innerDepth = Math.max(0.04, width - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: bevelThickness > 0,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments: 8,
  });
  // Center along Z (which becomes X after rotateY(-Math.PI/2)), map shape X -> Z
  geo.translate(0, 0, -innerDepth * 0.5);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function drawLiveryTexture(
  canvas: HTMLCanvasElement,
  hex: string,
  accentHex: number,
  livery: LiveryPattern,
): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  const baseCol = new THREE.Color(hex);
  const accentCol = new THREE.Color(accentHex);

  // Subtle vertical metallic flake gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, `#${baseCol.clone().multiplyScalar(1.06).getHexString()}`);
  grad.addColorStop(0.55, `#${baseCol.getHexString()}`);
  grad.addColorStop(1, `#${baseCol.clone().multiplyScalar(0.82).getHexString()}`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  if (livery === 'stripes') {
    ctx.fillStyle = `#${accentCol.getHexString()}`;
    ctx.fillRect(w * 0.41, 0, w * 0.065, h);
    ctx.fillRect(w * 0.525, 0, w * 0.065, h);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(w * 0.392, 0, w * 0.014, h);
    ctx.fillRect(w * 0.594, 0, w * 0.014, h);
  } else if (livery === 'carbon_hood') {
    ctx.fillStyle = '#141923';
    ctx.fillRect(0, h * 0.48, w, h * 0.52);
    ctx.fillStyle = `#${accentCol.getHexString()}`;
    ctx.fillRect(0, h * 0.468, w, h * 0.014);
  } else if (livery === 'two_tone') {
    ctx.fillStyle = '#101520';
    ctx.fillRect(0, 0, w, h * 0.42);
    ctx.fillStyle = `#${accentCol.getHexString()}`;
    ctx.fillRect(0, h * 0.415, w, h * 0.022);
  }
}

function getRimColorHex(finish: RimFinish, accentHex: number): { color: number; metalness: number; roughness: number } {
  switch (finish) {
    case 'bronze':
      return { color: 0xc28840, metalness: 0.88, roughness: 0.24 };
    case 'carbon':
      return { color: 0x1e2430, metalness: 0.45, roughness: 0.38 };
    case 'neon':
      return { color: accentHex, metalness: 0.72, roughness: 0.18 };
    case 'titanium':
    default:
      return { color: 0xd4dde8, metalness: 0.92, roughness: 0.18 };
  }
}

export function buildCarRig(options: {
  carModel: CarModelId;
  paintColor: string;
  upgrades?: UpgradeLevels;
  customization?: PlayerCustomization;
  isSoftwareGl: boolean;
  contactShadowMap?: THREE.Texture;
  onModelLoaded?: () => void;
}): CarRig {
  const { carModel, paintColor, upgrades, customization, isSoftwareGl, contactShadowMap, onModelLoaded } = options;
  const spec = CAR_SPECS[carModel] ?? CAR_SPECS.viper;
  const livery: LiveryPattern = customization?.livery ?? 'none';
  const rimFinish: RimFinish = customization?.rimFinish ?? 'titanium';
  const customUnderglowHex = customization?.underglowColor
    ? new THREE.Color(customization.underglowColor).getHex()
    : spec.flameColor;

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

  // High-gloss metallic clearcoat paint texture (supports live setPaint + liveries)
  const paintCanvas = document.createElement('canvas');
  paintCanvas.width = 256;
  paintCanvas.height = 256;
  drawLiveryTexture(paintCanvas, paintColor, spec.accentHex, livery);

  const paintTex = trackTex(new THREE.CanvasTexture(paintCanvas));
  paintTex.colorSpace = THREE.SRGBColorSpace;
  paintTex.wrapS = THREE.RepeatWrapping;
  paintTex.wrapT = THREE.RepeatWrapping;
  paintTex.repeat.set(0.25, 0.25);

  let disposed = false;

  const paintMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: paintTex,
      metalness: 0.56,
      roughness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.3,
    }),
  );

  // Solid base paint (for sculpted side fenders/doors where canvas livery shouldn't tile oddly)
  const solidPaintMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paintColor),
      metalness: 0.56,
      roughness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.3,
    }),
  );

  const secondaryBodyMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: livery === 'two_tone' ? 0x101520 : new THREE.Color(paintColor).multiplyScalar(0.88),
      metalness: 0.45,
      roughness: 0.26,
      clearcoat: 0.85,
      clearcoatRoughness: 0.08,
    }),
  );

  const accentMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: spec.accentHex,
      emissive: spec.accentHex,
      emissiveIntensity: 1.25,
      metalness: 0.38,
      roughness: 0.2,
    }),
  );

  const carbonMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: getSharedCarbonTexture(),
      metalness: 0.35,
      roughness: 0.34,
      clearcoat: 0.7,
      clearcoatRoughness: 0.14,
    }),
  );

  const glassCanopyMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x09131f,
      metalness: 0.15,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      envMapIntensity: 1.6,
      transparent: true,
      opacity: 0.88,
    }),
  );

  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x14171f,
      metalness: 0.06,
      roughness: 0.84,
    }),
  );

  const rimSpec = getRimColorHex(rimFinish, spec.accentHex);
  const rimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: rimSpec.color,
      metalness: rimSpec.metalness,
      roughness: rimSpec.roughness,
      envMapIntensity: 1.35,
    }),
  );

  const titaniumMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb0becf,
      metalness: 0.92,
      roughness: 0.18,
    }),
  );

  const burntExhaustMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4f6496,
      emissive: 0x172554,
      emissiveIntensity: 0.28,
      metalness: 0.92,
      roughness: 0.18,
    }),
  );

  const darkBoreMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x070a10,
      metalness: 0.22,
      roughness: 0.86,
    }),
  );

  const cockpitInteriorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x181e29,
      metalness: 0.15,
      roughness: 0.72,
    }),
  );

  const rotorSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.9,
      roughness: 0.26,
    }),
  );

  const caliperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: spec.accentHex,
      metalness: 0.45,
      roughness: 0.24,
    }),
  );

  const drlHeadlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6f9ff,
      emissive: 0xbfefff,
      emissiveIntensity: 1.95,
      roughness: 0.08,
      metalness: 0.15,
    }),
  );

  const underglowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: customUnderglowHex,
      transparent: true,
      opacity: 0.56,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );

  const updatePaintColor = (hex: string) => {
    drawLiveryTexture(paintCanvas, hex, spec.accentHex, livery);
    paintTex.needsUpdate = true;
    solidPaintMat.color.set(hex);
    if (livery !== 'two_tone') {
      secondaryBodyMat.color.set(hex).multiplyScalar(0.88);
    }
  };

  // Wheels & steering pivots
  const wheelKeys: Array<{ key: 'fl' | 'fr' | 'rl' | 'rr'; isFront: boolean }> = [
    { key: 'fl', isFront: true },
    { key: 'fr', isFront: true },
    { key: 'rl', isFront: false },
    { key: 'rr', isFront: false },
  ];

  const wheels: THREE.Group[] = [];
  const frontPivots: THREE.Group[] = [];

  if (!spec.noWheels) {
    // High-detail Lathe profiled racing tire + forged multi-spoke alloy wheel + ventilated disc + caliper
    const r = spec.wheelRadius;
    const hw = spec.tireWidth * 0.5;
    const rimR = r * 0.68;

    const tireProfile: THREE.Vector2[] = [
      new THREE.Vector2(rimR * 0.94, -hw * 0.92),
      new THREE.Vector2(r * 0.96, -hw),
      new THREE.Vector2(r, -hw * 0.72),
      new THREE.Vector2(r, hw * 0.72),
      new THREE.Vector2(r * 0.96, hw),
      new THREE.Vector2(rimR * 0.94, hw * 0.92),
      new THREE.Vector2(rimR * 0.94, -hw * 0.92),
    ];
    const tireGeo = trackGeo(new THREE.LatheGeometry(tireProfile, 24));
    tireGeo.rotateZ(Math.PI / 2);

    const barrelProfile: THREE.Vector2[] = [
      new THREE.Vector2(rimR, hw * 0.88),
      new THREE.Vector2(rimR * 0.92, hw * 0.88),
      new THREE.Vector2(rimR * 0.84, hw * 0.58),
      new THREE.Vector2(rimR * 0.84, -hw * 0.72),
      new THREE.Vector2(rimR, -hw * 0.88),
    ];
    const barrelGeo = trackGeo(new THREE.LatheGeometry(barrelProfile, 22));
    barrelGeo.rotateZ(Math.PI / 2);

    const hubGeo = trackGeo(new THREE.CylinderGeometry(rimR * 0.28, rimR * 0.3, hw * 0.52, 14)).rotateZ(Math.PI / 2);
    const spokeGeo = trackGeo(new THREE.BoxGeometry(0.036, rimR * 0.84, rimR * 0.14));
    const ySpokeGeo = trackGeo(new THREE.BoxGeometry(0.032, rimR * 0.82, rimR * 0.095));
    const aeroFanGeo = trackGeo(new THREE.CylinderGeometry(rimR * 0.91, rimR * 0.91, 0.025, 20)).rotateZ(Math.PI / 2);
    const beadlockRingGeo = trackGeo(new THREE.TorusGeometry(rimR * 0.93, 0.022, 8, 22)).rotateY(Math.PI / 2);
    const f1SidewallRingGeo = trackGeo(new THREE.TorusGeometry(r * 0.81, 0.018, 6, 24)).rotateY(Math.PI / 2);

    const rotorGeo = trackGeo(new THREE.CylinderGeometry(rimR * 0.82, rimR * 0.82, 0.04, 18)).rotateZ(Math.PI / 2);
    const centerLockGeo = trackGeo(new THREE.CylinderGeometry(rimR * 0.17, rimR * 0.22, 0.055, 6)).rotateZ(Math.PI / 2);
    const caliperGeo = trackGeo(new THREE.BoxGeometry(0.095, rimR * 0.52, rimR * 0.34));

    for (const wk of wheelKeys) {
      const [wx, wy, wz] = spec.wheelPositions[wk.key];
      const isLeft = wx < 0;
      const outSign = isLeft ? -1 : 1;

      const pivot = new THREE.Group();
      pivot.position.set(wx, wy, wz);

      const spinGroup = new THREE.Group();
      const tire = new THREE.Mesh(tireGeo, tireMat);
      tire.castShadow = !isSoftwareGl;
      tire.receiveShadow = true;
      spinGroup.add(tire);

      const barrel = new THREE.Mesh(barrelGeo, rimMat);
      spinGroup.add(barrel);

      const hub = new THREE.Mesh(hubGeo, rimMat);
      hub.position.x = outSign * hw * 0.45;
      spinGroup.add(hub);

      const outerFaceX = outSign * hw * 0.72;
      if (spec.wheelStyle === 'aero') {
        const fan = new THREE.Mesh(aeroFanGeo, rimMat);
        fan.position.x = outerFaceX;
        spinGroup.add(fan);
        for (let s = 0; s < 6; s++) {
          const fin = new THREE.Mesh(ySpokeGeo, carbonMat);
          fin.position.x = outerFaceX + outSign * 0.012;
          fin.rotation.x = (s * Math.PI) / 3;
          spinGroup.add(fin);
        }
      } else if (spec.wheelStyle === 'yspoke') {
        for (let s = 0; s < 5; s++) {
          const a = (s * Math.PI * 2) / 5;
          for (const spread of [-0.14, 0.14]) {
            const sp = new THREE.Mesh(ySpokeGeo, rimMat);
            sp.position.set(
              outerFaceX,
              Math.cos(a + spread * 0.5) * rimR * 0.44,
              Math.sin(a + spread * 0.5) * rimR * 0.44,
            );
            sp.rotation.x = -(a + spread);
            spinGroup.add(sp);
          }
        }
      } else if (spec.wheelStyle === 'deepdish') {
        const dishLip = new THREE.Mesh(beadlockRingGeo, titaniumMat);
        dishLip.position.x = outSign * hw * 0.86;
        spinGroup.add(dishLip);
        for (let s = 0; s < 6; s++) {
          const a = (s * Math.PI) / 3;
          const sp = new THREE.Mesh(spokeGeo, rimMat);
          sp.position.set(outSign * hw * 0.54, Math.cos(a) * rimR * 0.42, Math.sin(a) * rimR * 0.42);
          sp.rotation.x = -a;
          spinGroup.add(sp);
        }
      } else if (spec.wheelStyle === 'offroad') {
        const bead = new THREE.Mesh(beadlockRingGeo, accentMaterial);
        bead.position.x = outSign * hw * 0.86;
        spinGroup.add(bead);
        for (let s = 0; s < 6; s++) {
          const a = (s * Math.PI) / 3;
          const sp = new THREE.Mesh(spokeGeo, rimMat);
          sp.position.set(outerFaceX * 0.9, Math.cos(a) * rimR * 0.42, Math.sin(a) * rimR * 0.42);
          sp.rotation.x = -a;
          spinGroup.add(sp);
        }
      } else if (spec.wheelStyle === 'f1slick') {
        const swRing = new THREE.Mesh(f1SidewallRingGeo, accentMaterial);
        swRing.position.x = outSign * hw * 0.94;
        const cover = new THREE.Mesh(aeroFanGeo, carbonMat);
        cover.position.x = outerFaceX;
        spinGroup.add(swRing, cover);
      } else {
        for (let s = 0; s < 5; s++) {
          const a = (s * Math.PI * 2) / 5;
          const sp = new THREE.Mesh(spokeGeo, rimMat);
          sp.position.set(outerFaceX, Math.cos(a) * rimR * 0.44, Math.sin(a) * rimR * 0.44);
          sp.rotation.x = -a;
          spinGroup.add(sp);
        }
      }

      const rotor = new THREE.Mesh(rotorGeo, rotorSteelMat);
      rotor.position.x = outSign * hw * 0.25;
      spinGroup.add(rotor);

      const lockNut = new THREE.Mesh(centerLockGeo, caliperMat);
      lockNut.position.x = outerFaceX + outSign * 0.04;
      spinGroup.add(lockNut);

      const caliper = new THREE.Mesh(caliperGeo, caliperMat);
      caliper.position.set(outSign * hw * 0.25, rimR * 0.42, rimR * 0.34);
      pivot.add(caliper);

      pivot.add(spinGroup);
      root.add(pivot);
      wheels.push(spinGroup);
      if (wk.isFront) frontPivots.push(pivot);
    }
  }

  // === Sculpted Chassis / Sleigh Body Assembly ===
  const chassisGroup = new THREE.Group();
  bodyGroup.add(chassisGroup);
  const preservedGltfMaterials: THREE.MeshStandardMaterial[] = [];

  if (spec.sleighUrl) {
    // Festive placeholder while sleigh.glb attaches
    const fbSleighGroup = new THREE.Group();
    const fbHull = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(spec.width * 0.68, 0.72, spec.length * 0.76)),
      solidPaintMat,
    );
    fbHull.position.set(0, 0.66, 0.12);
    fbSleighGroup.add(fbHull);
    chassisGroup.add(fbSleighGroup);

    const attachSleighGltf = (gltf: GLTF) => {
      if (disposed) return;
      chassisGroup.remove(fbSleighGroup);
      const clonedRoot = gltf.scene.clone(true);
      const wrapper = new THREE.Group();
      wrapper.rotation.y = Math.PI;

      const rawBox = new THREE.Box3().setFromObject(clonedRoot);
      const rawSize = new THREE.Vector3();
      const rawCenter = new THREE.Vector3();
      rawBox.getSize(rawSize);
      rawBox.getCenter(rawCenter);
      const fitScale = (spec.targetLength ?? 4.45) / Math.max(0.01, rawSize.z);
      wrapper.scale.setScalar(fitScale);
      clonedRoot.position.set(-rawCenter.x, -rawBox.min.y + 0.04 / fitScale, -rawCenter.z);

      clonedRoot.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          const origMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const clonedMats = origMats.map((m) => {
            const c = m.clone() as THREE.MeshStandardMaterial;
            c.envMapIntensity = 1.25;
            trackMat(c);
            preservedGltfMaterials.push(c);
            return c;
          });
          mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
          mesh.castShadow = !isSoftwareGl;
          mesh.receiveShadow = true;
        }
      });

      wrapper.add(clonedRoot);
      chassisGroup.add(wrapper);
      onModelLoaded?.();
    };

    const cached = resolvedGltfs.get(spec.sleighUrl);
    if (cached) {
      attachSleighGltf(cached);
    } else {
      void loadPublicGltf(spec.sleighUrl).then(attachSleighGltf).catch(() => {});
    }
  } else {
    // Build bespoke studio-grade sculpted automotive body per carModel
    const addMesh = (geo: THREE.BufferGeometry, mat: THREE.Material, castShadow = true) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = castShadow && !isSoftwareGl;
      m.receiveShadow = true;
      chassisGroup.add(m);
      return m;
    };

    // Helper: sculpted wheel-arch fender flares for widebody/GT/truck cars
    const addWheelArchFlares = (
      xPos: number,
      zFront: number,
      zRear: number,
      archY: number,
      flareWidth: number,
      flareRadius: number,
      mat: THREE.Material,
    ) => {
      const archGeo = trackGeo(
        new THREE.TorusGeometry(flareRadius, flareWidth * 0.45, 8, 16, Math.PI),
      );
      archGeo.rotateY(Math.PI / 2);
      for (const side of [-1, 1]) {
        for (const zPos of [zFront, zRear]) {
          const arch = addMesh(archGeo, mat);
          arch.position.set(side * xPos, archY, zPos);
        }
      }
    };

    // Helper: twin racing bucket seats + halo cockpit interior peeking through glass canopy
    const addCockpitInterior = (zCenter: number, yFloor: number, seatSpread = 0.34) => {
      const seatBackGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.42, 0.1));
      const headrestGeo = trackGeo(new THREE.BoxGeometry(0.2, 0.18, 0.08));
      for (const sx of [-seatSpread, seatSpread]) {
        const back = addMesh(seatBackGeo, cockpitInteriorMat, false);
        back.position.set(sx, yFloor + 0.22, zCenter + 0.16);
        back.rotation.x = 0.24;
        const hr = addMesh(headrestGeo, accentMaterial, false);
        hr.position.set(sx, yFloor + 0.44, zCenter + 0.2);
      }
    };

    if (spec.aeroPackage === 'viper_gt') {
      // 1. VIPER GT — Long-hood V10 grand tourer with sculpted haunches & twin hood extractors
      const lowerTub = createSideExtrusion(
        [
          [-2.24, 0.24],
          [-2.18, 0.56],
          [-1.72, 0.84],
          [-0.68, 0.92],
          [0.85, 0.95],
          [1.82, 0.98],
          [2.22, 0.86],
          [2.24, 0.32],
        ],
        1.88,
        0.1,
        0.06,
      );
      addMesh(trackGeo(lowerTub), paintMaterial);

      // Teardrop GT coupe greenhouse
      const canopy = createSideExtrusion(
        [
          [-0.64, 0.86],
          [-0.12, 1.35],
          [0.74, 1.36],
          [1.62, 0.95],
          [0.92, 0.82],
        ],
        1.42,
        0.08,
        0.05,
      );
      addMesh(trackGeo(canopy), glassCanopyMat);

      // Roof spine cap
      const roofCap = createSideExtrusion(
        [
          [-0.08, 1.34],
          [0.72, 1.35],
          [0.64, 1.29],
          [-0.02, 1.29],
        ],
        1.22,
        0.04,
        0.02,
      );
      addMesh(trackGeo(roofCap), secondaryBodyMat);

      // Sculpted hood power bulge + twin carbon louvers
      const hoodBulge = createSideExtrusion(
        [
          [-1.92, 0.72],
          [-1.36, 0.94],
          [-0.72, 0.96],
          [-0.74, 0.82],
        ],
        0.74,
        0.04,
        0.03,
      );
      addMesh(trackGeo(hoodBulge), paintMaterial);

      const hoodVentGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.035, 0.42));
      for (const sx of [-0.4, 0.4]) {
        const vent = addMesh(hoodVentGeo, carbonMat, false);
        vent.position.set(sx, 0.91, -1.26);
        vent.rotation.x = 0.08;
      }

      // Muscular rear haunch swells + ducktail spoiler
      const haunchGeo = createSideExtrusion(
        [
          [0.52, 0.62],
          [1.1, 0.98],
          [1.92, 0.98],
          [2.16, 0.78],
          [1.82, 0.48],
        ],
        0.34,
        0.05,
        0.04,
      );
      trackGeo(haunchGeo);
      for (const side of [-1, 1]) {
        const haunch = addMesh(haunchGeo, solidPaintMat);
        haunch.position.x = side * 0.9;
      }

      const ducktail = createSideExtrusion(
        [
          [1.92, 0.92],
          [2.26, 1.08],
          [2.28, 0.96],
          [1.98, 0.84],
        ],
        1.78,
        0.03,
        0.02,
      );
      addMesh(trackGeo(ducktail), carbonMat);

      // Recessed aggressive front grille mouth
      const grille = addMesh(trackGeo(new THREE.BoxGeometry(1.26, 0.24, 0.08)), darkBoreMat, false);
      grille.position.set(0, 0.44, -2.23);
      addWheelArchFlares(1.06, -1.36, 1.32, 0.52, 0.14, 0.56, solidPaintMat);
      addCockpitInterior(0.22, 0.78);
    } else if (spec.aeroPackage === 'interceptor_pursuit') {
      // 2. APEX INTERCEPTOR — Widebody muscle pursuit cruiser with tactical bullbar & LED lightbar
      const lowerTub = createSideExtrusion(
        [
          [-2.36, 0.26],
          [-2.32, 0.76],
          [-1.12, 0.92],
          [0.92, 0.96],
          [2.32, 0.94],
          [2.36, 0.34],
        ],
        1.98,
        0.08,
        0.05,
      );
      addMesh(trackGeo(lowerTub), paintMaterial);

      const canopy = createSideExtrusion(
        [
          [-0.92, 0.88],
          [-0.4, 1.43],
          [0.92, 1.42],
          [1.76, 0.95],
          [1.0, 0.82],
        ],
        1.56,
        0.07,
        0.04,
      );
      addMesh(trackGeo(canopy), glassCanopyMat);

      const roofCap = createSideExtrusion(
        [
          [-0.36, 1.42],
          [0.88, 1.41],
          [0.8, 1.33],
          [-0.28, 1.34],
        ],
        1.4,
        0.04,
        0.02,
      );
      addMesh(trackGeo(roofCap), carbonMat);

      // Heavy front steel pursuit ram-bar
      const ramMain = addMesh(trackGeo(new THREE.BoxGeometry(1.76, 0.1, 0.12)), titaniumMat);
      ramMain.position.set(0, 0.68, -2.42);
      const ramLow = addMesh(trackGeo(new THREE.BoxGeometry(1.66, 0.08, 0.1)), darkBoreMat);
      ramLow.position.set(0, 0.42, -2.43);
      for (const sx of [-0.52, 0.52]) {
        const upright = addMesh(trackGeo(new THREE.BoxGeometry(0.08, 0.46, 0.14)), darkBoreMat);
        upright.position.set(sx, 0.56, -2.38);
      }

      // Rear deck spoiler + side armor strakes
      const pursuitWing = addMesh(trackGeo(new THREE.BoxGeometry(1.94, 0.06, 0.28)), carbonMat);
      pursuitWing.position.set(0, 1.12, 2.18);
      for (const side of [-1, 1]) {
        const pylon = addMesh(trackGeo(new THREE.BoxGeometry(0.06, 0.2, 0.18)), darkBoreMat);
        pylon.position.set(side * 0.56, 1.0, 2.18);
      }

      addWheelArchFlares(1.12, -1.42, 1.4, 0.54, 0.16, 0.58, darkBoreMat);
      addCockpitInterior(0.18, 0.82);
    } else if (spec.aeroPackage === 'titan_baja') {
      // 3. TITAN STRIKER — Heavy Armored Baja Trophy Truck with exposed rollcage & roof rally bar
      const chassisBase = createSideExtrusion(
        [
          [-2.38, 0.4],
          [-2.32, 1.04],
          [-1.08, 1.14],
          [0.72, 1.12],
          [2.32, 1.08],
          [2.36, 0.46],
        ],
        1.94,
        0.08,
        0.05,
      );
      addMesh(trackGeo(chassisBase), paintMaterial);

      // Upright armored crew cab
      const cabGlass = createSideExtrusion(
        [
          [-1.04, 1.1],
          [-0.64, 1.72],
          [0.54, 1.72],
          [0.76, 1.12],
        ],
        1.64,
        0.07,
        0.04,
      );
      addMesh(trackGeo(cabGlass), glassCanopyMat);

      const cabRoof = createSideExtrusion(
        [
          [-0.62, 1.71],
          [0.52, 1.71],
          [0.48, 1.63],
          [-0.56, 1.63],
        ],
        1.5,
        0.04,
        0.02,
      );
      addMesh(trackGeo(cabRoof), solidPaintMat);

      // Front bash skid plate & bullbar
      const bashPlate = addMesh(trackGeo(new THREE.BoxGeometry(1.56, 0.34, 0.2)), titaniumMat);
      bashPlate.position.set(0, 0.46, -2.35);
      bashPlate.rotation.x = 0.42;

      // Rear Baja tubular rollcage + angled spare tire inside bed
      const spareTire = addMesh(trackGeo(new THREE.TorusGeometry(0.42, 0.15, 10, 20)), tireMat);
      spareTire.position.set(0, 1.14, 1.62);
      spareTire.rotation.x = 0.68;

      const hoopGeo = trackGeo(new THREE.TorusGeometry(0.84, 0.055, 8, 18, Math.PI));
      const hoop = addMesh(hoopGeo, darkBoreMat);
      hoop.position.set(0, 1.08, 0.96);
      const braceGeo = trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 1.48, 8));
      for (const side of [-1, 1]) {
        const brace = addMesh(braceGeo, darkBoreMat);
        brace.position.set(side * 0.72, 1.38, 1.56);
        brace.rotation.x = 0.95;
      }

      addWheelArchFlares(1.13, -1.44, 1.34, 0.62, 0.18, 0.67, darkBoreMat);
    } else if (spec.aeroPackage === 'kurogane_gtr') {
      // 4. KUROGANE GT-R — Widebody JDM Touge Legend with intercooler mouth & swan-neck wing
      const bodyCore = createSideExtrusion(
        [
          [-2.28, 0.22],
          [-2.24, 0.72],
          [-1.02, 0.9],
          [0.84, 0.94],
          [2.24, 0.96],
          [2.28, 0.3],
        ],
        1.94,
        0.07,
        0.04,
      );
      addMesh(trackGeo(bodyCore), paintMaterial);

      const canopy = createSideExtrusion(
        [
          [-0.86, 0.86],
          [-0.28, 1.37],
          [0.8, 1.37],
          [1.64, 0.94],
          [0.88, 0.84],
        ],
        1.5,
        0.06,
        0.04,
      );
      addMesh(trackGeo(canopy), glassCanopyMat);

      const roofCap = createSideExtrusion(
        [
          [-0.24, 1.36],
          [0.76, 1.36],
          [0.7, 1.29],
          [-0.18, 1.29],
        ],
        1.34,
        0.04,
        0.02,
      );
      addMesh(trackGeo(roofCap), carbonMat);

      // Exposed aluminum FMIC intercooler behind bumper mouth
      const intercooler = addMesh(trackGeo(new THREE.BoxGeometry(1.18, 0.28, 0.12)), titaniumMat, false);
      intercooler.position.set(0, 0.38, -2.24);
      const hoodScoop = addMesh(trackGeo(new THREE.BoxGeometry(0.72, 0.06, 0.64)), carbonMat);
      hoodScoop.position.set(0, 0.84, -1.46);
      hoodScoop.rotation.x = 0.11;

      addWheelArchFlares(1.11, -1.36, 1.34, 0.51, 0.16, 0.56, solidPaintMat);
      addCockpitInterior(0.18, 0.8);
    } else if (spec.aeroPackage === 'phantom_lmp') {
      // 5. PHANTOM LMP — Le Mans Prototype with sculpted pontoon wheel pods & dorsal shark fin
      const centralMono = createSideExtrusion(
        [
          [-2.36, 0.18],
          [-2.18, 0.52],
          [-1.32, 0.66],
          [0.92, 0.68],
          [2.32, 0.72],
          [2.34, 0.24],
        ],
        1.22,
        0.08,
        0.05,
      );
      addMesh(trackGeo(centralMono), paintMaterial);

      // Teardrop endurance cockpit bubble
      const bubble = createSideExtrusion(
        [
          [-0.96, 0.6],
          [-0.36, 1.22],
          [0.54, 1.21],
          [1.34, 0.72],
        ],
        1.04,
        0.1,
        0.06,
      );
      addMesh(trackGeo(bubble), glassCanopyMat);

      // Twin sculpted aerodynamic pontoon fenders wrapping all 4 corners
      const pontoon = createSideExtrusion(
        [
          [-2.34, 0.22],
          [-2.24, 0.74],
          [-1.34, 0.86],
          [-0.65, 0.64],
          [0.64, 0.66],
          [1.42, 0.88],
          [2.26, 0.82],
          [2.32, 0.26],
        ],
        0.48,
        0.06,
        0.05,
      );
      trackGeo(pontoon);
      for (const side of [-1, 1]) {
        const pod = addMesh(pontoon, solidPaintMat);
        pod.position.x = side * 0.78;
      }

      // Dorsal LMP Shark Fin connecting canopy to wing
      const fin = createSideExtrusion(
        [
          [0.36, 1.18],
          [1.96, 1.22],
          [2.16, 0.72],
          [0.68, 0.7],
        ],
        0.06,
        0.01,
        0.01,
      );
      addMesh(trackGeo(fin), carbonMat);
    } else if (spec.aeroPackage === 'blockster_raid') {
      // 6. BLOCKSTER VOXEL — Faceted Cyber Rally Raid Buggy with tubular exoskeleton & roof light rack
      const wedgeHull = createSideExtrusion(
        [
          [-2.28, 0.34],
          [-2.18, 0.86],
          [-1.08, 1.04],
          [0.98, 1.06],
          [2.24, 0.98],
          [2.28, 0.4],
        ],
        1.88,
        0.04,
        0.03,
        1,
      );
      addMesh(trackGeo(wedgeHull), paintMaterial);

      // Stealth faceted cabin
      const stealthCab = createSideExtrusion(
        [
          [-0.98, 1.02],
          [-0.46, 1.62],
          [0.84, 1.62],
          [1.64, 1.04],
        ],
        1.48,
        0.04,
        0.02,
        1,
      );
      addMesh(trackGeo(stealthCab), glassCanopyMat);

      const rack = addMesh(trackGeo(new THREE.BoxGeometry(1.42, 0.08, 1.18)), carbonMat);
      rack.position.set(0, 1.66, 0.2);

      // Rugged chamfered trapezoid fender flares
      const flareBox = trackGeo(new THREE.BoxGeometry(0.24, 0.28, 1.12));
      for (const side of [-1, 1]) {
        for (const zPos of [-1.4, 1.38]) {
          const fl = addMesh(flareBox, darkBoreMat);
          fl.position.set(side * 1.02, 0.92, zPos);
        }
      }

      // Exposed tubular exoskeleton rails along roof pillars
      const railGeo = trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 1.56, 8));
      for (const side of [-1, 1]) {
        const rail = addMesh(railGeo, accentMaterial);
        rail.position.set(side * 0.82, 1.34, 0.14);
        rail.rotation.x = Math.PI / 2;
      }
    } else if (spec.aeroPackage === 'volt_hyper') {
      // 7. VOLT HYPERION — Ultra-low wedge electric hypercar with Venturi side channels
      const hyperNose = createSideExtrusion(
        [
          [-2.34, 0.2],
          [-2.14, 0.56],
          [-1.12, 0.78],
          [0.98, 0.82],
          [2.28, 0.78],
          [2.32, 0.24],
        ],
        1.98,
        0.1,
        0.06,
      );
      addMesh(trackGeo(hyperNose), paintMaterial);

      const canopy = createSideExtrusion(
        [
          [-0.86, 0.74],
          [-0.22, 1.22],
          [0.64, 1.22],
          [1.48, 0.8],
        ],
        1.36,
        0.09,
        0.05,
      );
      addMesh(trackGeo(canopy), glassCanopyMat);

      // Side Venturi aero blades + glowing turbine spine louver
      const bladeGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.36, 1.35));
      for (const side of [-1, 1]) {
        const blade = addMesh(bladeGeo, carbonMat);
        blade.position.set(side * 1.04, 0.54, 0.06);
        blade.rotation.y = side * 0.08;
      }
      const spineGlow = addMesh(trackGeo(new THREE.BoxGeometry(0.16, 0.04, 0.94)), accentMaterial, false);
      spineGlow.position.set(0, 0.85, 1.48);

      addWheelArchFlares(1.06, -1.36, 1.42, 0.52, 0.12, 0.54, solidPaintMat);
    } else if (spec.aeroPackage === 'valkyrie_f1') {
      // 8. APEX VALKYRIE — Open-wheel Formula 1 Apex Racer with Halo, sidepods & exposed wishbones
      // Narrow sculpted monocoque + needle nose cone
      const monocoque = createSideExtrusion(
        [
          [-2.36, 0.28],
          [-1.78, 0.56],
          [-0.88, 0.74],
          [0.34, 0.78],
          [1.04, 1.12],
          [2.22, 0.68],
          [2.34, 0.32],
        ],
        0.64,
        0.08,
        0.05,
      );
      addMesh(trackGeo(monocoque), paintMaterial);

      // Sculpted undercut F1 sidepods
      const sidepod = createSideExtrusion(
        [
          [-0.64, 0.24],
          [-0.62, 0.74],
          [0.24, 0.76],
          [1.56, 0.58],
          [1.64, 0.26],
        ],
        0.48,
        0.06,
        0.04,
      );
      trackGeo(sidepod);
      for (const side of [-1, 1]) {
        const pod = addMesh(sidepod, solidPaintMat);
        pod.position.x = side * 0.54;
        const intake = addMesh(trackGeo(new THREE.BoxGeometry(0.42, 0.34, 0.08)), darkBoreMat, false);
        intake.position.set(side * 0.54, 0.54, -0.63);
      }

      // Cockpit Halo + Driver Helmet
      const haloRing = addMesh(trackGeo(new THREE.TorusGeometry(0.32, 0.036, 8, 18, Math.PI)), carbonMat);
      haloRing.position.set(0, 0.84, -0.02);
      haloRing.rotation.x = Math.PI / 2;
      const haloPillar = addMesh(trackGeo(new THREE.CylinderGeometry(0.03, 0.035, 0.24, 8)), carbonMat);
      haloPillar.position.set(0, 0.75, -0.34);
      haloPillar.rotation.x = -0.35;
      const helmet = addMesh(trackGeo(new THREE.SphereGeometry(0.19, 14, 14)), accentMaterial);
      helmet.position.set(0, 0.78, 0.1);

      // Multi-element carbon F1 front wing
      const frontWingMain = addMesh(trackGeo(new THREE.BoxGeometry(2.28, 0.05, 0.42)), carbonMat);
      frontWingMain.position.set(0, 0.2, -2.26);
      const frontWingFlap = addMesh(trackGeo(new THREE.BoxGeometry(2.24, 0.04, 0.2)), accentMaterial);
      frontWingFlap.position.set(0, 0.27, -2.14);
      frontWingFlap.rotation.x = 0.28;
      for (const side of [-1, 1]) {
        const ep = addMesh(trackGeo(new THREE.BoxGeometry(0.045, 0.24, 0.52)), carbonMat);
        ep.position.set(side * 1.14, 0.26, -2.22);
      }

      // Exposed carbon double-wishbone suspension arms
      const armGeo = trackGeo(new THREE.BoxGeometry(0.68, 0.03, 0.06));
      for (const side of [-1, 1]) {
        for (const zPos of [-1.42, 1.48]) {
          for (const armZ of [-0.1, 0.1]) {
            const arm = addMesh(armGeo, carbonMat, false);
            arm.position.set(side * 0.58, 0.48, zPos + armZ);
          }
        }
      }
    } else {
      // 9. NEBULA ION LM — Closed-canopy cosmic prototype with dual plasma nacelles & gull-wing
      const deltaCore = createSideExtrusion(
        [
          [-2.36, 0.2],
          [-2.14, 0.58],
          [-0.98, 0.82],
          [0.98, 0.86],
          [2.32, 0.8],
          [2.36, 0.26],
        ],
        1.94,
        0.1,
        0.06,
      );
      addMesh(trackGeo(deltaCore), paintMaterial);

      // Twin-bubble fighter canopy
      const jetCanopy = createSideExtrusion(
        [
          [-0.96, 0.76],
          [-0.24, 1.27],
          [0.68, 1.26],
          [1.58, 0.82],
        ],
        1.26,
        0.09,
        0.05,
      );
      addMesh(trackGeo(jetCanopy), glassCanopyMat);

      // Twin dorsal plasma intake nacelles + floating side aero fins
      const nacelleGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.22, 1.18, 14)).rotateX(Math.PI / 2);
      const plasmaRingGeo = trackGeo(new THREE.TorusGeometry(0.19, 0.03, 8, 18));
      for (const side of [-1, 1]) {
        const nac = addMesh(nacelleGeo, carbonMat);
        nac.position.set(side * 0.42, 0.72, 1.64);
        const ring = addMesh(plasmaRingGeo, accentMaterial, false);
        ring.position.set(side * 0.42, 0.72, 2.24);
        const winglet = addMesh(trackGeo(new THREE.BoxGeometry(0.05, 0.34, 0.96)), solidPaintMat);
        winglet.position.set(side * 1.12, 0.62, 0.24);
        winglet.rotation.z = side * -0.18;
      }

      addWheelArchFlares(1.09, -1.36, 1.44, 0.52, 0.14, 0.56, solidPaintMat);
    }
  }

  // === Shared Motorsport / Sleigh Detail Layer ===
  const detailGroup = new THREE.Group();
  bodyGroup.add(detailGroup);

  if (!spec.noWheels) {
    // 1. Carbon Front Aero Splitter + Aluminum Tie Struts + Dive-Plane Canards (skip for Valkyrie F1 which has dedicated F1 wing)
    if (spec.aeroPackage !== 'valkyrie_f1') {
      const sw = spec.frontSplitter.width * 0.5;
      const splitterShape = new THREE.Shape();
      splitterShape.moveTo(-sw, 0);
      splitterShape.lineTo(-sw * 0.86, 0.32);
      splitterShape.lineTo(sw * 0.86, 0.32);
      splitterShape.lineTo(sw, 0);
      splitterShape.closePath();

      const splitterGeo = trackGeo(
        new THREE.ExtrudeGeometry(splitterShape, {
          depth: 0.045,
          bevelEnabled: true,
          bevelThickness: 0.012,
          bevelSize: 0.02,
          bevelSegments: 1,
        }),
      );
      splitterGeo.rotateX(Math.PI / 2);
      const splitterMesh = new THREE.Mesh(splitterGeo, carbonMat);
      splitterMesh.position.set(0, spec.frontSplitter.y, spec.frontSplitter.z);
      splitterMesh.castShadow = !isSoftwareGl;
      detailGroup.add(splitterMesh);

      const splitterTrim = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(spec.frontSplitter.width * 0.82, 0.024, 0.035)),
        accentMaterial,
      );
      splitterTrim.position.set(0, spec.frontSplitter.y - 0.015, spec.frontSplitter.z - 0.32);
      detailGroup.add(splitterTrim);

      const canardGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.028, 0.28));
      for (const side of [-1, 1]) {
        const canard = new THREE.Mesh(canardGeo, carbonMat);
        canard.position.set(side * (sw * 0.94), spec.frontSplitter.y + 0.18, spec.frontSplitter.z + 0.12);
        canard.rotation.z = side * 0.22;
        canard.rotation.y = side * -0.18;
        detailGroup.add(canard);
      }
    }

    // 2. Sculpted LED DRL Headlight Blades + Housing Bezels
    for (const [hx, hy, hz, hw] of spec.headlightPositions) {
      const bezel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(hw + 0.06, 0.095, 0.06)), darkBoreMat);
      bezel.position.set(hx, hy, hz);
      const blade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(hw, 0.052, 0.05)), drlHeadlightMat);
      blade.position.set(hx, hy, hz - 0.018);
      detailGroup.add(bezel, blade);
    }

    // 3. Carbon Side Aero Skirts with Accent Trim
    const skirtLen = spec.skirtRange.zEnd - spec.skirtRange.zStart;
    const skirtMidZ = (spec.skirtRange.zStart + spec.skirtRange.zEnd) * 0.5;
    const skirtGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.05, skirtLen));
    const skirtAccentGeo = trackGeo(new THREE.BoxGeometry(0.03, 0.022, skirtLen * 0.94));
    for (const side of [-1, 1]) {
      const skirt = new THREE.Mesh(skirtGeo, carbonMat);
      skirt.position.set(side * spec.skirtRange.x, spec.skirtRange.y, skirtMidZ);
      const sTrim = new THREE.Mesh(skirtAccentGeo, accentMaterial);
      sTrim.position.set(side * (spec.skirtRange.x + 0.065), spec.skirtRange.y + 0.006, skirtMidZ);
      detailGroup.add(skirt, sTrim);
    }

    // 4. Multi-Fin Carbon Rear Diffuser
    const diffTray = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(spec.rearDiffuser.width, 0.055, 0.34)),
      carbonMat,
    );
    diffTray.position.set(0, spec.rearDiffuser.y, spec.rearDiffuser.z);
    diffTray.rotation.x = 0.16;
    detailGroup.add(diffTray);

    const finGeo = trackGeo(new THREE.BoxGeometry(0.036, 0.16, 0.36));
    const finCount = 4;
    const finSpan = spec.rearDiffuser.width * 0.72;
    for (let i = 0; i < finCount; i++) {
      const fx = -finSpan * 0.5 + (finSpan * i) / (finCount - 1);
      const fin = new THREE.Mesh(finGeo, carbonMat);
      fin.position.set(fx, spec.rearDiffuser.y - 0.04, spec.rearDiffuser.z + 0.04);
      detailGroup.add(fin);
    }
  } else {
    // Festive Sleigh golden runner energy strips & warm holiday coach lanterns + Twin Aurora Jet Boosters
    const runnerStripGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.04, 3.25));
    const lanternMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfbbf24,
        emissiveIntensity: 1.9,
        roughness: 0.15,
      }),
    );
    const lanternGeo = trackGeo(new THREE.SphereGeometry(0.11, 10, 10));
    for (const side of [-1, 1]) {
      const strip = new THREE.Mesh(runnerStripGeo, accentMaterial);
      strip.position.set(side * 0.72, 0.075, 0.05);
      detailGroup.add(strip);

      const lantern = new THREE.Mesh(lanternGeo, lanternMat);
      lantern.position.set(side * 0.68, 0.88, -1.68);
      detailGroup.add(lantern);
    }

    const nacelleGeo = trackGeo(new THREE.CylinderGeometry(0.165, 0.21, 0.72, 14)).rotateX(Math.PI / 2);
    const goldTrimRingGeo = trackGeo(new THREE.TorusGeometry(0.19, 0.032, 8, 18));
    const coreRingMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38f9ff,
        emissive: 0xfbbf24,
        emissiveIntensity: 2.1,
        roughness: 0.12,
      }),
    );
    const coreGlowGeo = trackGeo(new THREE.CylinderGeometry(0.125, 0.125, 0.08, 14)).rotateX(Math.PI / 2);

    for (const [ex, ey, ez] of spec.exhaustPositions) {
      const nacelle = new THREE.Mesh(nacelleGeo, titaniumMat);
      nacelle.position.set(ex, ey, ez - 0.34);
      nacelle.castShadow = !isSoftwareGl;

      const frontRing = new THREE.Mesh(goldTrimRingGeo, accentMaterial);
      frontRing.position.set(ex, ey, ez - 0.66);

      const nozzleRing = new THREE.Mesh(goldTrimRingGeo, accentMaterial);
      nozzleRing.position.set(ex, ey, ez + 0.01);

      const coreDisk = new THREE.Mesh(coreGlowGeo, coreRingMat);
      coreDisk.position.set(ex, ey, ez - 0.01);

      detailGroup.add(nacelle, frontRing, nozzleRing, coreDisk);
    }
  }

  // 5. Flared Burnt-Titanium Exhaust Barrels (LatheGeometry) + Dual-Layer Nitro Flames
  const barrelPts = [
    new THREE.Vector2(0.072, -0.2),
    new THREE.Vector2(0.085, 0.0),
    new THREE.Vector2(0.1, 0.11),
    new THREE.Vector2(0.09, 0.12),
    new THREE.Vector2(0.068, 0.04),
  ];
  const barrelGeo = trackGeo(new THREE.LatheGeometry(barrelPts, 14));
  barrelGeo.rotateX(Math.PI / 2);
  const boreGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.14, 12)).rotateX(Math.PI / 2);

  const flameMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: spec.flameColor,
      transparent: true,
      opacity: 0.9,
    }),
  );
  const flameCoreMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
    }),
  );
  const flameGeo = trackGeo(new THREE.ConeGeometry(spec.noWheels ? 0.175 : 0.12, spec.noWheels ? 1.65 : 1.32, 12));
  flameGeo.rotateX(Math.PI / 2);
  flameGeo.translate(0, 0, spec.noWheels ? 0.82 : 0.66);
  const flameCoreGeo = trackGeo(
    new THREE.ConeGeometry(spec.noWheels ? 0.09 : 0.062, spec.noWheels ? 1.05 : 0.84, 10),
  );
  flameCoreGeo.rotateX(Math.PI / 2);
  flameCoreGeo.translate(0, 0, spec.noWheels ? 0.52 : 0.42);

  const nitroFlames: THREE.Mesh[] = [];
  for (const [ex, ey, ez] of spec.exhaustPositions) {
    if (!spec.noWheels) {
      const barrel = new THREE.Mesh(barrelGeo, burntExhaustMat);
      barrel.position.set(ex, ey, ez);
      const bore = new THREE.Mesh(boreGeo, darkBoreMat);
      bore.position.set(ex, ey, ez - 0.02);
      detailGroup.add(barrel, bore);
    }

    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(ex, ey, ez + 0.08);
    const core = new THREE.Mesh(flameCoreGeo, flameCoreMat);
    flame.add(core);
    flame.visible = false;
    detailGroup.add(flame);
    nitroFlames.push(flame);
  }

  // 6. Smoked Taillight Housings + Always-Visible Dim Taillights / Glowing Brake Lenses
  const taillightDimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7f1d1d,
      emissive: 0xb91c1c,
      emissiveIntensity: 0.65,
      roughness: 0.22,
    }),
  );
  const brakeLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff223d,
      emissive: 0xff1e38,
      emissiveIntensity: 2.2,
      roughness: 0.14,
      transparent: true,
      opacity: 0.96,
    }),
  );
  const brakeLights: THREE.Mesh[] = [];
  for (const [bx, by, bz, bw] of spec.brakeLightPositions) {
    if (!spec.noWheels) {
      const housing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bw + 0.06, 0.11, 0.04)), darkBoreMat);
      housing.position.set(bx, by, bz - 0.01);
      const dimLens = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bw, 0.068, 0.042)), taillightDimMat);
      dimLens.position.set(bx, by, bz);
      detailGroup.add(housing, dimLens);
    }

    const bl = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bw, 0.082, 0.048)), brakeLightMat);
    bl.position.set(bx, by, bz + 0.01);
    bl.visible = false;
    detailGroup.add(bl);
    brakeLights.push(bl);
  }
  if (!spec.noWheels) {
    const rainLight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.1, 0.06)), brakeLightMat);
    rainLight.position.set(0, spec.rearDiffuser.y + 0.07, spec.rearDiffuser.z + 0.14);
    rainLight.visible = false;
    detailGroup.add(rainLight);
    brakeLights.push(rainLight);
  }

  // 7. Model-Specific & Upgrade-Responsive Roof / Rear Aero Wings
  let policeRedMat: THREE.MeshBasicMaterial | null = null;
  let policeBlueMat: THREE.MeshBasicMaterial | null = null;
  const wingScale = 1 + (upgrades?.handling ?? 1) * 0.032;

  if (spec.aeroPackage === 'viper_gt') {
    const shark = createSideExtrusion(
      [
        [0.45, spec.roofY - 0.05],
        [0.85, spec.roofY + 0.12],
        [0.95, spec.roofY + 0.08],
        [0.58, spec.roofY - 0.05],
      ],
      0.04,
      0.006,
      0.004,
    );
    detailGroup.add(new THREE.Mesh(trackGeo(shark), carbonMat));
  } else if (spec.aeroPackage === 'interceptor_pursuit') {
    const barFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.36, 0.075, 0.26)), darkBoreMat);
    barFrame.position.set(0, spec.roofY - 0.02, 0.08);
    policeRedMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff2244 }));
    policeBlueMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x1d9bf0 }));
    const podGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.095, 0.24));
    const podL = new THREE.Mesh(podGeo, policeRedMat);
    podL.position.set(-0.44, spec.roofY - 0.01, 0.08);
    const podR = new THREE.Mesh(podGeo, policeBlueMat);
    podR.position.set(0.44, spec.roofY - 0.01, 0.08);
    const centerPod = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.088, 0.22)), titaniumMat);
    centerPod.position.set(0, spec.roofY - 0.01, 0.08);
    detailGroup.add(barFrame, podL, podR, centerPod);
  } else if (spec.aeroPackage === 'titan_baja' || spec.aeroPackage === 'blockster_raid') {
    const rack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.42, 0.06, 0.16)), darkBoreMat);
    rack.position.set(0, spec.roofY + 0.04, -0.25);
    detailGroup.add(rack);
    const spotGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.1, 10)).rotateX(Math.PI / 2);
    const lensGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.065, 0.02, 10)).rotateX(Math.PI / 2);
    for (const lx of [-0.52, -0.18, 0.18, 0.52]) {
      const pod = new THREE.Mesh(spotGeo, darkBoreMat);
      pod.position.set(lx, spec.roofY + 0.1, -0.26);
      const lens = new THREE.Mesh(lensGeo, drlHeadlightMat);
      lens.position.set(lx, spec.roofY + 0.1, -0.315);
      detailGroup.add(pod, lens);
    }
  } else if (spec.aeroPackage !== 'sleigh') {
    // High-Downforce Swan-Neck / Bi-Plane Carbon GT & F1 Wing
    const wingY =
      spec.aeroPackage === 'valkyrie_f1'
        ? 1.16
        : spec.aeroPackage === 'kurogane_gtr'
          ? 1.32
          : spec.aeroPackage === 'nebula_ion'
            ? 1.28
            : 1.22;
    const wingZ = spec.aeroPackage === 'valkyrie_f1' ? 2.16 : 2.08;
    const wingWidth = (spec.aeroPackage === 'valkyrie_f1' ? 1.88 : 1.98) * wingScale;

    const mainPlane = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wingWidth, 0.05, 0.36)), carbonMat);
    mainPlane.position.set(0, wingY, wingZ);
    mainPlane.rotation.x = 0.12;
    const drsFlap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wingWidth * 0.96, 0.036, 0.16)), accentMaterial);
    drsFlap.position.set(0, wingY + 0.08, wingZ + 0.14);
    drsFlap.rotation.x = 0.36;
    detailGroup.add(mainPlane, drsFlap);

    const endplateGeo = trackGeo(new THREE.BoxGeometry(0.045, 0.34, 0.48));
    const pylonGeo = trackGeo(new THREE.BoxGeometry(0.05, Math.max(0.2, wingY - 0.72), 0.22));
    for (const side of [-1, 1]) {
      const ep = new THREE.Mesh(endplateGeo, carbonMat);
      ep.position.set(side * (wingWidth * 0.5), wingY - 0.04, wingZ + 0.02);
      const pylon = new THREE.Mesh(pylonGeo, titaniumMat);
      pylon.position.set(side * 0.38, (wingY + 0.72) * 0.5, wingZ - 0.02);
      detailGroup.add(ep, pylon);
    }

    if (spec.aeroPackage === 'valkyrie_f1' || spec.aeroPackage === 'phantom_lmp') {
      const airbox = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.11, 0.14, 0.54, 10)).rotateX(Math.PI / 2),
        carbonMat,
      );
      airbox.position.set(0, spec.roofY - 0.04, 0.24);
      detailGroup.add(airbox);
    }
    if (spec.aeroPackage === 'valkyrie_f1') {
      const tCamBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.04, 0.09)), carbonMat);
      tCamBar.position.set(0, spec.roofY + 0.08, 0.28);
      detailGroup.add(tCamBar);
    }
  }

  // 8. Chassis Nitro Underglow Strips
  const underglowGeo = trackGeo(new THREE.PlaneGeometry(spec.width * 0.72, spec.length * 0.74));
  underglowGeo.rotateX(-Math.PI / 2);
  const underglowMesh = new THREE.Mesh(underglowGeo, underglowMat);
  underglowMesh.position.set(0, 0.06, 0.04);
  underglowMesh.visible = false;
  root.add(underglowMesh);

  // 3 Orbiting Shields using the pixel-art shield emblem
  const shieldMesh = new THREE.Group();
  shieldMesh.position.y = 1.02;
  shieldMesh.visible = false;

  const shieldOrbitRadius = Math.max(spec.length * 0.54, spec.width * 1.12) + 0.28;
  const shieldOrbitRingGeo = trackGeo(new THREE.TorusGeometry(shieldOrbitRadius, 0.024, 8, 48)).rotateX(Math.PI / 2);
  const shieldOrbitRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    }),
  );
  const shieldOrbitRing = new THREE.Mesh(shieldOrbitRingGeo, shieldOrbitRingMat);
  shieldOrbitRing.position.y = -0.18;
  shieldOrbitRing.renderOrder = 9;
  shieldMesh.add(shieldOrbitRing);

  const shieldCardGeo = trackGeo(new THREE.PlaneGeometry(1.34, 1.34));
  const shieldCardMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: getSharedShieldTexture(),
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );

  const orbitShieldNodes: THREE.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI * 2) / 3;
    const orbitPivot = new THREE.Group();
    orbitPivot.position.set(Math.sin(angle) * shieldOrbitRadius, 0, Math.cos(angle) * shieldOrbitRadius);
    orbitPivot.rotation.y = angle;

    const card = new THREE.Mesh(shieldCardGeo, shieldCardMat);
    card.renderOrder = 10;
    orbitPivot.add(card);
    shieldMesh.add(orbitPivot);
    orbitShieldNodes.push(orbitPivot);
  }
  root.add(shieldMesh);

  // Soft Ground Contact Shadow
  if (contactShadowMap) {
    const shadowGeo = trackGeo(new THREE.PlaneGeometry(spec.width * 1.48, spec.length * 1.24));
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: contactShadowMap,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
      }),
    );
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.position.y = 0.02;
    shadowPlane.renderOrder = 1;
    root.add(shadowPlane);
  }

  let spinAngle = 0;
  let shieldOrbitAngle = 0;
  let strobeTimer = 0;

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
      updatePaintColor(hex);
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

      let hoverBob = 0;
      let bankTilt = 0;
      if (spec.noWheels) {
        hoverBob = 0.05 + Math.sin(strobeTimer * 0.35 + 1.1) * 0.035;
        strobeTimer += dt * 10;
        bankTilt = -steerAngle * 0.16;
      }

      bodyGroup.rotation.y = spinAngle;
      bodyGroup.rotation.x = THREE.MathUtils.damp(bodyGroup.rotation.x, pitch, 10, dt);
      bodyGroup.rotation.z = THREE.MathUtils.damp(bodyGroup.rotation.z, roll + bankTilt, 10, dt);
      bodyGroup.position.y = THREE.MathUtils.damp(bodyGroup.position.y, bounceY + hoverBob, 12, dt);

      brakeLightMat.emissiveIntensity = braking ? 3.5 : 0.0;
      for (const bl of brakeLights) {
        bl.visible = braking;
      }

      const showTrailUnderglow = customization?.trailEffect === 'aurora_holiday' && Math.abs(speed) > 2;
      underglowMesh.visible = nitroActive || showTrailUnderglow;
      if (showTrailUnderglow && !nitroActive) {
        underglowMat.opacity = 0.35 + Math.sin(strobeTimer * 0.8) * 0.1;
      } else {
        underglowMat.opacity = 0.56;
      }

      const cruiseJetActive = Boolean(spec.noWheels) && Math.abs(speed) > 1.5;
      const showJetFlame = Boolean(nitroActive || cruiseJetActive);
      for (let i = 0; i < nitroFlames.length; i++) {
        const fl = nitroFlames[i];
        fl.visible = showJetFlame;
        if (showJetFlame) {
          const baseScale = nitroActive ? 1.15 : 0.48;
          const flicker = baseScale * (0.85 + Math.random() * 0.4);
          fl.scale.set(
            nitroActive ? 1.08 : 0.75,
            nitroActive ? 1.08 : 0.75,
            flicker * (i === 0 ? 1 : 0.95),
          );
        }
      }

      if (policeRedMat && policeBlueMat) {
        strobeTimer += dt * 10;
        const redOn = Math.sin(strobeTimer) > 0;
        policeRedMat.color.setHex(redOn ? 0xff2244 : 0x3b0d16);
        policeBlueMat.color.setHex(redOn ? 0x0f2744 : 0x1d9bf0);
      }

      shieldMesh.visible = shieldActive;
      if (shieldActive) {
        shieldOrbitAngle += dt * 2.85;
        shieldMesh.rotation.y = shieldOrbitAngle;
        shieldOrbitRingMat.opacity = 0.24 + 0.12 * Math.sin(shieldOrbitAngle * 3.4);
        for (let i = 0; i < orbitShieldNodes.length; i++) {
          const node = orbitShieldNodes[i];
          const phase = shieldOrbitAngle * 2.1 + (i * Math.PI * 2) / 3;
          node.position.y = Math.sin(phase) * 0.15;
          node.rotation.z = Math.sin(phase * 0.75) * 0.07;
        }
      }
    },
    setGhostMode: (isGhost: boolean) => {
      root.traverse((child) => {
        if (child instanceof THREE.Mesh && child.material) {
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          for (const m of mats) {
            m.transparent = true;
            m.opacity = isGhost ? 0.32 : 1.0;
          }
        }
      });
    },
    dispose: () => {
      disposed = true;
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
