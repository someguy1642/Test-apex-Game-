import * as THREE from 'three';

interface ParticleItem {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

interface SnowTrailItem {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  scale: number;
  rotSpeed: number;
  color: THREE.Color;
}

interface TrailTreeItem {
  active: boolean;
  pos: THREE.Vector3;
  yaw: number;
  life: number;
  maxLife: number;
  baseScale: number;
  withGift: boolean;
  giftOffsetX: number;
  giftColor: THREE.Color;
}

interface SkidItem {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface SmokeItem {
  sprite: THREE.Sprite;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  growth: number;
  spin: number;
}

interface EmpRingItem {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

export interface MissileActor {
  id: string;
  ownerId: string;
  targetId: string | null;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  isRemote: boolean;
}

export interface CryoMineActor {
  id: string;
  ownerId: string;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  life: number;
  armDelay: number;
}

export interface IonStrikeActor {
  id: string;
  ownerId: string;
  targetId: string | null;
  pos: THREE.Vector3;
  beamMesh: THREE.Group;
  timer: number;
  maxTimer: number;
  detonated: boolean;
}

const _dummy = new THREE.Object3D();
const _vTemp = new THREE.Vector3();
const _vRight = new THREE.Vector3();
const _snowPalette = [0xffffff, 0xe0f2fe, 0xbae6fd, 0xf1f5f9];
const _giftPalette = [0xdc2626, 0x16a34a, 0x2563eb, 0xd97706];
const _ornamentColors = [new THREE.Color(0xef4444), new THREE.Color(0xfacc15), new THREE.Color(0x38bdf8)];

export class RaceEffectsManager {
  private scene: THREE.Scene;
  private particles: ParticleItem[] = [];
  private particleMesh: THREE.InstancedMesh;
  private maxParticles = 240;

  // Door #24 Custom Christmas Snow & Mini Christmas Tree Trail pools
  private snowItems: SnowTrailItem[] = [];
  private snowMesh: THREE.InstancedMesh;
  private maxSnow = 260;
  private snowCursor = 0;

  private treeItems: TrailTreeItem[] = [];
  private maxTrees = 42;
  private treeCursor = 0;
  private treeTrunkMesh: THREE.InstancedMesh;
  private treeTier1Mesh: THREE.InstancedMesh;
  private treeTier2Mesh: THREE.InstancedMesh;
  private treeSnowCapMesh: THREE.InstancedMesh;
  private treeStarMesh: THREE.InstancedMesh;
  private treeOrnamentsMesh: THREE.InstancedMesh;
  private giftBoxMesh: THREE.InstancedMesh;
  private giftRibbonMesh: THREE.InstancedMesh;

  private skidPool: SkidItem[] = [];
  private skidGeo: THREE.PlaneGeometry;
  private skidMat: THREE.MeshBasicMaterial;
  private maxSkids = 420;
  private skidCursor = 0;

  private smokePool: SmokeItem[] = [];
  private smokeTex: THREE.Texture;
  private maxSmoke = 340;
  private smokeCursor = 0;

  private empRings: EmpRingItem[] = [];
  private empRingFree: THREE.Mesh[] = [];
  private empGeo: THREE.RingGeometry;

  private missileGeoFuselage: THREE.LatheGeometry;
  private missileGeoTip: THREE.LatheGeometry;
  private missileGeoCollar: THREE.CylinderGeometry;
  private missileGeoNozzle: THREE.LatheGeometry;
  private missileGeoTailFin: THREE.ExtrudeGeometry;
  private missileGeoCanard: THREE.ExtrudeGeometry;
  private missileGeoFlameOuter: THREE.ConeGeometry;
  private missileGeoFlameCore: THREE.ConeGeometry;
  private missileMatBody: THREE.MeshStandardMaterial;
  private missileMatDark: THREE.MeshStandardMaterial;
  private missileMatTip: THREE.MeshStandardMaterial;
  private missileMatGlowOuter: THREE.MeshBasicMaterial;
  private missileMatGlowCore: THREE.MeshBasicMaterial;
  private cryoGeoCore: THREE.OctahedronGeometry;
  private cryoGeoRing: THREE.TorusGeometry;
  private cryoMatCore: THREE.MeshStandardMaterial;
  private cryoMatRing: THREE.MeshBasicMaterial;
  private ionBeamGeo: THREE.CylinderGeometry;
  private ionRingGeo: THREE.RingGeometry;
  private ionBeamMat: THREE.MeshBasicMaterial;
  private ionRingMat: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // 1. Pooled Particle InstancedMesh
    const pGeo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, this.maxParticles);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;

    for (let i = 0; i < this.maxParticles; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        scale: 0,
        color: new THREE.Color(0xffffff),
      });
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, new THREE.Color(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.particleMesh);

    // 1b. Door #24 Custom Snow Drift Plume + Pop-Up Mini Christmas Trees InstancedMeshes
    const snowGeo = new THREE.IcosahedronGeometry(0.24, 1);
    const snowMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.22,
      roughness: 0.45,
      metalness: 0.05,
    });
    this.snowMesh = new THREE.InstancedMesh(snowGeo, snowMat, this.maxSnow);
    this.snowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.snowMesh.frustumCulled = false;

    for (let i = 0; i < this.maxSnow; i++) {
      this.snowItems.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        scale: 0,
        rotSpeed: 1,
        color: new THREE.Color(0xffffff),
      });
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      this.snowMesh.setMatrixAt(i, _dummy.matrix);
      this.snowMesh.setColorAt(i, new THREE.Color(0xffffff));
    }
    this.snowMesh.instanceMatrix.needsUpdate = true;
    if (this.snowMesh.instanceColor) this.snowMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.snowMesh);

    const trunkGeo = new THREE.CylinderGeometry(0.08, 0.11, 0.34, 8);
    trunkGeo.translate(0, 0.17, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.85 });

    const tier1Geo = new THREE.ConeGeometry(0.48, 0.72, 10);
    tier1Geo.translate(0, 0.64, 0);
    const pineMat1 = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.68 });

    const tier2Geo = new THREE.ConeGeometry(0.36, 0.62, 10);
    tier2Geo.translate(0, 1.04, 0);
    const pineMat2 = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.64 });

    const snowCapGeo = new THREE.ConeGeometry(0.24, 0.34, 10);
    snowCapGeo.translate(0, 1.24, 0);
    const snowCapMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xbae6fd,
      emissiveIntensity: 0.2,
      roughness: 0.35,
    });

    const starGeo = new THREE.OctahedronGeometry(0.13, 0);
    starGeo.translate(0, 1.48, 0);
    const starMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

    const ornamentGeo = new THREE.SphereGeometry(0.065, 8, 8);
    const ornamentMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    const giftGeo = new THREE.BoxGeometry(0.36, 0.3, 0.36);
    giftGeo.translate(0, 0.15, 0);
    const giftMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.15 });

    const ribbonGeo = new THREE.BoxGeometry(0.39, 0.32, 0.08);
    ribbonGeo.translate(0, 0.15, 0);
    const ribbonMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });

    this.treeTrunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, this.maxTrees);
    this.treeTier1Mesh = new THREE.InstancedMesh(tier1Geo, pineMat1, this.maxTrees);
    this.treeTier2Mesh = new THREE.InstancedMesh(tier2Geo, pineMat2, this.maxTrees);
    this.treeSnowCapMesh = new THREE.InstancedMesh(snowCapGeo, snowCapMat, this.maxTrees);
    this.treeStarMesh = new THREE.InstancedMesh(starGeo, starMat, this.maxTrees);
    this.treeOrnamentsMesh = new THREE.InstancedMesh(ornamentGeo, ornamentMat, this.maxTrees * 3);
    this.giftBoxMesh = new THREE.InstancedMesh(giftGeo, giftMat, this.maxTrees);
    this.giftRibbonMesh = new THREE.InstancedMesh(ribbonGeo, ribbonMat, this.maxTrees);

    const treeMeshes = [
      this.treeTrunkMesh,
      this.treeTier1Mesh,
      this.treeTier2Mesh,
      this.treeSnowCapMesh,
      this.treeStarMesh,
      this.treeOrnamentsMesh,
      this.giftBoxMesh,
      this.giftRibbonMesh,
    ];
    for (const tm of treeMeshes) {
      tm.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      tm.frustumCulled = false;
      this.scene.add(tm);
    }

    _dummy.scale.set(0, 0, 0);
    _dummy.updateMatrix();
    for (let i = 0; i < this.maxTrees; i++) {
      this.treeItems.push({
        active: false,
        pos: new THREE.Vector3(),
        yaw: 0,
        life: 0,
        maxLife: 2.2,
        baseScale: 1,
        withGift: false,
        giftOffsetX: 0.42,
        giftColor: new THREE.Color(0xdc2626),
      });
      this.treeTrunkMesh.setMatrixAt(i, _dummy.matrix);
      this.treeTier1Mesh.setMatrixAt(i, _dummy.matrix);
      this.treeTier2Mesh.setMatrixAt(i, _dummy.matrix);
      this.treeSnowCapMesh.setMatrixAt(i, _dummy.matrix);
      this.treeStarMesh.setMatrixAt(i, _dummy.matrix);
      this.giftBoxMesh.setMatrixAt(i, _dummy.matrix);
      this.giftBoxMesh.setColorAt(i, new THREE.Color(0xdc2626));
      this.giftRibbonMesh.setMatrixAt(i, _dummy.matrix);
      for (let j = 0; j < 3; j++) {
        this.treeOrnamentsMesh.setMatrixAt(i * 3 + j, _dummy.matrix);
        this.treeOrnamentsMesh.setColorAt(i * 3 + j, _ornamentColors[j]);
      }
    }
    for (const tm of treeMeshes) {
      tm.instanceMatrix.needsUpdate = true;
      if (tm.instanceColor) tm.instanceColor.needsUpdate = true;
    }

    // 2. Pooled Tire Skid Marks
    this.skidGeo = new THREE.PlaneGeometry(0.46, 1.9);
    this.skidMat = new THREE.MeshBasicMaterial({
      color: 0x090b10,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    for (let i = 0; i < this.maxSkids; i++) {
      // Own material per mark so each one can fade out smoothly.
      const m = new THREE.Mesh(this.skidGeo, this.skidMat.clone());
      m.visible = false;
      this.scene.add(m);
      this.skidPool.push({ mesh: m, life: 0, maxLife: 6 });
    }

    // 2b. Soft tire-smoke sprites for drifting (radial-gradient puff texture)
    const smokeCanvas = document.createElement('canvas');
    smokeCanvas.width = 128;
    smokeCanvas.height = 128;
    const sctx = smokeCanvas.getContext('2d')!;
    // Comic cloud: overlapping lobes with a bright core and blue-grey belly,
    // like the reference art, instead of a soft radial fog blob.
    const lobes: Array<[number, number, number]> = [
      [64, 62, 40], [38, 70, 27], [90, 70, 28], [50, 46, 26], [80, 44, 24], [64, 84, 30], [30, 86, 18], [98, 86, 18],
    ];
    for (const [lx, ly, lr] of lobes) {
      const g = sctx.createRadialGradient(lx, ly - lr * 0.35, 2, lx, ly, lr);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.62, 'rgba(240,246,252,0.82)');
      g.addColorStop(0.88, 'rgba(185,199,212,0.45)');
      g.addColorStop(1, 'rgba(185,199,212,0)');
      sctx.fillStyle = g;
      sctx.beginPath();
      sctx.arc(lx, ly, lr, 0, Math.PI * 2);
      sctx.fill();
    }
    this.smokeTex = new THREE.CanvasTexture(smokeCanvas);
    for (let i = 0; i < this.maxSmoke; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.smokeTex,
        color: 0xd7dde6,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.renderOrder = 3;
      this.scene.add(sprite);
      this.smokePool.push({
        sprite,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        growth: 2,
        spin: 0,
      });
    }

    // 3. EMP Ring geometry
    this.empGeo = new THREE.RingGeometry(0.8, 1.35, 32);
    this.empGeo.rotateX(-Math.PI / 2);

    // 4. Shared AGM Tactical Missile geometries/materials (nose-first along +Z)
    const fuselagePts = [
      new THREE.Vector2(0.145, -0.68),
      new THREE.Vector2(0.195, -0.52),
      new THREE.Vector2(0.205, 0.46),
      new THREE.Vector2(0.205, 0.48),
    ];
    this.missileGeoFuselage = new THREE.LatheGeometry(fuselagePts, 16);
    this.missileGeoFuselage.rotateX(Math.PI / 2);

    const tipPts = [
      new THREE.Vector2(0.205, 0.62),
      new THREE.Vector2(0.195, 0.74),
      new THREE.Vector2(0.155, 0.89),
      new THREE.Vector2(0.095, 1.03),
      new THREE.Vector2(0.032, 1.13),
      new THREE.Vector2(0.0, 1.17),
    ];
    this.missileGeoTip = new THREE.LatheGeometry(tipPts, 16);
    this.missileGeoTip.rotateX(Math.PI / 2);

    this.missileGeoCollar = new THREE.CylinderGeometry(0.212, 0.212, 0.14, 16);
    this.missileGeoCollar.rotateX(Math.PI / 2);

    const nozzlePts = [
      new THREE.Vector2(0.145, -0.68),
      new THREE.Vector2(0.125, -0.74),
      new THREE.Vector2(0.175, -0.84),
      new THREE.Vector2(0.135, -0.84),
    ];
    this.missileGeoNozzle = new THREE.LatheGeometry(nozzlePts, 14);
    this.missileGeoNozzle.rotateX(Math.PI / 2);

    const finShape = new THREE.Shape();
    finShape.moveTo(-0.66, 0.17);
    finShape.lineTo(-0.26, 0.19);
    finShape.lineTo(-0.46, 0.48);
    finShape.lineTo(-0.68, 0.46);
    finShape.closePath();
    this.missileGeoTailFin = new THREE.ExtrudeGeometry(finShape, {
      depth: 0.032,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 1,
    });
    this.missileGeoTailFin.translate(0, 0, -0.016);
    this.missileGeoTailFin.rotateY(-Math.PI / 2);

    const canardShape = new THREE.Shape();
    canardShape.moveTo(0.28, 0.19);
    canardShape.lineTo(0.47, 0.19);
    canardShape.lineTo(0.35, 0.34);
    canardShape.lineTo(0.24, 0.34);
    canardShape.closePath();
    this.missileGeoCanard = new THREE.ExtrudeGeometry(canardShape, {
      depth: 0.024,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 1,
    });
    this.missileGeoCanard.translate(0, 0, -0.012);
    this.missileGeoCanard.rotateY(-Math.PI / 2);

    this.missileGeoFlameOuter = new THREE.ConeGeometry(0.19, 0.92, 12);
    this.missileGeoFlameOuter.rotateX(-Math.PI / 2);
    this.missileGeoFlameOuter.translate(0, 0, -1.26);

    this.missileGeoFlameCore = new THREE.ConeGeometry(0.105, 0.56, 10);
    this.missileGeoFlameCore.rotateX(-Math.PI / 2);
    this.missileGeoFlameCore.translate(0, 0, -1.08);

    this.missileMatBody = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.78,
      roughness: 0.24,
    });
    this.missileMatDark = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.65,
      roughness: 0.42,
    });
    this.missileMatTip = new THREE.MeshStandardMaterial({
      color: 0xff2e55,
      emissive: 0x99112e,
      emissiveIntensity: 0.85,
      metalness: 0.35,
      roughness: 0.22,
    });
    this.missileMatGlowOuter = new THREE.MeshBasicMaterial({
      color: 0xff7b00,
      transparent: true,
      opacity: 0.88,
    });
    this.missileMatGlowCore = new THREE.MeshBasicMaterial({
      color: 0xe0f7ff,
    });

    // 5. Cryo Spike Mine + Ion Sky-Strike shared assets
    this.cryoGeoCore = new THREE.OctahedronGeometry(0.68, 0);
    this.cryoGeoRing = new THREE.TorusGeometry(1.15, 0.07, 8, 20);
    this.cryoGeoRing.rotateX(Math.PI / 2);
    this.cryoMatCore = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0284c7,
      emissiveIntensity: 1.35,
      roughness: 0.16,
      metalness: 0.35,
    });
    this.cryoMatRing = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.82,
    });

    this.ionBeamGeo = new THREE.CylinderGeometry(0.95, 1.45, 42, 16, 1, true);
    this.ionBeamGeo.translate(0, 21, 0);
    this.ionRingGeo = new THREE.RingGeometry(2.6, 3.2, 28);
    this.ionRingGeo.rotateX(-Math.PI / 2);
    this.ionBeamMat = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.ionRingMat = new THREE.MeshBasicMaterial({
      color: 0xe879f9,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
  }

  public spawnChristmasTrail(
    origin: THREE.Vector3,
    forward: THREE.Vector3,
    right: THREE.Vector3,
    nitroActive: boolean,
    spawnTree: boolean,
  ): void {
    // 1. Emit swirling powdery winter snow clouds from rear wheel wakes
    const puffCount = nitroActive ? 4 : 2;
    for (let k = 0; k < puffCount; k++) {
      const s = this.snowItems[this.snowCursor];
      this.snowCursor = (this.snowCursor + 1) % this.maxSnow;
      const side = k % 2 === 0 ? -1 : 1;
      s.active = true;
      s.pos
        .copy(origin)
        .addScaledVector(forward, -2.05 - Math.random() * 0.4)
        .addScaledVector(right, side * (0.65 + Math.random() * 0.38));
      s.pos.y += 0.24 + Math.random() * 0.18;
      s.vel
        .copy(forward)
        .multiplyScalar(-2.4 - Math.random() * 2.2)
        .addScaledVector(right, side * (0.9 + Math.random() * 1.4));
      s.vel.y = 1.6 + Math.random() * 2.4;
      s.maxLife = nitroActive ? 0.95 : 0.78;
      s.life = s.maxLife * (0.8 + Math.random() * 0.35);
      s.scale = (nitroActive ? 1.45 : 1.1) * (0.75 + Math.random() * 0.55);
      s.rotSpeed = (Math.random() - 0.5) * 8;
      s.color.setHex(_snowPalette[Math.floor(Math.random() * _snowPalette.length)]);
    }

    // Subtle holiday gold & crimson glints inside the snow plume
    if (Math.random() < (nitroActive ? 0.72 : 0.42)) {
      _vTemp
        .copy(origin)
        .addScaledVector(forward, -2.2)
        .addScaledVector(right, (Math.random() - 0.5) * 1.6);
      _vTemp.y += 0.45;
      const glintHex = Math.random() < 0.55 ? 0xfbbf24 : Math.random() < 0.5 ? 0xff3b5c : 0x38bdf8;
      this.spawnBurst(_vTemp, 1, glintHex, 2.2, 0.38, 0.68);
    }

    // 2. Pop up miniature decorated 3D Christmas Trees & festive gift boxes along the snow path
    if (spawnTree) {
      const idx = this.treeCursor;
      this.treeCursor = (this.treeCursor + 1) % this.maxTrees;
      const tree = this.treeItems[idx];
      const laneSide = idx % 2 === 0 ? -1 : 1;
      tree.active = true;
      tree.pos
        .copy(origin)
        .addScaledVector(forward, -2.45)
        .addScaledVector(right, laneSide * (0.85 + Math.random() * 0.45));
      tree.yaw = Math.random() * Math.PI * 2;
      tree.maxLife = 2.25;
      tree.life = tree.maxLife;
      tree.baseScale = 0.85 + Math.random() * 0.35;
      tree.withGift = idx % 3 === 0;
      tree.giftOffsetX = -laneSide * 0.46;
      tree.giftColor.setHex(_giftPalette[idx % _giftPalette.length]);
    }
  }

  public spawnBurst(
    origin: THREE.Vector3,
    count: number,
    colorHex: number,
    speed: number,
    life: number,
    scale = 1,
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.maxParticles && spawned < count; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.pos.copy(origin);
        p.vel.set(
          (Math.random() - 0.5) * speed * 2,
          Math.random() * speed * 1.4 + 1.5,
          (Math.random() - 0.5) * speed * 2,
        );
        p.life = life * (0.7 + Math.random() * 0.5);
        p.maxLife = p.life;
        p.scale = scale * (0.7 + Math.random() * 0.6);
        p.color.setHex(colorHex);
        spawned++;
      }
    }
  }

  public spawnSkid(pos: THREE.Vector3, quat: THREE.Quaternion): void {
    const item = this.skidPool[this.skidCursor];
    this.skidCursor = (this.skidCursor + 1) % this.maxSkids;
    item.mesh.position.copy(pos);
    item.mesh.quaternion.copy(quat);
    item.mesh.rotateX(-Math.PI / 2);
    item.mesh.position.y += 0.04;
    item.mesh.visible = true;
    item.life = 9;
    item.maxLife = 9;
    (item.mesh.material as THREE.MeshBasicMaterial).opacity = 0.82;
  }

  /** Billowing tire smoke; tier tints the plume (cyan -> orange -> magenta). */
  public spawnDriftSmoke(pos: THREE.Vector3, backVel: THREE.Vector3, tier: 0 | 1 | 2 | 3, intensity: number): void {
    const item = this.smokePool[this.smokeCursor];
    this.smokeCursor = (this.smokeCursor + 1) % this.maxSmoke;
    item.sprite.position.copy(pos);
    item.sprite.position.y += 0.32;
    item.vel.copy(backVel).multiplyScalar(0.16);
    item.vel.x += (Math.random() - 0.5) * 2.4;
    item.vel.y += 1.1 + Math.random() * 1.3;
    item.vel.z += (Math.random() - 0.5) * 2.4;
    item.life = item.maxLife = 1.35 + Math.random() * 0.85;
    item.growth = 3.6 + intensity * 2.6;
    item.spin = (Math.random() - 0.5) * 2.6;
    const mat = item.sprite.material as THREE.SpriteMaterial;
    mat.color.setHex(tier >= 3 && Math.random() < 0.22 ? 0xf5d0fe : tier === 2 && Math.random() < 0.18 ? 0xffedd5 : 0xffffff);
    mat.rotation = Math.random() * Math.PI * 2;
    mat.opacity = 0.62 + intensity * 0.22;
    const start = 1.25 + intensity * 0.8;
    item.sprite.scale.set(start, start, 1);
    item.sprite.visible = true;
  }

  public spawnEmpRing(origin: THREE.Vector3): void {
    // Reuse a finished ring (mesh + material) so an EMP blast never allocates
    // a material or compiles a shader in the middle of a race.
    let mesh = this.empRingFree.pop();
    if (!mesh) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      mesh = new THREE.Mesh(this.empGeo, mat);
    }
    const mat = mesh.material as THREE.MeshBasicMaterial;
    mat.opacity = 0.9;
    mesh.scale.set(1, 1, 1);
    mesh.position.copy(origin);
    mesh.position.y += 0.35;
    mesh.visible = true;
    this.scene.add(mesh);
    this.empRings.push({ mesh, life: 0.65, maxLife: 0.65 });
  }

  public createMissileMesh(): THREE.Group {
    const g = new THREE.Group();
    const fuselage = new THREE.Mesh(this.missileGeoFuselage, this.missileMatBody);
    const tip = new THREE.Mesh(this.missileGeoTip, this.missileMatTip);
    const collar = new THREE.Mesh(this.missileGeoCollar, this.missileMatDark);
    collar.position.z = 0.55;
    const nozzle = new THREE.Mesh(this.missileGeoNozzle, this.missileMatDark);
    const flameOuter = new THREE.Mesh(this.missileGeoFlameOuter, this.missileMatGlowOuter);
    const flameCore = new THREE.Mesh(this.missileGeoFlameCore, this.missileMatGlowCore);
    g.add(fuselage, tip, collar, nozzle, flameOuter, flameCore);

    for (let i = 0; i < 4; i++) {
      const angle = Math.PI / 4 + (i * Math.PI) / 2;
      const fin = new THREE.Mesh(this.missileGeoTailFin, this.missileMatDark);
      fin.rotation.z = angle;
      const canard = new THREE.Mesh(this.missileGeoCanard, this.missileMatTip);
      canard.rotation.z = angle;
      g.add(fin, canard);
    }

    this.scene.add(g);
    return g;
  }

  public removeMissileMesh(mesh: THREE.Group): void {
    this.scene.remove(mesh);
  }

  public createCryoMineMesh(): THREE.Group {
    const g = new THREE.Group();
    const core = new THREE.Mesh(this.cryoGeoCore, this.cryoMatCore);
    core.position.y = 0.65;
    const ring = new THREE.Mesh(this.cryoGeoRing, this.cryoMatRing);
    ring.position.y = 0.14;
    g.add(core, ring);
    this.scene.add(g);
    return g;
  }

  public createIonBeamMesh(): THREE.Group {
    const g = new THREE.Group();
    const beam = new THREE.Mesh(this.ionBeamGeo, this.ionBeamMat);
    const ring = new THREE.Mesh(this.ionRingGeo, this.ionRingMat);
    ring.position.y = 0.18;
    g.add(beam, ring);
    this.scene.add(g);
    return g;
  }

  public removeActorMesh(mesh: THREE.Group): void {
    this.scene.remove(mesh);
  }

  public update(dt: number): void {
    let anyChanged = false;
    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyChanged = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vel.y -= 16 * dt;
      p.pos.addScaledVector(p.vel, dt);
      const t = p.life / p.maxLife;
      const s = p.scale * t;
      _dummy.position.copy(p.pos);
      _dummy.rotation.set(p.life * 6, p.life * 4, 0);
      _dummy.scale.set(s, s, s);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (anyChanged) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }

    // Update Door #24 Snow Plume instances
    let snowChanged = false;
    for (let i = 0; i < this.maxSnow; i++) {
      const s = this.snowItems[i];
      if (!s.active) continue;
      snowChanged = true;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        this.snowMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      s.vel.y -= 4.2 * dt;
      s.vel.multiplyScalar(1 - 0.8 * dt);
      s.pos.addScaledVector(s.vel, dt);
      const age = 1 - s.life / s.maxLife;
      const billowScale = s.scale * (age < 0.25 ? 0.65 + age * 2.0 : Math.max(0.01, (1 - age) / 0.75 * 1.15));
      _dummy.position.copy(s.pos);
      _dummy.rotation.set(s.life * s.rotSpeed, s.life * s.rotSpeed * 0.7, 0);
      _dummy.scale.set(billowScale, billowScale * 0.85, billowScale);
      _dummy.updateMatrix();
      this.snowMesh.setMatrixAt(i, _dummy.matrix);
      this.snowMesh.setColorAt(i, s.color);
    }
    if (snowChanged) {
      this.snowMesh.instanceMatrix.needsUpdate = true;
      if (this.snowMesh.instanceColor) this.snowMesh.instanceColor.needsUpdate = true;
    }

    // Update Door #24 Pop-Up Mini Decorated Christmas Trees & Gift Boxes
    let treesChanged = false;
    for (let i = 0; i < this.maxTrees; i++) {
      const t = this.treeItems[i];
      if (!t.active) continue;
      treesChanged = true;
      t.life -= dt;
      if (t.life <= 0) {
        t.active = false;
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        this.treeTrunkMesh.setMatrixAt(i, _dummy.matrix);
        this.treeTier1Mesh.setMatrixAt(i, _dummy.matrix);
        this.treeTier2Mesh.setMatrixAt(i, _dummy.matrix);
        this.treeSnowCapMesh.setMatrixAt(i, _dummy.matrix);
        this.treeStarMesh.setMatrixAt(i, _dummy.matrix);
        this.giftBoxMesh.setMatrixAt(i, _dummy.matrix);
        this.giftRibbonMesh.setMatrixAt(i, _dummy.matrix);
        for (let j = 0; j < 3; j++) {
          this.treeOrnamentsMesh.setMatrixAt(i * 3 + j, _dummy.matrix);
        }
        continue;
      }

      const elapsed = t.maxLife - t.life;
      let spring = 1;
      if (elapsed < 0.22) {
        const p = elapsed / 0.22;
        spring = p < 0.7 ? (p / 0.7) * 1.16 : 1.16 - ((p - 0.7) / 0.3) * 0.16;
      } else if (t.life < 0.38) {
        spring = Math.max(0.001, t.life / 0.38);
      }
      const sc = t.baseScale * spring;
      const sway = Math.sin(elapsed * 5.5 + i) * 0.04;

      _dummy.position.copy(t.pos);
      _dummy.rotation.set(sway, t.yaw, sway * 0.5);
      _dummy.scale.setScalar(sc);
      _dummy.updateMatrix();

      this.treeTrunkMesh.setMatrixAt(i, _dummy.matrix);
      this.treeTier1Mesh.setMatrixAt(i, _dummy.matrix);
      this.treeTier2Mesh.setMatrixAt(i, _dummy.matrix);
      this.treeSnowCapMesh.setMatrixAt(i, _dummy.matrix);

      // Slowly spin the golden star topper
      _dummy.rotation.set(0, t.yaw + elapsed * 3.5, 0);
      _dummy.updateMatrix();
      this.treeStarMesh.setMatrixAt(i, _dummy.matrix);

      // 3 ornament baubles arranged around tree tiers
      for (let j = 0; j < 3; j++) {
        const oa = t.yaw + (j * Math.PI * 2) / 3;
        const radius = j === 2 ? 0.22 * sc : 0.31 * sc;
        const height = j === 2 ? 0.92 * sc : 0.58 * sc;
        _dummy.position.set(
          t.pos.x + Math.cos(oa) * radius,
          t.pos.y + height,
          t.pos.z + Math.sin(oa) * radius,
        );
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(sc);
        _dummy.updateMatrix();
        this.treeOrnamentsMesh.setMatrixAt(i * 3 + j, _dummy.matrix);
      }

      if (t.withGift) {
        _vRight.set(Math.cos(t.yaw), 0, Math.sin(t.yaw));
        _dummy.position.copy(t.pos).addScaledVector(_vRight, t.giftOffsetX * sc);
        _dummy.rotation.set(0, t.yaw + 0.5, 0);
        _dummy.scale.setScalar(sc);
        _dummy.updateMatrix();
        this.giftBoxMesh.setMatrixAt(i, _dummy.matrix);
        this.giftBoxMesh.setColorAt(i, t.giftColor);
        this.giftRibbonMesh.setMatrixAt(i, _dummy.matrix);
      } else {
        _dummy.scale.set(0, 0, 0);
        _dummy.updateMatrix();
        this.giftBoxMesh.setMatrixAt(i, _dummy.matrix);
        this.giftRibbonMesh.setMatrixAt(i, _dummy.matrix);
      }
    }
    if (treesChanged) {
      this.treeTrunkMesh.instanceMatrix.needsUpdate = true;
      this.treeTier1Mesh.instanceMatrix.needsUpdate = true;
      this.treeTier2Mesh.instanceMatrix.needsUpdate = true;
      this.treeSnowCapMesh.instanceMatrix.needsUpdate = true;
      this.treeStarMesh.instanceMatrix.needsUpdate = true;
      this.treeOrnamentsMesh.instanceMatrix.needsUpdate = true;
      this.giftBoxMesh.instanceMatrix.needsUpdate = true;
      if (this.giftBoxMesh.instanceColor) this.giftBoxMesh.instanceColor.needsUpdate = true;
      this.giftRibbonMesh.instanceMatrix.needsUpdate = true;
    }

    for (const skid of this.skidPool) {
      if (!skid.mesh.visible) continue;
      skid.life -= dt;
      if (skid.life <= 0) {
        skid.mesh.visible = false;
      } else {
        const fade = Math.min(1, skid.life / (skid.maxLife * 0.45));
        (skid.mesh.material as THREE.MeshBasicMaterial).opacity = 0.82 * fade;
      }
    }

    for (const smoke of this.smokePool) {
      if (!smoke.sprite.visible) continue;
      smoke.life -= dt;
      if (smoke.life <= 0) {
        smoke.sprite.visible = false;
        continue;
      }
      const t = 1 - smoke.life / smoke.maxLife;
      smoke.sprite.position.addScaledVector(smoke.vel, dt);
      smoke.vel.multiplyScalar(Math.exp(-1.6 * dt));
      smoke.vel.y += dt * 0.7;
      const size = smoke.sprite.scale.x + smoke.growth * dt;
      smoke.sprite.scale.set(size, size, 1);
      const mat = smoke.sprite.material as THREE.SpriteMaterial;
      mat.rotation += smoke.spin * dt;
      mat.opacity = (t < 0.08 ? t / 0.08 : t < 0.55 ? 1 : 1 - (t - 0.55) / 0.45) * 0.78;
    }

    for (let i = this.empRings.length - 1; i >= 0; i--) {
      const ring = this.empRings[i];
      ring.life -= dt;
      if (ring.life <= 0) {
        this.scene.remove(ring.mesh);
        ring.mesh.visible = false;
        this.empRingFree.push(ring.mesh);
        this.empRings.splice(i, 1);
      } else {
        const progress = 1 - ring.life / ring.maxLife;
        const scale = 1 + progress * 14.5;
        ring.mesh.scale.set(scale, 1, scale);
        (ring.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - progress) * 0.85;
      }
    }
  }

  public dispose(): void {
    this.scene.remove(this.particleMesh);
    this.particleMesh.geometry.dispose();
    (this.particleMesh.material as THREE.Material).dispose();

    const trailMeshes = [
      this.snowMesh,
      this.treeTrunkMesh,
      this.treeTier1Mesh,
      this.treeTier2Mesh,
      this.treeSnowCapMesh,
      this.treeStarMesh,
      this.treeOrnamentsMesh,
      this.giftBoxMesh,
      this.giftRibbonMesh,
    ];
    for (const tm of trailMeshes) {
      this.scene.remove(tm);
      tm.geometry.dispose();
      (tm.material as THREE.Material).dispose();
    }

    this.skidPool.forEach((s) => {
      this.scene.remove(s.mesh);
      (s.mesh.material as THREE.Material).dispose();
    });
    this.skidGeo.dispose();
    this.skidMat.dispose();
    this.smokePool.forEach((s) => {
      this.scene.remove(s.sprite);
      (s.sprite.material as THREE.Material).dispose();
    });
    this.smokeTex.dispose();
    const empMeshes = new Set<THREE.Mesh>(this.empRingFree);
    this.empRings.forEach((r) => {
      this.scene.remove(r.mesh);
      empMeshes.add(r.mesh);
    });
    empMeshes.forEach((mesh) => (mesh.material as THREE.Material).dispose());
    this.empRings.length = 0;
    this.empRingFree.length = 0;
    this.empGeo.dispose();
    this.missileGeoFuselage.dispose();
    this.missileGeoTip.dispose();
    this.missileGeoCollar.dispose();
    this.missileGeoNozzle.dispose();
    this.missileGeoTailFin.dispose();
    this.missileGeoCanard.dispose();
    this.missileGeoFlameOuter.dispose();
    this.missileGeoFlameCore.dispose();
    this.missileMatBody.dispose();
    this.missileMatDark.dispose();
    this.missileMatTip.dispose();
    this.missileMatGlowOuter.dispose();
    this.missileMatGlowCore.dispose();
    this.cryoGeoCore.dispose();
    this.cryoGeoRing.dispose();
    this.cryoMatCore.dispose();
    this.cryoMatRing.dispose();
    this.ionBeamGeo.dispose();
    this.ionRingGeo.dispose();
    this.ionBeamMat.dispose();
    this.ionRingMat.dispose();
  }
}
