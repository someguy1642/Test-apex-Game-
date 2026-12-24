import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type {
  CarModelId,
  LiveryPattern,
  PlayerCustomization,
  RimFinish,
  UpgradeLevels,
} from '../shared/types';
import {
  PRO_CAR_BLUEPRINTS,
  buildProCarBody,
  buildProWheelAssembly,
  getCarPaintFlakeNormalTexture,
  getDrilledRotorTexture,
  getTireTreadTexture,
} from './proCarGeometry';
import { loadHolidayProp } from './holidayProps';

export interface CarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Group[];
  frontPivots: THREE.Group[];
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

THREE.Cache.enabled = true;
const COLORMAP_URL = './assets/models/cars/Textures/colormap.png';
const SHIELD_TEXTURE_URL = './assets/shield-emblem.png';
interface CarAssetSpec {
  url: string;
  scale: number;
  paintCell: [number, number];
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
  brakeLightPositions: Array<[number, number, number, number]>;
  headlightPositions: Array<[number, number, number, number]>;
  frontSplitter: { z: number; y: number; width: number };
  rearDiffuser: { z: number; y: number; width: number };
  skirtRange: { x: number; y: number; zStart: number; zEnd: number };
  roofAddon: string;
  roofY: number;
  flameColor: number;
  accentHex: number;
  preserveGltfMaterials?: boolean;
  proceduralSleigh?: boolean;
  noWheels?: boolean;
  targetLength?: number;
}

const CAR_ASSET_SPECS: Record<CarModelId, CarAssetSpec> = {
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
            [-0.4, 0.35, 2.27],
            [0.4, 0.35, 2.27],
        ],
        brakeLightPositions: [
            [-0.74, 0.68, 2.31, 0.42],
            [0.74, 0.68, 2.31, 0.42],
        ],
        headlightPositions: [
            [-0.82, 0.7, -2.21, 0.36],
            [0.82, 0.7, -2.21, 0.36],
        ],
        frontSplitter: { z: -2.22, y: 0.27, width: 2.18 },
        rearDiffuser: { z: 2.28, y: 0.27, width: 2.08 },
        skirtRange: { x: 1.13, y: 0.28, zStart: -0.58, zEnd: 0.58 },
        roofAddon: 'sharkfin',
        roofY: 1.36,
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
            [-0.42, 0.38, 2.53],
            [0.42, 0.38, 2.53],
        ],
        brakeLightPositions: [
            [-0.8, 0.72, 2.57, 0.44],
            [0.8, 0.72, 2.57, 0.44],
        ],
        headlightPositions: [
            [-0.92, 0.8, -2.24, 0.38],
            [0.92, 0.8, -2.24, 0.38],
        ],
        frontSplitter: { z: -2.32, y: 0.29, width: 2.18 },
        rearDiffuser: { z: 2.54, y: 0.33, width: 2.16 },
        skirtRange: { x: 1.19, y: 0.34, zStart: -0.78, zEnd: 0.78 },
        roofAddon: 'policebar',
        roofY: 1.58,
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
            [-0.46, 0.4, 2.39],
            [0.46, 0.4, 2.39],
        ],
        brakeLightPositions: [
            [-0.92, 0.8, 2.43, 0.34],
            [0.92, 0.8, 2.43, 0.34],
        ],
        headlightPositions: [
            [-0.9, 0.84, -2.35, 0.38],
            [0.9, 0.84, -2.35, 0.38],
        ],
        frontSplitter: { z: -2.34, y: 0.25, width: 2.1 },
        rearDiffuser: { z: 2.4, y: 0.26, width: 2.12 },
        skirtRange: { x: 1.16, y: 0.28, zStart: -0.82, zEnd: 0.68 },
        roofAddon: 'rollbar',
        roofY: 1.86,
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
            [-0.4, 0.36, 2.41],
            [0.4, 0.36, 2.41],
        ],
        brakeLightPositions: [
            [-0.76, 0.72, 2.45, 0.4],
            [0.76, 0.72, 2.45, 0.4],
        ],
        headlightPositions: [
            [-0.8, 0.72, -2.34, 0.34],
            [0.8, 0.72, -2.34, 0.34],
        ],
        frontSplitter: { z: -2.35, y: 0.25, width: 2.08 },
        rearDiffuser: { z: 2.41, y: 0.26, width: 2.02 },
        skirtRange: { x: 1.07, y: 0.26, zStart: -0.78, zEnd: 0.78 },
        roofAddon: 'rallywing',
        roofY: 1.56,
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
            [-0.3, 0.42, 2.31],
            [0.3, 0.42, 2.31],
        ],
        brakeLightPositions: [[0, 0.62, 2.34, 1.12]],
        headlightPositions: [
            [-0.78, 0.58, -2.31, 0.36],
            [0.78, 0.58, -2.31, 0.36],
        ],
        frontSplitter: { z: -2.35, y: 0.24, width: 2.12 },
        rearDiffuser: { z: 2.32, y: 0.26, width: 1.98 },
        skirtRange: { x: 1.04, y: 0.3, zStart: -0.44, zEnd: 1.04 },
        roofAddon: 'gtwing',
        roofY: 1.24,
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
        exhaustPositions: [[0, 0.44, 2.31]],
        brakeLightPositions: [[0, 0.42, 2.35, 0.24]],
        headlightPositions: [
            [-0.58, 0.42, -2.18, 0.22],
            [0.58, 0.42, -2.18, 0.22],
        ],
        frontSplitter: { z: -2.36, y: 0.2, width: 2.26 },
        rearDiffuser: { z: 2.33, y: 0.21, width: 1.9 },
        skirtRange: { x: 1.04, y: 0.23, zStart: -0.54, zEnd: 0.98 },
        roofAddon: 'f1wing',
        roofY: 1.14,
        flameColor: 0xff5a36,
        accentHex: 0xff3b1f,
    },
    kurogane: {
        url: './assets/models/cars/sedan-sports.glb',
        scale: 1.82,
        paintCell: [6, 1],
        width: 2.35,
        length: 4.6,
        wheelRadius: 0.54,
        wheelPositions: {
            fl: [-0.54, 0.54, -1.2],
            fr: [0.54, 0.54, -1.2],
            rl: [-0.54, 0.54, 1.2],
            rr: [0.54, 0.54, 1.2],
        },
        exhaustPositions: [[-0.4, 0.35, 2.3], [0.4, 0.35, 2.3]],
        brakeLightPositions: [[-0.75, 0.7, 2.35, 0.4], [0.75, 0.7, 2.35, 0.4]],
        headlightPositions: [[-0.85, 0.72, -2.25, 0.35], [0.85, 0.72, -2.25, 0.35]],
        frontSplitter: { z: -2.25, y: 0.26, width: 2.2 },
        rearDiffuser: { z: 2.32, y: 0.26, width: 2.1 },
        skirtRange: { x: 1.15, y: 0.28, zStart: -0.6, zEnd: 0.6 },
        roofAddon: 'gtwing',
        roofY: 1.42,
        flameColor: 0xef4444,
        accentHex: 0xd97706,
    },
    blockster: {
        url: './assets/models/cars/truck.glb',
        scale: 1.7,
        paintCell: [3, 1],
        width: 2.45,
        length: 4.8,
        wheelRadius: 0.5,
        wheelPositions: {
            fl: [-0.5, 0.5, -1.35],
            fr: [0.5, 0.5, -1.35],
            rl: [-0.5, 0.5, 1.25],
            rr: [0.5, 0.5, 1.25],
        },
        exhaustPositions: [[-0.48, 0.4, 2.4], [0.48, 0.4, 2.4]],
        brakeLightPositions: [[-0.95, 0.82, 2.45, 0.35], [0.95, 0.82, 2.45, 0.35]],
        headlightPositions: [[-0.92, 0.85, -2.4, 0.4], [0.92, 0.85, -2.4, 0.4]],
        frontSplitter: { z: -2.38, y: 0.25, width: 2.15 },
        rearDiffuser: { z: 2.45, y: 0.27, width: 2.15 },
        skirtRange: { x: 1.18, y: 0.3, zStart: -0.8, zEnd: 0.7 },
        roofAddon: 'rollbar',
        roofY: 1.88,
        flameColor: 0x22c55e,
        accentHex: 0x16a34a,
    },
    nebula: {
        url: './assets/models/cars/race-future.glb',
        scale: 1.8,
        paintCell: [7, 1],
        width: 2.15,
        length: 4.7,
        wheelRadius: 0.53,
        wheelPositions: {
            fl: [-0.53, 0.53, -1.1],
            fr: [0.53, 0.53, -1.1],
            rl: [-0.53, 0.53, 1.6],
            rr: [0.53, 0.53, 1.6],
        },
        exhaustPositions: [[-0.35, 0.42, 2.35], [0.35, 0.42, 2.35]],
        brakeLightPositions: [[0, 0.65, 2.38, 1.2]],
        headlightPositions: [[-0.8, 0.6, -2.35, 0.35], [0.8, 0.6, -2.35, 0.35]],
        frontSplitter: { z: -2.38, y: 0.23, width: 2.15 },
        rearDiffuser: { z: 2.35, y: 0.25, width: 2.0 },
        skirtRange: { x: 1.05, y: 0.3, zStart: -0.5, zEnd: 1.0 },
        roofAddon: 'f1wing',
        roofY: 1.22,
        flameColor: 0xa855f7,
        accentHex: 0xc084fc,
    },
    sleigh: {
        // The old GLB stays in the repo, but the sleigh is now built in code.
        url: './assets/models/cars/sleigh.glb',
        scale: 2.35,
        paintCell: [6, 1],
        width: 2.38,
        length: 4.45,
        wheelRadius: 0.52,
        wheelPositions: {
            fl: [-0.72, 0.45, -1.25],
            fr: [0.72, 0.45, -1.25],
            rl: [-0.72, 0.45, 1.25],
            rr: [0.72, 0.45, 1.25],
        },
        exhaustPositions: [
            [-0.96, 0.62, 1.98],
            [0.96, 0.62, 1.98],
            [-0.56, 1.06, 2.08],
            [0.56, 1.06, 2.08],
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
        roofAddon: 'sleighwing',
        roofY: 2.1,
        flameColor: 0xff6b1a,
        accentHex: 0xfbbf24,
        preserveGltfMaterials: true,
        proceduralSleigh: true,
        noWheels: true,
        targetLength: 4.45,
    },
};
/**
 * Preview switch for the player car only.
 *   true  -> draw the real CC0 GT Race Car GLB below
 *   false -> draw the procedural car from proCarGeometry (kept, unchanged)
 * The bots, the ghost car and the replay keep the procedural car.
 */
export const REALISTIC_PLAYER_CAR = true;
/** Which real model the player car uses. Switch to 'gt-race-car' to get the old car back. */
const PLAYER_CAR_SOURCE: 'porsche-911-gt3' | 'gt-race-car' = 'porsche-911-gt3';
const REALISTIC_CAR_URL = PLAYER_CAR_SOURCE === 'porsche-911-gt3'
    ? './assets/models/cars/porsche-911-gt3.glb'
    : './assets/models/cars/gt-race-car.glb';
/** The GLB nose points at +Z, the game drives toward -Z. */
const REALISTIC_CAR_FACING_Y = Math.PI;
/**
 * Detailed CC0 models (Mint, CC0 1.0, ~19k triangles each with PBR textures),
 * one distinct silhouette per car. Served from Mint's CDN (CORS-enabled);
 * if a download fails the Porsche body below is used as fallback.
 */
const DETAILED_CAR_URLS: Partial<Record<CarModelId, string>> = {
    viper: 'https://cdn.mint.gg/owned-artifacts/0550bc19beea7e892e22f4d18bdfc7fc334998e40f9e31718b34ad017a1130f2', // Widebody Supercar
    interceptor: 'https://cdn.mint.gg/owned-artifacts/63e3728e1ed8a06904fe111832a63cb8ed1b875874a087b5fb8c794310598aaa', // Drag Racing Muscle Car
    titan: 'https://cdn.mint.gg/owned-artifacts/c7f629b8be7af98c4cbffd8a18c95ae96a27ab42b9f9f5666c67427e5676e486', // Rally Raid SUV
    phantom: 'https://cdn.mint.gg/owned-artifacts/542ecc07af01e517479bd5f372eb7d81385b29fd6560c89174bcda7bb452854e', // Group B Rally Car
    volt: 'https://cdn.mint.gg/owned-artifacts/1495d1869e98c9a1b51583a08fd4453417ec7c2b292acb8b7b286ff43016f111', // Electric Hypercar
    valkyrie: 'https://cdn.mint.gg/owned-artifacts/910d4e6be612e3bccbd79783ba2126b5b72afb91560347752eca1d1a215bee6b', // Formula Race Car
    kurogane: 'https://cdn.mint.gg/owned-artifacts/925ca97df63c57783b5a6fa5c456f2c91a097e42342f5af345553e3425cda555', // JDM Tuner Sports Car
    blockster: 'https://cdn.mint.gg/owned-artifacts/923d5c1272e4ee03bdd461479b6f7f40cd63982599ebe3f777fd1ac49d5c5585', // Muddy Rally Car
    nebula: 'https://cdn.mint.gg/owned-artifacts/46182b549c806b54ce5651fd30923441cdf2ae8084afff13e207e43b3e695d98', // Cyberpunk Sports Car
};

/** Per-car colour grade + fit, measured from each model's diffuse texture. */
interface DetailedGrade { sat:number; gamma:number; mult:number; emissive:number; env:number; glass:number; scaleX:number; scaleY:number; offsetY?:number; offsetZ?:number; extra?:string; neon?:boolean }
const DETAILED_GRADES: Partial<Record<CarModelId, DetailedGrade>> = {
    viper:       { sat:1.85, gamma:1.56, mult:0.79, emissive:0.02, env:0.05, glass:1.0, scaleX:0.88, scaleY:1.0 },
    interceptor: { sat:2.65, gamma:1.40, mult:0.90, emissive:0.02, env:0.05, glass:0.7, scaleX:1.16, scaleY:0.99, offsetY:0.03, offsetZ:-0.08 },
    titan:       { sat:1.85, gamma:1.32, mult:0.78, emissive:0.02, env:0.05, glass:0.15, scaleX:1.08, scaleY:0.82,
                   extra:'dc *= 1.0 - 0.25 * smoothstep(0.35, 0.75, luma0);' },
    phantom:     { sat:1.73, gamma:1.32, mult:0.86, emissive:0.03, env:0.05, glass:0.1, scaleX:0.90, scaleY:0.88,
                   extra:'dc *= vec3(0.96, 1.0, 1.01);' },
    volt:        { sat:1.70, gamma:1.27, mult:0.98, emissive:0.06, env:0.05, glass:0.2, scaleX:1.0, scaleY:1.0 },
    valkyrie:    { sat:2.00, gamma:1.34, mult:0.90, emissive:0.06, env:0.05, glass:0.6, scaleX:1.18, scaleY:0.98 },
    kurogane:    { sat:2.00, gamma:1.34, mult:0.88, emissive:0.03, env:0.05, glass:0.8, scaleX:1.11, scaleY:1.035,
                   extra:'float cool = smoothstep(0.0, 0.08, dc.b - max(dc.r, dc.g)); dc *= mix(vec3(1.0), vec3(1.22, 0.90, 1.04), cool);' },
    blockster:   { sat:1.67, gamma:1.30, mult:0.88, emissive:0.02, env:0.05, glass:0.15, scaleX:1.0, scaleY:1.0,
                   extra:'if (dc.r > dc.g && dc.g > dc.b) { dc = mix(vec3(luma0), dc, 0.85); }' },
    nebula:      { sat:1.85, gamma:1.32, mult:0.90, emissive:1.00, env:0.05, glass:0.5, scaleX:1.0, scaleY:1.0, neon:true },
};
/** Measured wheel geometry in game coordinates (front -Z, ground y=0). */
const DETAILED_WHEELS: Partial<Record<CarModelId, { front:{z:number;r:number;width:number}; rear:{z:number;r:number;width:number}; outerX:number }>> = {
    viper:       { front:{z:-1.32,r:0.36,width:0.34},  rear:{z:1.42,r:0.375,width:0.36}, outerX:1.29 },
    interceptor: { front:{z:-1.56,r:0.31,width:0.28},  rear:{z:1.35,r:0.34,width:0.36},  outerX:0.92 },
    titan:       { front:{z:-1.48,r:0.47,width:0.38},  rear:{z:1.38,r:0.47,width:0.38},  outerX:1.09 },
    phantom:     { front:{z:-1.44,r:0.40,width:0.34},  rear:{z:1.48,r:0.42,width:0.34},  outerX:1.22 },
    volt:        { front:{z:-1.38,r:0.40,width:0.32},  rear:{z:1.58,r:0.40,width:0.34},  outerX:1.07 },
    valkyrie:    { front:{z:-1.40,r:0.31,width:0.32},  rear:{z:1.72,r:0.33,width:0.40},  outerX:0.89 },
    kurogane:    { front:{z:-1.38,r:0.34,width:0.32},  rear:{z:1.38,r:0.35,width:0.32},  outerX:0.93 },
    blockster:   { front:{z:-1.42,r:0.38,width:0.36},  rear:{z:1.48,r:0.38,width:0.36},  outerX:1.14 },
    nebula:      { front:{z:-1.42,r:0.34,width:0.34},  rear:{z:1.52,r:0.36,width:0.34},  outerX:1.11 },
};
/**
 * The player car is always red with two white racing lines.
 * The stripes are described in the model's own units (metres before the fit scale)
 * and run along the car, so they cross the hood, the roof and the tail on both sides
 * of the centre line.
 */
// A red this deep stays red after the renderer's tone mapping and bright showroom light.
// Linear (1, 0, 0) washes out to orange there.
const LIVERY_RED: [number, number, number] = [0.62, 0.0, 0.006];
const LIVERY_WHITE: [number, number, number] = [1, 1, 1];
// One wide white stripe down the centre, with a thin red line inside it.
// Distances are model metres from the centre line; the body is 0.433 m to each side.
const LIVERY_STRIPE_HALF = 0.106;
const LIVERY_STRIPE_CENTRE_HALF = 0.011;
// Front splitter: the lowest band of the front bumper turns black.
const LIVERY_SPLITTER_Y = -0.196;
const LIVERY_SPLITTER_Z = 0.64;
// The windscreen: the stripe stops at the glass and starts again on the roof.
const LIVERY_GLASS_Z0 = 0.2;
const LIVERY_GLASS_Z1 = 0.46;
const LIVERY_GLASS_Y0 = 0.035;
const LIVERY_GLASS_Y1 = 0.24;
// Door number: a white disc with a black 23, drawn flat on each flank.
const LIVERY_DECAL_Y = -0.088;
const LIVERY_DECAL_Z = 0.085;
const LIVERY_DECAL_SIZE = 0.2;
let liveryDecalTexture: THREE.CanvasTexture | null = null;
/**
 * White disc with a black 23. It is drawn once and projected flat onto both flanks,
 * so the digits keep their shape and are never mirrored on the left side.
 */
function getLiveryDecalTexture(): THREE.CanvasTexture {
    if (liveryDecalTexture)
        return liveryDecalTexture;
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size * 0.47, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0b0b0d';
    ctx.font = `700 ${Math.round(size * 0.5)}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('23', size / 2, size * 0.53);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    liveryDecalTexture = tex;
    return tex;
}
/**
 * The model's rim texture already holds a thin red lip. The shared wheel colour
 * darkens it, so this lifts red texels back to a bright ring and leaves the black
 * tyre and the dark spokes alone.
 */
/**
 * The GLB has one painted body shell and no glass material: the windscreen, the rear
 * window and the side windows are the same surface as the bonnet and the doors. These
 * rules pick the glazing faces by position and facing, so they can leave the paint rules
 * and get their own dark, transparent material.
 * Model units: the body is 0.433 m to each side and 0.265 m high at the roof.
 */
/**
 * Where the glazing sits on the greenhouse, in model units. The mask is smooth and is
 * evaluated per pixel, so the window edge is a clean curve even though the mesh is
 * coarse. The paint and the glass read the same function, so they meet on one line.
 */
/** The paint is cut away from PANE_EDGE inward; the glass starts at GLASS_EDGE_LOW, so the
 *  painted skin overlaps the top of every pane and hides its edge. */
const PANE_EDGE = 0.62;
const PANE_EDGE_SEAL = 0.42;
const GLASS_EDGE_LOW = 0.35;
const GLASS_EDGE_HIGH = 0.5;
const LIVERY_GLASS_MASK_GLSL = `
#define PANE_EDGE ${PANE_EDGE.toFixed(2)}
#define PANE_EDGE_SEAL ${PANE_EDGE_SEAL.toFixed(2)}
#define GLASS_EDGE_LOW ${GLASS_EDGE_LOW.toFixed(2)}
#define GLASS_EDGE_HIGH ${GLASS_EDGE_HIGH.toFixed(2)}
float liveryGlassMask(vec3 p, vec3 n) {
    float ax = abs(p.x);
    if (p.y < 0.085 || p.y > 0.26 || ax > 0.34) return 0.0;
    // The windscreen sits between the roof header (y = 0.246 at z = 0.06) and the cowl.
    // The y cap is what keeps the glass off the roof: the roof crown is at y 0.246..0.255.
    float windscreen = smoothstep(0.060, 0.090, p.z) * (1.0 - smoothstep(0.310, 0.330, p.z))
        * smoothstep(0.098, 0.112, p.y) * (1.0 - smoothstep(0.232, 0.246, p.y))
        * (1.0 - smoothstep(0.265, 0.280, ax));
    return clamp(windscreen, 0.0, 1.0);
}
// The rear window is the engine cover behind the cabin: the model has no separate
// backlight, so the same shell is cut between the roof break and the seatback line.
float liveryRearPane(vec3 p) {
    float ax = abs(p.x);
    if (p.y < 0.185 || p.y > 0.26 || ax > 0.250) return 0.0;
    // It stops 3 cm behind the roof break, so a lip of red paint always covers its top edge.
    return smoothstep(-0.440, -0.425, p.z) * (1.0 - smoothstep(-0.345, -0.330, p.z));
}
float liveryPaneMask(vec3 p, vec3 n) {
    return clamp(max(liveryGlassMask(p, n), liveryRearPane(p)), 0.0, 1.0);
}
`;
/**
 * Dark, see-through glass. The mask above keeps the panes to the canopy, so the paint on
 * the roof and the pillars stays where it is.
 */
function applyLiveryGlass(material: THREE.Material) {
    // The panes are the model's own surfaces, so the mask only trims them to the opening.
    material.customProgramCacheKey = () => 'apex-gt-glass-v3';
    material.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vGlassPos;\nvarying vec3 vGlassNormal;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlassPos = position;\nvGlassNormal = objectNormal;');
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>\nvarying vec3 vGlassPos;\nvarying vec3 vGlassNormal;${LIVERY_GLASS_MASK_GLSL}`)
            .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nfloat glassMask = liveryPaneMask(vGlassPos, vGlassNormal);\nif (glassMask < GLASS_EDGE_LOW) discard;')
            .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= smoothstep(GLASS_EDGE_LOW, GLASS_EDGE_HIGH, glassMask);');
    };
    material.needsUpdate = true;
}
/** How far the panes sit below the body skin, in model units (~1.5 mm on the real car).
 *  It only has to stop z-fighting; the painted skin overlaps the pane edge itself. */
const GLASS_SINK = 0.0015;
/**
 * Pushes a pane down its own normals, so the painted skin is always in front of the
 * glass and no pale glass edge can show above the body.
 */
function sinkInside(source: THREE.BufferGeometry, depth: number): THREE.BufferGeometry {
    const position = source.getAttribute('position');
    const normal = source.getAttribute('normal');
    const geometry = source.clone();
    if (!position || !normal)
        return geometry;
    const sunk = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
        sunk[i * 3] = position.getX(i) - normal.getX(i) * depth;
        sunk[i * 3 + 1] = position.getY(i) - normal.getY(i) * depth;
        sunk[i * 3 + 2] = position.getZ(i) - normal.getZ(i) * depth;
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(sunk, 3));
    geometry.computeBoundingSphere();
    return geometry;
}
/**
 * Moves the glazing triangles into their own geometry. Both geometries keep the source
 * vertex buffers, so the model data is not copied; only the index lists differ.
 */
function splitGlassFaces(source: THREE.BufferGeometry): { body: THREE.BufferGeometry; canopy: THREE.BufferGeometry; side: THREE.BufferGeometry | null } | null {
    const position = source.getAttribute('position');
    const normal = source.getAttribute('normal');
    const index = source.getIndex();
    if (!position || !normal || !index)
        return null;
    const tri = index.array;
    const bodyIndex: number[] = [];
    const canopyIndex: number[] = [];
    const sideIndex: number[] = [];
    const centre = new THREE.Vector3();
    const faceNormal = new THREE.Vector3();
    // The greenhouse is its own shell in this model, so take the whole shell as the glass
    // group and let the smooth mask above decide which pixels are panes and which are paint.
    const parent = new Int32Array(position.count);
    for (let i = 0; i < parent.length; i++)
        parent[i] = i;
    const find = (v: number): number => {
        while (parent[v] !== v) {
            parent[v] = parent[parent[v]];
            v = parent[v];
        }
        return v;
    };
    const join = (a: number, b: number) => {
        const ra = find(a);
        const rb = find(b);
        if (ra !== rb)
            parent[rb] = ra;
    };
    for (let t = 0; t < tri.length; t += 3) {
        join(tri[t], tri[t + 1]);
        join(tri[t + 1], tri[t + 2]);
    }
    type Island = { tris: number; y: number; ny: number; min: [number, number, number]; max: [number, number, number] };
    const islands = new Map<number, Island>();
    for (let t = 0; t < tri.length; t += 3) {
        const root = find(tri[t]);
        let island = islands.get(root);
        if (!island) {
            island = { tris: 0, y: 0, ny: 0, min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
            islands.set(root, island);
        }
        island.tris++;
        for (let k = 0; k < 3; k++) {
            const v = tri[t + k];
            const x = position.getX(v);
            const y = position.getY(v);
            const z = position.getZ(v);
            island.y += y / 3;
            island.ny += normal.getY(v) / 3;
            island.min[0] = Math.min(island.min[0], x);
            island.min[1] = Math.min(island.min[1], y);
            island.min[2] = Math.min(island.min[2], z);
            island.max[0] = Math.max(island.max[0], x);
            island.max[1] = Math.max(island.max[1], y);
            island.max[2] = Math.max(island.max[2], z);
        }
    }
    // The greenhouse (roof, windscreen, rear window) is the largest island above the
    // beltline that faces upward. The side windows are their own thin shells on the flanks.
    let greenhouse: Island | null = null;
    let greenhouseRoot = -1;
    for (const [root, island] of islands) {
        if (island.y / island.tris < 0.1 || island.ny / island.tris < 0.4)
            continue;
        if (!greenhouse || island.tris > greenhouse.tris) {
            greenhouse = island;
            greenhouseRoot = root;
        }
    }
    if (!greenhouse || greenhouse.tris < 200)
        return null;
    const canopyRoots = new Set<number>([find(greenhouseRoot)]);
    const sideRoots = new Set<number>();
    for (const [root, island] of islands) {
        if (island === greenhouse)
            continue;
        const spanX = island.max[0] - island.min[0];
        const spanY = island.max[1] - island.min[1];
        const spanZ = island.max[2] - island.min[2];
        const centreX = (island.max[0] + island.min[0]) / 2;
        const centreY = island.y / island.tris;
        const sideWindow = spanX > 0.04 && spanX < 0.16 && spanY > 0.08 && spanY < 0.2 && spanZ > 0.35
            && Math.abs(centreX) > 0.18 && Math.abs(centreX) < 0.36 && centreY > 0.1 && centreY < 0.22;
        if (sideWindow)
            sideRoots.add(root);
    }
    // The engine cover behind the cabin: those faces leave the body and join the pane
    // group, so the deck gets a real rear window with the paint around it.
    const rearPane = (v: number) => {
        const x = position.getX(v), y = position.getY(v), z = position.getZ(v);
        return y > 0.175 && y < 0.265 && Math.abs(x) < 0.265 && z > -0.455 && z < -0.300;
    };
    // Keep every pane face pointing out of the car, so a one-sided glass material can
    // never leave a hole where the model's own winding is reversed.
    const pushFace = (target: number[], a: number, b: number, c: number) => {
        const ax = position.getX(a), ay = position.getY(a), az = position.getZ(a);
        const ux = position.getX(b) - ax, uy = position.getY(b) - ay, uz = position.getZ(b) - az;
        const vx = position.getX(c) - ax, vy = position.getY(c) - ay, vz = position.getZ(c) - az;
        const nx = uy * vz - uz * vy;
        const ny = uz * vx - ux * vz;
        const nz = ux * vy - uy * vx;
        const sx = normal.getX(a) + normal.getX(b) + normal.getX(c);
        const sy = normal.getY(a) + normal.getY(b) + normal.getY(c);
        const sz = normal.getZ(a) + normal.getZ(b) + normal.getZ(c);
        if (nx * sx + ny * sy + nz * sz < 0)
            target.push(a, c, b);
        else
            target.push(a, b, c);
    };
    for (let t = 0; t < tri.length; t += 3) {
        const a = tri[t];
        const b = tri[t + 1];
        const c = tri[t + 2];
        const root = find(a);
        if (canopyRoots.has(root))
            pushFace(canopyIndex, a, b, c);
        else if (sideRoots.has(root))
            pushFace(sideIndex, a, b, c);
        else if (rearPane(a) && rearPane(b) && rearPane(c))
            pushFace(canopyIndex, a, b, c);
        else
            bodyIndex.push(a, b, c);
    }
    if (canopyIndex.length === 0)
        return null;
    const build = (indices: number[]) => {
        const geometry = new THREE.BufferGeometry();
        for (const [name, attribute] of Object.entries(source.attributes))
            geometry.setAttribute(name, attribute as THREE.BufferAttribute);
        geometry.setIndex(indices);
        geometry.computeBoundingSphere();
        return geometry;
    };
    return { body: build(bodyIndex), canopy: build(canopyIndex), side: sideIndex.length > 0 ? build(sideIndex) : null };
}
/**
 * A dark cabin just inside the glass. Without it the open glass would show the empty
 * inside of the body shell and the road behind the car.
 */
function buildCabinInterior(trackGeo: <T extends THREE.BufferGeometry>(g: T) => T, trackMat: <T extends THREE.Material>(m: T) => T): THREE.Group {
    const cabin = new THREE.Group();
    // Drawn from the inside and slightly lit by itself, so the glass shows a closed dark
    // cabin with a floor, a roof lining and seats instead of a hole to the road.
    const shellMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x1c2026, metalness: 0.04, roughness: 0.94, emissive: 0x07090b, side: THREE.BackSide,
    }));
    const seatMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x14171b, metalness: 0.04, roughness: 0.9, emissive: 0x040506, side: THREE.BackSide,
    }));
    const panel = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material = shellMat) => {
        const mesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
        mesh.position.set(x, y, z);
        cabin.add(mesh);
        return mesh;
    };
    // The body shell itself is the cabin's ceiling and walls (its inner face is drawn dark),
    // so only the floor, the dashboard and the seats are added here. Everything stays below
    // y = 0.16, far under the roof skin at y = 0.245.
    panel(0.32, 0.06, 0.52, 0, 0.1, -0.04); // floor, well under the roof
    panel(0.28, 0.045, 0.05, 0, 0.135, 0.18); // dashboard
    panel(0.1, 0.07, 0.05, 0.08, 0.13, -0.13, seatMat); // right seat
    panel(0.1, 0.07, 0.05, -0.08, 0.13, -0.13, seatMat); // left seat
    cabin.traverse((obj) => {
        obj.castShadow = false;
        obj.receiveShadow = false;
    });
    return cabin;
}
function applyWheelRedRing(material: THREE.MeshStandardMaterial) {
    material.customProgramCacheKey = () => 'apex-gt-wheel-ring-v1';
    material.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float rimRedness = diffuseColor.r - max(diffuseColor.g, diffuseColor.b);
        float rimRing = smoothstep(0.02, 0.05, rimRedness);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.68, 0.004, 0.003), rimRing);`);
    };
    material.needsUpdate = true;
}
function applyRealisticLivery(material: THREE.MeshStandardMaterial, cutGlass = false, rearHole = false) {
    material.color.set(0xffffff);
    // Almost no metal and a matte finish: a white sheen would lighten the red to orange.
    material.metalness = 0.04;
    material.roughness = 0.62;
    material.envMapIntensity = 0.55;
    // Three.js caches render programs without looking at onBeforeCompile, so the body
    // needs its own cache key. Without it the untouched wheel material shares the
    // body program and the red paint never shows.
    material.customProgramCacheKey = () => cutGlass ? 'apex-gt-livery-paint-v3' : rearHole ? 'apex-gt-livery-deck-v1' : 'apex-gt-livery-v2';
    const glsl = (c: [number, number, number]) => `vec3(${c[0].toFixed(3)}, ${c[1].toFixed(3)}, ${c[2].toFixed(3)})`;
    material.onBeforeCompile = (shader) => {
        shader.uniforms.liveryDecal = { value: getLiveryDecalTexture() };
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vLiveryPos;\nvarying vec3 vLiveryNormal;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLiveryPos = position;\nvLiveryNormal = objectNormal;');
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>\nvarying vec3 vLiveryPos;\nvarying vec3 vLiveryNormal;\nuniform sampler2D liveryDecal;${LIVERY_GLASS_MASK_GLSL}`)
            .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        // A matt black keeps the engine cover, the vents and the grilles dark instead of
        // letting the studio light mirror off them as a pale grey panel.
        roughnessFactor = mix(1.0, roughnessFactor, paintMask);`)
            .replace('#include <color_fragment>', `#include <color_fragment>
        // The greenhouse shows its own glass, so the panes are cut out of this paint.
        float glassCut = liveryPaneMask(vLiveryPos, vLiveryNormal);
        ${rearHole ? 'if (liveryRearPane(vLiveryPos) > PANE_EDGE) discard;' : ''}
        ${cutGlass ? 'if (glassCut > PANE_EDGE) discard;' : ''}
        float liveryLum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        // The atlas is stored in sRGB, so the shader sees linear values: the orange paint
        // lands near 0.2 and the black glass, vents and grilles stay under 0.05.
        float paintMask = smoothstep(0.03, 0.09, liveryLum);
        float stripeAxis = abs(vLiveryPos.x);
        // Antialias the long stripe edges from their screen-space width, so the line stays
        // crisp on the bonnet and the roof without a stair-step at the panel seams.
        float stripeEdge = fwidth(stripeAxis) * 1.5 + 0.0005;
        float stripeMask = 1.0 - smoothstep(${LIVERY_STRIPE_HALF.toFixed(3)} - stripeEdge, ${LIVERY_STRIPE_HALF.toFixed(3)} + stripeEdge, stripeAxis);
        float centreEdge = fwidth(stripeAxis) * 1.5 + 0.0005;
        float centreMask = 1.0 - smoothstep(${LIVERY_STRIPE_CENTRE_HALF.toFixed(3)} - centreEdge, ${LIVERY_STRIPE_CENTRE_HALF.toFixed(3)} + centreEdge, stripeAxis);
        vec3 stripeColour = mix(${glsl(LIVERY_WHITE)}, ${glsl(LIVERY_RED)}, centreMask);
        // The glass is painted over by the atlas rule above, so stop the stripe on the
        // windscreen and let it start again on the roof, like the real car.
        float windscreenMask = smoothstep(${LIVERY_GLASS_Z0.toFixed(3)}, ${(LIVERY_GLASS_Z0 + 0.02).toFixed(3)}, vLiveryPos.z)
            * (1.0 - smoothstep(${(LIVERY_GLASS_Z1 - 0.02).toFixed(3)}, ${LIVERY_GLASS_Z1.toFixed(3)}, vLiveryPos.z))
            * smoothstep(${LIVERY_GLASS_Y0.toFixed(3)}, ${(LIVERY_GLASS_Y0 + 0.02).toFixed(3)}, vLiveryPos.y)
            * (1.0 - smoothstep(${(LIVERY_GLASS_Y1 - 0.02).toFixed(3)}, ${LIVERY_GLASS_Y1.toFixed(3)}, vLiveryPos.y))
            * (1.0 - smoothstep(0.34, 0.37, abs(vLiveryPos.x)));
        stripeMask *= 1.0 - windscreenMask;
        vec3 liveryColour = mix(${glsl(LIVERY_RED)}, stripeColour, stripeMask);
        // Black splitter across the lower front bumper; the rest of the car keeps its paint.
        float splitterMask = (1.0 - smoothstep(${LIVERY_SPLITTER_Y.toFixed(3)}, ${(LIVERY_SPLITTER_Y + 0.014).toFixed(3)}, vLiveryPos.y))
            * smoothstep(${LIVERY_SPLITTER_Z.toFixed(3)}, ${(LIVERY_SPLITTER_Z + 0.035).toFixed(3)}, vLiveryPos.z);
        liveryColour = mix(liveryColour, vec3(0.012, 0.012, 0.014), splitterMask);
        diffuseColor.rgb = mix(diffuseColor.rgb, liveryColour, paintMask);
        // Door number, projected flat from the flank. The u axis flips with the side, so
        // both flanks read 23 the right way round and the digits do not bend.
        float decalSide = sign(vLiveryPos.x);
        vec2 decalUv = vec2(
            0.5 - ((vLiveryPos.z - ${LIVERY_DECAL_Z.toFixed(3)}) / ${LIVERY_DECAL_SIZE.toFixed(3)}) * 0.5 * decalSide,
            (vLiveryPos.y - ${LIVERY_DECAL_Y.toFixed(3)}) / ${LIVERY_DECAL_SIZE.toFixed(3)} + 0.5
        );
        float decalFacing = smoothstep(0.35, 0.62, abs(vLiveryNormal.x));
        float decalFlank = smoothstep(0.26, 0.32, abs(vLiveryPos.x));
        float decalInside = step(0.004, decalUv.x) * step(decalUv.x, 0.996) * step(0.004, decalUv.y) * step(decalUv.y, 0.996);
        vec4 decalTexel = texture2D(liveryDecal, decalUv);
        float decalMask = decalTexel.a * decalFacing * decalFlank * decalInside;
        diffuseColor.rgb = mix(diffuseColor.rgb, decalTexel.rgb, decalMask);
        // A dark seal right where the paint meets the glass, so the window sits in a rim.
        // The paint is cut away deeper into the pane than the glass reaches, so the skin
        // overlaps the pane edge and no glimpse of the backdrop shows above it.
        ${cutGlass ? 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.010, 0.010, 0.012), smoothstep(PANE_EDGE_SEAL, PANE_EDGE, glassCut));' : ''}
        ${rearHole ? 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.010, 0.010, 0.012), smoothstep(PANE_EDGE_SEAL, PANE_EDGE, glassCut));' : ''}
        // Seen from inside the car, the roof and the pillars read as a dark headliner.
        ${cutGlass || rearHole ? 'if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.014, 0.015, 0.018) + 0.008 * clamp(vLiveryNormal.y, 0.0, 1.0);' : ''}`);
    };
    material.needsUpdate = true;
}

/* =========================== Porsche 911 GT3 ===========================
 * CC BY 4.0 model by ChevroletSS on Sketchfab. Its parts are separate named nodes
 * (GEO_Body_*, A_Tyre_*, GEO_rim_*, Wheel_Hub_*, g_Brake_Caliper_*), in metres, nose at -Z.
 * The car is flattened once into baked geometries: one mesh per material for the body, and
 * four wheel groups for steering and spin. Every rig then reuses those geometries.
 * Baked space: x across (left = -x), y up from the ground, z along the car (nose = -z).
 */
const GT3_WHEEL_SLOTS = ['fl', 'fr', 'rl', 'rr'] as const;
type Gt3WheelSlot = (typeof GT3_WHEEL_SLOTS)[number];
// The trim is bucketed by finish, not by the source material: 47 separate materials
// make 47 shader and draw-call switches per frame for a car that is only a few metres
// away. Each bucket keeps the model's own colour through a baked vertex colour, so the
// dark interior, the light trims and the metal parts still look apart.
type Gt3Role =
    | 'paint' | 'glass'
    | 'rim' | 'tyre' | 'disc' | 'caliper'
    | 'interior' | 'body' | 'metal'
    | 'emit' | 'blend';
interface Gt3Part {
    geometry: THREE.BufferGeometry;
    role: Gt3Role;
    materialName: string;
}
interface Gt3WheelPart extends Gt3Part {
    slot: Gt3WheelSlot;
    spins: boolean;
}
interface Gt3Template {
    staticParts: Gt3Part[];
    wheelParts: Gt3WheelPart[];
    wheels: Record<Gt3WheelSlot, THREE.Vector3>;
    outerFace: Record<Gt3WheelSlot, number>;
    wheelRadius: number;
    size: THREE.Vector3;
    materials: Map<string, THREE.Material>;
    triangles: number;
}
// The livery, in baked model metres. The body is 1.978 m wide and 4.548 m long.
const GT3_RED: [number, number, number] = [0.62, 0.0, 0.006];
const GT3_WHITE: [number, number, number] = [1, 1, 1];
const GT3_STRIPE_HALF = 0.205;
const GT3_STRIPE_CENTRE_HALF = 0.013;
const GT3_DECAL_Y = 0.6;
const GT3_DECAL_Z = 0.0;
const GT3_DECAL_SIZE = 0.52;
/**
 * Red paint with one wide white stripe and a thin red centre line. Every pane is separate
 * geometry in this model, so the stripe can run from the nose to the tail and simply stops
 * where the glass starts. The door number is projected flat from each flank, like the
 * merged livery, so the digits are not mirrored on the left side.
 */
function applyPorscheLivery(material: THREE.MeshLambertMaterial, baseHex = '#c40008', hero = true) {
    const base = new THREE.Color(baseHex);
    const hsl = { h: 0, s: 0, l: 0 };
    base.getHSL(hsl);
    // Deepen saturated paints so tone mapping does not wash them out.
    const paint: [number, number, number] = hero
        ? GT3_RED
        : [base.r * 0.72, base.g * 0.72, base.b * 0.72];
    const stripe: [number, number, number] = hsl.l > 0.62 ? [0.02, 0.02, 0.025] : GT3_WHITE;
    material.color.set(0xffffff);
    // Diffuse only, no specular: this model has no textures, and the studio light's white
    // sheen on the bare paint is what turned the same red into salmon. Lambert keeps the
    // red deep in the garage and in the sun on the track.
    material.customProgramCacheKey = () => `apex-gt3-livery-${baseHex}-${hero ? 'hero' : 'field'}`;
    const glsl = (c: [number, number, number]) => `vec3(${c[0].toFixed(3)}, ${c[1].toFixed(3)}, ${c[2].toFixed(3)})`;
    material.onBeforeCompile = (shader) => {
        shader.uniforms.gt3Decal = { value: getLiveryDecalTexture() };
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vGt3Pos;\nvarying vec3 vGt3Normal;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGt3Pos = position;\nvGt3Normal = objectNormal;');
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>\nvarying vec3 vGt3Pos;\nvarying vec3 vGt3Normal;\nuniform sampler2D gt3Decal;`)
            // The merged livery forces the paint fully matt, so the studio light cannot break
            // the red into a pale sheen. Without this line the same red reads as salmon.
            .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n        roughnessFactor = 1.0;')
            .replace('#include <color_fragment>', `#include <color_fragment>
        float gt3Axis = abs(vGt3Pos.x);
        float gt3Edge = fwidth(gt3Axis) * 1.5 + 0.0008;
        float gt3Stripe = 1.0 - smoothstep(${GT3_STRIPE_HALF.toFixed(3)} - gt3Edge, ${GT3_STRIPE_HALF.toFixed(3)} + gt3Edge, gt3Axis);
        float gt3Centre = 1.0 - smoothstep(${GT3_STRIPE_CENTRE_HALF.toFixed(3)} - gt3Edge, ${GT3_STRIPE_CENTRE_HALF.toFixed(3)} + gt3Edge, gt3Axis);
        vec3 gt3Colour = mix(${glsl(paint)}, mix(${glsl(stripe)}, ${glsl(paint)}, gt3Centre), gt3Stripe);
        // Door number: a white disc with a black 23, drawn flat from the flank of each door.
        float gt3Side = sign(vGt3Pos.x);
        vec2 gt3Uv = vec2(
            0.5 - ((vGt3Pos.z - ${GT3_DECAL_Z.toFixed(3)}) / ${GT3_DECAL_SIZE.toFixed(3)}) * 0.5 * gt3Side,
            (vGt3Pos.y - ${GT3_DECAL_Y.toFixed(3)}) / ${GT3_DECAL_SIZE.toFixed(3)} + 0.5
        );
        float gt3Facing = smoothstep(0.3, 0.55, abs(vGt3Normal.x));
        float gt3Flank = smoothstep(0.72, 0.86, abs(vGt3Pos.x));
        float gt3Inside = step(0.004, gt3Uv.x) * step(gt3Uv.x, 0.996) * step(0.004, gt3Uv.y) * step(gt3Uv.y, 0.996);
        vec4 gt3Texel = texture2D(gt3Decal, gt3Uv);
        gt3Colour = mix(gt3Colour, gt3Texel.rgb, gt3Texel.a * gt3Facing * gt3Flank * gt3Inside * ${hero ? '1.0' : '0.0'});
        diffuseColor.rgb = gt3Colour;`);
    };
    material.needsUpdate = true;
}
/** Keeps only the attributes the merge accepts, and gives every geometry an index and a uv. */
function sanitizeGt3Geometry(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
    for (const name of Object.keys(geometry.attributes)) {
        if (name !== 'position' && name !== 'normal' && name !== 'uv' && name !== 'color')
            geometry.deleteAttribute(name);
    }
    if (!geometry.getAttribute('normal'))
        geometry.computeVertexNormals();
    if (!geometry.getAttribute('uv')) {
        const count = geometry.getAttribute('position').count;
        geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    if (!geometry.getIndex()) {
        const count = geometry.getAttribute('position').count;
        geometry.setIndex(Array.from({ length: count }, (_, i) => i));
    }
    geometry.morphAttributes = {};
    geometry.clearGroups();
    return geometry;
}
/** One mesh per material, so the 227 source nodes become a few dozen draw calls. */
function mergeGt3Parts(parts: Gt3Part[]): Gt3Part[] {
    const groups = new Map<string, Gt3Part[]>();
    for (const part of parts) {
        const key = part.role === 'emit' || part.role === 'blend' ? `${part.role}:${part.materialName}` : part.role;
        const list = groups.get(key);
        if (list)
            list.push(part);
        else
            groups.set(key, [part]);
    }
    const merged: Gt3Part[] = [];
    for (const list of groups.values()) {
        if (list.length === 1) {
            merged.push(list[0]);
            continue;
        }
        const geometries = list.map((part) => sanitizeGt3Geometry(part.geometry));
        const geometry = mergeGeometries(geometries, false);
        if (!geometry) {
            merged.push(...list);
            continue;
        }
        geometry.computeBoundingSphere();
        merged.push({ geometry, role: list[0].role, materialName: list[0].materialName });
    }
    return merged;
}
/** Flattens the GLB into baked body parts and four wheels. Runs once, then every rig reuses it. */
function buildPorscheTemplate(gltf: GLTF): Gt3Template {
    const scene = gltf.scene;
    scene.updateMatrixWorld(true);
    const rawBox = new THREE.Box3().setFromObject(scene);
    const size = rawBox.getSize(new THREE.Vector3());
    const centre = rawBox.getCenter(new THREE.Vector3());
    const toCar = new THREE.Matrix4().makeTranslation(-centre.x, -rawBox.min.y, -centre.z);
    const toCarPoint = (point: THREE.Vector3) => point.clone().add(new THREE.Vector3(-centre.x, -rawBox.min.y, -centre.z));
    interface RawMesh {
        mesh: THREE.Mesh;
        world: THREE.Matrix4;
        box: THREE.Box3;
        material: THREE.Material;
        name: string;
    }
    const raw: RawMesh[] = [];
    scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh)
            return;
        const material = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.Material | undefined;
        if (!material)
            return;
        raw.push({
            mesh,
            world: mesh.matrixWorld.clone(),
            box: new THREE.Box3().setFromObject(mesh),
            material,
            name: material.name ?? '',
        });
    });
    // A road wheel is any part whose own name or parent name says so, out at a corner.
    const isWheelPart = (obj: THREE.Object3D) => {
        for (let node: THREE.Object3D | null = obj; node; node = node.parent) {
            if (/tyre|rim|hub|caliper|disc|blur/i.test(node.name))
                return true;
        }
        return false;
    };
    const tyres: Record<Gt3WheelSlot, THREE.Box3 | null> = { fl: null, fr: null, rl: null, rr: null };
    const wheelSlot = new Map<RawMesh, Gt3WheelSlot>();
    for (const item of raw) {
        if (!isWheelPart(item.mesh))
            continue;
        const c = item.box.getCenter(new THREE.Vector3());
        if (Math.abs(c.x) < 0.45 || Math.abs(c.z) < 0.6)
            continue;
        // This model points its nose at +Z, so the wheels at +Z are the front pair.
        const slot = (`${c.z > 0 ? 'f' : 'r'}${c.x < 0 ? 'l' : 'r'}`) as Gt3WheelSlot;
        wheelSlot.set(item, slot);
        if (item.name === 'EXT_Tyre.004') {
            const box = tyres[slot];
            if (box)
                box.union(item.box);
            else
                tyres[slot] = item.box.clone();
        }
    }
    const wheelRadius = Math.max(0.2, (tyres.fl ? tyres.fl.max.y - tyres.fl.min.y : 0.727) * 0.5);
    const wheels = {} as Record<Gt3WheelSlot, THREE.Vector3>;
    const outerFace = {} as Record<Gt3WheelSlot, number>;
    for (const slot of GT3_WHEEL_SLOTS) {
        const tyre = tyres[slot];
        const c = tyre ? toCarPoint(tyre.getCenter(new THREE.Vector3())) : new THREE.Vector3();
        wheels[slot] = c;
        const isLeft = slot === 'fl' || slot === 'rl';
        const outer = tyre ? toCarPoint(isLeft ? tyre.min.clone() : tyre.max.clone()) : c;
        outerFace[slot] = (isLeft ? outer.x : outer.x) - c.x;
    }
    const materials = new Map<string, THREE.Material>();
    const staticParts: Gt3Part[] = [];
    const wheelParts: Gt3WheelPart[] = [];
    let triangles = 0;
    for (const item of raw) {
        const name = item.name;
        // Door lettering and the broken-glass overlay fight the new livery, so they stay out.
        if (name === 'EXT_Logos.001' || name === 'DAMAGE_GLASS.004')
            continue;
        const standard = item.material as THREE.MeshStandardMaterial;
        const glow = standard.emissive ? standard.emissive.r + standard.emissive.g + standard.emissive.b : 0;
        const seeThrough = standard.transparent === true;
        const role: Gt3Role = name === 'EXT_Carpaint.004' ? 'paint'
            : name === 'EXT_Glass_Windows.001' || name === 'EXT_Glass_Windows_black.001' ? 'glass'
                : name === 'EXT_Rim.004' ? 'rim'
                    : name === 'EXT_Tyre.004' ? 'tyre'
                        : name === 'EXT_Disc.001' ? 'disc'
                            : name === 'Brake_Caliper.001' || name === 'EXT_caliper_AT.001' ? 'caliper'
                                : glow > 0.02 ? 'emit'
                                    : seeThrough ? 'blend'
                                        : name.startsWith('INT_') ? 'interior'
                                            : (standard.metalness ?? 0) > 0.45 ? 'metal' : 'body';
        if ((role === 'emit' || role === 'blend') && !materials.has(name))
            materials.set(name, item.material);
        const geometry = item.mesh.geometry.clone();
        // Bucket parts carry their own colour, because they share one material.
        if (role === 'interior' || role === 'body' || role === 'metal') {
            const base = standard.color ? standard.color.clone() : new THREE.Color(0.5, 0.5, 0.5);
            // The cabin sits behind tinted glass and in direct sun on the track. Near black
            // keeps the cage and the dash trim from glowing through the panes.
            if (role === 'interior')
                base.multiplyScalar(0.12);
            const count = geometry.getAttribute('position').count;
            const colours = new Float32Array(count * 3);
            for (let i = 0; i < count; i++) {
                colours[i * 3] = base.r;
                colours[i * 3 + 1] = base.g;
                colours[i * 3 + 2] = base.b;
            }
            geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
        }
        const slot = wheelSlot.get(item);
        if (slot) {
            const wheel = wheels[slot];
            const matrix = new THREE.Matrix4()
                .makeTranslation(-wheel.x, -wheel.y, -wheel.z)
                .multiply(toCar)
                .multiply(item.world);
            geometry.applyMatrix4(matrix);
            wheelParts.push({ geometry, role, materialName: name, slot, spins: role !== 'caliper' });
        }
        else {
            geometry.applyMatrix4(toCar.clone().multiply(item.world));
            staticParts.push({ geometry, role, materialName: name });
        }
        const index = geometry.getIndex();
        triangles += index ? index.count / 3 : geometry.getAttribute('position').count / 3;
    }
    return {
        staticParts: mergeGt3Parts(staticParts),
        wheelParts,
        wheels,
        outerFace,
        wheelRadius,
        size,
        materials,
        triangles: Math.round(triangles),
    };
}
let gt3TemplatePromise: Promise<Gt3Template | null> | null = null;
function getPorscheTemplate(): Promise<Gt3Template | null> {
    if (!gt3TemplatePromise) {
        gt3TemplatePromise = loadPublicGltf(REALISTIC_CAR_URL)
            .then((gltf) => buildPorscheTemplate(gltf))
            .catch(() => null);
    }
    return gt3TemplatePromise;
}

const gltfLoader = new GLTFLoader();
const gltfPromises = new Map<string, Promise<GLTF>>();
const resolvedGltfs = new Map<string, GLTF>();
let colormapImagePromise: Promise<HTMLImageElement> | null = null;
let loadedColormapImage: HTMLImageElement | null = null;
let sharedBaseColormapTexture: THREE.CanvasTexture | null = null;
let sharedCarbonTexture: THREE.CanvasTexture | null = null;
function getSharedCarbonTexture() {
    if (sharedCarbonTexture)
        return sharedCarbonTexture;
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#11151e';
    ctx.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 64; y += 8) {
        for (let x = 0; x < 64; x += 8) {
            const diag = ((x + y) / 8) % 2 === 0;
            ctx.fillStyle = diag ? '#202838' : '#161b26';
            ctx.fillRect(x, y, 4, 8);
            ctx.fillStyle = diag ? '#161b26' : '#262f42';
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
function loadColormapImage() {
    if (loadedColormapImage)
        return Promise.resolve(loadedColormapImage);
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
function getSharedBaseColormapTexture() {
    if (sharedBaseColormapTexture)
        return sharedBaseColormapTexture;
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
    if (existing)
        return Promise.resolve(existing);
    let promise = gltfPromises.get(url);
    if (!promise) {
        promise = new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error('gltf timeout')), 15000);
            gltfLoader.load(url, (gltf) => {
                clearTimeout(timer);
                resolvedGltfs.set(url, gltf);
                resolve(gltf);
            }, undefined, (err) => { clearTimeout(timer); reject(err); });
        });
        promise.catch(() => { if (gltfPromises.get(url) === promise) gltfPromises.delete(url); });
        gltfPromises.set(url, promise);
    }
    return promise;
}
let sharedShieldTexture: THREE.Texture | null = null;
function getSharedShieldTexture() {
    if (sharedShieldTexture)
        return sharedShieldTexture;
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
    if (preloaded)
        return;
    preloaded = true;
    getSharedShieldTexture();
    getSharedCarbonTexture();
    getCarPaintFlakeNormalTexture();
    getTireTreadTexture();
    getDrilledRotorTexture();
    // Detailed models are the showroom/race bodies now; the Porsche is only an
    // offline fallback and loads on demand instead of costing 8.2 MB upfront.
    for (const url of Object.values(DETAILED_CAR_URLS)) {
        if (url) loadPublicGltf(url).catch(() => {});
    }
}

/**
 * Downloads every race asset while the menu is idle, so a race never has to
 * fetch, parse or upload a model after the countdown. Safe to call many times.
 */
export function prefetchRaceAssets(): void {
    for (const spec of Object.values(CAR_ASSET_SPECS)) {
        if (spec.proceduralSleigh)
            continue;
        loadPublicGltf(spec.url).catch(() => {
            // A missing model keeps the current fallback mesh.
        });
    }
    for (const url of Object.values(DETAILED_CAR_URLS)) {
        if (url) loadPublicGltf(url).catch(() => {});
    }
    getSharedBaseColormapTexture();
    getSharedShieldTexture();
    loadHolidayProp('reindeer').catch(() => {
        // The sleigh keeps its procedural body when the reindeer asset is missing.
    });
}
/**
 * The Kenney reindeer.glb faces +Z, but the game drives toward -Z.
 * Both reindeer get this same quaternion, so they always face the sleigh's
 * front. Copy it onto the model; never add to rotation.y, because a clone of
 * an already turned model reports its angles as (PI, 0, PI) and setting .y
 * again would cancel the turn.
 */
const REINDEER_FACING = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
function buildProceduralSleigh(options: {
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
  isSoftwareGl: boolean;
  redMat: THREE.Material;
  goldMat: THREE.Material;
}): THREE.Group {
  const { trackGeo, trackMat, isSoftwareGl, redMat, goldMat } = options;
  const group = new THREE.Group();
  const darkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1f2937, metalness: 0.5, roughness: 0.55 }));
  const lampMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xfff4c8,
    emissive: 0xffb347,
    emissiveIntensity: 1.8,
    roughness: 0.32,
  }));

  // Two curved runners, lifted at the front like a real sleigh.
  const runnerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.46, -1.98),
    new THREE.Vector3(0, 0.16, -1.78),
    new THREE.Vector3(0, 0.07, -1.2),
    new THREE.Vector3(0, 0.07, 0.7),
    new THREE.Vector3(0, 0.07, 1.62),
    new THREE.Vector3(0, 0.24, 1.9),
  ]);
  const runnerGeo = trackGeo(new THREE.TubeGeometry(runnerCurve, 20, 0.055, 6, false));
  const braceGeo = trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 1.48, 6));
  braceGeo.rotateZ(Math.PI / 2);
  const uprightGeo = trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 0.42, 6));
  for (const side of [-1, 1]) {
    const runner = new THREE.Mesh(runnerGeo, goldMat);
    runner.position.x = side * 0.74;
    group.add(runner);
    for (const z of [-0.85, 1.2]) {
      const upright = new THREE.Mesh(uprightGeo, darkMat);
      upright.position.set(side * 0.74, 0.3, z);
      group.add(upright);
    }
  }
  for (const z of [-0.85, 1.2]) {
    const brace = new THREE.Mesh(braceGeo, darkMat);
    brace.position.set(0, 0.11, z);
    group.add(brace);
  }

  // Raised red body: floor, side panels with gold rails, dash, bench seat and backrest.
  const floor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.62, 0.14, 2.92)), redMat);
  floor.position.set(0, 0.54, 0.1);
  group.add(floor);
  const sideGeo = trackGeo(new THREE.BoxGeometry(0.12, 0.52, 2.88));
  const railGeo = trackGeo(new THREE.BoxGeometry(0.17, 0.08, 2.92));
  for (const side of [-1, 1]) {
    const panel = new THREE.Mesh(sideGeo, redMat);
    panel.position.set(side * 0.75, 0.86, 0.1);
    const rail = new THREE.Mesh(railGeo, goldMat);
    rail.position.set(side * 0.78, 1.14, 0.1);
    group.add(panel, rail);
  }
  const dash = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.58, 0.66, 0.14)), redMat);
  dash.position.set(0, 0.88, -1.36);
  dash.rotation.x = -0.1;
  const backrest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 0.8, 0.14)), redMat);
  backrest.position.set(0, 1.18, 1.38);
  backrest.rotation.x = 0.16;
  const seat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.36, 0.18, 0.88)), redMat);
  seat.position.set(0, 0.98, 0.7);
  const seatTrim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.42, 0.06, 0.94)), goldMat);
  seatTrim.position.set(0, 1.09, 0.7);
  group.add(dash, backrest, seat, seatTrim);

  // Front bar where the harness attaches.
  const barGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 1.92, 6));
  barGeo.rotateZ(Math.PI / 2);
  const bar = new THREE.Mesh(barGeo, goldMat);
  bar.position.set(0, 1.0, -1.66);
  group.add(bar);
  const postGeo = trackGeo(new THREE.CylinderGeometry(0.045, 0.045, 0.52, 6));
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(postGeo, goldMat);
    post.position.set(side * 0.62, 0.75, -1.64);
    group.add(post);
  }

  // Small lantern on the front plate.
  const lantern = new THREE.Group();
  const glass = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 0.26, 8)), lampMat);
  const lampBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.05, 8)), goldMat);
  lampBase.position.y = -0.15;
  const cap = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.15, 0.12, 8)), goldMat);
  cap.position.y = 0.18;
  lantern.add(glass, lampBase, cap);
  lantern.position.set(0, 1.38, -1.42);
  group.add(lantern);

  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = !isSoftwareGl;
      mesh.receiveShadow = true;
    }
  });
  return group;
}


export function buildCarRig(options: {
  carModel: CarModelId;
  paintColor: string;
  upgrades?: UpgradeLevels;
  customization?: PlayerCustomization;
  isSoftwareGl: boolean;
  contactShadowMap?: THREE.Texture;
  /** Draw the realistic Porsche-quality GLB body instead of the procedural body. */
  realistic?: boolean;
  /** Hero red/white #23 livery (player car); other cars wear their paint colour. */
  heroLivery?: boolean;
  onModelLoaded?: () => void;
}): CarRig {
    const { carModel, paintColor, upgrades, customization, isSoftwareGl, contactShadowMap, realistic, heroLivery, onModelLoaded } = options;
    const spec = CAR_ASSET_SPECS[carModel] ?? CAR_ASSET_SPECS.viper;
    const useRealisticCar = Boolean(realistic && REALISTIC_PLAYER_CAR && !spec.noWheels);
    const usePorscheCar = useRealisticCar && PLAYER_CAR_SOURCE === 'porsche-911-gt3';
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
    const livery = customization?.livery ?? 'none';
    const proBlueprint: any = !spec.noWheels ? ((PRO_CAR_BLUEPRINTS as Record<string, any>)[carModel] ?? PRO_CAR_BLUEPRINTS.viper) : null;
    const useProLiveryTex = Boolean(proBlueprint && livery !== 'none');
    const paintMaterial = trackMat(new THREE.MeshPhysicalMaterial({
        color: proBlueprint && !useProLiveryTex ? new THREE.Color(paintColor) : 0xffffff,
        map: proBlueprint ? (useProLiveryTex ? paintTex : null) : paintTex,
        normalMap: proBlueprint ? getCarPaintFlakeNormalTexture() : null,
        normalScale: proBlueprint ? new THREE.Vector2(0.06, 0.06) : new THREE.Vector2(0, 0),
        metalness: proBlueprint ? 0.56 : 0.28,
        roughness: proBlueprint ? 0.2 : 0.24,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        envMapIntensity: 1.55,
    }));
    const proGlassMat = trackMat(new THREE.MeshPhysicalMaterial({
        color: 0x0a1322,
        metalness: 0.18,
        roughness: 0.05,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
        envMapIntensity: 2.2,
    }));
    const proTireMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: getTireTreadTexture(),
        roughness: 0.86,
        metalness: 0.06,
    }));
    const rimFinish = customization?.rimFinish ?? 'titanium';
    const rimColorHex = rimFinish === 'bronze' ? 0xb47b38 : rimFinish === 'carbon' ? 0x1e2430 : rimFinish === 'neon' ? 0x00f0ff : 0xcbd5e1;
    const proRimMat = trackMat(new THREE.MeshStandardMaterial({
        color: rimColorHex,
        metalness: 0.92,
        roughness: rimFinish === 'titanium' ? 0.16 : 0.22,
        envMapIntensity: 1.6,
    }));
    const proRimAccentMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        metalness: 0.95,
        roughness: 0.14,
        envMapIntensity: 1.7,
    }));
    const baseWheelTex = getSharedBaseColormapTexture();
    const trimAndWheelMaterial = trackMat(new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: baseWheelTex,
        metalness: 0.25,
        roughness: 0.42,
    }));
    const accentMaterial = trackMat(new THREE.MeshStandardMaterial({
        color: spec.accentHex,
        emissive: spec.accentHex,
        emissiveIntensity: 1.45,
        metalness: 0.3,
        roughness: 0.22,
    }));
    const carbonMat = trackMat(new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: getSharedCarbonTexture(),
        metalness: 0.35,
        roughness: 0.36,
        clearcoat: 0.65,
        clearcoatRoughness: 0.16,
    }));
    const titaniumMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        metalness: 0.92,
        roughness: 0.2,
    }));
    const burntExhaustMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x4f6496,
        emissive: 0x172554,
        emissiveIntensity: 0.28,
        metalness: 0.92,
        roughness: 0.18,
    }));
    const darkBoreMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x05070c,
        metalness: 0.2,
        roughness: 0.92,
    }));
    const rotorSteelMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: getDrilledRotorTexture(),
        metalness: 0.9,
        roughness: 0.24,
    }));
    const caliperMat = trackMat(new THREE.MeshStandardMaterial({
        color: spec.accentHex,
        metalness: 0.45,
        roughness: 0.26,
    }));
    const drlHeadlightMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0xe0f7ff,
        emissive: 0xbfefff,
        emissiveIntensity: 1.75,
        roughness: 0.1,
        metalness: 0.2,
    }));
    const underglowMat = trackMat(new THREE.MeshBasicMaterial({
        color: customization?.underglowColor || spec.flameColor,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
    }));
    const fallbackPaintMat = trackMat(new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(paintColor),
        metalness: 0.45,
        roughness: 0.3,
        clearcoat: 0.8,
    }));
    const fallbackDarkMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0x161a24,
        metalness: 0.15,
        roughness: 0.8,
    }));
    const redrawPaintAtlas = (hex: string) => {
        currentPaintHex = hex;
        fallbackPaintMat.color.set(hex);
        if (proBlueprint) {
            if (!useProLiveryTex) {
                paintMaterial.color.set(hex);
                paintMaterial.needsUpdate = true;
                return;
            }
            const baseCol = new THREE.Color(hex);
            const hsl = { h: 0, s: 0, l: 0 };
            baseCol.getHSL(hsl);
            const baseHex = `#${baseCol.getHexString()}`;
            paintMaterial.color.setHex(0xffffff);
            paintCtx.fillStyle = baseHex;
            paintCtx.fillRect(0, 0, 512, 512);
            if (livery === 'stripes') {
                const stripeHex = hsl.l > 0.65 ? '#12151f' : '#f8fafc';
                paintCtx.fillStyle = stripeHex;
                paintCtx.fillRect(224, 0, 24, 512);
                paintCtx.fillRect(264, 0, 24, 512);
            } else if (livery === 'carbon_hood') {
                paintCtx.fillStyle = '#181c26';
                paintCtx.fillRect(148, 28, 216, 178);
                paintCtx.fillStyle = '#252b38';
                for (let y = 32; y < 204; y += 8) {
                    paintCtx.fillRect(152, y, 208, 3);
                }
            } else if (livery === 'two_tone') {
                const trimCol = new THREE.Color().setHSL((hsl.h + 0.04) % 1, Math.min(1, hsl.s * 0.85), Math.max(0.08, hsl.l * 0.34));
                paintCtx.fillStyle = `#${trimCol.getHexString()}`;
                paintCtx.fillRect(0, 0, 128, 512);
                paintCtx.fillRect(384, 0, 128, 512);
            }
            paintTex.needsUpdate = true;
            paintMaterial.needsUpdate = true;
            return;
        }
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
        const shadeCol = new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 1.04), hsl.l < 0.22 ? Math.min(1, hsl.l + 0.07) : Math.max(0.05, hsl.l * 0.84));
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
            .catch(() => { });
    }
    // Wheel pivots and spin groups
    const wheelKeys: Array<{ key: 'fl' | 'fr' | 'rl' | 'rr'; gltfName: string; isFront: boolean }> = [
        { key: 'fl', gltfName: 'wheel-front-left', isFront: true },
        { key: 'fr', gltfName: 'wheel-front-right', isFront: true },
        { key: 'rl', gltfName: 'wheel-back-left', isFront: false },
        { key: 'rr', gltfName: 'wheel-back-right', isFront: false },
    ];
    const wheels: THREE.Group[] = [];
    const frontPivots: THREE.Group[] = [];
    // Radius used for the visual wheel spin. The realistic car sets its own size.
    let visualWheelRadius = spec.wheelRadius;
    // The Porsche model faces -Z like the game, so its wheels turn the other way than the
    // old GLB, which was turned by PI to match the game.
    let wheelSpinSign = -1;
    const wheelPivotsByName = new Map<string, { pivot: THREE.Group; spin: THREE.Group }>();
    const preservedGltfMaterials: THREE.Material[] = [];
    const fallbackChassisGroup = new THREE.Group();
    const fallbackWheelMeshes: THREE.Object3D[] = [];
    // Reindeer that pull the sleigh. The model is loaded after the first render.
    const reindeerRig: Array<{ pivot: THREE.Group; rocker: THREE.Group; phase: number }> = [];
    if (spec.noWheels) {
        const sleighRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb91c1c, metalness: 0.3, roughness: 0.46 }));
        const sleighGoldMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe0a92b, metalness: 0.85, roughness: 0.26 }));
        fallbackChassisGroup.add(
            buildProceduralSleigh({ trackGeo, trackMat, isSoftwareGl, redMat: sleighRedMat, goldMat: sleighGoldMat }),
        );
        bodyGroup.add(fallbackChassisGroup);
        // Two Kenney reindeer and a simple harness. Both face the shared REINDEER_FACING direction.
        const reindeerTeam = new THREE.Group();
        reindeerTeam.position.set(0, 0, -3.85);
        root.add(reindeerTeam);
        const yokeGeo = trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6));
        yokeGeo.rotateZ(Math.PI / 2);
        const yoke = new THREE.Mesh(yokeGeo, sleighGoldMat);
        yoke.position.set(0, 1.18, 0.35);
        reindeerTeam.add(yoke);
        const traceGeo = trackGeo(new THREE.CylinderGeometry(0.028, 0.028, 1, 5));
        const upAxis = new THREE.Vector3(0, 1, 0);
        for (const side of [-1, 1]) {
            const start = new THREE.Vector3(side * 1.0, 1.18, -3.5);
            const end = new THREE.Vector3(side * 0.62, 1.0, -1.66);
            const dir = end.clone().sub(start);
            const trace = new THREE.Mesh(traceGeo, sleighGoldMat);
            trace.scale.y = dir.length();
            trace.position.copy(start).add(end).multiplyScalar(0.5);
            trace.quaternion.setFromUnitVectors(upAxis, dir.normalize());
            root.add(trace);
        }
        void loadHolidayProp('reindeer').then((source) => {
            if (!source || disposed)
                return;
            for (let i = 0; i < 2; i++) {
                const model = i === 0 ? source : source.clone(true);
                model.scale.setScalar(1.55);
                model.quaternion.copy(REINDEER_FACING);
                model.position.y = -1.02;
                model.traverse((obj) => {
                    const mesh = obj as THREE.Mesh;
                    if (mesh.isMesh) {
                        mesh.castShadow = !isSoftwareGl;
                        mesh.receiveShadow = true;
                    }
                });
                // The rocker pivots at the chest, so the nod reads as a head dip.
                const rocker = new THREE.Group();
                rocker.position.y = 1.02;
                rocker.add(model);
                const pivot = new THREE.Group();
                pivot.position.set(i === 0 ? -0.95 : 0.95, 0, 0);
                pivot.add(rocker);
                reindeerTeam.add(pivot);
                reindeerRig.push({ pivot, rocker, phase: i * Math.PI });
            }
        });
    }
    else if (!useRealisticCar) {
        // Sculpted Pro Automotive Chassis + Deep-Dish Forged Alloy Wheels
        buildProCarBody({
            carModel,
            bodyGroup,
            paintMat: paintMaterial,
            carbonMat,
            glassMat: proGlassMat,
            darkInteriorMat: darkBoreMat,
            chromeMat: titaniumMat,
            accentMat: accentMaterial,
            drlMat: drlHeadlightMat,
            isSoftwareGl,
            trackGeo,
        });
        const bpWheels = proBlueprint.wheelPositions;
        const bpRadius = proBlueprint.wheelRadius;
        const bpTireWidth = proBlueprint.tireWidth;
        for (const wk of wheelKeys) {
            const [wx, wy, wz] = bpWheels[wk.key];
            const pivot = new THREE.Group();
            pivot.position.set(wx, wy, wz);
            const isLeft = wx < 0;
            const { spinGroup, caliperGroup } = buildProWheelAssembly({
                radius: bpRadius,
                width: bpTireWidth,
                isLeft,
                isSoftwareGl,
                tireMat: proTireMat,
                rimMat: proRimMat,
                rimAccentMat: proRimAccentMat,
                rotorMat: rotorSteelMat,
                caliperMat,
                hubMat: darkBoreMat,
                trackGeo,
            });
            pivot.add(spinGroup, caliperGroup);
            root.add(pivot);
            wheels.push(spinGroup);
            if (wk.isFront)
                frontPivots.push(pivot);
            wheelPivotsByName.set(wk.gltfName, { pivot, spin: spinGroup });
        }
    }
    // === Motorsport / Sleigh 3D Detail Layer (mounted on bodyGroup so suspension pitch/roll/bounce affects it) ===
    const detailGroup = new THREE.Group();
    bodyGroup.add(detailGroup);
    if (!spec.noWheels) {
        // 1. Carbon Front Aero Splitter + Aluminum Tie Struts + Dive-Plane Canards
        const sw = spec.frontSplitter.width * 0.5;
        const splitterShape = new THREE.Shape();
        splitterShape.moveTo(-sw, 0);
        splitterShape.lineTo(-sw * 0.86, 0.34);
        splitterShape.lineTo(sw * 0.86, 0.34);
        splitterShape.lineTo(sw, 0);
        splitterShape.closePath();
        const splitterGeo = trackGeo(new THREE.ExtrudeGeometry(splitterShape, {
            depth: 0.045,
            bevelEnabled: true,
            bevelThickness: 0.012,
            bevelSize: 0.02,
            bevelSegments: 1,
        }));
        splitterGeo.rotateX(Math.PI / 2);
        const splitterMesh = new THREE.Mesh(splitterGeo, carbonMat);
        splitterMesh.position.set(0, spec.frontSplitter.y, spec.frontSplitter.z);
        splitterMesh.castShadow = !isSoftwareGl;
        detailGroup.add(splitterMesh);
        const splitterTrimGeo = trackGeo(new THREE.BoxGeometry(spec.frontSplitter.width * 0.82, 0.024, 0.035));
        const splitterTrim = new THREE.Mesh(splitterTrimGeo, accentMaterial);
        splitterTrim.position.set(0, spec.frontSplitter.y - 0.012, spec.frontSplitter.z - 0.02);
        detailGroup.add(splitterTrim);
        const rodGeo = trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.24, 6));
        for (const sx of [-0.46, 0.46]) {
            const rod = new THREE.Mesh(rodGeo, titaniumMat);
            rod.position.set(sx, spec.frontSplitter.y + 0.1, spec.frontSplitter.z - 0.18);
            rod.rotation.x = -0.35;
            detailGroup.add(rod);
        }
        const canardGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.028, 0.3));
        for (const side of [-1, 1]) {
            const canard = new THREE.Mesh(canardGeo, carbonMat);
            canard.position.set(side * (sw * 0.96), spec.frontSplitter.y + 0.18, spec.frontSplitter.z + 0.1);
            canard.rotation.z = side * 0.22;
            canard.rotation.y = side * -0.18;
            detailGroup.add(canard);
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
        // 4. Multi-Fin Carbon Rear Diffuser + F1 Rain Light
        const diffTrayGeo = trackGeo(new THREE.BoxGeometry(spec.rearDiffuser.width, 0.055, 0.34));
        const diffTray = new THREE.Mesh(diffTrayGeo, carbonMat);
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
    }
    else {
        // Festive Sleigh golden runner energy tubes & warm beveled coach lanterns
        const runnerStripCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(0, 0.28, -1.78),
            new THREE.Vector3(0, 0.08, -1.25),
            new THREE.Vector3(0, 0.075, 0.4),
            new THREE.Vector3(0, 0.14, 1.62),
        ]);
        const runnerStripGeo = trackGeo(new THREE.TubeGeometry(runnerStripCurve, 18, 0.032, 8, false));
        const lanternMat = trackMat(new THREE.MeshStandardMaterial({
            color: 0xfef08a,
            emissive: 0xfbbf24,
            emissiveIntensity: 1.8,
            roughness: 0.18,
        }));
        const lanternFrameGeo = trackGeo(new THREE.CylinderGeometry(0.085, 0.065, 0.18, 8));
        const lanternCapGeo = trackGeo(new THREE.ConeGeometry(0.105, 0.08, 8));
        for (const side of [-1, 1]) {
            const strip = new THREE.Mesh(runnerStripGeo, accentMaterial);
            strip.position.x = side * 0.72;
            detailGroup.add(strip);
            const lGroup = new THREE.Group();
            lGroup.position.set(side * 0.72, 0.86, -1.48);
            const lCore = new THREE.Mesh(lanternFrameGeo, lanternMat);
            const lCap = new THREE.Mesh(lanternCapGeo, titaniumMat);
            lCap.position.y = 0.11;
            lGroup.add(lCore, lCap);
            detailGroup.add(lGroup);
        }
    }
    // 5. Flared Burnt-Titanium Exhaust Barrels (LatheGeometry) + Dual-Layer Nitro Flames
    const barrelPts = [
        new THREE.Vector2(0.075, -0.22),
        new THREE.Vector2(0.088, 0.0),
        new THREE.Vector2(0.105, 0.11),
        new THREE.Vector2(0.095, 0.12),
        new THREE.Vector2(0.072, 0.04),
    ];
    const barrelGeo = trackGeo(new THREE.LatheGeometry(barrelPts, 16));
    barrelGeo.rotateX(Math.PI / 2);
    const boreGeo = trackGeo(new THREE.CylinderGeometry(0.072, 0.072, 0.14, 14));
    boreGeo.rotateX(Math.PI / 2);
    const flameMat = trackMat(new THREE.MeshBasicMaterial({
        color: spec.flameColor,
        transparent: true,
        opacity: 0.9,
    }));
    const flameCoreMat = trackMat(new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.95,
    }));
    const flameGeo = trackGeo(new THREE.ConeGeometry(0.135, 1.4, 12));
    flameGeo.rotateX(Math.PI / 2);
    flameGeo.translate(0, 0, 0.7);
    const flameCoreGeo = trackGeo(new THREE.ConeGeometry(0.068, 0.88, 10));
    flameCoreGeo.rotateX(Math.PI / 2);
    flameCoreGeo.translate(0, 0, 0.45);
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
        bodyGroup.add(flame); // effects stay visible on detailed bodies too
        nitroFlames.push(flame);
    }
    // 6. Smoked Taillight Housings + Glowing Brake Lenses + Central Rain Light
    const brakeLightMat = trackMat(new THREE.MeshStandardMaterial({
        color: 0xff223d,
        emissive: 0xff1e38,
        emissiveIntensity: 1.8,
        roughness: 0.16,
        transparent: true,
        opacity: 0.94,
    }));
    const brakeLights: THREE.Mesh[] = [];
    for (const [bx, by, bz, bw] of spec.brakeLightPositions) {
        if (!spec.noWheels) {
            const housing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bw + 0.06, 0.11, 0.04)), darkBoreMat);
            housing.position.set(bx, by, bz - 0.01);
            detailGroup.add(housing);
        }
        const blGeo = trackGeo(new THREE.BoxGeometry(bw, 0.075, 0.045));
        const bl = new THREE.Mesh(blGeo, brakeLightMat);
        bl.position.set(bx, by, bz + 0.008);
        bl.visible = false;
        bodyGroup.add(bl);
        brakeLights.push(bl);
    }
    if (!spec.noWheels) {
        // F1 central diffuser brake/rain pulse light
        const rainLight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.1, 0.06)), brakeLightMat);
        rainLight.position.set(0, spec.rearDiffuser.y + 0.07, spec.rearDiffuser.z + 0.14);
        rainLight.visible = false;
        bodyGroup.add(rainLight);
        brakeLights.push(rainLight);
    }
    // 7. Model-Specific & Upgrade-Responsive Roof / Aero Assemblies
    let policeRedMat = null;
    let policeBlueMat = null;
    let sleighRocketGlowMat: THREE.MeshStandardMaterial | null = null;
    let sleighRocketCoreMat: THREE.MeshStandardMaterial | null = null;
    const wingScale = 1 + (upgrades?.handling ?? 1) * 0.035;
    if (spec.roofAddon === 'sharkfin') {
        const sharkShape = new THREE.Shape();
        sharkShape.moveTo(0, 0);
        sharkShape.lineTo(0.32, 0);
        sharkShape.lineTo(0.34, 0.13);
        sharkShape.lineTo(0.08, 0.03);
        sharkShape.closePath();
        const sharkGeo = trackGeo(new THREE.ExtrudeGeometry(sharkShape, { depth: 0.035, bevelEnabled: false }));
        sharkGeo.rotateY(-Math.PI / 2);
        const fin = new THREE.Mesh(sharkGeo, carbonMat);
        fin.position.set(0.017, spec.roofY - 0.01, 0.56);
        detailGroup.add(fin);
    }
    else if (spec.roofAddon === 'policebar') {
        const barFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.38, 0.09, 0.28)), darkBoreMat);
        barFrame.position.set(0, spec.roofY + 0.04, 0.05);
        policeRedMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff2244 }));
        policeBlueMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x1d9bf0 }));
        const podGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.11, 0.26));
        const podL = new THREE.Mesh(podGeo, policeRedMat);
        podL.position.set(-0.44, spec.roofY + 0.06, 0.05);
        const podR = new THREE.Mesh(podGeo, policeBlueMat);
        podR.position.set(0.44, spec.roofY + 0.06, 0.05);
        const centerPod = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.1, 0.24)), titaniumMat);
        centerPod.position.set(0, spec.roofY + 0.055, 0.05);
        detailGroup.add(barFrame, podL, podR, centerPod);
    }
    else if (spec.roofAddon === 'rollbar') {
        const hoopGeo = trackGeo(new THREE.TorusGeometry(0.86, 0.055, 8, 18, Math.PI));
        const hoop = new THREE.Mesh(hoopGeo, darkBoreMat);
        hoop.position.set(0, 1.24, 0.62);
        detailGroup.add(hoop);
        // Quad off-road roof spotlight bar
        const rack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.42, 0.06, 0.16)), darkBoreMat);
        rack.position.set(0, spec.roofY + 0.06, -0.05);
        detailGroup.add(rack);
        const spotGeo = trackGeo(new THREE.CylinderGeometry(0.085, 0.085, 0.1, 10));
        spotGeo.rotateX(Math.PI / 2);
        for (const lx of [-0.52, -0.18, 0.18, 0.52]) {
            const pod = new THREE.Mesh(spotGeo, darkBoreMat);
            pod.position.set(lx, spec.roofY + 0.13, -0.06);
            const lens = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.068, 0.068, 0.02, 10)).rotateX(Math.PI / 2), drlHeadlightMat);
            lens.position.set(lx, spec.roofY + 0.13, -0.115);
            detailGroup.add(pod, lens);
        }
    }
    else if (spec.roofAddon === 'rallywing') {
        // Roof aero intake scoop + Rear hatch GT carbon wing
        const scoop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.12, 0.56)), carbonMat);
        scoop.position.set(0, spec.roofY + 0.04, 0.12);
        const wingBlade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.88 * wingScale, 0.055, 0.34)), carbonMat);
        wingBlade.position.set(0, spec.roofY + 0.16, 2.04);
        wingBlade.rotation.x = 0.14;
        const endplateGeo = trackGeo(new THREE.BoxGeometry(0.04, 0.24, 0.42));
        for (const side of [-1, 1]) {
            const ep = new THREE.Mesh(endplateGeo, accentMaterial);
            ep.position.set(side * 0.94 * wingScale, spec.roofY + 0.13, 2.04);
            const strut = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.18, 0.16)), darkBoreMat);
            strut.position.set(side * 0.55, spec.roofY + 0.06, 1.98);
            detailGroup.add(ep, strut);
        }
        detailGroup.add(scoop, wingBlade);
    }
    else if (spec.roofAddon === 'sleighwing') {
        // Clean sculpted Turbo Holiday Sleigh: twin-pair LatheGeometry rocket pods + beveled gold manifold + festive rail
        const rocketBodyMat = trackMat(new THREE.MeshPhysicalMaterial({
            color: 0xb91c1c,
            metalness: 0.65,
            roughness: 0.22,
            clearcoat: 0.75,
        }));
        const rocketGoldMat = trackMat(new THREE.MeshPhysicalMaterial({
            color: 0xfbbf24,
            metalness: 0.9,
            roughness: 0.18,
            clearcoat: 0.6,
        }));
        const rocketNozzleMat = trackMat(new THREE.MeshStandardMaterial({
            color: 0x1e293b,
            metalness: 0.88,
            roughness: 0.26,
        }));
        sleighRocketGlowMat = trackMat(new THREE.MeshStandardMaterial({
            color: 0xffb703,
            emissive: 0xff5500,
            emissiveIntensity: 0.45,
            metalness: 0.25,
            roughness: 0.2,
        }));
        sleighRocketCoreMat = trackMat(new THREE.MeshStandardMaterial({
            color: 0x38f9ff,
            emissive: 0x00e5ff,
            emissiveIntensity: 0.35,
            metalness: 0.15,
            roughness: 0.15,
        }));
        // Contoured fuselage lathe for smooth rocket nacelles
        const nacellePts = [
            new THREE.Vector2(0.001, -0.82),
            new THREE.Vector2(0.12, -0.62),
            new THREE.Vector2(0.165, -0.35),
            new THREE.Vector2(0.18, 0.35),
            new THREE.Vector2(0.155, 0.62),
            new THREE.Vector2(0.14, 0.65),
        ];
        const podBodyGeo = trackGeo(new THREE.LatheGeometry(nacellePts, 24));
        podBodyGeo.rotateX(Math.PI / 2);

        const nozzleBellPts = [
            new THREE.Vector2(0.13, 0.0),
            new THREE.Vector2(0.145, 0.08),
            new THREE.Vector2(0.195, 0.26),
            new THREE.Vector2(0.215, 0.34),
            new THREE.Vector2(0.165, 0.34),
            new THREE.Vector2(0.115, 0.12),
        ];
        const podNozzleGeo = trackGeo(new THREE.LatheGeometry(nozzleBellPts, 24));
        podNozzleGeo.rotateX(Math.PI / 2);

        const podRingGeo = trackGeo(new THREE.TorusGeometry(0.175, 0.026, 12, 28));
        const podCoreGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 18));
        podCoreGeo.rotateX(Math.PI / 2);

        const finShape = new THREE.Shape();
        finShape.moveTo(0, 0);
        finShape.lineTo(0.42, 0);
        finShape.lineTo(0.46, 0.24);
        finShape.lineTo(0.16, 0.22);
        finShape.closePath();
        const finGeo = trackGeo(new THREE.ExtrudeGeometry(finShape, {
            depth: 0.028,
            bevelEnabled: true,
            bevelThickness: 0.006,
            bevelSize: 0.006,
            bevelSegments: 1,
        }));
        finGeo.center();
        finGeo.rotateY(-Math.PI / 2);

        const strutGeo = trackGeo(new THREE.CylinderGeometry(0.045, 0.055, 0.42, 10));
        strutGeo.rotateZ(Math.PI / 2);

        const rocketConfigs = [
            { x: -0.92, y: 0.62, z: 1.24, scale: 0.96, side: -1 },
            { x: 0.92, y: 0.62, z: 1.24, scale: 0.96, side: 1 },
            { x: -0.54, y: 1.04, z: 1.38, scale: 0.8, side: -1 },
            { x: 0.54, y: 1.04, z: 1.38, scale: 0.8, side: 1 },
        ];
        for (const cfg of rocketConfigs) {
            const pod = new THREE.Group();
            pod.position.set(cfg.x, cfg.y, cfg.z);
            pod.scale.setScalar(cfg.scale);
            const barrel = new THREE.Mesh(podBodyGeo, rocketBodyMat);
            const nozzle = new THREE.Mesh(podNozzleGeo, rocketNozzleMat);
            nozzle.position.z = 0.62;
            const ringFront = new THREE.Mesh(podRingGeo, rocketGoldMat);
            ringFront.position.z = -0.34;
            const ringGlow = new THREE.Mesh(podRingGeo, sleighRocketGlowMat);
            ringGlow.position.z = 0.52;
            const nozzleCore = new THREE.Mesh(podCoreGeo, sleighRocketCoreMat);
            nozzleCore.position.z = 0.88;
            const topFin = new THREE.Mesh(finGeo, rocketGoldMat);
            topFin.position.set(0, 0.22, 0.34);
            const sideFin = new THREE.Mesh(finGeo, rocketBodyMat);
            sideFin.rotation.z = Math.PI / 2;
            sideFin.position.set(cfg.side * 0.22, 0, 0.34);
            const strut = new THREE.Mesh(strutGeo, rocketGoldMat);
            strut.position.set(-cfg.side * 0.24, -0.02, 0.0);
            pod.add(barrel, nozzle, ringFront, ringGlow, nozzleCore, topFin, sideFin, strut);
            detailGroup.add(pod);
        }

        // Smooth illuminated trim rail along sleigh flanks
        const trimRailGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 2.55, 8));
        trimRailGeo.rotateX(Math.PI / 2);
        for (const side of [-1, 1]) {
            const rail = new THREE.Mesh(trimRailGeo, rocketGoldMat);
            rail.position.set(side * 0.94, 0.82, -0.05);
            detailGroup.add(rail);
        }

        // Clean rear booster crossbar + wrapped holiday payload flush on deck
        const manifoldGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 1.12, 12));
        manifoldGeo.rotateZ(Math.PI / 2);
        const manifold = new THREE.Mesh(manifoldGeo, rocketGoldMat);
        manifold.position.set(0, 0.96, 1.38);

        const giftGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.34, 0.38));
        const giftMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x059669, metalness: 0.25, roughness: 0.32 }));
        const giftBox = new THREE.Mesh(giftGeo, giftMat);
        giftBox.position.set(0, 1.14, 1.12);
        const ribbonA = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.435, 0.355, 0.075)), rocketGoldMat);
        ribbonA.position.copy(giftBox.position);
        const ribbonB = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.075, 0.355, 0.395)), rocketGoldMat);
        ribbonB.position.copy(giftBox.position);
        detailGroup.add(manifold, giftBox, ribbonA, ribbonB);
    }
    else {
        // 'gtwing' (Volt) & 'f1wing' (Valkyrie): Swan-neck carbon rear wing + dorsal airbox/T-cam
        const wingY = spec.roofAddon === 'f1wing' ? spec.roofY + 0.1 : spec.roofY + 0.16;
        const wingZ = spec.roofAddon === 'f1wing' ? 2.1 : 2.02;
        const wingWidth = (spec.roofAddon === 'f1wing' ? 1.96 : 1.92) * wingScale;
        const mainPlane = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wingWidth, 0.05, 0.36)), carbonMat);
        mainPlane.position.set(0, wingY, wingZ);
        mainPlane.rotation.x = 0.12;
        const drsFlap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wingWidth * 0.96, 0.035, 0.16)), accentMaterial);
        drsFlap.position.set(0, wingY + 0.075, wingZ + 0.14);
        drsFlap.rotation.x = 0.36;
        detailGroup.add(mainPlane, drsFlap);
        const endplateGeo = trackGeo(new THREE.BoxGeometry(0.045, 0.34, 0.48));
        const pylonGeo = trackGeo(new THREE.BoxGeometry(0.05, wingY - 0.85, 0.24));
        for (const side of [-1, 1]) {
            const ep = new THREE.Mesh(endplateGeo, carbonMat);
            ep.position.set(side * (wingWidth * 0.5), wingY - 0.04, wingZ + 0.02);
            const pylon = new THREE.Mesh(pylonGeo, titaniumMat);
            pylon.position.set(side * 0.38, (wingY + 0.85) * 0.5, wingZ - 0.02);
            detailGroup.add(ep, pylon);
        }
        // Overhead airbox / T-cam pod
        const airbox = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.14, 0.55, 8)).rotateX(Math.PI / 2), carbonMat);
        airbox.position.set(0, spec.roofY + 0.06, 0.28);
        detailGroup.add(airbox);
        if (spec.roofAddon === 'f1wing') {
            const tCamBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.04, 0.09)), carbonMat);
            tCamBar.position.set(0, spec.roofY + 0.19, 0.34);
            detailGroup.add(tCamBar);
        }
    }
    // The GLB has its own aero and wheels, so the procedural add-ons stay hidden in preview mode.
    if (useRealisticCar) {
        detailGroup.visible = false;
    }
    // 8. Chassis Nitro Underglow Strips
    const underglowGeo = trackGeo(new THREE.PlaneGeometry(spec.width * 0.7, spec.length * 0.72));
    underglowGeo.rotateX(-Math.PI / 2);
    const underglowMesh = new THREE.Mesh(underglowGeo, underglowMat);
    underglowMesh.position.set(0, 0.06, 0.04);
    underglowMesh.visible = false;
    root.add(underglowMesh);
    // 3 Orbiting Shields using the custom pixel-art shield emblem
    const shieldMesh = new THREE.Group();
    shieldMesh.position.y = 1.02;
    shieldMesh.visible = false;
    const shieldOrbitRadius = Math.max(spec.length * 0.54, spec.width * 1.12) + 0.28;
    const shieldOrbitRingGeo = trackGeo(new THREE.TorusGeometry(shieldOrbitRadius, 0.024, 8, 48));
    shieldOrbitRingGeo.rotateX(Math.PI / 2);
    const shieldOrbitRingMat = trackMat(new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
    }));
    const shieldOrbitRing = new THREE.Mesh(shieldOrbitRingGeo, shieldOrbitRingMat);
    shieldOrbitRing.position.y = -0.18;
    shieldOrbitRing.renderOrder = 9;
    shieldMesh.add(shieldOrbitRing);
    const shieldCardGeo = trackGeo(new THREE.PlaneGeometry(1.34, 1.34));
    const shieldCardMat = trackMat(new THREE.MeshBasicMaterial({
        map: getSharedShieldTexture(),
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        toneMapped: false,
    }));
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
        const shadowMat = trackMat(new THREE.MeshBasicMaterial({
            map: contactShadowMap,
            transparent: true,
            opacity: 0.56,
            depthWrite: false,
        }));
        const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
        shadowPlane.position.y = 0.02;
        shadowPlane.renderOrder = 1;
        root.add(shadowPlane);
    }
    // Shared wheel detail geometries (sized per rig from spec.wheelRadius)
    const rotorGeo = trackGeo(new THREE.CylinderGeometry(spec.wheelRadius * 0.56, spec.wheelRadius * 0.56, 0.04, 18));
    rotorGeo.rotateZ(Math.PI / 2);
    const centerLockGeo = trackGeo(new THREE.CylinderGeometry(spec.wheelRadius * 0.16, spec.wheelRadius * 0.21, 0.05, 8));
    centerLockGeo.rotateZ(Math.PI / 2);
    const lugRingGeo = trackGeo(new THREE.TorusGeometry(spec.wheelRadius * 0.25, 0.016, 6, 16));
    lugRingGeo.rotateY(Math.PI / 2);
    const caliperGeo = trackGeo(new THREE.BoxGeometry(0.08, spec.wheelRadius * 0.36, spec.wheelRadius * 0.24));
    let gltfAttached = false;
    const attachPublicGltf = (gltf: GLTF) => {
        if (disposed || gltfAttached)
            return;
        gltfAttached = true;
        // Remove fallback primitives
        bodyGroup.remove(fallbackChassisGroup);
        for (const fbWheel of fallbackWheelMeshes) {
            fbWheel.parent?.remove(fbWheel);
        }
        const clonedRoot = gltf.scene.clone(true);
        const chassisWrapper = new THREE.Group();
        chassisWrapper.rotation.y = Math.PI;
        if (spec.preserveGltfMaterials) {
            // Real 3D CC0 model (Santa Sleigh): auto-normalize size, center X/Z, sit runners cleanly on ground,
            // and keep authentic native PBR textures & materials!
            const rawBox = new THREE.Box3().setFromObject(clonedRoot);
            const rawSize = new THREE.Vector3();
            const rawCenter = new THREE.Vector3();
            rawBox.getSize(rawSize);
            rawBox.getCenter(rawCenter);
            const fitScale = (spec.targetLength ?? 4.45) / Math.max(0.01, rawSize.z);
            chassisWrapper.scale.setScalar(fitScale);
            clonedRoot.position.set(-rawCenter.x, -rawBox.min.y + 0.04 / fitScale, -rawCenter.z);
            clonedRoot.traverse((obj: THREE.Object3D) => {
                if ((obj as THREE.Mesh).isMesh) {
                    const mesh = obj as THREE.Mesh;
                    const origMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
                    const clonedMats = origMats.map((m: THREE.Material) => {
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
            chassisWrapper.add(clonedRoot);
            bodyGroup.add(chassisWrapper);
            onModelLoaded?.();
            return;
        }
        chassisWrapper.scale.setScalar(spec.scale);
        // Extract wheel nodes into independent steering pivots & spin axles
        const wheelNodes: THREE.Object3D[] = [];
        clonedRoot.traverse((child: THREE.Object3D) => {
            if (child.name.startsWith('wheel-')) {
                wheelNodes.push(child);
            }
        });
        for (const wNode of wheelNodes) {
            const slot = wheelPivotsByName.get(wNode.name);
            const localPos = wNode.position.clone();
            wNode.parent?.remove(wNode);
            if (!slot)
                continue;
            // Mirror GLB (+Z forward) into game car space (-Z forward)
            slot.pivot.position.set(-localPos.x * spec.scale, localPos.y * spec.scale, -localPos.z * spec.scale);
            wNode.position.set(0, 0, 0);
            wNode.rotation.y += Math.PI;
            wNode.scale.multiplyScalar(spec.scale);
            wNode.traverse((obj: THREE.Object3D) => {
                if ((obj as THREE.Mesh).isMesh) {
                    const mesh = obj as THREE.Mesh;
                    mesh.material = trimAndWheelMaterial;
                    mesh.castShadow = !isSoftwareGl;
                    mesh.receiveShadow = true;
                }
            });
            slot.spin.add(wNode);
            // Compute exact wheel outer/inner bounds in pivot space to mount rotor, caliper & center-lock nut flush
            const wBox = new THREE.Box3().setFromObject(wNode);
            const isLeft = slot.pivot.position.x < 0;
            const outerX = isLeft ? wBox.min.x : wBox.max.x;
            const inwardSign = isLeft ? 1 : -1;
            const rotor = new THREE.Mesh(rotorGeo, rotorSteelMat);
            rotor.position.set(outerX + inwardSign * 0.14, 0, 0);
            slot.spin.add(rotor);
            const lockNut = new THREE.Mesh(centerLockGeo, caliperMat);
            lockNut.position.set(outerX - inwardSign * 0.008, 0, 0);
            slot.spin.add(lockNut);
            const lugRing = new THREE.Mesh(lugRingGeo, titaniumMat);
            lugRing.position.set(outerX - inwardSign * 0.004, 0, 0);
            slot.spin.add(lugRing);
            // Non-spinning brake caliper attached to steering pivot
            const caliper = new THREE.Mesh(caliperGeo, caliperMat);
            caliper.position.set(outerX + inwardSign * 0.14, spec.wheelRadius * 0.24, spec.wheelRadius * 0.26);
            slot.pivot.add(caliper);
        }
        // Assign dynamic paint material to body/spoiler, keep bull-bar grill neutral
        clonedRoot.traverse((obj: THREE.Object3D) => {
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
    // === Real CC0 GT body for the player car (preview) ===
    // The GLB holds one node per part: Body plus Wheel_FL, Wheel_FR, Wheel_RL and Wheel_RR.
    // Each wheel node sits on its own axle, so the game can spin and steer it exactly like
    // the procedural wheels.
    const attachRealisticBody = (gltf: GLTF) => {
        if (disposed)
            return;
        const clonedRoot = gltf.scene.clone(true);
        // Measure the whole car first: its lowest point is the tyre contact patch.
        const rawBox = new THREE.Box3().setFromObject(clonedRoot);
        const rawSize = new THREE.Vector3();
        const rawCenter = new THREE.Vector3();
        rawBox.getSize(rawSize);
        rawBox.getCenter(rawCenter);
        const fitScale = spec.length / Math.max(0.01, rawSize.z);
        const chassisWrapper = new THREE.Group();
        chassisWrapper.rotation.y = REALISTIC_CAR_FACING_Y;
        chassisWrapper.scale.setScalar(fitScale);
        const modelSpace = new THREE.Group();
        // Centre the model on the root and put its lowest point (the tyres) on the ground.
        modelSpace.position.set(-rawCenter.x, -rawBox.min.y, -rawCenter.z);
        chassisWrapper.add(modelSpace);
        const meshes: THREE.Mesh[] = [];
        clonedRoot.traverse((obj: THREE.Object3D) => {
            if ((obj as THREE.Mesh).isMesh)
                meshes.push(obj as THREE.Mesh);
        });
        let wheelMaterial: THREE.MeshStandardMaterial | null = null;
        for (const mesh of meshes) {
            const source = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial | undefined;
            if (!source)
                continue;
            if (mesh.name === 'Body') {
                // One clone per rig, so the red paint and the white lines belong to this car only.
                const bodyMaterial = trackMat(source.clone() as THREE.MeshStandardMaterial);
                // The deck needs the rear pane cut out of it, so the paint stops where the
                // rear glass starts and the body edge rings the pane.
                applyRealisticLivery(bodyMaterial, false, true);
                // The body shell is the cabin's ceiling and walls when you look in through a
                // pane, so its inner face must be drawn (dark) too.
                bodyMaterial.side = THREE.DoubleSide;
                mesh.material = bodyMaterial;
                // The greenhouse leaves the body for two of its own meshes: the same shape
                // painted where the roof and the pillars are, and a dark, transparent pane
                // everywhere else. One smooth mask decides which pixel is which.
                const split = splitGlassFaces(mesh.geometry);
                if (split) {
                    mesh.geometry = trackGeo(split.body);
                    const canopyGeo = trackGeo(split.canopy);
                    const canopyPaintMaterial = trackMat(source.clone() as THREE.MeshStandardMaterial);
                    applyRealisticLivery(canopyPaintMaterial, true);
                    // The roof is also seen from inside, so it needs its dark inner face.
                    canopyPaintMaterial.side = THREE.DoubleSide;
                    const canopyPaint = new THREE.Mesh(canopyGeo, canopyPaintMaterial);
                    canopyPaint.castShadow = !isSoftwareGl;
                    canopyPaint.receiveShadow = true;
                    mesh.add(canopyPaint);
                    // Dark tint, but not a mirror: a high roughness keeps the pane even under
                    // the studio light and lets the cabin show through.
                    // One unlit tint for every pane, so no window can catch the studio
                    // light and turn pale at a glancing angle. The cabin shows through.
                    const glassLook = () => new THREE.MeshBasicMaterial({
                        color: 0x161b21,
                        transparent: true,
                        opacity: 0.6,
                        depthWrite: false,
                    });
                    const canopyGlassMaterial = trackMat(glassLook());
                    applyLiveryGlass(canopyGlassMaterial);
                    const canopyGlass = new THREE.Mesh(sinkInside(canopyGeo, GLASS_SINK), canopyGlassMaterial);
                    canopyGlass.castShadow = false;
                    canopyGlass.receiveShadow = false;
                    canopyGlass.renderOrder = 1;
                    mesh.add(canopyGlass);
                    if (split.side) {
                        // The side windows are their own shells, so they are glass all over.
                        const sideGlass = new THREE.Mesh(sinkInside(trackGeo(split.side), GLASS_SINK), trackMat(glassLook()));
                        sideGlass.castShadow = false;
                        sideGlass.receiveShadow = false;
                        sideGlass.renderOrder = 1;
                        mesh.add(sideGlass);
                    }
                    mesh.add(buildCabinInterior(trackGeo, trackMat));
                }
                mesh.castShadow = !isSoftwareGl;
                mesh.receiveShadow = true;
                mesh.position.set(0, 0, 0);
                modelSpace.add(mesh);
                continue;
            }
            if (!mesh.name.startsWith('Wheel_'))
                continue;
            // The wheels keep the model's own material and texture, cloned once for all four.
            if (!wheelMaterial) {
                wheelMaterial = trackMat(source.clone() as THREE.MeshStandardMaterial);
                wheelMaterial.envMapIntensity = 1.15;
                // The model has a bright trim surface inside the front arches. Darkening the
                // wheel material keeps the tyres and rims readable and turns that trim into
                // shadow instead of a white fan beside the red body.
                wheelMaterial.color.setHex(0x5f646b);
                wheelMaterial.roughness = 0.62;
                applyWheelRedRing(wheelMaterial);
                if (mesh.geometry) {
                    mesh.geometry.computeBoundingBox();
                    const wheelBox = mesh.geometry.boundingBox;
                    if (wheelBox) {
                        visualWheelRadius = (wheelBox.max.y - wheelBox.min.y) * 0.5 * fitScale;
                    }
                }
            }
            mesh.material = wheelMaterial;
            mesh.castShadow = !isSoftwareGl;
            mesh.receiveShadow = true;
            // Steer pivot -> spin group -> wheel, the same order as the procedural car.
            const pivot = new THREE.Group();
            pivot.position.copy(mesh.position);
            mesh.position.set(0, 0, 0);
            const spin = new THREE.Group();
            spin.add(mesh);
            pivot.add(spin);
            modelSpace.add(pivot);
            wheels.push(spin);
            if (mesh.name.startsWith('Wheel_F'))
                frontPivots.push(pivot);
        }
        bodyGroup.add(chassisWrapper);
        onModelLoaded?.();
    };
    // === Porsche 911 GT3 for the player car ===
    // One baked mesh per material, four wheel groups. No per-frame allocation, no clones
    // and no shadow casters, so the heavier model does not add work to the update loop.
    const attachPorscheBody = (template: Gt3Template) => {
        if (disposed)
            return;
        const carGroup = new THREE.Group();
        // The model nose points at +Z; the game drives toward -Z, like the old player car.
        carGroup.rotation.y = Math.PI;
        const fitScale = spec.length / Math.max(0.01, template.size.z);
        // Per-model proportions so the field is not seven identical Porsches:
        // wider/heavier models sit broader and taller, sleek ones lower.
        const widthScale = THREE.MathUtils.clamp(spec.width / Math.max(0.01, template.size.x), 0.94, 1.14);
        const heightScale = THREE.MathUtils.clamp(spec.roofY / 1.32, 0.92, 1.12);
        carGroup.scale.set(fitScale * widthScale, fitScale * heightScale, fitScale);
        const paintMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xffffff }));
        applyPorscheLivery(paintMat, currentPaintHex, heroLivery === true);
        // One unlit dark tint for every pane, so no window can catch a highlight and turn pale.
        const glassMat = trackMat(new THREE.MeshBasicMaterial({
            color: 0x161b21, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide,
        }));
        const rimMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x111318, metalness: 0.55, roughness: 0.44 }));
        const tyreMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0a0a0c, metalness: 0.02, roughness: 0.95 }));
        const discMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b3e44, metalness: 0.8, roughness: 0.36 }));
        const caliperMat = trackMat(new THREE.MeshStandardMaterial({ color: spec.accentHex, metalness: 0.25, roughness: 0.45 }));
        const ringMat = trackMat(new THREE.MeshStandardMaterial({ color: spec.accentHex, emissive: spec.accentHex, emissiveIntensity: 0.18, metalness: 0.3, roughness: 0.4 }));
        const interiorMat = trackMat(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.0, roughness: 0.95 }));
        const bodyTrimMat = trackMat(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.2, roughness: 0.6 }));
        const metalMat = trackMat(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.85, roughness: 0.3 }));
        const otherMats = new Map<string, THREE.Material>();
        const materialFor = (part: Gt3Part): THREE.Material => {
            switch (part.role) {
                case 'paint': return paintMat;
                case 'glass': return glassMat;
                case 'rim': return rimMat;
                case 'tyre': return tyreMat;
                case 'disc': return discMat;
                case 'caliper': return caliperMat;
                case 'interior': return interiorMat;
                case 'body': return bodyTrimMat;
                case 'metal': return metalMat;
                default: break;
            }
            const cached = otherMats.get(part.materialName);
            if (cached)
                return cached;
            const source = template.materials.get(part.materialName);
            const clone = source
                ? source.clone()
                : (new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.7 }) as THREE.Material);
            if ((clone as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
                const standard = clone as THREE.MeshStandardMaterial;
                standard.envMapIntensity = 0.85;
            }
            trackMat(clone);
            otherMats.set(part.materialName, clone);
            return clone;
        };
        for (const part of template.staticParts) {
            const mesh = new THREE.Mesh(part.geometry, materialFor(part));
            mesh.name = part.materialName;
            mesh.castShadow = false;
            mesh.receiveShadow = false;
            if (part.role === 'glass')
                mesh.renderOrder = 1;
            carGroup.add(mesh);
        }
        const ringGeo = trackGeo(new THREE.TorusGeometry(template.wheelRadius * 0.8, 0.013, 8, 44));
        ringGeo.rotateY(Math.PI / 2);
        for (const slot of GT3_WHEEL_SLOTS) {
            const pivot = new THREE.Group();
            pivot.position.copy(template.wheels[slot]);
            const spin = new THREE.Group();
            pivot.add(spin);
            for (const part of template.wheelParts) {
                if (part.slot !== slot)
                    continue;
                const mesh = new THREE.Mesh(part.geometry, materialFor(part));
                mesh.castShadow = false;
                mesh.receiveShadow = false;
                (part.spins ? spin : pivot).add(mesh);
            }
            // The red rim ring from the merged livery, on the outer face of each rim.
            const ring = new THREE.Mesh(ringGeo, ringMat);
            const face = template.outerFace[slot];
            ring.position.x = face - Math.sign(face) * 0.012;
            spin.add(ring);
            carGroup.add(pivot);
            wheels.push(spin);
            if (slot === 'fl' || slot === 'fr')
                frontPivots.push(pivot);
        }
        visualWheelRadius = template.wheelRadius * fitScale;
        bodyGroup.add(carGroup);
        onModelLoaded?.();
    };
    let detailedBodyAttached = false;
    const attachDetailedBody = (gltf: GLTF) => {
        if (disposed || detailedBodyAttached)
            return;
        detailedBodyAttached = true;
        const grade = DETAILED_GRADES[carModel] ?? { sat: 1.35, gamma: 1.15, mult: 0.95, emissive: 0.08, env: 0.15, glass: 0.5, scaleX: 1, scaleY: 1 };
        const cloned = gltf.scene.clone(true);
        const box = new THREE.Box3().setFromObject(cloned);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const fitScale = spec.length / Math.max(0.01, size.z);
        const wrapper = new THREE.Group();
        wrapper.rotation.y = Math.PI; // model nose +Z, game drives -Z
        wrapper.scale.set(fitScale * grade.scaleX, fitScale * grade.scaleY, fitScale);
        wrapper.position.set(0, grade.offsetY ?? 0, grade.offsetZ ?? 0);
        cloned.position.set(-center.x, -box.min.y, -center.z);
        const makeMaterial = (src: THREE.MeshStandardMaterial) => {
            const map = src.map ?? null;
            if (map)
                map.anisotropy = 8;
            // Diffuse-only Lambert (see applyPorscheLivery): the texture has
            // lighting baked in; any specular lobe lays a white veil over it
            // under this game's bright studio/race rig and turns it milky.
            const c = new THREE.MeshLambertMaterial({
                map,
                color: 0xffffff,
                emissive: 0xffffff,
                emissiveMap: map,
                emissiveIntensity: grade.emissive,
                envMapIntensity: grade.env,
            });
            const f = (n: number) => n.toFixed(3);
            c.customProgramCacheKey = () => `apex-detailed-v4-${carModel}`;
            c.onBeforeCompile = (shader) => {
                shader.fragmentShader = shader.fragmentShader
                    .replace('#include <common>', [
                        '#include <common>',
                        'vec3 apexGradeDetailed(vec3 dc) {',
                        '  float luma0 = dot(dc, vec3(0.2126, 0.7152, 0.0722));',
                        '  float mx = max(dc.r, max(dc.g, dc.b));',
                        '  float mn = min(dc.r, min(dc.g, dc.b));',
                        '  float sat0 = mx > 0.001 ? (mx - mn) / mx : 0.0;',
                        // Pale baked glass/lights: mid-bright + desaturated.
                        // Band protects true white liveries.
                        '  float pale = smoothstep(0.10, 0.28, luma0) * (1.0 - smoothstep(0.42, 0.60, luma0)) * (1.0 - smoothstep(0.12, 0.38, sat0));',
                        `  dc = mix(dc, dc * vec3(0.30, 0.34, 0.42), pale * ${f(grade.glass)});`,
                        // Washed-out red taillights: deepen.
                        '  float redDom = smoothstep(0.04, 0.16, dc.r - max(dc.g, dc.b)) * (1.0 - smoothstep(0.45, 0.75, sat0)) * smoothstep(0.05, 0.18, dc.r);',
                        `  dc.g *= 1.0 - redDom * 0.45 * ${f(grade.glass)};`,
                        `  dc.b *= 1.0 - redDom * 0.45 * ${f(grade.glass)};`,
                        `  dc.r *= 1.0 + redDom * 0.25 * ${f(grade.glass)};`,
                        grade.extra ?? '',
                        '  float luma = dot(dc, vec3(0.2126, 0.7152, 0.0722));',
                        `  dc = mix(vec3(luma), dc, ${f(grade.sat)});`,
                        `  dc = pow(max(dc, vec3(0.0)), vec3(${f(grade.gamma)}));`,
                        `  return dc * ${f(grade.mult)};`,
                        '}',
                    ].join('\n'))
                    .replace('#include <color_fragment>',
                        '#include <color_fragment>\n diffuseColor.rgb = apexGradeDetailed(diffuseColor.rgb);')
                    .replace('#include <emissivemap_fragment>', grade.neon
                        ? ['#include <emissivemap_fragment>',
                           '#ifdef USE_EMISSIVEMAP',
                           '  { vec3 ec = totalEmissiveRadiance;',
                           '    float emx = max(ec.r, max(ec.g, ec.b));',
                           '    float emn = min(ec.r, min(ec.g, ec.b));',
                           '    float esat = (emx - emn) / max(emx, 0.0001);',
                           '    float neon = smoothstep(0.45, 0.75, esat) * smoothstep(0.02, 0.12, emx);',
                           '    totalEmissiveRadiance *= mix(0.05, 0.65, neon); }',
                           '#endif'].join('\n')
                        : ['#include <emissivemap_fragment>',
                           '#ifdef USE_EMISSIVEMAP',
                           `  totalEmissiveRadiance = apexGradeDetailed(totalEmissiveRadiance / ${f(Math.max(grade.emissive, 0.001))}) * ${f(grade.emissive)};`,
                           '#endif'].join('\n'));
            };
            trackMat(c);
            return c;
        };
        // Split the single mesh into body + 4 spinning/steering wheels using
        // measured wheel cylinders; falls back to the whole mesh if the
        // classification looks wrong.
        const wheelSpec = DETAILED_WHEELS[carModel];
        let splitDone = false;
        cloned.traverse((obj: THREE.Object3D) => {
            if (!(obj as THREE.Mesh).isMesh || splitDone)
                return;
            const mesh = obj as THREE.Mesh;
            const srcMat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
            const material = makeMaterial(srcMat);
            const geo = mesh.geometry as THREE.BufferGeometry;
            const pos = geo.getAttribute('position');
            const index = geo.getIndex();
            if (!wheelSpec || !pos || !index) {
                mesh.material = material;
                mesh.castShadow = !isSoftwareGl;
                mesh.receiveShadow = false;
                return;
            }
            // Wheel centres in model-local coords (nose +Z, wrapper flips).
            const sx = fitScale * grade.scaleX, sy = fitScale * grade.scaleY;
            const wheelsLocal = [
                { ...wheelSpec.front, front: true }, { ...wheelSpec.rear, front: false },
            ].map((w) => ({
                front: w.front,
                r: w.r, width: w.width,
                cy: box.min.y + w.r / sy,
                cz: center.z - (w.z - (grade.offsetZ ?? 0)) / fitScale,
                rLocalY: w.r / sy, rLocalZ: w.r / fitScale,
                outerLocalX: wheelSpec.outerX / sx,
                widthLocal: w.width / sx,
            }));
            const buckets: number[][] = [[], [], [], [], []]; // body, FL, FR, RL, RR (local +x = game left)
            const triCount = index.count / 3;
            for (let t = 0; t < triCount; t++) {
                let cx = 0, cy = 0, cz = 0;
                for (let k = 0; k < 3; k++) {
                    const vi = index.getX(t * 3 + k);
                    cx += pos.getX(vi); cy += pos.getY(vi); cz += pos.getZ(vi);
                }
                cx /= 3; cy /= 3; cz /= 3;
                let bucket = 0;
                for (let wi = 0; wi < 2; wi++) {
                    const w = wheelsLocal[wi];
                    const dy = (cy - w.cy) / w.rLocalY;
                    const dz = (cz - w.cz) / w.rLocalZ;
                    if (dy * dy + dz * dz < 1.04 && Math.abs(cx - center.x) > w.outerLocalX - 0.46 / sx && cy < box.min.y + (w.r * 1.92) / sy) {
                        bucket = 1 + wi * 2 + (cx > center.x ? 0 : 1);
                        break;
                    }
                }
                buckets[bucket].push(t);
            }
            const wheelCounts = buckets.slice(1).map((b) => b.length);
            if (buckets[0].length < 4000 || wheelCounts.some((n) => n < 150)) {
                mesh.material = material;
                mesh.castShadow = !isSoftwareGl;
                mesh.receiveShadow = false;
                return;
            }
            splitDone = true;
            const buildGeo = (tris: number[], offset: THREE.Vector3) => {
                const attrs = ['position', 'normal', 'uv'].filter((n) => geo.getAttribute(n));
                const out = new THREE.BufferGeometry();
                for (const name of attrs) {
                    const attr = geo.getAttribute(name);
                    const itemSize = attr.itemSize;
                    const arr = new Float32Array(tris.length * 3 * itemSize);
                    let o = 0;
                    for (const t of tris) {
                        for (let k = 0; k < 3; k++) {
                            const vi = index.getX(t * 3 + k);
                            for (let cIdx = 0; cIdx < itemSize; cIdx++) {
                                let v = attr.getComponent(vi, cIdx);
                                if (name === 'position')
                                    v -= cIdx === 0 ? offset.x : cIdx === 1 ? offset.y : offset.z;
                                arr[o++] = v;
                            }
                        }
                    }
                    out.setAttribute(name, new THREE.BufferAttribute(arr, itemSize));
                }
                trackGeo(out);
                return out;
            };
            const bodyMesh = new THREE.Mesh(buildGeo(buckets[0], new THREE.Vector3(0, 0, 0)), material);
            bodyMesh.castShadow = !isSoftwareGl;
            bodyMesh.receiveShadow = false;
            bodyMesh.position.copy(cloned.position);
            wrapper.add(bodyMesh);
            const linerMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x0a0a0c, side: THREE.DoubleSide }));
            for (let wi = 0; wi < 2; wi++) {
                const w = wheelsLocal[wi];
                for (let side = 0; side < 2; side++) {
                    const sign = side === 0 ? 1 : -1; // local +x becomes game left after PI flip
                    const centreLocal = new THREE.Vector3(
                        center.x + sign * (w.outerLocalX - w.widthLocal / 2), w.cy, w.cz);
                    const pivot = new THREE.Group();
                    pivot.position.set(centreLocal.x - center.x, w.cy - box.min.y, w.cz - center.z);
                    const spin = new THREE.Group();
                    const wheelMesh = new THREE.Mesh(buildGeo(buckets[1 + wi * 2 + side], centreLocal), material);
                    wheelMesh.castShadow = !isSoftwareGl;
                    spin.add(wheelMesh);
                    pivot.add(spin);
                    const liner = new THREE.Mesh(
                        trackGeo(new THREE.CircleGeometry(w.rLocalY * 1.05, 20)), linerMat);
                    liner.rotation.y = Math.PI / 2;
                    liner.position.x = -sign * w.widthLocal * 0.52;
                    liner.scale.set(1, 1, w.rLocalZ / w.rLocalY);
                    pivot.add(liner);
                    wrapper.add(pivot);
                    wheels.push(spin);
                    if (w.front)
                        frontPivots.push(pivot);
                }
            }
            visualWheelRadius = (wheelSpec.front.r + wheelSpec.rear.r) / 2;
            wheelSpinSign = 1;
            mesh.visible = false;
        });
        wrapper.add(cloned);
        bodyGroup.add(wrapper);
        onModelLoaded?.();
    };
    const detailedUrl = useRealisticCar ? DETAILED_CAR_URLS[carModel] : undefined;
    if (detailedUrl) {
        void loadPublicGltf(detailedUrl)
            .then((gltf) => attachDetailedBody(gltf))
            .catch(() => {
                // CDN unreachable: fall back to the Porsche body.
                void getPorscheTemplate().then((template) => {
                    if (template)
                        attachPorscheBody(template);
                });
            });
    }
    else if (usePorscheCar) {
        void getPorscheTemplate().then((template) => {
            if (template)
                attachPorscheBody(template);
        });
    }
    else if (useRealisticCar) {
        const cachedGltf = resolvedGltfs.get(REALISTIC_CAR_URL);
        if (cachedGltf) {
            attachRealisticBody(cachedGltf);
        }
        else {
            void loadPublicGltf(REALISTIC_CAR_URL)
                .then((gltf) => attachRealisticBody(gltf))
                .catch(() => { });
        }
    }
    else if (spec.noWheels && !spec.proceduralSleigh) {
        const cachedGltf = resolvedGltfs.get(spec.url);
        if (cachedGltf) {
            attachPublicGltf(cachedGltf);
        }
        else {
            void loadPublicGltf(spec.url)
                .then((gltf) => attachPublicGltf(gltf))
                .catch(() => { });
        }
    }
    else {
        onModelLoaded?.();
    }
    let spinAngle = 0;
    let gaitPhase = 0;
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
        setPaint: (hex) => {
            redrawPaintAtlas(hex);
        },
        updateVisuals: ({ dt, speed, steerAngle, pitch, roll, bounceY, nitroActive, shieldActive, braking, spinning, }) => {
            const wheelRotDelta = ((speed / visualWheelRadius) * dt) * wheelSpinSign;
            for (const w of wheels) {
                w.rotation.x += wheelRotDelta;
            }
            for (const fp of frontPivots) {
                fp.rotation.y = THREE.MathUtils.damp(fp.rotation.y, steerAngle * 0.55, 14, dt);
            }
            if (reindeerRig.length > 0) {
                const speedAbs = Math.abs(speed);
                const gait = Math.min(1, speedAbs / 26);
                gaitPhase += dt * (2.1 + speedAbs * 0.55);
                const bobAmp = 0.025 + gait * 0.075;
                const nodAmp = 0.02 + gait * 0.09;
                for (const rig of reindeerRig) {
                    const wave = gaitPhase * 2 + rig.phase;
                    rig.pivot.position.y = Math.sin(wave) * bobAmp;
                    rig.rocker.rotation.x = Math.sin(wave + 0.9) * nodAmp;
                }
            }
            if (spinning) {
                spinAngle = (spinAngle + dt * 13.5) % (Math.PI * 2);
            }
            else if (Math.abs(spinAngle) > 0.001) {
                if (spinAngle > Math.PI)
                    spinAngle -= Math.PI * 2;
                if (spinAngle < -Math.PI)
                    spinAngle += Math.PI * 2;
                spinAngle = THREE.MathUtils.damp(spinAngle, 0, 12, dt);
                if (Math.abs(spinAngle) < 0.002)
                    spinAngle = 0;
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
            underglowMesh.visible = nitroActive;
            if (sleighRocketGlowMat && sleighRocketCoreMat) {
                const rocketPulse = nitroActive ? 3.2 + Math.sin(strobeTimer * 4.5) * 0.9 : 0.45;
                const corePulse = nitroActive ? 4.4 + Math.cos(strobeTimer * 6.0) * 1.1 : 0.35;
                sleighRocketGlowMat.emissiveIntensity = rocketPulse;
                sleighRocketCoreMat.emissiveIntensity = corePulse;
                sleighRocketGlowMat.emissive.setHex(nitroActive ? 0xff4500 : 0xb45309);
                sleighRocketCoreMat.emissive.setHex(nitroActive ? 0x38f9ff : 0x0284c7);
            }
            for (let i = 0; i < nitroFlames.length; i++) {
                const fl = nitroFlames[i];
                fl.visible = nitroActive;
                if (nitroActive) {
                    const isSleighRocket = spec.roofAddon === 'sleighwing';
                    const flicker = isSleighRocket
                        ? 1.15 + Math.random() * 0.65
                        : 0.85 + Math.random() * 0.45;
                    const widthBoost = isSleighRocket ? 1.35 : 1;
                    fl.scale.set(widthBoost, widthBoost, flicker * (i === 0 ? 1 : 0.95));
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
        setGhostMode: (isGhost) => {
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