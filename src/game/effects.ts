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

  private missileGeoBody: THREE.CylinderGeometry;
  private missileGeoTip: THREE.ConeGeometry;
  private missileGeoGlow: THREE.SphereGeometry;
  private missileMatBody: THREE.MeshStandardMaterial;
  private missileMatTip: THREE.MeshBasicMaterial;
  private missileMatGlow: THREE.MeshBasicMaterial;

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

    // 4. Shared Missile geometries/materials (oriented nose-first along +Z so lookAt(pos + vel) aims forward)
    this.missileGeoBody = new THREE.CylinderGeometry(0.18, 0.22, 1.35, 10);
    this.missileGeoBody.rotateX(Math.PI / 2);
    this.missileGeoTip = new THREE.ConeGeometry(0.22, 0.55, 10);
    this.missileGeoTip.rotateX(Math.PI / 2);
    this.missileGeoGlow = new THREE.SphereGeometry(0.24, 8, 8);
    this.missileMatBody = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.7,
      roughness: 0.3,
    });
    this.missileMatTip = new THREE.MeshBasicMaterial({ color: 0xff2e55 });
    this.missileMatGlow = new THREE.MeshBasicMaterial({ color: 0xffaa00 });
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
    const body = new THREE.Mesh(this.missileGeoBody, this.missileMatBody);
    const tip = new THREE.Mesh(this.missileGeoTip, this.missileMatTip);
    tip.position.z = 0.92;
    const glow = new THREE.Mesh(this.missileGeoGlow, this.missileMatGlow);
    glow.position.z = -0.72;
    g.add(body, tip, glow);
    this.scene.add(g);
    return g;
  }

  public removeMissileMesh(mesh: THREE.Group): void {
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
    this.missileGeoBody.dispose();
    this.missileGeoTip.dispose();
    this.missileGeoGlow.dispose();
    this.missileMatBody.dispose();
    this.missileMatTip.dispose();
    this.missileMatGlow.dispose();
  }
}
