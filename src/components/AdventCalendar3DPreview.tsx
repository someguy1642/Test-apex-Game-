import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { TreePine } from 'lucide-react';
import type { CarModelId } from '../shared/types';
import { buildCarRig, type CarRig } from '../game/carMesh';
import { createConfiguredRenderer, disposeRenderer, scheduleSoftwareFrame } from '../game/glUtils';

interface AdventCalendar3DPreviewProps {
  carModel: CarModelId;
  paintColor: string;
  claimedCount: number;
  trailUnlocked: boolean;
  trailEquipped: boolean;
}

const _dummy = new THREE.Object3D();

export const AdventCalendar3DPreview: React.FC<AdventCalendar3DPreviewProps> = ({
  carModel,
  paintColor,
  claimedCount,
  trailUnlocked,
  trailEquipped,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    let cleanupGl: () => void;
    let isSoftwareGl = false;
    let softwareChangeHandler: (() => void) | null = null;

    try {
      const setup = createConfiguredRenderer(container, () => setContextLost(true));
      renderer = setup.renderer;
      isSoftwareGl = setup.isSoftwareGl;
      cleanupGl = setup.cleanup;
    } catch {
      setContextLost(true);
      return;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060c16);
    scene.fog = new THREE.FogExp2(0x060c16, 0.042);

    let envTexture: THREE.Texture | null = null;
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTexture;
      pmrem.dispose();
    } catch {
      envTexture = null;
    }

    const w = container.clientWidth || 380;
    const h = container.clientHeight || 300;
    const camera = new THREE.PerspectiveCamera(40, w / h, 0.2, 80);
    camera.position.set(0, 4.4, 8.6);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.35, 0);
    controls.enablePan = false;
    controls.minDistance = 5.4;
    controls.maxDistance = 12.5;
    controls.minPolarAngle = 0.28;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.autoRotate = !isSoftwareGl;
    controls.autoRotateSpeed = 0.9;
    controls.update();

    const hemi = new THREE.HemisphereLight(0xbbe6ff, 0x0b1622, 0.72);
    const keyLight = new THREE.DirectionalLight(0xffe9c2, 2.0);
    keyLight.position.set(5, 9, 6);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
    }
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.3);
    rimLight.position.set(-6, 5, -5);
    const treeGlow = new THREE.PointLight(0xfbbf24, 2.2, 9);
    treeGlow.position.set(0, 2.5, 0);
    scene.add(hemi, keyLight, rimLight, treeGlow);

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

    // Snowy Winter Plinth & Inner Road Track Ring
    const snowDisc = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(4.45, 4.7, 0.28, 48)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xeaf4ff,
          roughness: 0.72,
          metalness: 0.04,
        }),
      ),
    );
    snowDisc.position.y = -0.14;
    snowDisc.receiveShadow = true;
    scene.add(snowDisc);

    const goldTrimRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(4.46, 0.065, 10, 64)).rotateX(Math.PI / 2),
      trackMat(new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.85, roughness: 0.22 })),
    );
    goldTrimRing.position.y = 0.02;
    scene.add(goldTrimRing);

    const trackRing = new THREE.Mesh(
      trackGeo(new THREE.RingGeometry(2.45, 3.85, 64)).rotateX(-Math.PI / 2),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x162234, roughness: 0.52, metalness: 0.22 })),
    );
    trackRing.position.y = 0.015;
    trackRing.receiveShadow = true;
    scene.add(trackRing);

    // Center Hero Christmas Tree with Golden Garland, Gifts & Spinning Star
    const treeGroup = new THREE.Group();
    const trunk = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.2, 0.28, 0.8, 12)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.88 })),
    );
    trunk.position.y = 0.4;
    treeGroup.add(trunk);

    const pineMatDark = trackMat(new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.68 }));
    const pineMatBright = trackMat(new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.62 }));
    const snowFrostMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xbae6fd, emissiveIntensity: 0.14, roughness: 0.4 }),
    );

    const tiers = [
      { r: 1.45, h: 1.45, y: 1.25, mat: pineMatDark },
      { r: 1.15, h: 1.32, y: 2.08, mat: pineMatBright },
      { r: 0.84, h: 1.12, y: 2.84, mat: pineMatDark },
      { r: 0.52, h: 0.86, y: 3.48, mat: pineMatBright },
    ];
    for (const tier of tiers) {
      const cone = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(tier.r, tier.h, 16)), tier.mat);
      cone.position.y = tier.y;
      cone.castShadow = !isSoftwareGl;
      const cap = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(tier.r * 0.62, tier.h * 0.42, 16)), snowFrostMat);
      cap.position.y = tier.y + tier.h * 0.31;
      treeGroup.add(cone, cap);
    }

    // Glowing spiral ribbon around tree
    const spiralPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 48; i++) {
      const t = i / 48;
      const ang = t * Math.PI * 6.5;
      const r = THREE.MathUtils.lerp(1.42, 0.26, t);
      const y = THREE.MathUtils.lerp(0.7, 3.65, t);
      spiralPts.push(new THREE.Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r));
    }
    const spiralCurve = new THREE.CatmullRomCurve3(spiralPts);
    const garlandMesh = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(spiralCurve, 64, 0.045, 8, false)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 1.3 })),
    );
    treeGroup.add(garlandMesh);

    const baubleGeo = trackGeo(new THREE.SphereGeometry(0.095, 10, 10));
    const baubleColors = [0xef4444, 0xfbbf24, 0x38bdf8, 0xf43f5e];
    const baubleMats = baubleColors.map((hex) =>
      trackMat(new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.65, roughness: 0.2 })),
    );
    for (let i = 0; i < 18; i++) {
      const t = 0.08 + (i / 18) * 0.82;
      const ang = i * 2.35;
      const rad = THREE.MathUtils.lerp(1.36, 0.35, t);
      const b = new THREE.Mesh(baubleGeo, baubleMats[i % baubleMats.length]);
      b.position.set(Math.cos(ang) * rad, THREE.MathUtils.lerp(0.8, 3.55, t), Math.sin(ang) * rad);
      treeGroup.add(b);
    }

    const topperStar = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(0.28, 0)),
      trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          emissive: 0xfbbf24,
          emissiveIntensity: 1.6,
          roughness: 0.15,
        }),
      ),
    );
    topperStar.position.y = 4.12;
    treeGroup.add(topperStar);

    // Wrapped gifts nestled around the base of the tree
    const giftDefs = [
      { x: 0.92, z: 0.62, s: 0.44, c: 0xdc2626 },
      { x: -0.96, z: 0.48, s: 0.38, c: 0x16a34a },
      { x: 0.35, z: -1.04, s: 0.48, c: 0x2563eb },
      { x: -0.62, z: -0.82, s: 0.34, c: 0xd97706 },
    ];
    const giftRibbonMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.7, roughness: 0.25 }));
    for (const gd of giftDefs) {
      const box = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(gd.s, gd.s * 0.82, gd.s)),
        trackMat(new THREE.MeshStandardMaterial({ color: gd.c, roughness: 0.35 })),
      );
      box.position.set(gd.x, gd.s * 0.41, gd.z);
      box.rotation.y = gd.x * 0.7;
      box.castShadow = !isSoftwareGl;
      const rib = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(gd.s * 1.05, gd.s * 0.85, gd.s * 0.18)), giftRibbonMat);
      box.add(rib);
      treeGroup.add(box);
    }

    scene.add(treeGroup);

    // Miniature Demo Car Orbiting the Ring & Emitting Door 24 Snow + Mini Christmas Tree Trail!
    const demoRig: CarRig = buildCarRig({
      carModel,
      paintColor,
      customization: { livery: 'none', rimFinish: 'titanium', underglowColor: '#38bdf8', trailEffect: 'aurora_holiday' },
      isSoftwareGl,
    });
    demoRig.root.scale.setScalar(0.36);
    scene.add(demoRig.root);

    // Instanced Snow Trail + Pop-Up Mini Christmas Trees along the Showcase Ring
    const trailTreeCount = 12;
    const trailSnowCount = 48;

    const miniTrunkInst = new THREE.InstancedMesh(
      trackGeo(new THREE.CylinderGeometry(0.03, 0.04, 0.14, 6)).translate(0, 0.07, 0),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.85 })),
      trailTreeCount,
    );
    const miniPineInst = new THREE.InstancedMesh(
      trackGeo(new THREE.ConeGeometry(0.18, 0.44, 8)).translate(0, 0.34, 0),
      pineMatBright,
      trailTreeCount,
    );
    const miniStarInst = new THREE.InstancedMesh(
      trackGeo(new THREE.OctahedronGeometry(0.055, 0)).translate(0, 0.6, 0),
      trackMat(new THREE.MeshBasicMaterial({ color: 0xfacc15 })),
      trailTreeCount,
    );
    const miniSnowInst = new THREE.InstancedMesh(
      trackGeo(new THREE.IcosahedronGeometry(0.085, 0)),
      snowFrostMat,
      trailSnowCount,
    );
    for (const im of [miniTrunkInst, miniPineInst, miniStarInst, miniSnowInst]) {
      im.frustumCulled = false;
      scene.add(im);
    }

    // Falling Ambient Snowflakes
    const snowCount = isSoftwareGl ? 90 : 180;
    const snowPos = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      snowPos[i * 3] = (Math.random() - 0.5) * 14;
      snowPos[i * 3 + 1] = Math.random() * 8;
      snowPos[i * 3 + 2] = (Math.random() - 0.5) * 14;
    }
    const snowGeo = trackGeo(new THREE.BufferGeometry());
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    const snowPts = new THREE.Points(
      snowGeo,
      trackMat(new THREE.PointsMaterial({ color: 0xffffff, size: 0.085, transparent: true, opacity: 0.82 })),
    );
    scene.add(snowPts);

    let disposed = false;
    let frameId = 0;
    let cancelPendingFrame: (() => void) | null = null;
    const clock = new THREE.Clock();
    let orbitAngle = 0;

    const updateScene = (dt: number) => {
      orbitAngle += dt * 1.15;
      const orbitR = 3.16;
      const carX = Math.cos(orbitAngle) * orbitR;
      const carZ = Math.sin(orbitAngle) * orbitR;
      demoRig.root.position.set(carX, 0.02, carZ);
      // Forward tangent (-Z in car local space points forward)
      demoRig.root.rotation.set(0, -orbitAngle, 0);
      demoRig.updateVisuals({
        dt,
        speed: 22,
        steerAngle: -0.22,
        pitch: 0,
        roll: 0,
        bounceY: 0,
        nitroActive: trailEquipped || trailUnlocked,
        shieldActive: false,
        braking: false,
        spinning: false,
      });

      topperStar.rotation.y += dt * 1.8;

      // Update mini pop-up trail Christmas trees trailing behind the orbiting car
      for (let i = 0; i < trailTreeCount; i++) {
        const lag = 0.34 + i * 0.24;
        const a = orbitAngle - lag;
        const lifeFrac = 1 - i / trailTreeCount;
        const popScale = i === 0 ? 0.95 : lifeFrac < 0.2 ? lifeFrac / 0.2 : 1;
        const radialOffset = (i % 2 === 0 ? -0.32 : 0.32) + Math.sin(i * 1.7) * 0.06;
        const r = orbitR + radialOffset;
        _dummy.position.set(Math.cos(a) * r, 0.015, Math.sin(a) * r);
        _dummy.rotation.set(0, a * 2, 0);
        _dummy.scale.setScalar(Math.max(0.01, popScale * 0.92));
        _dummy.updateMatrix();
        miniTrunkInst.setMatrixAt(i, _dummy.matrix);
        miniPineInst.setMatrixAt(i, _dummy.matrix);
        miniStarInst.setMatrixAt(i, _dummy.matrix);
      }
      miniTrunkInst.instanceMatrix.needsUpdate = true;
      miniPineInst.instanceMatrix.needsUpdate = true;
      miniStarInst.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < trailSnowCount; i++) {
        const lag = 0.2 + (i / trailSnowCount) * 2.4;
        const a = orbitAngle - lag;
        const age = i / trailSnowCount;
        const spread = ((i % 5) - 2) * 0.14;
        const lift = Math.sin(age * Math.PI) * 0.38;
        _dummy.position.set(Math.cos(a) * (orbitR + spread), 0.08 + lift, Math.sin(a) * (orbitR + spread));
        _dummy.rotation.set(i, a, 0);
        _dummy.scale.setScalar((1 - age * 0.78) * 1.15);
        _dummy.updateMatrix();
        miniSnowInst.setMatrixAt(i, _dummy.matrix);
      }
      miniSnowInst.instanceMatrix.needsUpdate = true;

      // Falling snow
      const arr = snowGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < snowCount; i++) {
        arr[i * 3 + 1] -= dt * 1.25;
        if (arr[i * 3 + 1] < 0) arr[i * 3 + 1] = 7.8;
      }
      snowGeo.attributes.position.needsUpdate = true;
    };

    const handleResize = () => {
      const cw = container.clientWidth || 380;
      const ch = container.clientHeight || 300;
      if (cw <= 0 || ch <= 0) return;
      camera.aspect = cw / ch;
      camera.updateProjectionMatrix();
      renderer.setSize(cw, ch);
    };
    window.addEventListener('resize', handleResize);

    updateScene(0.016);

    if (!isSoftwareGl) {
      const tick = () => {
        if (disposed) return;
        const dt = Math.min(clock.getDelta(), 0.05);
        updateScene(dt);
        controls.update();
        renderer.render(scene, camera);
        frameId = requestAnimationFrame(tick);
      };
      frameId = requestAnimationFrame(tick);
    } else {
      const renderSw = () => {
        if (disposed) return;
        cancelPendingFrame?.();
        updateScene(0.03);
        controls.update();
        renderer.render(scene, camera);
        cancelPendingFrame = scheduleSoftwareFrame(renderer, () => {
          cancelPendingFrame = null;
        });
      };
      renderSw();
      controls.addEventListener('change', renderSw);
      softwareChangeHandler = renderSw;
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      cancelPendingFrame?.();
      cancelPendingFrame = null;
      if (softwareChangeHandler) {
        controls.removeEventListener('change', softwareChangeHandler);
        softwareChangeHandler = null;
      }
      window.removeEventListener('resize', handleResize);
      controls.dispose();
      demoRig.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      if (envTexture) envTexture.dispose();
      scene.environment = null;
      cleanupGl();
      disposeRenderer(renderer);
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [carModel, paintColor, trailUnlocked, trailEquipped]);

  if (contextLost) {
    return (
      <div className="w-full h-full min-h-[260px] rounded-xl bg-[#07080d] border border-[#eef0f5]/12 flex flex-col items-center justify-center p-5 text-center">
        <TreePine className="w-10 h-10 text-[#a1a7b3] mb-2" strokeWidth={1.75} />
        <div className="text-sm font-semibold text-[#eef0f5]">Door #24 Christmas snow &amp; tree trail</div>
        <div className="text-xs text-[#a1a7b3] mt-1">Powdery winter snow plume with pop-up mini Christmas trees</div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full min-h-[260px] rounded-xl overflow-hidden border border-[#eef0f5]/12 bg-[#07080d]">
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
      <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2 rounded-md bg-[#0b0d14]/90 border border-[#eef0f5]/12 px-2.5 py-1 text-[10px] font-medium text-[#a1a7b3]">
        Door #24 live 3D preview
      </div>
      <div className="pointer-events-none absolute bottom-2.5 right-3 text-[10px] font-medium text-[#a1a7b3]">
        Drag to orbit 360°
      </div>
    </div>
  );
};
