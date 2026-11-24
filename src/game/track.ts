import * as THREE from 'three';
import type { ProceduralTextureSet } from './materials';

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
  group: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  totalLength: number;
  samples: TrackSample[];
  itemBoxes: ItemBoxEntity[];
  boostPads: BoostPadEntity[];
  oilSlicks: OilSlickEntity[];
  coins: CoinEntity[];
  ramps: RampEntity[];
  minimapPath: Array<{ x: number; z: number }>;
  findNearestSample: (pos: THREE.Vector3, hintIndex?: number) => NearestTrackResult;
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

export function createTrackWorld(
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): TrackWorld {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Closed-loop Neon Canyon Circuit (~1150m perimeter) with wide, flowing banked corners
  const cleanPoints = [
    new THREE.Vector3(0, 0.6, 140),
    new THREE.Vector3(0, 0.6, 15),
    new THREE.Vector3(24, 1.8, -108),
    new THREE.Vector3(118, 5.2, -186),
    new THREE.Vector3(236, 7.6, -158),
    new THREE.Vector3(286, 3.8, -42),
    new THREE.Vector3(230, 1.8, 66),
    new THREE.Vector3(172, 3.4, 148),
    new THREE.Vector3(212, 8.2, 246),
    new THREE.Vector3(135, 5.0, 326),
    new THREE.Vector3(8, 1.6, 320),
    new THREE.Vector3(-88, 1.4, 260),
    new THREE.Vector3(-68, 1.0, 186),
  ];

  const curve = new THREE.CatmullRomCurve3(cleanPoints, true, 'catmullrom', 0.45);
  const totalLength = curve.getLength();

  // Precompute dense uniform arc-length samples with natural banking
  const samples: TrackSample[] = [];
  for (let i = 0; i < TRACK_SAMPLES; i++) {
    const t = i / TRACK_SAMPLES;
    const point = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();

    const prevT = (t - 0.008 + 1) % 1;
    const nextT = (t + 0.008) % 1;
    const tanPrev = curve.getTangentAt(prevT);
    const tanNext = curve.getTangentAt(nextT);
    const curvatureY = tanNext.x * tanPrev.z - tanNext.z * tanPrev.x;
    const bankAngle = THREE.MathUtils.clamp(curvatureY * 2.2, -0.22, 0.22);

    const flatRight = new THREE.Vector3().crossVectors(tangent, WORLD_UP).normalize();
    const right = flatRight.clone().applyAxisAngle(tangent, bankAngle).normalize();
    const up = new THREE.Vector3().crossVectors(right, tangent).normalize();

    samples.push({ t, point, tangent, right, up, bankAngle });
  }

  // Minimap points (subsampled)
  const minimapPath: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < TRACK_SAMPLES; i += 6) {
    minimapPath.push({ x: samples[i].point.x, z: samples[i].point.z });
  }

  // 1. Extended Canyon Ground Floor (extends to horizon fog, never a small floating box)
  const groundGeo = trackGeo(new THREE.PlaneGeometry(1800, 1800, 48, 48));
  groundGeo.rotateX(-Math.PI / 2);
  const gPos = groundGeo.attributes.position;
  for (let i = 0; i < gPos.count; i++) {
    const gx = gPos.getX(i);
    const gz = gPos.getZ(i);
    // Keep track center basin flat below road, raise outer canyon ridges gently
    const distFromCenter = Math.hypot(gx - 85, gz - 70);
    const ridge = distFromCenter > 290 ? Math.min(34, (distFromCenter - 290) * 0.14) : 0;
    const wave = Math.sin(gx * 0.025) * Math.cos(gz * 0.025) * 1.4;
    let y = -1.6 + ridge + wave;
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
      map: textures.canyonMap,
      roughness: 0.94,
      metalness: 0.05,
    }),
  );
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  // 2. Road Ribbon Mesh + Raised Neon Safety Walls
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

    // Outer barriers (raised 1.15m walls on both sides)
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
      // Left wall inner face
      wallIndices.push(wb, wb + 1, wb + 4, wb + 1, wb + 5, wb + 4);
      // Right wall inner face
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
      map: textures.asphaltMap,
      roughness: 0.78,
      metalness: 0.12,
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

  const wallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x162033,
      emissive: 0x0a2540,
      emissiveIntensity: 0.65,
      roughness: 0.45,
      metalness: 0.65,
      side: THREE.DoubleSide,
    }),
  );
  const wallMesh = new THREE.Mesh(wallGeo, wallMat);
  group.add(wallMesh);

  // Support pillars under elevated road sections
  const pillarGeo = trackGeo(new THREE.CylinderGeometry(1.1, 1.4, 14, 8));
  const pillarMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e2536, roughness: 0.7, metalness: 0.4 }));
  const pillarPositions: THREE.Vector3[] = [];
  for (let i = 0; i < TRACK_SAMPLES; i += 16) {
    if (samples[i].point.y > 2.0) {
      pillarPositions.push(samples[i].point);
    }
  }
  if (pillarPositions.length > 0) {
    const pillarInst = new THREE.InstancedMesh(pillarGeo, pillarMat, pillarPositions.length);
    const dummy = new THREE.Object3D();
    pillarPositions.forEach((p, idx) => {
      dummy.position.set(p.x, p.y - 7.1, p.z);
      dummy.updateMatrix();
      pillarInst.setMatrixAt(idx, dummy.matrix);
    });
    pillarInst.instanceMatrix.needsUpdate = true;
    pillarInst.computeBoundingSphere();
    group.add(pillarInst);
  }

  // 3. Start/Finish Gantry Arch & Checkered Line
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
  const sfBasis = new THREE.Matrix4().makeBasis(
    sfSample.right,
    sfSample.tangent,
    sfSample.up,
  );
  sfLine.quaternion.setFromRotationMatrix(sfBasis);
  sfLine.position.copy(sfSample.point).addScaledVector(sfSample.up, 0.04);
  group.add(sfLine);

  // Gantry columns + cross-beam
  const gantryMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x141b2d, metalness: 0.75, roughness: 0.28 }));
  const gantryNeonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x00e5ff,
      emissiveIntensity: 2.0,
      roughness: 0.2,
    }),
  );
  const gantryGroup = new THREE.Group();
  const postGeo = trackGeo(new THREE.BoxGeometry(1.4, 9.5, 1.4));
  const postL = new THREE.Mesh(postGeo, gantryMat);
  postL.position.set(-(TRACK_HALF_WIDTH + 0.8), 4.75, 0);
  const postR = new THREE.Mesh(postGeo, gantryMat);
  postR.position.set(TRACK_HALF_WIDTH + 0.8, 4.75, 0);
  const beamGeo = trackGeo(new THREE.BoxGeometry(TRACK_HALF_WIDTH * 2 + 3.0, 1.8, 1.8));
  const beam = new THREE.Mesh(beamGeo, gantryMat);
  beam.position.set(0, 9.2, 0);
  const neonStripGeo = trackGeo(new THREE.BoxGeometry(TRACK_HALF_WIDTH * 2 + 1.4, 0.28, 2.0));
  const neonStrip = new THREE.Mesh(neonStripGeo, gantryNeonMat);
  neonStrip.position.set(0, 8.4, 0);
  gantryGroup.add(postL, postR, beam, neonStrip);
  gantryGroup.position.copy(sfSample.point);
  const gantryRot = new THREE.Matrix4().makeBasis(sfSample.right, sfSample.up, sfSample.tangent.clone().negate());
  gantryGroup.quaternion.setFromRotationMatrix(gantryRot);
  group.add(gantryGroup);

  // 4. Instanced Canyon Mesas/Rocks + Trackside Neon Light Pylons
  const rockGeo = trackGeo(new THREE.DodecahedronGeometry(1, 0));
  const rockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7c4330,
      roughness: 0.88,
      metalness: 0.08,
      flatShading: true,
    }),
  );
  const rockCount = 72;
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.castShadow = !isSoftwareGl;
  rockInst.receiveShadow = true;
  const rockDummy = new THREE.Object3D();
  let placedRocks = 0;
  let attempts = 0;
  while (placedRocks < rockCount && attempts < 800) {
    attempts++;
    const angle = (attempts * 2.39996) % (Math.PI * 2);
    const radius = 55 + ((attempts * 37) % 360);
    const rx = 85 + Math.cos(angle) * radius;
    const rz = 70 + Math.sin(angle) * radius;

    // Ensure far enough from road centerline
    let minD2 = Infinity;
    for (let k = 0; k < TRACK_SAMPLES; k += 8) {
      const dx = samples[k].point.x - rx;
      const dz = samples[k].point.z - rz;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD2) minD2 = d2;
    }
    if (minD2 < 26 * 26) continue;

    const sx = 5 + ((attempts * 13) % 14);
    const sy = 7 + ((attempts * 19) % 24);
    const sz = 5 + ((attempts * 17) % 14);
    rockDummy.position.set(rx, sy * 0.35 - 1.5, rz);
    rockDummy.rotation.set(0, (attempts * 0.7) % Math.PI, 0);
    rockDummy.scale.set(sx, sy, sz);
    rockDummy.updateMatrix();
    rockInst.setMatrixAt(placedRocks, rockDummy.matrix);
    rockInst.setColorAt(
      placedRocks,
      new THREE.Color().setHSL(0.045 + (placedRocks % 5) * 0.012, 0.48, 0.32 + (placedRocks % 3) * 0.05),
    );
    placedRocks++;
  }
  rockInst.count = placedRocks;
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);

  // Trackside glowing light pylons (InstancedMesh)
  const pylonGeo = trackGeo(new THREE.BoxGeometry(0.4, 4.2, 0.4));
  const pylonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x162238,
      emissive: 0x00d2ff,
      emissiveIntensity: 0.9,
      roughness: 0.3,
    }),
  );
  const pylonIndices: number[] = [];
  for (let i = 10; i < TRACK_SAMPLES; i += 20) pylonIndices.push(i);
  const pylonInst = new THREE.InstancedMesh(pylonGeo, pylonMat, pylonIndices.length * 2);
  const pylonDummy = new THREE.Object3D();
  pylonIndices.forEach((si, idx) => {
    const s = samples[si];
    for (let side = -1; side <= 1; side += 2) {
      const p = s.point.clone().addScaledVector(s.right, side * (TRACK_HALF_WIDTH + 1.1)).addScaledVector(s.up, 2.0);
      pylonDummy.position.copy(p);
      pylonDummy.rotation.set(0, Math.atan2(s.tangent.x, s.tangent.z), 0);
      pylonDummy.updateMatrix();
      pylonInst.setMatrixAt(idx * 2 + (side === -1 ? 0 : 1), pylonDummy.matrix);
    }
  });
  pylonInst.instanceMatrix.needsUpdate = true;
  pylonInst.computeBoundingSphere();
  group.add(pylonInst);

  // 5. Mystery Item Boxes (4 rows of 3 across the circuit, 3s respawn)
  const itemBoxes: ItemBoxEntity[] = [];
  const boxCoreGeo = trackGeo(new THREE.BoxGeometry(1.7, 1.7, 1.7));
  const boxWireGeo = trackGeo(new THREE.BoxGeometry(2.1, 2.1, 2.1));
  const boxCoreMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffd166,
      emissive: 0xff9f1c,
      emissiveIntensity: 1.5,
      roughness: 0.2,
      metalness: 0.6,
    }),
  );
  const boxWireMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      wireframe: true,
    }),
  );

  const boxRowFractions = [0.14, 0.38, 0.63, 0.86];
  boxRowFractions.forEach((frac, rowIdx) => {
    const s = samples[Math.floor(frac * TRACK_SAMPLES) % TRACK_SAMPLES];
    [-5.2, 0, 5.2].forEach((offset, colIdx) => {
      const boxGroup = new THREE.Group();
      const core = new THREE.Mesh(boxCoreGeo, boxCoreMat);
      const wire = new THREE.Mesh(boxWireGeo, boxWireMat);
      boxGroup.add(core, wire);
      const pos = s.point.clone().addScaledVector(s.right, offset).addScaledVector(s.up, 1.45);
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
    const s = samples[Math.floor(frac * TRACK_SAMPLES) % TRACK_SAMPLES];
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

  // 8. Coin Pickups (18 spinning coins on risky lines)
  const coins: CoinEntity[] = [];
  const coinGeo = trackGeo(new THREE.CylinderGeometry(0.8, 0.8, 0.22, 16));
  coinGeo.rotateX(Math.PI / 2);
  const coinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffd700,
      emissive: 0xff9f00,
      emissiveIntensity: 0.9,
      metalness: 0.9,
      roughness: 0.18,
    }),
  );
  for (let i = 0; i < 18; i++) {
    const frac = (0.09 + i * 0.049) % 1;
    const s = samples[Math.floor(frac * TRACK_SAMPLES) % TRACK_SAMPLES];
    const lateral = (i % 3 - 1) * 5.6;
    const pos = s.point.clone().addScaledVector(s.right, lateral).addScaledVector(s.up, 1.1);
    const mesh = new THREE.Mesh(coinGeo, coinMat);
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

  // 9. Physical Launch Ramps (2 jump ramps on straight/crests)
  const ramps: RampEntity[] = [];
  const rampMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x202a42,
      emissive: 0xff2e55,
      emissiveIntensity: 0.55,
      roughness: 0.45,
      metalness: 0.5,
    }),
  );
  const rampFractions = [0.28, 0.67];
  rampFractions.forEach((frac) => {
    const s = samples[Math.floor(frac * TRACK_SAMPLES) % TRACK_SAMPLES];
    const w = 7.5;
    const len = 10.5;
    const h = 1.9;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(len, 0);
    shape.lineTo(len, h);
    shape.closePath();
    const wedgeGeo = trackGeo(
      new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false }),
    );
    wedgeGeo.translate(-len / 2, 0, -w / 2);
    const rampMesh = new THREE.Mesh(wedgeGeo, rampMat);
    const basis = new THREE.Matrix4().makeBasis(s.tangent, s.up, s.right);
    rampMesh.quaternion.setFromRotationMatrix(basis);
    rampMesh.position.copy(s.point);
    rampMesh.castShadow = !isSoftwareGl;
    rampMesh.receiveShadow = true;
    group.add(rampMesh);

    ramps.push({
      position: s.point.clone(),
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

    // Continuously interpolate along the adjacent spline segment containing pos (zero GC)
    _rel.subVectors(pos, sCurr.point);
    const dotForward = _rel.dot(sCurr.tangent);
    const sA = dotForward >= 0 ? sCurr : sPrev;
    const sB = dotForward >= 0 ? sNext : sCurr;

    _seg.subVectors(sB.point, sA.point);
    const segLenSq = _seg.lengthSq();
    const alpha = segLenSq > 1e-6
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

  const findNearestSample = (pos: THREE.Vector3, hintIndex?: number): NearestTrackResult => {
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
      // Fallback to full scan if car teleported or jumped far away
      if (bestDistSq < 34 * 34) {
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

  const getGridTransform = (slot: number) => {
    // Place cars flush on road surface just behind start line (t ~ 0.985 -> 0.96)
    const row = Math.floor(slot / 2);
    const col = slot % 2 === 0 ? -1 : 1;
    const sampleIdx = (TRACK_SAMPLES - 6 - row * 5 + TRACK_SAMPLES) % TRACK_SAMPLES;
    const s = samples[sampleIdx];
    const position = s.point.clone().addScaledVector(s.right, col * 3.6);

    // Car local -Z points forward along s.tangent, local +Y points along s.up
    const forward = s.tangent.clone().normalize();
    const right = s.right.clone().normalize();
    const up = s.up.clone().normalize();
    const m = new THREE.Matrix4().makeBasis(right, up, forward.clone().negate());
    const quaternion = new THREE.Quaternion().setFromRotationMatrix(m);
    return { position, quaternion };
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
        box.mesh.rotation.y += dt * 1.9;
        box.mesh.rotation.x = Math.sin(elapsed * 2.2) * 0.25;
        box.mesh.position.y = box.position.y + Math.sin(elapsed * 3.1 + box.position.x) * 0.22;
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
    group,
    curve,
    totalLength,
    samples,
    itemBoxes,
    boostPads,
    oilSlicks,
    coins,
    ramps,
    minimapPath,
    findNearestSample,
    getGridTransform,
    updateDynamicProps,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
