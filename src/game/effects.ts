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

interface SkidItem {
  mesh: THREE.Mesh;
  life: number;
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

export class RaceEffectsManager {
  private scene: THREE.Scene;
  private particles: ParticleItem[] = [];
  private particleMesh: THREE.InstancedMesh;
  private maxParticles = 240;

  private skidPool: SkidItem[] = [];
  private skidGeo: THREE.PlaneGeometry;
  private skidMat: THREE.MeshBasicMaterial;
  private maxSkids = 120;
  private skidCursor = 0;

  private empRings: EmpRingItem[] = [];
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

    // 2. Pooled Tire Skid Marks
    this.skidGeo = new THREE.PlaneGeometry(0.42, 1.35);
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
      const m = new THREE.Mesh(this.skidGeo, this.skidMat);
      m.visible = false;
      this.scene.add(m);
      this.skidPool.push({ mesh: m, life: 0 });
    }

    // 3. EMP Ring geometry
    this.empGeo = new THREE.RingGeometry(0.8, 1.35, 32);
    this.empGeo.rotateX(-Math.PI / 2);

    // 4. Shared AGM Tactical Missile geometries/materials (nose-first along +Z)
    // LatheGeometry revolves around +Y, so rotateX(Math.PI / 2) maps +Y -> +Z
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

    // Swept tail stabilizer fin in XY plane -> rotated onto +Z axis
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

    // Forward guidance canard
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
    item.life = 4.5;
  }

  public spawnEmpRing(origin: THREE.Vector3): void {
    const mat = new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.empGeo, mat);
    mesh.position.copy(origin);
    mesh.position.y += 0.35;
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

    for (const skid of this.skidPool) {
      if (!skid.mesh.visible) continue;
      skid.life -= dt;
      if (skid.life <= 0) {
        skid.mesh.visible = false;
      }
    }

    for (let i = this.empRings.length - 1; i >= 0; i--) {
      const ring = this.empRings[i];
      ring.life -= dt;
      if (ring.life <= 0) {
        this.scene.remove(ring.mesh);
        (ring.mesh.material as THREE.Material).dispose();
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
    this.skidPool.forEach((s) => this.scene.remove(s.mesh));
    this.skidGeo.dispose();
    this.skidMat.dispose();
    this.empRings.forEach((r) => {
      this.scene.remove(r.mesh);
      (r.mesh.material as THREE.Material).dispose();
    });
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
