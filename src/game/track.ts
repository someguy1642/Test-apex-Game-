import * as THREE from 'three';
import type { TrackMapId } from '../shared/types';
import { DEFAULT_TRACK_MAP_ID, getTrackMapConfig, type TrackMapConfig } from './maps';
import { createMapSurfaceTextures, type ProceduralTextureSet } from './materials';
import {
  HOLIDAY_PROP_NAMES,
  HOLIDAY_PROP_SCALE,
  loadHolidayProp,
  type HolidayPropName,
} from './holidayProps';

export const TRACK_HALF_WIDTH = 11.0; // 22m wide road
export const TRACK_SAMPLES = 480;
export const TOTAL_CHECKPOINTS = 16;

export interface TrackSample {
  t: number; // 0..1
  point: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  bankAngle: number;
}

export interface ItemBoxEntity {
  id: string;
  mesh: THREE.Group;
  position: THREE.Vector3;
  respawnTimer: number; // >0 means waiting to respawn (seconds remaining)
  respawnAtMs: number;
  active: boolean;
}

export interface BoostPadEntity {
  id: string;
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  radius: number;
}

export interface OilSlickEntity {
  id: string;
  position: THREE.Vector3;
  radius: number;
}

export interface CoinEntity {
  id: string;
  mesh: THREE.Mesh;
  position: THREE.Vector3;
  respawnTimer: number;
  active: boolean;
}

export interface RampEntity {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  width: number;
  length: number;
  height: number;
}

export interface ScatterPropEntity {
  mesh: THREE.Mesh;
  position: THREE.Vector3;
  basePos: THREE.Vector3;
  baseQuat: THREE.Quaternion;
  radius: number;
  hit: boolean;
  respawnTimer: number;
  vel: THREE.Vector3;
  angVel: THREE.Vector3;
}

export interface SteamVentEntity {
  position: THREE.Vector3;
  radius: number;
  activeTimer: number;
  period: number;
  active: boolean;
  warningActive: boolean;
}

export interface MovingGateEntity {
  mesh: THREE.Mesh;
  position: THREE.Vector3;
  worldPos: THREE.Vector3;
  width: number;
  height: number;
  radius: number;
  cycle: number;
  speed: number;
  currentOffset: number;
}

export interface IcePatchEntity {
  position: THREE.Vector3;
  radius: number;
}

export interface NearestTrackResult {
  sample: TrackSample;
  index: number;
  lateralOffset: number;
  surfaceY: number;
  centerPoint: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  distSq: number;
}

export interface TrackWorld {
  mapId: TrackMapId;
  config: TrackMapConfig;
  group: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  totalLength: number;
  samples: TrackSample[];
  itemBoxes: ItemBoxEntity[];
  boostPads: BoostPadEntity[];
  oilSlicks: OilSlickEntity[];
  coins: CoinEntity[];
  ramps: RampEntity[];
  scatterProps: ScatterPropEntity[];
  steamVents: SteamVentEntity[];
  movingGates: MovingGateEntity[];
  icePatches: IcePatchEntity[];
  minimapPath: Array<{ x: number; z: number }>;
  findNearestSample: (pos: THREE.Vector3, hintIndex?: number, allowFullScan?: boolean) => NearestTrackResult;
  getGridTransform: (slot: number) => { position: THREE.Vector3; quaternion: THREE.Quaternion };
  updateDynamicProps: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);
const _seg = new THREE.Vector3();
const _rel = new THREE.Vector3();
const _interpCenter = new THREE.Vector3();
const _interpTangent = new THREE.Vector3();
const _interpRight = new THREE.Vector3();
const _interpUp = new THREE.Vector3();

function createGantryBannerTexture(config: TrackMapConfig, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  const isXmas = config.propTheme === 'christmas';
  const grad = ctx.createLinearGradient(0, 0, 1024, 0);
  if (isXmas) {
    grad.addColorStop(0, '#092419');
    grad.addColorStop(0.5, '#5b0e1e');
    grad.addColorStop(1, '#092419');
  } else {
    grad.addColorStop(0, '#070b16');
    grad.addColorStop(0.5, '#121b33');
    grad.addColorStop(1, '#070b16');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 192);

  // Diagonal racing accent chevrons on sides
  ctx.fillStyle = isXmas ? '#fbbf24' : config.accentHex;
  for (let i = 0; i < 4; i++) {
    const lx = 36 + i * 32;
    ctx.beginPath();
    ctx.moveTo(lx, 24);
    ctx.lineTo(lx + 18, 24);
    ctx.lineTo(lx + 42, 96);
    ctx.lineTo(lx + 18, 168);
    ctx.lineTo(lx, 168);
    ctx.lineTo(lx + 24, 96);
    ctx.closePath();
    ctx.fill();

    const rx = 988 - i * 32;
    ctx.beginPath();
    ctx.moveTo(rx, 24);
    ctx.lineTo(rx - 18, 24);
    ctx.lineTo(rx - 42, 96);
    ctx.lineTo(rx - 18, 168);
    ctx.lineTo(rx, 168);
    ctx.lineTo(rx - 24, 96);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = isXmas ? '#fbbf24' : config.accentHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 1008, 176);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 56px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(config.name.toUpperCase(), 512, 80);

  ctx.fillStyle = isXmas ? '#fde047' : config.accentHex;
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(
    isXmas ? 'NORTH POLE WINTER GRAND PRIX // SANTA SLEIGH EDITION' : 'APEX OVERDRIVE // GRAND PRIX CIRCUIT',
    512,
    138,
  );

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  return tex;
}

function createCandyCaneTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 64, 128);
  ctx.fillStyle = '#dc2626';
  for (let y = -64; y < 192; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(64, y + 32);
    ctx.lineTo(64, y + 48);
    ctx.lineTo(0, y + 16);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  return tex;
}

function createVoxelBarkTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const tones = ['#6b4226', '#54321c', '#7c4f2d', '#472a16'];
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      ctx.fillStyle = tones[Math.abs((x * 7 + y * 3) >> 3) % tones.length];
      ctx.fillRect(x, y, 8, 8);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  return tex;
}

function createVoxelLeavesTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const tones = ['#2e8b27', '#3ba732', '#236a1d', '#50bd44', '#1d5618'];
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      ctx.fillStyle = tones[Math.abs((x * 11 + y * 17) >> 3) % tones.length];
      ctx.fillRect(x, y, 8, 8);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  return tex;
}

function createVoxelWallTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#8b5a2b';
  ctx.fillRect(0, 0, 128, 64);
  const planks = ['#9c6633', '#7a4b21', '#8b5a2b', '#6b401b'];
  for (let y = 0; y < 64; y += 16) {
    ctx.fillStyle = planks[(y / 16) % planks.length];
    ctx.fillRect(0, y, 128, 14);
    ctx.fillStyle = '#4a2b11';
    ctx.fillRect(0, y + 14, 128, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  tex.magFilter = THREE.NearestFilter;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  return tex;
}

function createVoxelLampTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#92400e';
  ctx.fillRect(0, 0, 32, 32);
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(4, 4, 24, 24);
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(8, 8, 16, 16);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  return tex;
}

function createLuckyBlockFaceTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#fcd34d');
  grad.addColorStop(0.5, '#f59e0b');
  grad.addColorStop(1, '#b45309');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle brushed metal highlight bands
  ctx.fillStyle = 'rgba(255, 251, 235, 0.14)';
  for (let i = -256; i < 512; i += 28) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 10, 0);
    ctx.lineTo(i - 246, 256);
    ctx.lineTo(i - 256, 256);
    ctx.closePath();
    ctx.fill();
  }

  // Recessed inner bevel panel frame
  ctx.strokeStyle = 'rgba(120, 53, 15, 0.65)';
  ctx.lineWidth = 8;
  ctx.strokeRect(24, 24, 208, 208);
  ctx.strokeStyle = 'rgba(254, 243, 199, 0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(30, 30, 196, 196);

  // 4 corner rivet plates
  const rivets: Array<[number, number]> = [
    [42, 42],
    [214, 42],
    [42, 214],
    [214, 214],
  ];
  for (const [rx, ry] of rivets) {
    ctx.fillStyle = '#78350f';
    ctx.beginPath();
    ctx.arc(rx, ry, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(rx - 1.5, ry - 1.5, 6.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  return tex;
}

export function createTrackWorld(
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
  mapId: TrackMapId = DEFAULT_TRACK_MAP_ID,
  maxAnisotropy = 4,
): TrackWorld {
  const config = getTrackMapConfig(mapId);
  const surfaceTex = createMapSurfaceTextures(config, maxAnisotropy);
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const createdTextures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    createdTextures.push(t);
    return t;
  };

  const cleanPoints = config.waypoints.map(([x, y, z]) => new THREE.Vector3(x, y, z));

  const curve = new THREE.CatmullRomCurve3(cleanPoints, true, 'catmullrom', 0.45);
  const totalLength = curve.getLength();

  // Precompute dense uniform arc-length samples with natural banking
  const rawBank: number[] = [];
  const rawSamples: Array<{ t: number; point: THREE.Vector3; tangent: THREE.Vector3 }> = [];
  for (let i = 0; i < TRACK_SAMPLES; i++) {
    const t = i / TRACK_SAMPLES;
    const point = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    const prevT = (t - 0.008 + 1) % 1;
    const nextT = (t + 0.008) % 1;
    const tanPrev = curve.getTangentAt(prevT);
    const tanNext = curve.getTangentAt(nextT);
    const curvatureY = tanNext.x * tanPrev.z - tanNext.z * tanPrev.x;
    rawBank.push(THREE.MathUtils.clamp(curvatureY * 2.2, -0.16, 0.16));
    rawSamples.push({ t, point, tangent });
  }
  // Smooth banking over a wide wrapped window: the raw clamp snapped by up
  // to 18 degrees in one sample at start/finish, rolling cars abruptly.
  const smoothBank = rawBank.map((_, i) => {
    let sum = 0;
    let weight = 0;
    for (let k = -18; k <= 18; k++) {
      const w = 1 - Math.abs(k) / 19;
      sum += rawBank[(i + k + TRACK_SAMPLES) % TRACK_SAMPLES] * w;
      weight += w;
    }
    return sum / weight;
  });
  const samples: TrackSample[] = rawSamples.map(({ t, point, tangent }, i) => {
    const bankAngle = smoothBank[i];
    const flatRight = new THREE.Vector3().crossVectors(tangent, WORLD_UP).normalize();
    const right = flatRight.clone().applyAxisAngle(tangent, bankAngle).normalize();
    const up = new THREE.Vector3().crossVectors(right, tangent).normalize();
    return { t, point, tangent, right, up, bankAngle };
  });
  // Curvature-aware placement: move a feature fraction to the nearest
  // sample whose corner radius is safe, so boosts/boxes never sit in a
  // hairpin. Radius from tangent change over +/-6 samples.
  const sampleRadius = samples.map((sm, i) => {
    const a = samples[(i - 6 + TRACK_SAMPLES) % TRACK_SAMPLES].tangent;
    const b = samples[(i + 6) % TRACK_SAMPLES].tangent;
    const angle = Math.acos(THREE.MathUtils.clamp(a.dot(b), -1, 1));
    const arc = (totalLength / TRACK_SAMPLES) * 12;
    return angle > 0.001 ? arc / angle : 9999;
  });
  const safeSample = (frac: number, minRadius: number): TrackSample => {
    const centre = Math.floor(frac * TRACK_SAMPLES) % TRACK_SAMPLES;
    for (let d = 0; d < TRACK_SAMPLES / 4; d++) {
      for (const idx of [(centre + d) % TRACK_SAMPLES, (centre - d + TRACK_SAMPLES) % TRACK_SAMPLES]) {
        if (sampleRadius[idx] >= minRadius) return samples[idx];
      }
    }
    return samples[centre];
  };

  // Minimap points (subsampled)
  const minimapPath: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < TRACK_SAMPLES; i += 6) {
    minimapPath.push({ x: samples[i].point.x, z: samples[i].point.z });
  }

  // 1. Extended Ground Terrain Floor
  const groundGeo = trackGeo(new THREE.PlaneGeometry(1800, 1800, 48, 48));
  groundGeo.rotateX(-Math.PI / 2);
  const gPos = groundGeo.attributes.position;
  for (let i = 0; i < gPos.count; i++) {
    const gx = gPos.getX(i);
    const gz = gPos.getZ(i);
    const distFromCenter = Math.hypot(gx - 85, gz - 70);
    const ridge = distFromCenter > 290 ? Math.min(34, (distFromCenter - 290) * 0.14) : 0;
    const rawWave = Math.sin(gx * 0.025) * Math.cos(gz * 0.025) * 1.4;
    const wave = config.propTheme === 'voxel' ? Math.round(rawWave * 0.9) * 1.2 : rawWave;
    let y =
      config.propTheme === 'orbital'
        ? -16.0 + ridge * 0.45
        : -1.6 + ridge + wave;
    // Level plateau around Fort Helios Military Airbase at (-250, 60)
    const baseDist = Math.hypot(gx + 250, gz - 60);
    if (baseDist < 125) {
      const blend = THREE.MathUtils.smoothstep(baseDist, 88, 125);
      y = THREE.MathUtils.lerp(3.55, y, blend);
    }
    gPos.setY(i, y);
  }
  groundGeo.computeVertexNormals();
  const groundMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: surfaceTex.groundMap,
      roughness: config.propTheme === 'voxel' ? 0.92 : config.propTheme === 'orbital' ? 0.45 : 0.9,
      metalness: config.propTheme === 'orbital' ? 0.35 : 0.05,
    }),
  );
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  // 2. Road Ribbon Mesh + Raised Safety Walls
  const roadVerts: number[] = [];
  const roadUvs: number[] = [];
  const roadIndices: number[] = [];

  const wallVerts: number[] = [];
  const wallUvs: number[] = [];
  const wallIndices: number[] = [];

  for (let i = 0; i <= TRACK_SAMPLES; i++) {
    const s = samples[i % TRACK_SAMPLES];
    const leftEdge = s.point.clone().addScaledVector(s.right, -TRACK_HALF_WIDTH);
    const rightEdge = s.point.clone().addScaledVector(s.right, TRACK_HALF_WIDTH);

    roadVerts.push(leftEdge.x, leftEdge.y, leftEdge.z);
    roadVerts.push(rightEdge.x, rightEdge.y, rightEdge.z);

    const vCoord = (i / TRACK_SAMPLES) * (totalLength / 24);
    roadUvs.push(0, vCoord, 1, vCoord);

    const wallH = 1.25;
    const lBase = leftEdge.clone().addScaledVector(s.up, -0.35);
    const lTop = leftEdge.clone().addScaledVector(s.up, wallH);
    const rBase = rightEdge.clone().addScaledVector(s.up, -0.35);
    const rTop = rightEdge.clone().addScaledVector(s.up, wallH);

    wallVerts.push(
      lBase.x, lBase.y, lBase.z,
      lTop.x, lTop.y, lTop.z,
      rBase.x, rBase.y, rBase.z,
      rTop.x, rTop.y, rTop.z,
    );
    wallUvs.push(0, vCoord, 1, vCoord, 0, vCoord, 1, vCoord);

    if (i < TRACK_SAMPLES) {
      const base = i * 2;
      roadIndices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);

      const wb = i * 4;
      wallIndices.push(wb, wb + 1, wb + 4, wb + 1, wb + 5, wb + 4);
      wallIndices.push(wb + 2, wb + 6, wb + 3, wb + 3, wb + 6, wb + 7);
    }
  }

  const roadGeo = trackGeo(new THREE.BufferGeometry());
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadVerts, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
  roadGeo.setIndex(roadIndices);
  roadGeo.computeVertexNormals();

  const roadMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: surfaceTex.roadMap,
      roughness:
        config.propTheme === 'voxel'
          ? 0.85
          : config.propTheme === 'orbital'
            ? 0.4
            : config.propTheme === 'christmas'
              ? 0.56
              : 0.72,
      metalness:
        config.propTheme === 'orbital'
          ? 0.42
          : config.propTheme === 'sakura' || config.propTheme === 'christmas'
            ? 0.16
            : 0.08,
    }),
  );
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  const wallGeo = trackGeo(new THREE.BufferGeometry());
  wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(wallVerts, 3));
  wallGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wallUvs, 2));
  wallGeo.setIndex(wallIndices);
  wallGeo.computeVertexNormals();

  const voxelWallTex =
    config.propTheme === 'voxel' ? trackTex(createVoxelWallTexture(maxAnisotropy)) : null;

  const wallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: config.propTheme === 'voxel' ? 0xffffff : config.wallColor,
      map: voxelWallTex ?? undefined,
      emissive: config.wallEmissive,
      emissiveIntensity: config.propTheme === 'voxel' ? 0.12 : 0.65,
      roughness: config.propTheme === 'voxel' ? 0.85 : 0.42,
      metalness: config.propTheme === 'voxel' ? 0.08 : 0.65,
      side: THREE.DoubleSide,
    }),
  );
  const wallMesh = new THREE.Mesh(wallGeo, wallMat);
  group.add(wallMesh);

  // Sculpted Flared Highway Viaduct Piers + Bank-Aligned Crosshead Caps under elevated sections
  const pierPts = [
    new THREE.Vector2(2.1, -8.2),
    new THREE.Vector2(1.5, -6.4),
    new THREE.Vector2(1.15, 4.6),
    new THREE.Vector2(1.75, 6.2),
    new THREE.Vector2(2.1, 7.0),
  ];
  const pillarGeo = trackGeo(new THREE.LatheGeometry(pierPts, 10));
  const pillarCapGeo = trackGeo(new THREE.BoxGeometry(20, 0.85, 2.0));
  const pillarMat = trackMat(
    new THREE.MeshStandardMaterial({ color: config.pillarColor, roughness: 0.72, metalness: 0.35 }),
  );
  const pillarSamples: TrackSample[] = [];
  for (let i = 0; i < TRACK_SAMPLES; i += 8) {
    if (samples[i].point.y > 2.2) {
      pillarSamples.push(samples[i]);
    }
  }
  if (pillarSamples.length > 0) {
    const pillarInst = new THREE.InstancedMesh(pillarGeo, pillarMat, pillarSamples.length);
    const capInst = new THREE.InstancedMesh(pillarCapGeo, pillarMat, pillarSamples.length);
    const dummy = new THREE.Object3D();
    const capBasis = new THREE.Matrix4();
    const negTan = new THREE.Vector3();
    pillarSamples.forEach((s, idx) => {
      dummy.position.set(s.point.x, s.point.y - 8.2, s.point.z);
      dummy.rotation.set(0, Math.atan2(s.tangent.x, s.tangent.z), 0);
      dummy.updateMatrix();
      pillarInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.copy(s.point).addScaledVector(s.up, -0.95);
      negTan.copy(s.tangent).negate();
      capBasis.makeBasis(s.right, s.up, negTan);
      dummy.quaternion.setFromRotationMatrix(capBasis);
      dummy.updateMatrix();
      capInst.setMatrixAt(idx, dummy.matrix);
    });
    pillarInst.instanceMatrix.needsUpdate = true;
    pillarInst.computeBoundingSphere();
    capInst.instanceMatrix.needsUpdate = true;
    capInst.computeBoundingSphere();
    group.add(pillarInst, capInst);
  }

  // 3. Start/Finish Broadcast Truss Gantry Arch + Starting Signal Pods + Checkered Line
  const sfSample = samples[0];
  const sfMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.startFinishMap,
      roughness: 0.6,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const sfLineGeo = trackGeo(new THREE.PlaneGeometry(TRACK_HALF_WIDTH * 1.9, 4.2));
  const sfLine = new THREE.Mesh(sfLineGeo, sfMat);
  const sfBasis = new THREE.Matrix4().makeBasis(sfSample.right, sfSample.tangent, sfSample.up);
  sfLine.quaternion.setFromRotationMatrix(sfBasis);
  sfLine.position.copy(sfSample.point).addScaledVector(sfSample.up, 0.04);
  group.add(sfLine);

  const gantryMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x161f33, metalness: 0.78, roughness: 0.26 }),
  );
  const gantryDarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0b101d, metalness: 0.5, roughness: 0.5 }),
  );
  const gantryNeonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: config.pylonEmissive,
      emissive: config.pylonEmissive,
      emissiveIntensity: 2.0,
      roughness: 0.2,
    }),
  );
  const bannerTex = trackTex(createGantryBannerTexture(config, maxAnisotropy));
  const bannerMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: bannerTex,
      emissiveMap: bannerTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.65,
      roughness: 0.3,
      metalness: 0.2,
    }),
  );
  const startPodLightMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff2e55 }));

  const gantryGroup = new THREE.Group();
  const basePlinthGeo = trackGeo(new THREE.BoxGeometry(2.3, 1.4, 2.3));
  const chordGeo = trackGeo(new THREE.CylinderGeometry(0.2, 0.2, 10.2, 8));
  const crossBraceGeo = trackGeo(new THREE.BoxGeometry(0.14, 2.1, 0.14));
  const spanX = TRACK_HALF_WIDTH + 1.0;

  for (const side of [-1, 1]) {
    const cx = side * spanX;
    const plinth = new THREE.Mesh(basePlinthGeo, gantryDarkMat);
    plinth.position.set(cx, 0.7, 0);
    gantryGroup.add(plinth);

    // 4-chord lattice truss leg
    for (const ox of [-0.55, 0.55]) {
      for (const oz of [-0.55, 0.55]) {
        const chord = new THREE.Mesh(chordGeo, gantryMat);
        chord.position.set(cx + ox, 5.2, oz);
        chord.castShadow = !isSoftwareGl;
        gantryGroup.add(chord);
      }
    }
    for (let y = 2.0; y <= 8.4; y += 2.2) {
      const braceF = new THREE.Mesh(crossBraceGeo, gantryMat);
      braceF.position.set(cx, y, 0.55);
      braceF.rotation.z = 0.72;
      const braceB = new THREE.Mesh(crossBraceGeo, gantryMat);
      braceB.position.set(cx, y, -0.55);
      braceB.rotation.z = -0.72;
      gantryGroup.add(braceF, braceB);
    }
  }

  // Overhead double-truss bridge + Illuminated GP Banner Signboard
  const beamUpperGeo = trackGeo(new THREE.BoxGeometry(TRACK_HALF_WIDTH * 2 + 4.2, 0.55, 1.9));
  const beamLowerGeo = trackGeo(new THREE.BoxGeometry(TRACK_HALF_WIDTH * 2 + 3.8, 0.45, 1.9));
  const upperBeam = new THREE.Mesh(beamUpperGeo, gantryMat);
  upperBeam.position.set(0, 10.3, 0);
  const lowerBeam = new THREE.Mesh(beamLowerGeo, gantryMat);
  lowerBeam.position.set(0, 8.2, 0);

  const bannerCore = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(TRACK_HALF_WIDTH * 2 + 0.6, 2.25, 1.45)),
    gantryDarkMat,
  );
  bannerCore.position.set(0, 9.25, 0);
  const bannerFaceGeo = trackGeo(new THREE.PlaneGeometry(TRACK_HALF_WIDTH * 2 + 0.2, 2.0));
  const bannerFront = new THREE.Mesh(bannerFaceGeo, bannerMat);
  bannerFront.position.set(0, 9.25, 0.74);
  const bannerBack = new THREE.Mesh(bannerFaceGeo, bannerMat);
  bannerBack.position.set(0, 9.25, -0.74);
  bannerBack.rotation.y = Math.PI;

  const neonStrip = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(TRACK_HALF_WIDTH * 2 + 2.2, 0.2, 2.05)),
    gantryNeonMat,
  );
  neonStrip.position.set(0, 7.95, 0);

  // 4 FIA-style Starting Light Pods suspended beneath gantry
  const podHousingGeo = trackGeo(new THREE.BoxGeometry(0.95, 1.05, 0.55));
  const lensGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 10));
  lensGeo.rotateX(Math.PI / 2);
  for (const px of [-4.5, -1.5, 1.5, 4.5]) {
    const pod = new THREE.Mesh(podHousingGeo, gantryDarkMat);
    pod.position.set(px, 7.28, 0.35);
    const lensA = new THREE.Mesh(lensGeo, startPodLightMat);
    lensA.position.set(px, 7.45, 0.64);
    const lensB = new THREE.Mesh(lensGeo, startPodLightMat);
    lensB.position.set(px, 7.05, 0.64);
    gantryGroup.add(pod, lensA, lensB);
  }

  // Rooftop Broadcast Floodlights on gantry corners
  const floodGeo = trackGeo(new THREE.BoxGeometry(1.4, 0.65, 0.85));
  for (const fx of [-8.8, 8.8]) {
    const flood = new THREE.Mesh(floodGeo, gantryMat);
    flood.position.set(fx, 10.95, 0.3);
    flood.rotation.x = 0.45;
    gantryGroup.add(flood);
  }

  gantryGroup.add(upperBeam, lowerBeam, bannerCore, bannerFront, bannerBack, neonStrip);
  gantryGroup.position.copy(sfSample.point);
  const gantryRot = new THREE.Matrix4().makeBasis(sfSample.right, sfSample.up, sfSample.tangent.clone().negate());
  gantryGroup.quaternion.setFromRotationMatrix(gantryRot);
  group.add(gantryGroup);

  // 4. Layered Instanced Biome Scenery + Overhead Theme Arches
  const propCoords: Array<{ x: number; z: number; sx: number; sy: number; sz: number; rot: number; idx: number }> = [];
  let attempts = 0;
  while (propCoords.length < 78 && attempts < 950) {
    attempts++;
    const angle = (attempts * 2.39996) % (Math.PI * 2);
    const radius = 58 + ((attempts * 37) % 360);
    const rx = 85 + Math.cos(angle) * radius;
    const rz = 70 + Math.sin(angle) * radius;

    if (Math.hypot(rx + 250, rz - 60) < 120) continue;

    let minD2 = Infinity;
    for (let k = 0; k < TRACK_SAMPLES; k += 8) {
      const dx = samples[k].point.x - rx;
      const dz = samples[k].point.z - rz;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD2) minD2 = d2;
    }
    if (minD2 < 27 * 27) continue;

    const sx =
      config.propTheme === 'voxel'
        ? 1.9 + (attempts % 3) * 0.4
        : config.propTheme === 'sakura'
          ? 2.1 + (attempts % 3) * 0.45
          : config.propTheme === 'christmas'
            ? 2.0 + (attempts % 4) * 0.48
            : config.propTheme === 'glacier'
              ? 1.8 + (attempts % 4) * 0.45
              : config.propTheme === 'foundry'
                ? 3.8 + (attempts % 4) * 1.1
                : config.propTheme === 'orbital'
                  ? 5.5 + ((attempts * 13) % 10)
                  : 5 + ((attempts * 13) % 14);
    const sy =
      config.propTheme === 'voxel'
        ? 8 + ((attempts * 7) % 8)
        : config.propTheme === 'sakura'
          ? 7 + ((attempts * 11) % 6)
          : config.propTheme === 'christmas'
            ? 9 + ((attempts * 11) % 9)
            : config.propTheme === 'glacier'
              ? 9 + ((attempts * 11) % 12)
              : config.propTheme === 'foundry'
                ? 12 + ((attempts * 13) % 16)
                : config.propTheme === 'orbital'
                  ? 5.5 + ((attempts * 17) % 10)
                  : 7 + ((attempts * 19) % 24);
    const sz =
      config.propTheme === 'voxel' ||
      config.propTheme === 'sakura' ||
      config.propTheme === 'glacier' ||
      config.propTheme === 'christmas'
        ? sx
        : config.propTheme === 'foundry'
          ? sx
          : config.propTheme === 'orbital'
            ? 5.5 + ((attempts * 15) % 10)
            : 5 + ((attempts * 17) % 14);

    propCoords.push({
      x: rx,
      z: rz,
      sx,
      sy,
      sz,
      rot: config.propTheme === 'voxel' ? 0 : (attempts * 0.7) % Math.PI,
      idx: propCoords.length,
    });
  }

  const voxelBarkTex = config.propTheme === 'voxel' ? trackTex(createVoxelBarkTexture()) : null;
  const voxelLeavesTex = config.propTheme === 'voxel' ? trackTex(createVoxelLeavesTexture()) : null;
  const voxelLampTex = config.propTheme === 'voxel' ? trackTex(createVoxelLampTexture()) : null;

  // Primary Biome Landmarks
  const propGeo = trackGeo(
    config.propTheme === 'voxel'
      ? new THREE.BoxGeometry(1, 1, 1) // Pixel wood tree trunk
      : config.propTheme === 'sakura'
        ? new THREE.CylinderGeometry(0.32, 0.56, 1, 7) // Sculpted cherry blossom tree trunk
        : config.propTheme === 'christmas'
          ? new THREE.CylinderGeometry(0.42, 0.7, 1, 7) // Evergreen pine trunk
          : config.propTheme === 'glacier'
            ? new THREE.ConeGeometry(1.1, 1.35, 6) // Frosted jagged ice spire / alpine pine base
            : config.propTheme === 'foundry'
              ? new THREE.CylinderGeometry(0.75, 1.05, 1, 8) // Industrial smelter chimney / basalt stack
              : config.propTheme === 'orbital'
                ? new THREE.DodecahedronGeometry(1, 0) // Faceted deep-space asteroids
                : new THREE.CylinderGeometry(0.68, 1.15, 1.35, 7), // Stepped desert mesa
  );
  const propMat = trackMat(
    new THREE.MeshStandardMaterial({
      color:
        config.propTheme === 'voxel'
          ? 0xffffff
          : config.propTheme === 'sakura'
            ? 0x3b2322
            : config.propTheme === 'christmas'
              ? 0x5c341d
              : config.propTheme === 'glacier'
                ? 0x7dd3fc
                : config.propTheme === 'foundry'
                  ? 0x27272a
                  : config.propTheme === 'orbital'
                    ? 0x3b4259
                    : 0x854935,
      map: voxelBarkTex ?? undefined,
      emissive:
        config.propTheme === 'orbital'
          ? 0x1e1b4b
          : config.propTheme === 'glacier'
            ? 0x0369a1
            : 0x000000,
      emissiveIntensity:
        config.propTheme === 'orbital' ? 0.35 : config.propTheme === 'glacier' ? 0.25 : 0,
      roughness:
        config.propTheme === 'glacier' ? 0.28 : config.propTheme === 'orbital' ? 0.75 : 0.88,
      metalness:
        config.propTheme === 'foundry' ? 0.68 : config.propTheme === 'orbital' ? 0.35 : 0.08,
      flatShading:
        config.propTheme === 'orbital' ||
        config.propTheme === 'canyon' ||
        config.propTheme === 'glacier',
    }),
  );

  // Secondary Biome Detail Layer
  const subPropGeo = trackGeo(
    config.propTheme === 'voxel'
      ? new THREE.BoxGeometry(1, 1, 1) // Blocky Minecraft leaf canopy
      : config.propTheme === 'sakura'
        ? new THREE.IcosahedronGeometry(1, 1) // Lush cherry blossom cloud canopy
        : config.propTheme === 'christmas'
          ? new THREE.ConeGeometry(1.18, 1.45, 8) // Lush decorated Christmas pine cone
          : config.propTheme === 'glacier'
            ? new THREE.ConeGeometry(1.15, 1.15, 7) // Snow-capped alpine conifer crown / crystal shard
            : config.propTheme === 'foundry'
              ? new THREE.TorusGeometry(0.95, 0.22, 8, 14) // Glowing furnace core ring
              : config.propTheme === 'orbital'
                ? new THREE.OctahedronGeometry(0.65, 0) // Glowing energy shard crystal
                : new THREE.CylinderGeometry(0.48, 0.72, 0.8, 7), // Upper stepped mesa cap
  );
  if (config.propTheme === 'foundry') {
    subPropGeo.rotateX(Math.PI / 2);
  }
  const subPropMat = trackMat(
    new THREE.MeshStandardMaterial({
      color:
        config.propTheme === 'voxel'
          ? 0xffffff
          : config.propTheme === 'sakura'
            ? 0xf472b6
            : config.propTheme === 'christmas'
              ? 0x166534
              : config.propTheme === 'glacier'
                ? 0xe0f2fe
                : config.propTheme === 'foundry'
                  ? 0xf97316
                  : config.propTheme === 'orbital'
                    ? 0x38bdf8
                    : 0x9d5840,
      map: voxelLeavesTex ?? undefined,
      emissive:
        config.propTheme === 'sakura'
          ? 0xbe185d
          : config.propTheme === 'orbital'
            ? 0x00f0ff
            : config.propTheme === 'foundry'
              ? 0xea580c
              : config.propTheme === 'glacier'
                ? 0x38bdf8
                : config.propTheme === 'christmas'
                  ? 0x064e3b
                  : 0x000000,
      emissiveIntensity:
        config.propTheme === 'orbital' || config.propTheme === 'foundry'
          ? 1.35
          : config.propTheme === 'sakura' || config.propTheme === 'glacier'
            ? 0.28
            : config.propTheme === 'christmas'
              ? 0.22
              : 0,
      roughness: config.propTheme === 'orbital' || config.propTheme === 'glacier' ? 0.22 : 0.75,
      metalness: config.propTheme === 'orbital' ? 0.65 : 0.08,
      flatShading:
        config.propTheme === 'sakura' ||
        config.propTheme === 'canyon' ||
        config.propTheme === 'orbital' ||
        config.propTheme === 'glacier' ||
        config.propTheme === 'christmas',
    }),
  );

  if (propCoords.length > 0) {
    const propInst = new THREE.InstancedMesh(propGeo, propMat, propCoords.length);
    const subInst = new THREE.InstancedMesh(subPropGeo, subPropMat, propCoords.length);
    propInst.castShadow = !isSoftwareGl;
    propInst.receiveShadow = true;
    const propDummy = new THREE.Object3D();

    propCoords.forEach((p, i) => {
      if (config.propTheme === 'voxel') {
        propDummy.position.set(p.x, p.sy * 0.5 - 1.6, p.z);
        propDummy.rotation.set(0, 0, 0);
        propDummy.scale.set(p.sx, p.sy, p.sz);
        propDummy.updateMatrix();
        propInst.setMatrixAt(i, propDummy.matrix);

        // Cube foliage crown perched cleanly on top of voxel trunk
        const canopySize = p.sx * 3.1;
        propDummy.position.set(p.x, p.sy - 1.6 + canopySize * 0.35, p.z);
        propDummy.rotation.set(0, 0, 0);
        propDummy.scale.set(canopySize, canopySize * 0.85, canopySize);
        propDummy.updateMatrix();
        subInst.setMatrixAt(i, propDummy.matrix);

        const trunkTint = new THREE.Color(i % 4 === 0 ? 0xe2e8f0 : 0xffffff);
        propInst.setColorAt(i, trunkTint);
        const leafTint = new THREE.Color().setHSL(0.32 + (i % 3) * 0.02, 0.58, 0.78 + (i % 3) * 0.07);
        subInst.setColorAt(i, leafTint);
      } else if (config.propTheme === 'christmas') {
        // Evergreen pine trunks + tiered snowy foliage
        const trunkH = p.sy * 0.42;
        propDummy.position.set(p.x, trunkH * 0.5 - 1.6, p.z);
        propDummy.rotation.set(0, p.rot, 0);
        propDummy.scale.set(p.sx * 0.75, trunkH, p.sz * 0.75);
        propDummy.updateMatrix();
        propInst.setMatrixAt(i, propDummy.matrix);

        const crownH = p.sy * 0.92;
        propDummy.position.set(p.x, trunkH - 1.6 + crownH * 0.45, p.z);
        propDummy.rotation.set(0, p.rot, 0);
        propDummy.scale.set(p.sx * 2.1, crownH, p.sz * 2.1);
        propDummy.updateMatrix();
        subInst.setMatrixAt(i, propDummy.matrix);

        const greenTint = new THREE.Color(i % 3 === 0 ? 0x15803d : i % 3 === 1 ? 0x166534 : 0x14532d);
        subInst.setColorAt(i, greenTint);
      } else if (config.propTheme === 'glacier') {
        // Tall jagged crystal ice spires + frosted alpine snow pines
        propDummy.position.set(p.x, p.sy * 0.5 - 1.6, p.z);
        propDummy.rotation.set(0, p.rot, 0);
        propDummy.scale.set(p.sx * 1.4, p.sy, p.sz * 1.4);
        propDummy.updateMatrix();
        propInst.setMatrixAt(i, propDummy.matrix);

        propDummy.position.set(p.x + p.sx * 0.4, p.sy * 0.65 - 1.6, p.z - p.sz * 0.3);
        propDummy.rotation.set(0.08, p.rot + 0.5, -0.06);
        propDummy.scale.set(p.sx * 1.15, p.sy * 0.72, p.sz * 1.15);
        propDummy.updateMatrix();
        subInst.setMatrixAt(i, propDummy.matrix);

        const iceTint = new THREE.Color(i % 3 === 0 ? 0xbae6fd : i % 3 === 1 ? 0x38bdf8 : 0x7dd3fc);
        propInst.setColorAt(i, iceTint);
        const snowTint = new THREE.Color(i % 2 === 0 ? 0xf8fafc : 0xe0f2fe);
        subInst.setColorAt(i, snowTint);
      } else if (config.propTheme === 'foundry') {
        // Industrial blast furnace towers + glowing magma exhaust collars
        propDummy.position.set(p.x, p.sy * 0.5 - 1.6, p.z);
        propDummy.rotation.set(0, p.rot, 0);
        propDummy.scale.set(p.sx, p.sy, p.sz);
        propDummy.updateMatrix();
        propInst.setMatrixAt(i, propDummy.matrix);

        propDummy.position.set(p.x, p.sy - 2.2, p.z);
        propDummy.rotation.set(0, 0, 0);
        propDummy.scale.set(p.sx * 1.05, 1.3, p.sz * 1.05);
        propDummy.updateMatrix();
        subInst.setMatrixAt(i, propDummy.matrix);

        const glowTint = new THREE.Color(i % 2 === 0 ? 0xf97316 : 0xfacc15);
        subInst.setColorAt(i, glowTint);
      } else if (config.propTheme === 'sakura') {
        propDummy.position.set(p.x, p.sy * 0.5 - 1.6, p.z);
        propDummy.rotation.set(0, p.rot, 0);
        propDummy.scale.set(p.sx, p.sy, p.sz);
        propDummy.updateMatrix();
        propInst.setMatrixAt(i, propDummy.matrix);

        // Wide pink cherry blossom canopy
        const crownW = p.sx * 3.2;
        propDummy.position.set(p.x, p.sy - 1.6 + crownW * 0.16, p.z);
        propDummy.rotation.set(0.12, p.rot, -0.08);
        propDummy.scale.set(crownW, crownW * 0.54, crownW);
        propDummy.updateMatrix();
        subInst.setMatrixAt(i, propDummy.matrix);

        const blossomTint = new THREE.Color().setHSL(0.92 + (i % 4) * 0.015, 0.82, 0.72 + (i % 3) * 0.08);
        subInst.setColorAt(i, blossomTint);
      } else if (config.propTheme === 'orbital') {
        // Floating space asteroids across vertical bands above & below voidway
        const floatY = -8 + ((i * 19) % 38);
        propDummy.position.set(p.x, floatY, p.z);
        propDummy.rotation.set(p.rot * 0.5, p.rot, p.rot * 0.3);
        propDummy.scale.set(p.sx, p.sy * 0.75, p.sz);
        propDummy.updateMatrix();
        propInst.setMatrixAt(i, propDummy.matrix);

        // Glowing cosmic energy crystal hovering near asteroid
        propDummy.position.set(p.x + p.sx * 0.9, floatY + 2.5, p.z - p.sz * 0.6);
        propDummy.rotation.set(0.3, p.rot, 0.25);
        propDummy.scale.set(2.4, 4.2, 2.4);
        propDummy.updateMatrix();
        subInst.setMatrixAt(i, propDummy.matrix);

        const rockTint = new THREE.Color().setHSL(0.64 + (i % 4) * 0.03, 0.28, 0.26 + (i % 3) * 0.07);
        propInst.setColorAt(i, rockTint);
        const crystalTint = new THREE.Color(i % 2 === 0 ? 0x00f0ff : 0xc084fc);
        subInst.setColorAt(i, crystalTint);
      } else {
        // Canyon stepped sandstone mesas
        const baseY = p.sy * 0.45 - 1.5;
        propDummy.position.set(p.x, baseY, p.z);
        propDummy.rotation.set(0, p.rot, 0);
        propDummy.scale.set(p.sx, p.sy, p.sz);
        propDummy.updateMatrix();
        propInst.setMatrixAt(i, propDummy.matrix);

        propDummy.position.set(p.x + p.sx * 0.08, p.sy * 0.85 - 1.5, p.z);
        propDummy.rotation.set(0, p.rot + 0.4, 0);
        propDummy.scale.set(p.sx * 0.78, p.sy * 0.65, p.sz * 0.78);
        propDummy.updateMatrix();
        subInst.setMatrixAt(i, propDummy.matrix);

        const tint = new THREE.Color().setHSL(0.045 + (i % 5) * 0.012, 0.5, 0.36 + (i % 3) * 0.05);
        propInst.setColorAt(i, tint);
      }
    });

    propInst.instanceMatrix.needsUpdate = true;
    if (propInst.instanceColor) propInst.instanceColor.needsUpdate = true;
    propInst.computeBoundingSphere();
    subInst.instanceMatrix.needsUpdate = true;
    if (subInst.instanceColor) subInst.instanceColor.needsUpdate = true;
    subInst.computeBoundingSphere();
    group.add(propInst, subInst);
  }

  // Biome-Specific Extra Environmental Landmarks (Voxel Clouds / Sakura Torii Gates / Orbital Stargates / Glacier Ice Arches / Foundry Steel Gantries)
  if (config.propTheme === 'voxel') {
    const cloudGeo = trackGeo(new THREE.BoxGeometry(26, 3.2, 16));
    const cloudMat = trackMat(
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }),
    );
    const cloudInst = new THREE.InstancedMesh(cloudGeo, cloudMat, 18);
    const cDummy = new THREE.Object3D();
    for (let c = 0; c < 18; c++) {
      const ang = (c * 2.39996) % (Math.PI * 2);
      const rad = 70 + ((c * 53) % 270);
      cDummy.position.set(85 + Math.cos(ang) * rad, 52 + (c % 3) * 5, 70 + Math.sin(ang) * rad);
      cDummy.scale.set(0.8 + (c % 3) * 0.35, 1, 0.8 + ((c + 1) % 2) * 0.45);
      cDummy.updateMatrix();
      cloudInst.setMatrixAt(c, cDummy.matrix);
    }
    cloudInst.instanceMatrix.needsUpdate = true;
    cloudInst.computeBoundingSphere();
    group.add(cloudInst);
  } else if (config.propTheme === 'sakura') {
    const toriiRedMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42, metalness: 0.18 }),
    );
    const toriiBlackMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.25 }),
    );
    const tPostGeo = trackGeo(new THREE.CylinderGeometry(0.55, 0.72, 12.2, 10));
    const tNukiGeo = trackGeo(new THREE.BoxGeometry(29.5, 0.85, 0.85));
    const tKasagiGeo = trackGeo(new THREE.BoxGeometry(33.5, 1.1, 1.55));
    const archFracs = [0.16, 0.42, 0.68, 0.89];
    const basisMat = new THREE.Matrix4();
    const negTan = new THREE.Vector3();

    for (const frac of archFracs) {
      const s = samples[Math.floor(frac * TRACK_SAMPLES) % TRACK_SAMPLES];
      const torii = new THREE.Group();
      const postL = new THREE.Mesh(tPostGeo, toriiRedMat);
      postL.position.set(-(TRACK_HALF_WIDTH + 2.2), 5.6, 0);
      const postR = new THREE.Mesh(tPostGeo, toriiRedMat);
      postR.position.set(TRACK_HALF_WIDTH + 2.2, 5.6, 0);
      const nuki = new THREE.Mesh(tNukiGeo, toriiRedMat);
      nuki.position.set(0, 9.4, 0);
      const kasagi = new THREE.Mesh(tKasagiGeo, toriiBlackMat);
      kasagi.position.set(0, 11.4, 0);
      torii.add(postL, postR, nuki, kasagi);
      torii.position.copy(s.point);
      negTan.copy(s.tangent).negate();
      basisMat.makeBasis(s.right, s.up, negTan);
      torii.quaternion.setFromRotationMatrix(basisMat);
      group.add(torii);
    }
  } else if (config.propTheme === 'orbital') {
    const gateRingGeo = trackGeo(new THREE.TorusGeometry(14.6, 0.55, 10, 36));
    const gateTrimGeo = trackGeo(new THREE.TorusGeometry(13.9, 0.18, 8, 36));
    const gateFrameMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.88, roughness: 0.22 }),
    );
    const gateGlowMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x00f0ff,
        emissive: 0x00f0ff,
        emissiveIntensity: 1.8,
        roughness: 0.2,
      }),
    );
    const gateFracs = [0.12, 0.36, 0.6, 0.84];
    const basisMat = new THREE.Matrix4();
    const negTan = new THREE.Vector3();

    for (const frac of gateFracs) {
      const s = samples[Math.floor(frac * TRACK_SAMPLES) % TRACK_SAMPLES];
      const gate = new THREE.Group();
      const ring = new THREE.Mesh(gateRingGeo, gateFrameMat);
      const trim = new THREE.Mesh(gateTrimGeo, gateGlowMat);
      gate.add(ring, trim);
      gate.position.copy(s.point).addScaledVector(s.up, 1.0);
      negTan.copy(s.tangent).negate();
      basisMat.makeBasis(s.right, s.up, negTan);
      gate.quaternion.setFromRotationMatrix(basisMat);
      group.add(gate);
    }
  } else if (config.propTheme === 'glacier') {
    // Frozen Alpine Ice Archways spanning the highway
    const iceArchMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xbae6fd,
        emissive: 0x0284c7,
        emissiveIntensity: 0.35,
        roughness: 0.14,
        metalness: 0.12,
        clearcoat: 0.9,
      }),
    );
    const archGeo = trackGeo(new THREE.TorusGeometry(13.8, 1.15, 7, 18, Math.PI));
    const archFracs = [0.15, 0.44, 0.72];
    const basisMat = new THREE.Matrix4();
    const negTan = new THREE.Vector3();
    for (const frac of archFracs) {
      const s = samples[Math.floor(frac * TRACK_SAMPLES) % TRACK_SAMPLES];
      const arch = new THREE.Mesh(archGeo, iceArchMat);
      arch.position.copy(s.point).addScaledVector(s.up, -0.4);
      negTan.copy(s.tangent).negate();
      basisMat.makeBasis(s.right, s.up, negTan);
      arch.quaternion.setFromRotationMatrix(basisMat);
      group.add(arch);
    }
  } else if (config.propTheme === 'foundry') {
    // Heavy steel overhead smelter gantries + glowing hazard strip
    const steelMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x27272a, metalness: 0.85, roughness: 0.34 }),
    );
    const hazardMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xf97316,
        emissiveIntensity: 1.6,
      }),
    );
    const postGeo = trackGeo(new THREE.BoxGeometry(1.1, 11.5, 1.1));
    const beamGeo = trackGeo(new THREE.BoxGeometry(TRACK_HALF_WIDTH * 2 + 5.2, 1.25, 1.8));
    const glowBarGeo = trackGeo(new THREE.BoxGeometry(TRACK_HALF_WIDTH * 2 + 2.4, 0.25, 1.95));
    const archFracs = [0.14, 0.41, 0.71];
    const basisMat = new THREE.Matrix4();
    const negTan = new THREE.Vector3();
    for (const frac of archFracs) {
      const s = samples[Math.floor(frac * TRACK_SAMPLES) % TRACK_SAMPLES];
      const g = new THREE.Group();
      const pL = new THREE.Mesh(postGeo, steelMat);
      pL.position.set(-(TRACK_HALF_WIDTH + 1.9), 5.6, 0);
      const pR = new THREE.Mesh(postGeo, steelMat);
      pR.position.set(TRACK_HALF_WIDTH + 1.9, 5.6, 0);
      const beam = new THREE.Mesh(beamGeo, steelMat);
      beam.position.set(0, 10.6, 0);
      const bar = new THREE.Mesh(glowBarGeo, hazardMat);
      bar.position.set(0, 9.85, 0);
      g.add(pL, pR, beam, bar);
      g.position.copy(s.point);
      negTan.copy(s.tangent).negate();
      basisMat.makeBasis(s.right, s.up, negTan);
      g.quaternion.setFromRotationMatrix(basisMat);
      group.add(g);
    }
  } else if (config.propTheme === 'christmas') {
    // Festive Christmas Extras: Top-tier snow-dusted pines + Gold Stars + Glowing Ornament Baubles
    if (propCoords.length > 0) {
      const topTierGeo = trackGeo(new THREE.ConeGeometry(0.92, 1.25, 8));
      const topTierMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xe0f2fe,
          emissive: 0x065f46,
          emissiveIntensity: 0.2,
          roughness: 0.65,
          flatShading: true,
        }),
      );
      const starGeo = trackGeo(new THREE.OctahedronGeometry(0.75, 0));
      const starMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xfde047,
          emissive: 0xfbbf24,
          emissiveIntensity: 1.85,
          metalness: 0.75,
          roughness: 0.18,
        }),
      );
      const baubleGeo = trackGeo(new THREE.SphereGeometry(0.42, 8, 8));
      const baubleMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0xffffff,
          emissiveIntensity: 0.85,
          metalness: 0.6,
          roughness: 0.18,
        }),
      );

      const topInst = new THREE.InstancedMesh(topTierGeo, topTierMat, propCoords.length);
      const starInst = new THREE.InstancedMesh(starGeo, starMat, propCoords.length);
      const baubleInst = new THREE.InstancedMesh(baubleGeo, baubleMat, propCoords.length * 3);
      const cDummy = new THREE.Object3D();
      const baublePalette = [0xf43f5e, 0xfbbf24, 0x38bdf8, 0x34d399];

      propCoords.forEach((p, i) => {
        const trunkH = p.sy * 0.42;
        const crownH = p.sy * 0.92;
        const topBaseY = trunkH - 1.6 + crownH * 0.78;
        const topH = crownH * 0.56;

        cDummy.position.set(p.x, topBaseY, p.z);
        cDummy.rotation.set(0, p.rot + 0.4, 0);
        cDummy.scale.set(p.sx * 1.45, topH, p.sz * 1.45);
        cDummy.updateMatrix();
        topInst.setMatrixAt(i, cDummy.matrix);
        topInst.setColorAt(i, new THREE.Color(i % 2 === 0 ? 0xf8fafc : 0xd1fae5));

        cDummy.position.set(p.x, topBaseY + topH * 0.62, p.z);
        cDummy.rotation.set(0, p.rot, 0);
        cDummy.scale.set(1, 1.35, 1);
        cDummy.updateMatrix();
        starInst.setMatrixAt(i, cDummy.matrix);

        for (let b = 0; b < 3; b++) {
          const ang = p.rot + (b * Math.PI * 2) / 3;
          const bRadius = p.sx * (1.28 - b * 0.14);
          const bY = trunkH - 1.2 + crownH * (0.3 + b * 0.18);
          cDummy.position.set(p.x + Math.cos(ang) * bRadius, bY, p.z + Math.sin(ang) * bRadius);
          cDummy.rotation.set(0, 0, 0);
          cDummy.scale.setScalar(1);
          cDummy.updateMatrix();
          const slot = i * 3 + b;
          baubleInst.setMatrixAt(slot, cDummy.matrix);
          baubleInst.setColorAt(slot, new THREE.Color(baublePalette[(i + b) % baublePalette.length]));
        }
      });

      topInst.instanceMatrix.needsUpdate = true;
      if (topInst.instanceColor) topInst.instanceColor.needsUpdate = true;
      topInst.computeBoundingSphere();
      starInst.instanceMatrix.needsUpdate = true;
      starInst.computeBoundingSphere();
      baubleInst.instanceMatrix.needsUpdate = true;
      if (baubleInst.instanceColor) baubleInst.instanceColor.needsUpdate = true;
      baubleInst.computeBoundingSphere();
      group.add(topInst, starInst, baubleInst);
    }

    // 4 Festive Overhead Holiday Light Arches spanning the circuit
    const candyTex = trackTex(createCandyCaneTexture());
    const candyMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: candyTex,
        roughness: 0.32,
        metalness: 0.12,
      }),
    );
    const garlandMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x166534,
        roughness: 0.65,
      }),
    );
    const archStarMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xfbbf24,
        emissiveIntensity: 2.0,
        metalness: 0.8,
        roughness: 0.15,
      }),
    );
    const archPostGeo = trackGeo(new THREE.CylinderGeometry(0.55, 0.65, 11.2, 12));
    const archBeamGeo = trackGeo(new THREE.TorusGeometry(TRACK_HALF_WIDTH + 1.8, 0.68, 8, 28, Math.PI));
    const archBulbGeo = trackGeo(new THREE.SphereGeometry(0.42, 8, 8));
    const archStarGeo = trackGeo(new THREE.OctahedronGeometry(1.45, 0));
    const archBulbColors = [0xf43f5e, 0xfbbf24, 0x34d399, 0x38bdf8];
    const archBulbMats = archBulbColors.map((hex) =>
      trackMat(
        new THREE.MeshStandardMaterial({
          color: hex,
          emissive: hex,
          emissiveIntensity: 2.1,
          roughness: 0.15,
        }),
      ),
    );

    const archFracs = [0.14, 0.39, 0.65, 0.87];
    const basisMat = new THREE.Matrix4();
    const negTan = new THREE.Vector3();
    for (const frac of archFracs) {
      const s = samples[Math.floor(frac * TRACK_SAMPLES) % TRACK_SAMPLES];
      const arch = new THREE.Group();
      const postL = new THREE.Mesh(archPostGeo, candyMat);
      postL.position.set(-(TRACK_HALF_WIDTH + 1.8), 5.2, 0);
      const postR = new THREE.Mesh(archPostGeo, candyMat);
      postR.position.set(TRACK_HALF_WIDTH + 1.8, 5.2, 0);
      const garland = new THREE.Mesh(archBeamGeo, garlandMat);
      garland.position.set(0, 7.6, 0);
      const topStar = new THREE.Mesh(archStarGeo, archStarMat);
      topStar.position.set(0, 7.6 + TRACK_HALF_WIDTH + 3.1, 0);
      topStar.scale.set(1, 1.35, 0.65);
      arch.add(postL, postR, garland, topStar);

      for (let b = 1; b <= 9; b++) {
        const a = (b / 10) * Math.PI;
        const bx = Math.cos(a) * (TRACK_HALF_WIDTH + 1.8);
        const by = 7.6 + Math.sin(a) * (TRACK_HALF_WIDTH + 1.8);
        const bulb = new THREE.Mesh(archBulbGeo, archBulbMats[b % archBulbMats.length]);
        bulb.position.set(bx, by - 0.55, 0.65);
        arch.add(bulb);
      }

      arch.position.copy(s.point);
      negTan.copy(s.tangent).negate();
      basisMat.makeBasis(s.right, s.up, negTan);
      arch.quaternion.setFromRotationMatrix(basisMat);
      group.add(arch);
    }

    // Giant Roadside Candy Canes + Snowmen + Wrapped Christmas Gift Boxes
    const caneStemGeo = trackGeo(new THREE.CylinderGeometry(0.48, 0.48, 6.2, 10));
    const caneHookGeo = trackGeo(new THREE.TorusGeometry(1.15, 0.48, 8, 16, Math.PI));

    const snowMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72 }));
    const hatMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55 }));
    const scarfMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.5 }));
    const carrotMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.35 }),
    );
    const snowBotGeo = trackGeo(new THREE.SphereGeometry(1.45, 12, 12));
    const snowMidGeo = trackGeo(new THREE.SphereGeometry(1.05, 12, 12));
    const snowTopGeo = trackGeo(new THREE.SphereGeometry(0.75, 12, 12));
    const carrotGeo = trackGeo(new THREE.ConeGeometry(0.18, 0.85, 8));
    carrotGeo.rotateX(Math.PI / 2);
    const hatBrimGeo = trackGeo(new THREE.CylinderGeometry(0.95, 0.95, 0.14, 12));
    const hatTopGeo = trackGeo(new THREE.CylinderGeometry(0.6, 0.65, 0.9, 12));
    const scarfGeo = trackGeo(new THREE.TorusGeometry(0.76, 0.16, 6, 14));
    scarfGeo.rotateX(Math.PI / 2);

    const giftBoxGeo = trackGeo(new THREE.BoxGeometry(2.6, 2.4, 2.6));
    const ribbonXGeo = trackGeo(new THREE.BoxGeometry(2.74, 2.48, 0.42));
    const ribbonZGeo = trackGeo(new THREE.BoxGeometry(0.42, 2.48, 2.74));
    const giftMats = [
      trackMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 })),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.35 })),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.35 })),
    ];

    const decorIndices: number[] = [];
    for (let i = 18; i < TRACK_SAMPLES; i += 24) decorIndices.push(i);
    // Each roadside decoration is replaced by a Kenney CC0 prop when it loads.
    const holidaySlots: Array<{
      fallback: THREE.Object3D;
      name: HolidayPropName;
      position: THREE.Vector3;
      yaw: number;
      scale: number;
    }> = [];
    decorIndices.forEach((si, idx) => {
      const s = samples[si];
      const side = idx % 2 === 0 ? 1 : -1;
      const basePos = s.point.clone().addScaledVector(s.right, side * (TRACK_HALF_WIDTH + 5.6));
      const yaw = Math.atan2(s.tangent.x, s.tangent.z);
      const propName = HOLIDAY_PROP_NAMES[idx % HOLIDAY_PROP_NAMES.length];
      const propYaw =
        propName === 'snowman' || propName === 'reindeer'
          ? Math.atan2(s.point.x - basePos.x, s.point.z - basePos.z)
          : yaw + idx * 0.61;

      if (idx % 3 === 0) {
        // Giant Candy Cane
        const cane = new THREE.Group();
        const stem = new THREE.Mesh(caneStemGeo, candyMat);
        stem.position.y = 3.1;
        const hook = new THREE.Mesh(caneHookGeo, candyMat);
        hook.position.set(1.15, 6.2, 0);
        cane.add(stem, hook);
        cane.position.copy(basePos);
        cane.rotation.y = yaw + (side === 1 ? Math.PI : 0);
        group.add(cane);
        holidaySlots.push({ fallback: cane, name: propName, position: basePos, yaw: propYaw, scale: HOLIDAY_PROP_SCALE[propName] });
      } else if (idx % 3 === 1) {
        // Frosty Roadside Snowman facing the track
        const sm = new THREE.Group();
        const bot = new THREE.Mesh(snowBotGeo, snowMat);
        bot.position.y = 1.25;
        const mid = new THREE.Mesh(snowMidGeo, snowMat);
        mid.position.y = 3.15;
        const head = new THREE.Mesh(snowTopGeo, snowMat);
        head.position.y = 4.65;
        const scarf = new THREE.Mesh(scarfGeo, scarfMat);
        scarf.position.y = 3.98;
        const nose = new THREE.Mesh(carrotGeo, carrotMat);
        nose.position.set(0, 4.68, 0.95);
        const brim = new THREE.Mesh(hatBrimGeo, hatMat);
        brim.position.y = 5.26;
        const crown = new THREE.Mesh(hatTopGeo, hatMat);
        crown.position.y = 5.72;
        sm.add(bot, mid, head, scarf, nose, brim, crown);
        sm.position.copy(basePos);
        sm.lookAt(s.point.x, basePos.y, s.point.z);
        group.add(sm);
        holidaySlots.push({ fallback: sm, name: propName, position: basePos, yaw: propYaw, scale: HOLIDAY_PROP_SCALE[propName] });
      } else {
        // Stacked Giant Holiday Gift Boxes
        const stack = new THREE.Group();
        const g1 = new THREE.Mesh(giftBoxGeo, giftMats[idx % giftMats.length]);
        g1.position.set(0, 1.2, 0);
        const r1a = new THREE.Mesh(ribbonXGeo, archStarMat);
        r1a.position.y = 1.2;
        const r1b = new THREE.Mesh(ribbonZGeo, archStarMat);
        r1b.position.y = 1.2;

        const g2 = new THREE.Mesh(giftBoxGeo, giftMats[(idx + 1) % giftMats.length]);
        g2.scale.setScalar(0.68);
        g2.position.set(0.15, 3.22, -0.1);
        g2.rotation.y = 0.45;
        const r2a = new THREE.Mesh(ribbonXGeo, archStarMat);
        r2a.scale.setScalar(0.68);
        r2a.position.copy(g2.position);
        r2a.rotation.y = 0.45;
        const r2b = new THREE.Mesh(ribbonZGeo, archStarMat);
        r2b.scale.setScalar(0.68);
        r2b.position.copy(g2.position);
        r2b.rotation.y = 0.45;

        stack.add(g1, r1a, r1b, g2, r2a, r2b);
        stack.position.copy(basePos);
        stack.rotation.y = yaw + 0.3;
        group.add(stack);
        holidaySlots.push({ fallback: stack, name: propName, position: basePos, yaw: propYaw, scale: HOLIDAY_PROP_SCALE[propName] });
      }
    });

    // Load the props in the background. The procedural decoration stays until
    // a prop is ready, and stays for good when a file is missing or fails.
    for (const slot of holidaySlots.slice(0, 24)) {
      void loadHolidayProp(slot.name).then((prop) => {
        if (!prop)
          return;
        prop.position.copy(slot.position);
        prop.rotation.y = slot.yaw;
        prop.scale.setScalar(slot.scale);
        group.add(prop);
        slot.fallback.removeFromParent();
      });
    }
  }

  // Trackside Themed Light Pylons + Luminaires (InstancedMesh)
  const pylonMastGeo = trackGeo(
    config.propTheme === 'voxel'
      ? new THREE.BoxGeometry(0.38, 4.4, 0.38)
      : new THREE.CylinderGeometry(0.14, 0.24, 5.2, 6),
  );
  const pylonMastMat = trackMat(
    new THREE.MeshStandardMaterial({
      color:
        config.propTheme === 'voxel'
          ? 0x7c4a24
          : config.propTheme === 'sakura' || config.propTheme === 'christmas'
            ? 0xb91c1c
            : 0x1e293b,
      metalness: config.propTheme === 'voxel' || config.propTheme === 'sakura' ? 0.15 : 0.75,
      roughness: config.propTheme === 'voxel' ? 0.85 : 0.35,
    }),
  );
  const pylonLampGeo = trackGeo(
    config.propTheme === 'voxel'
      ? new THREE.BoxGeometry(0.84, 0.84, 0.84)
      : config.propTheme === 'sakura'
        ? new THREE.CylinderGeometry(0.36, 0.36, 0.96, 8)
        : config.propTheme === 'christmas'
          ? new THREE.SphereGeometry(0.56, 10, 10)
          : config.propTheme === 'orbital'
            ? new THREE.TorusGeometry(0.58, 0.12, 8, 16)
            : new THREE.BoxGeometry(1.5, 0.22, 0.55),
  );
  const pylonLampMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: config.propTheme === 'voxel' ? 0xffffff : 0xe2e8f0,
      map: voxelLampTex ?? undefined,
      emissiveMap: voxelLampTex ?? undefined,
      emissive: config.propTheme === 'voxel' ? 0xfbbf24 : config.pylonEmissive,
      emissiveIntensity: config.propTheme === 'voxel' ? 1.1 : 1.85,
      roughness: 0.2,
    }),
  );
  const pylonIndices: number[] = [];
  for (let i = 10; i < TRACK_SAMPLES; i += 20) pylonIndices.push(i);
  const mastInst = new THREE.InstancedMesh(pylonMastGeo, pylonMastMat, pylonIndices.length * 2);
  const lampInst = new THREE.InstancedMesh(pylonLampGeo, pylonLampMat, pylonIndices.length * 2);
  const pylonDummy = new THREE.Object3D();
  pylonIndices.forEach((si, idx) => {
    const s = samples[si];
    const yaw = Math.atan2(s.tangent.x, s.tangent.z);
    for (let side = -1; side <= 1; side += 2) {
      const slot = idx * 2 + (side === -1 ? 0 : 1);
      const basePos = s.point
        .clone()
        .addScaledVector(s.right, side * (TRACK_HALF_WIDTH + 1.15))
        .addScaledVector(s.up, config.propTheme === 'voxel' ? 2.1 : 2.45);
      pylonDummy.position.copy(basePos);
      pylonDummy.rotation.set(
        0,
        yaw,
        config.propTheme === 'voxel' || config.propTheme === 'sakura' || config.propTheme === 'christmas'
          ? 0
          : side * 0.14,
      );
      pylonDummy.updateMatrix();
      mastInst.setMatrixAt(slot, pylonDummy.matrix);

      const lampPos = s.point
        .clone()
        .addScaledVector(
          s.right,
          side *
            (config.propTheme === 'voxel' || config.propTheme === 'sakura' || config.propTheme === 'christmas'
              ? TRACK_HALF_WIDTH + 1.15
              : TRACK_HALF_WIDTH + 0.15),
        )
        .addScaledVector(s.up, config.propTheme === 'voxel' ? 4.55 : 4.95);
      pylonDummy.position.copy(lampPos);
      pylonDummy.rotation.set(
        0,
        yaw,
        config.propTheme === 'voxel' ||
          config.propTheme === 'sakura' ||
          config.propTheme === 'christmas' ||
          config.propTheme === 'orbital'
          ? 0
          : side * -0.18,
      );
      pylonDummy.updateMatrix();
      lampInst.setMatrixAt(slot, pylonDummy.matrix);
    }
  });
  mastInst.instanceMatrix.needsUpdate = true;
  mastInst.computeBoundingSphere();
  lampInst.instanceMatrix.needsUpdate = true;
  lampInst.computeBoundingSphere();
  group.add(mastInst, lampInst);

  // 5. Detailed 3D Lucky Blocks (4 rows of 3 across the circuit)
  const itemBoxes: ItemBoxEntity[] = [];
  const luckyTex = trackTex(createLuckyBlockFaceTexture(maxAnisotropy));

  const luckyCoreGeo = trackGeo(new THREE.BoxGeometry(1.56, 1.56, 1.56));
  const luckyEdgeXGeo = trackGeo(new THREE.BoxGeometry(1.66, 0.14, 0.14));
  const luckyEdgeYGeo = trackGeo(new THREE.BoxGeometry(0.14, 1.66, 0.14));
  const luckyEdgeZGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.14, 1.66));
  const luckyCornerGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.24, 0.24));
  const luckyAuraGeo = trackGeo(new THREE.TorusGeometry(1.32, 0.045, 6, 18));

  // Beveled 3D Extruded '?' hook + dot
  const qShape = new THREE.Shape();
  qShape.moveTo(-0.09, -0.14);
  qShape.lineTo(0.09, -0.14);
  qShape.lineTo(0.09, -0.02);
  qShape.lineTo(0.27, 0.06);
  qShape.lineTo(0.27, 0.42);
  qShape.lineTo(0.2, 0.48);
  qShape.lineTo(-0.2, 0.48);
  qShape.lineTo(-0.27, 0.42);
  qShape.lineTo(-0.27, 0.19);
  qShape.lineTo(-0.1, 0.19);
  qShape.lineTo(-0.1, 0.33);
  qShape.lineTo(0.1, 0.33);
  qShape.lineTo(0.1, 0.14);
  qShape.lineTo(-0.09, 0.05);
  qShape.closePath();

  const qHookGeo = trackGeo(
    new THREE.ExtrudeGeometry(qShape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
    }),
  );
  const qDotGeo = trackGeo(new THREE.BoxGeometry(0.21, 0.21, 0.11));

  const luckyFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: luckyTex,
      emissive: 0xd97706,
      emissiveIntensity: 0.45,
      roughness: 0.26,
      metalness: 0.68,
    }),
  );
  const luckyFrameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: 0x78350f,
      emissiveIntensity: 0.35,
      roughness: 0.22,
      metalness: 0.88,
    }),
  );
  const luckyCornerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.55,
      roughness: 0.16,
      metalness: 0.92,
    }),
  );
  const luckyQMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfffbeb,
      emissiveIntensity: 0.95,
      roughness: 0.15,
      metalness: 0.15,
    }),
  );
  const luckyAuraMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xfacc15,
      emissiveIntensity: 1.3,
      metalness: 0.85,
      roughness: 0.2,
    }),
  );

  const qFaces: Array<{ pos: [number, number, number]; rot: [number, number, number] }> = [
    { pos: [0, 0, 0.78], rot: [0, 0, 0] },
    { pos: [0, 0, -0.78], rot: [0, Math.PI, 0] },
    { pos: [0.78, 0, 0], rot: [0, Math.PI / 2, 0] },
    { pos: [-0.78, 0, 0], rot: [0, -Math.PI / 2, 0] },
    { pos: [0, 0.78, 0], rot: [-Math.PI / 2, 0, 0] },
  ];

  const boxRowFractions = [0.14, 0.38, 0.63, 0.86];
  boxRowFractions.forEach((frac, rowIdx) => {
    const s = safeSample(frac, 55);
    [-5.2, 0, 5.2].forEach((offset, colIdx) => {
      const boxGroup = new THREE.Group();
      const core = new THREE.Mesh(luckyCoreGeo, luckyFaceMat);
      boxGroup.add(core);

      // 12 raised metallic border frame bars
      for (const a of [-0.76, 0.76]) {
        for (const b of [-0.76, 0.76]) {
          const ex = new THREE.Mesh(luckyEdgeXGeo, luckyFrameMat);
          ex.position.set(0, a, b);
          const ey = new THREE.Mesh(luckyEdgeYGeo, luckyFrameMat);
          ey.position.set(a, 0, b);
          const ez = new THREE.Mesh(luckyEdgeZGeo, luckyFrameMat);
          ez.position.set(a, b, 0);
          boxGroup.add(ex, ey, ez);
        }
      }

      // 8 reinforced polished gold corner caps
      for (const cx of [-0.76, 0.76]) {
        for (const cy of [-0.76, 0.76]) {
          for (const cz of [-0.76, 0.76]) {
            const cap = new THREE.Mesh(luckyCornerGeo, luckyCornerMat);
            cap.position.set(cx, cy, cz);
            boxGroup.add(cap);
          }
        }
      }

      // Sculpted 3D '?' badges on 4 sides + top
      for (const face of qFaces) {
        const badge = new THREE.Group();
        badge.position.set(face.pos[0], face.pos[1], face.pos[2]);
        badge.rotation.set(face.rot[0], face.rot[1], face.rot[2]);

        const qHook = new THREE.Mesh(qHookGeo, luckyQMat);
        qHook.position.set(0, 0, 0.01);

        const qDot = new THREE.Mesh(qDotGeo, luckyQMat);
        qDot.position.set(0, -0.34, 0.035);

        badge.add(qHook, qDot);
        boxGroup.add(badge);
      }

      // Orbiting golden sparkle halo ring
      const auraRing = new THREE.Mesh(luckyAuraGeo, luckyAuraMat);
      auraRing.rotation.x = Math.PI / 2 - 0.28;
      boxGroup.add(auraRing);
      boxGroup.userData.auraRing = auraRing;

      const pos = s.point.clone().addScaledVector(s.right, offset).addScaledVector(s.up, 1.52);
      boxGroup.position.copy(pos);
      group.add(boxGroup);
      itemBoxes.push({
        id: `box-${rowIdx}-${colIdx}`,
        mesh: boxGroup,
        position: pos,
        respawnTimer: 0,
        respawnAtMs: 0,
        active: true,
      });
    });
  });

  // 6. Speed Boost Strips (6 glowing chevron pads)
  const boostPads: BoostPadEntity[] = [];
  const boostGeo = trackGeo(new THREE.PlaneGeometry(4.6, 10.5));
  const boostMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.boostStripMap,
      transparent: true,
      opacity: 0.94,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const boostFractions = [0.06, 0.25, 0.45, 0.56, 0.74, 0.93];
  boostFractions.forEach((frac, idx) => {
    const s = safeSample(frac, 90);
    const lateral = idx % 2 === 0 ? -3.4 : 3.4;
    const pos = s.point.clone().addScaledVector(s.right, lateral).addScaledVector(s.up, 0.05);
    const mesh = new THREE.Mesh(boostGeo, boostMat);
    const basis = new THREE.Matrix4().makeBasis(s.right, s.tangent, s.up);
    mesh.quaternion.setFromRotationMatrix(basis);
    mesh.position.copy(pos);
    group.add(mesh);
    boostPads.push({
      id: `boost-${idx}`,
      position: pos,
      tangent: s.tangent.clone(),
      radius: 4.0,
    });
  });

  // 7. Oil Slicks (6 hazard zones)
  const oilSlicks: OilSlickEntity[] = [];
  const oilGeo = trackGeo(new THREE.PlaneGeometry(5.6, 5.6));
  const oilMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.oilSlickMap,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const oilFractions = [0.19, 0.31, 0.51, 0.69, 0.81, 0.90];
  oilFractions.forEach((frac, idx) => {
    const s = samples[Math.floor(frac * TRACK_SAMPLES) % TRACK_SAMPLES];
    const lateral = idx % 2 === 0 ? 4.2 : -4.2;
    const pos = s.point.clone().addScaledVector(s.right, lateral).addScaledVector(s.up, 0.05);
    const mesh = new THREE.Mesh(oilGeo, oilMat);
    const basis = new THREE.Matrix4().makeBasis(s.right, s.tangent, s.up);
    mesh.quaternion.setFromRotationMatrix(basis);
    mesh.position.copy(pos);
    group.add(mesh);
    oilSlicks.push({
      id: `oil-${idx}`,
      position: pos,
      radius: 2.75,
    });
  });

  // 8. Beveled Multi-Part Credit Coins (18 spinning coins with raised rim & center crest)
  const coins: CoinEntity[] = [];
  const coinDiscGeo = trackGeo(new THREE.CylinderGeometry(0.66, 0.66, 0.14, 18));
  coinDiscGeo.rotateX(Math.PI / 2);
  const coinRimGeo = trackGeo(new THREE.TorusGeometry(0.74, 0.12, 8, 22));
  const coinCrestGeo = trackGeo(new THREE.OctahedronGeometry(0.28, 0));
  coinCrestGeo.scale(0.85, 1.15, 0.55);

  const coinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffd700,
      emissive: 0xff9f00,
      emissiveIntensity: 0.9,
      metalness: 0.92,
      roughness: 0.18,
    }),
  );
  const coinCrestMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff3b0,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.25,
      metalness: 0.95,
      roughness: 0.12,
    }),
  );

  for (let i = 0; i < 18; i++) {
    const frac = (0.09 + i * 0.049) % 1;
    const s = samples[Math.floor(frac * TRACK_SAMPLES) % TRACK_SAMPLES];
    const lateral = ((i % 3) - 1) * 5.6;
    const pos = s.point.clone().addScaledVector(s.right, lateral).addScaledVector(s.up, 1.12);
    const mesh = new THREE.Mesh(coinDiscGeo, coinMat);
    const rim = new THREE.Mesh(coinRimGeo, coinMat);
    const crest = new THREE.Mesh(coinCrestGeo, coinCrestMat);
    mesh.add(rim, crest);
    mesh.position.copy(pos);
    group.add(mesh);
    coins.push({
      id: `coin-${i}`,
      mesh,
      position: pos,
      respawnTimer: 0,
      active: true,
    });
  }

  // 9. Structural Physical Launch Ramps (2 jump ramps with side rails, launch lip neon & guide bollards)
  const ramps: RampEntity[] = [];
  const rampMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: config.rampEmissive,
      emissiveIntensity: 0.45,
      roughness: 0.45,
      metalness: 0.55,
    }),
  );
  const rampRailMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.5,
      metalness: 0.72,
    }),
  );
  const rampNeonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: config.rampEmissive,
      emissive: config.rampEmissive,
      emissiveIntensity: 2.1,
      roughness: 0.2,
    }),
  );

  const rampFractions = [0.28, 0.67];
  rampFractions.forEach((frac, rampIdx) => {
    const s = safeSample(frac, 80);
    const w = 5.6;
    const rampLateral = rampIdx % 2 === 0 ? -4.2 : 4.2;
    const rampPos = s.point.clone().addScaledVector(s.right, rampLateral);
    const len = 10.5;
    const h = 1.9;

    const rampGroup = new THREE.Group();
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(len, 0);
    shape.lineTo(len, h);
    shape.closePath();
    const wedgeGeo = trackGeo(
      new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false }),
    );
    wedgeGeo.translate(-len / 2, 0, -w / 2);
    const wedgeMesh = new THREE.Mesh(wedgeGeo, rampMat);
    wedgeMesh.castShadow = !isSoftwareGl;
    wedgeMesh.receiveShadow = true;
    rampGroup.add(wedgeMesh);

    // Side structural curb rails & glowing launch-lip edge bar
    const slopeLen = Math.hypot(len, h);
    const slopeAngle = Math.atan2(h, len);
    const sideRailGeo = trackGeo(new THREE.BoxGeometry(slopeLen, 0.24, 0.34));
    const lipBarGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.22, w + 0.3));
    const bollardGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 0.9, 8));

    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(sideRailGeo, rampRailMat);
      rail.position.set(0, h * 0.5 + 0.08, side * (w * 0.5 + 0.12));
      rail.rotation.z = slopeAngle;
      rampGroup.add(rail);

      const bollard = new THREE.Mesh(bollardGeo, rampNeonMat);
      bollard.position.set(len * 0.5 - 0.15, h + 0.35, side * (w * 0.5 + 0.16));
      rampGroup.add(bollard);
    }
    const lipBar = new THREE.Mesh(lipBarGeo, rampNeonMat);
    lipBar.position.set(len * 0.5 - 0.06, h - 0.05, 0);
    rampGroup.add(lipBar);

    // Glowing deck chevron strips
    const deckStripGeo = trackGeo(new THREE.BoxGeometry(slopeLen * 0.85, 0.04, 0.35));
    for (const sz of [-1.8, 0, 1.8]) {
      const strip = new THREE.Mesh(deckStripGeo, rampNeonMat);
      strip.position.set(-0.2, h * 0.48, sz);
      strip.rotation.z = slopeAngle;
      rampGroup.add(strip);
    }

    const basis = new THREE.Matrix4().makeBasis(s.tangent, s.up, s.right);
    rampGroup.quaternion.setFromRotationMatrix(basis);
    rampGroup.position.copy(rampPos);
    group.add(rampGroup);

    ramps.push({
      position: rampPos.clone(),
      tangent: s.tangent.clone(),
      right: s.right.clone(),
      up: s.up.clone(),
      width: w,
      length: len,
      height: h,
    });
  });

  const buildNearestResult = (pos: THREE.Vector3, bestIdx: number, bestDistSq: number): NearestTrackResult => {
    const sCurr = samples[bestIdx];
    const prevIdx = (bestIdx - 1 + TRACK_SAMPLES) % TRACK_SAMPLES;
    const nextIdx = (bestIdx + 1) % TRACK_SAMPLES;
    const sPrev = samples[prevIdx];
    const sNext = samples[nextIdx];

    _rel.subVectors(pos, sCurr.point);
    const dotForward = _rel.dot(sCurr.tangent);
    const sA = dotForward >= 0 ? sCurr : sPrev;
    const sB = dotForward >= 0 ? sNext : sCurr;

    _seg.subVectors(sB.point, sA.point);
    const segLenSq = _seg.lengthSq();
    const alpha =
      segLenSq > 1e-6
        ? THREE.MathUtils.clamp(_rel.subVectors(pos, sA.point).dot(_seg) / segLenSq, 0, 1)
        : 0;

    _interpCenter.lerpVectors(sA.point, sB.point, alpha);
    _interpTangent.lerpVectors(sA.tangent, sB.tangent, alpha).normalize();
    _interpRight.lerpVectors(sA.right, sB.right, alpha).normalize();
    _interpUp.lerpVectors(sA.up, sB.up, alpha).normalize();

    const lateralOffset = _rel.subVectors(pos, _interpCenter).dot(_interpRight);
    const clampedLat = THREE.MathUtils.clamp(lateralOffset, -TRACK_HALF_WIDTH, TRACK_HALF_WIDTH);
    const surfaceY = _interpCenter.y + _interpRight.y * clampedLat;

    return {
      sample: sCurr,
      index: bestIdx,
      lateralOffset,
      surfaceY,
      centerPoint: _interpCenter,
      tangent: _interpTangent,
      right: _interpRight,
      up: _interpUp,
      distSq: bestDistSq,
    };
  };

  const findNearestSample = (
    pos: THREE.Vector3,
    hintIndex?: number,
    allowFullScan = true,
  ): NearestTrackResult => {
    let bestIdx = 0;
    let bestDistSq = Infinity;

    if (typeof hintIndex === 'number') {
      const windowRadius = 26;
      for (let offset = -windowRadius; offset <= windowRadius; offset++) {
        const idx = (hintIndex + offset + TRACK_SAMPLES) % TRACK_SAMPLES;
        const dSq = pos.distanceToSquared(samples[idx].point);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = idx;
        }
      }
      if (!allowFullScan || bestDistSq < 34 * 34) {
        return buildNearestResult(pos, bestIdx, bestDistSq);
      }
    }

    for (let i = 0; i < TRACK_SAMPLES; i++) {
      const dSq = pos.distanceToSquared(samples[i].point);
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }
    return buildNearestResult(pos, bestIdx, bestDistSq);
  };

  const gridTransformCache = new Map<number, { position: THREE.Vector3; quaternion: THREE.Quaternion }>();
  const getGridTransform = (slot: number) => {
    const cached = gridTransformCache.get(slot);
    if (cached) return cached;

    const row = Math.floor(slot / 2);
    const col = slot % 2 === 0 ? -1 : 1;
    const sampleIdx = (TRACK_SAMPLES - 6 - row * 5 + TRACK_SAMPLES) % TRACK_SAMPLES;
    const s = samples[sampleIdx];
    const position = s.point.clone().addScaledVector(s.right, col * 3.6);

    const forward = s.tangent.clone().normalize();
    const right = s.right.clone().normalize();
    const up = s.up.clone().normalize();
    const m = new THREE.Matrix4().makeBasis(right, up, forward.clone().negate());
    const quaternion = new THREE.Quaternion().setFromRotationMatrix(m);
    const result = { position, quaternion };
    gridTransformCache.set(slot, result);
    return result;
  };

  const updateDynamicProps = (dt: number, elapsed: number) => {
    const nowMs = Date.now();
    for (const box of itemBoxes) {
      if (!box.active) {
        if (box.respawnAtMs > 0 && nowMs >= box.respawnAtMs) {
          box.active = true;
          box.respawnAtMs = 0;
          box.respawnTimer = 0;
          box.mesh.visible = true;
        } else if (box.respawnTimer > 0) {
          box.respawnTimer -= dt;
          if (box.respawnTimer <= 0) {
            box.active = true;
            box.respawnTimer = 0;
            box.mesh.visible = true;
          }
        }
      }
      if (box.active) {
        box.mesh.rotation.y += dt * 1.85;
        box.mesh.rotation.x = Math.sin(elapsed * 2.1 + box.position.z) * 0.08;
        box.mesh.position.y = box.position.y + Math.sin(elapsed * 3.1 + box.position.x) * 0.22;
        const auraRing = box.mesh.userData.auraRing as THREE.Mesh | undefined;
        if (auraRing) {
          auraRing.rotation.z -= dt * 2.6;
        }
      }
    }

    for (const coin of coins) {
      if (!coin.active) {
        coin.respawnTimer -= dt;
        if (coin.respawnTimer <= 0) {
          coin.active = true;
          coin.mesh.visible = true;
        }
      } else {
        coin.mesh.rotation.y += dt * 3.2;
        coin.mesh.position.y = coin.position.y + Math.sin(elapsed * 4.0 + coin.position.z) * 0.14;
      }
    }

    boostMat.opacity = 0.78 + Math.sin(elapsed * 7.5) * 0.2;
  };

  return {
    mapId: config.id,
    config,
    group,
    curve,
    totalLength,
    samples,
    itemBoxes,
    boostPads,
    oilSlicks,
    coins,
    ramps,
    scatterProps: [],
    steamVents: [],
    movingGates: [],
    icePatches: [],
    minimapPath,
    findNearestSample,
    getGridTransform,
    updateDynamicProps,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      createdTextures.forEach((t) => t.dispose());
      surfaceTex.dispose();
    },
  };
}
