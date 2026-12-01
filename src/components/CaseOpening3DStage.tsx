import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createConfiguredRenderer, scheduleSoftwareFrame } from '../game/glUtils';

export type CaseRarity = 'common' | 'rare' | 'epic' | 'legendary';

interface CaseOpening3DStageProps {
  caseId: string;
  rarity: CaseRarity;
  onAnimationComplete: () => void;
}

const RARITY_HEX: Record<CaseRarity, number> = {
  common: 0x94a3b8,
  rare: 0x38bdf8,
  epic: 0xa855f7,
  legendary: 0xf59e0b,
};

const CASE_BODY_HEX: Record<string, number> = {
  standard: 0x1e293b,
  neon: 0x162238,
  sovereign: 0x261d14,
};

const CASE_TRIM_HEX: Record<string, number> = {
  standard: 0xff3b1f,
  neon: 0x00e5ff,
  sovereign: 0xf59e0b,
};

export const CaseOpening3DStage: React.FC<CaseOpening3DStageProps> = ({
  caseId,
  rarity,
  onAnimationComplete,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onAnimationComplete);
  onCompleteRef.current = onAnimationComplete;
  const [fallbackActive, setFallbackActive] = useState(false);

  useEffect(() => {
    completedRef.current = false;
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const totalDuration = prefersReducedMotion ? 0.35 : 1.35;

    let disposed = false;
    let frameId = 0;
    let cancelPendingFrame: (() => void) | null = null;
    let envTexture: THREE.Texture | null = null;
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

    let glSetup: ReturnType<typeof createConfiguredRenderer> | null = null;
    try {
      glSetup = createConfiguredRenderer(container);
    } catch {
      setFallbackActive(true);
      const timer = window.setTimeout(() => {
        if (!completedRef.current) {
          completedRef.current = true;
          onCompleteRef.current();
        }
      }, totalDuration * 1000);
      return () => window.clearTimeout(timer);
    }

    const { renderer, isSoftwareGl, cleanup: cleanupGl } = glSetup;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060910);
    scene.fog = new THREE.FogExp2(0x060910, 0.045);

    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTexture;
      pmrem.dispose();
    } catch {
      envTexture = null;
    }

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 240;
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
    camera.position.set(0, 2.35, 5.4);
    camera.lookAt(0, 0.72, 0);

    // 3-point warm/cool studio lighting + crate interior core light
    const hemi = new THREE.HemisphereLight(0x88b4ff, 0x1b1526, 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffe7cc, 2.1);
    keyLight.position.set(4.5, 7.5, 5.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(CASE_TRIM_HEX[caseId] ?? 0x38bdf8, 1.25);
    rimLight.position.set(-5.0, 3.2, -4.5);
    scene.add(rimLight);

    const rarityColor = RARITY_HEX[rarity];
    const coreLight = new THREE.PointLight(rarityColor, 0, 9, 1.5);
    coreLight.position.set(0, 1.05, 0.25);
    scene.add(coreLight);

    // Pedestal floor + contact shadow disc (offset Y >= 0.02 + polygonOffset to prevent z-fighting)
    const floorMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0b101b,
        roughness: 0.75,
        metalness: 0.25,
      }),
    );
    const floor = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(9, 48)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const padRingMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: CASE_TRIM_HEX[caseId] ?? 0xff3b1f,
        emissive: CASE_TRIM_HEX[caseId] ?? 0xff3b1f,
        emissiveIntensity: 1.15,
        roughness: 0.28,
        metalness: 0.75,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    const padRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(1.48, 1.62, 48)), padRingMat);
    padRing.rotation.x = -Math.PI / 2;
    padRing.position.y = 0.025;
    scene.add(padRing);

    const shadowMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    const contactShadow = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(1.35, 32)), shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.03;
    scene.add(contactShadow);

    // Composite 10-part 3D Apex Loot Crate
    const crateGroup = new THREE.Group();
    scene.add(crateGroup);

    const bodyColor = CASE_BODY_HEX[caseId] ?? 0x1e293b;
    const trimColor = CASE_TRIM_HEX[caseId] ?? 0xff3b1f;

    const armorMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: bodyColor,
        roughness: 0.52,
        metalness: 0.45,
      }),
    );
    const darkMetalMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0d121c,
        roughness: 0.35,
        metalness: 0.85,
      }),
    );
    const brushedMetalMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x94a3b8,
        roughness: 0.22,
        metalness: 0.92,
        clearcoat: 0.5,
      }),
    );
    const neonTrimMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: trimColor,
        emissive: trimColor,
        emissiveIntensity: 1.8,
        roughness: 0.2,
      }),
    );

    // 1. Heavy beveled base plinth
    const plinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.15, 0.16, 1.52)), darkMetalMat);
    plinth.position.y = 0.08;
    plinth.castShadow = !isSoftwareGl;
    plinth.receiveShadow = true;
    crateGroup.add(plinth);

    // 2. Main lower hull + inner bay cavity walls
    const lowerHull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.96, 0.78, 1.36)), armorMat);
    lowerHull.position.y = 0.54;
    lowerHull.castShadow = !isSoftwareGl;
    crateGroup.add(lowerHull);

    // 3. Recessed neon energy belt around mid-chassis
    const waistBand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.01, 0.09, 1.41)), neonTrimMat);
    waistBand.position.y = 0.84;
    crateGroup.add(waistBand);

    // 4. Four titanium corner armor pillars
    const cornerGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.92, 0.18));
    const corners: Array<[number, number]> = [
      [-0.94, -0.64],
      [0.94, -0.64],
      [-0.94, 0.64],
      [0.94, 0.64],
    ];
    for (const [cx, cz] of corners) {
      const col = new THREE.Mesh(cornerGeo, brushedMetalMat);
      col.position.set(cx, 0.5, cz);
      col.castShadow = !isSoftwareGl;
      crateGroup.add(col);
    }

    // 5. Two articulated front latches (pivot outward when unlocking)
    const latchGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.3, 0.09));
    const latchL = new THREE.Mesh(latchGeo, brushedMetalMat);
    latchL.position.set(-0.46, 0.86, 0.72);
    const latchR = new THREE.Mesh(latchGeo, brushedMetalMat);
    latchR.position.set(0.46, 0.86, 0.72);
    crateGroup.add(latchL, latchR);

    // 6. Articulated hinged top lid (pivots at back edge z = -0.68, y = 0.95)
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.95, -0.68);
    crateGroup.add(lidPivot);

    const lidMain = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.02, 0.28, 1.42)), armorMat);
    lidMain.position.set(0, 0.14, 0.68);
    lidMain.castShadow = !isSoftwareGl;
    lidPivot.add(lidMain);

    const lidCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.56, 0.12, 1.04)), darkMetalMat);
    lidCap.position.set(0, 0.32, 0.68);
    lidPivot.add(lidCap);

    const lidNeonBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.36, 0.05, 0.14)), neonTrimMat);
    lidNeonBar.position.set(0, 0.39, 0.68);
    lidPivot.add(lidNeonBar);

    // 7. Interior rarity crystal core + holographic cage + vertical beam
    const coreGroup = new THREE.Group();
    coreGroup.position.set(0, 0.65, 0);
    coreGroup.scale.setScalar(0.01);
    crateGroup.add(coreGroup);

    const crystalMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: rarityColor,
        emissive: rarityColor,
        emissiveIntensity: 2.2,
        roughness: 0.12,
        metalness: 0.25,
      }),
    );
    const crystalCore = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.4, 0)), crystalMat);
    coreGroup.add(crystalCore);

    const cageMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        wireframe: true,
        transparent: true,
        opacity: 0.55,
      }),
    );
    const crystalCage = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(0.56, 0)), cageMat);
    coreGroup.add(crystalCage);

    const beamMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: rarityColor,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    const beamMesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.72, 3.6, 20, 1, true)), beamMat);
    beamMesh.position.y = 1.75;
    crateGroup.add(beamMesh);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const handleResize = () => {
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 240;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    const clock = new THREE.Clock();
    let elapsed = 0;

    // Initial drop height
    crateGroup.position.y = prefersReducedMotion ? 0 : 1.75;
    crateGroup.rotation.y = prefersReducedMotion ? 0.32 : -0.45;

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      elapsed += dt;
      const p = Math.min(1, elapsed / totalDuration);

      // Phase 1 (0..0.34): Drop onto pad + anticipation shake
      const dropEnd = 0.32;
      const latchEnd = 0.56;

      const targetY = p < dropEnd ? THREE.MathUtils.lerp(1.5, 0, Math.min(1, p / dropEnd) ** 2) : 0;
      crateGroup.position.y = THREE.MathUtils.damp(crateGroup.position.y, targetY, 18, dt);
      crateGroup.rotation.y = THREE.MathUtils.damp(crateGroup.rotation.y, 0.34, 6.5, dt);

      // Shake right before opening
      if (p >= dropEnd && p < latchEnd) {
        const shakeAmp = 0.045 * Math.sin(((p - dropEnd) / (latchEnd - dropEnd)) * Math.PI);
        crateGroup.rotation.z = Math.sin(elapsed * 48) * shakeAmp;
      } else {
        crateGroup.rotation.z = THREE.MathUtils.damp(crateGroup.rotation.z, 0, 14, dt);
      }

      // Phase 2 (0.38..1.0): Latches pop & lid springs open
      const opened = p >= 0.4;
      const targetLatchRotX = opened ? 1.15 : 0;
      const targetLatchZ = opened ? 0.88 : 0.72;
      latchL.rotation.x = THREE.MathUtils.damp(latchL.rotation.x, targetLatchRotX, 16, dt);
      latchR.rotation.x = THREE.MathUtils.damp(latchR.rotation.x, targetLatchRotX, 16, dt);
      latchL.position.z = THREE.MathUtils.damp(latchL.position.z, targetLatchZ, 16, dt);
      latchR.position.z = THREE.MathUtils.damp(latchR.position.z, targetLatchZ, 16, dt);

      const targetLidAngle = opened ? -1.85 : 0;
      lidPivot.rotation.x = THREE.MathUtils.damp(lidPivot.rotation.x, targetLidAngle, 10.5, dt);

      // Phase 3 (0.48..1.0): Rarity energy core rises & light beam flares
      const revealed = p >= 0.48;
      const targetCoreY = revealed ? 1.48 + Math.sin(elapsed * 5.2) * 0.05 : 0.65;
      const targetCoreScale = revealed ? 1.0 : 0.01;
      coreGroup.position.y = THREE.MathUtils.damp(coreGroup.position.y, targetCoreY, 9.5, dt);
      const nextScale = THREE.MathUtils.damp(coreGroup.scale.x, targetCoreScale, 11, dt);
      coreGroup.scale.setScalar(nextScale);
      crystalCore.rotation.y += dt * 3.4;
      crystalCage.rotation.y -= dt * 2.1;
      crystalCage.rotation.x += dt * 1.3;

      const targetLight = revealed ? 5.5 : 0;
      coreLight.intensity = THREE.MathUtils.damp(coreLight.intensity, targetLight, 10, dt);
      beamMat.opacity = THREE.MathUtils.damp(beamMat.opacity, revealed ? 0.24 : 0, 9, dt);
      beamMesh.rotation.y += dt * 1.4;

      // Subtle camera push-in during reveal
      const targetCamZ = revealed ? 4.85 : 5.4;
      const targetCamY = revealed ? 2.15 : 2.35;
      camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamZ, 5, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamY, 5, dt);
      camera.lookAt(0, revealed ? 0.92 : 0.72, 0);

      renderer.render(scene, camera);

      if (p >= 1 && !completedRef.current) {
        completedRef.current = true;
        onCompleteRef.current();
        return;
      }

      if (isSoftwareGl) {
        cancelPendingFrame = scheduleSoftwareFrame(renderer, tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      cancelPendingFrame = scheduleSoftwareFrame(renderer, tick);
    } else {
      frameId = window.requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      cancelPendingFrame?.();
      window.removeEventListener('resize', handleResize);
      if (envTexture) {
        envTexture.dispose();
        envTexture = null;
      }
      scene.environment = null;
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      cleanupGl();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [caseId, rarity]);

  if (fallbackActive) {
    return (
      <div className="w-full h-56 rounded-xl bg-[#060910] border border-white/15 flex items-center justify-center">
        <div className="text-xs font-display font-bold tracking-widest uppercase text-amber-300">
          Unlocking Vault Crate...
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-56 rounded-xl overflow-hidden border border-white/15 bg-[#060910]">
      <div ref={mountRef} className="w-full h-full" />
      <div className="pointer-events-none absolute top-2.5 left-3 font-mono text-[10px] uppercase tracking-widest text-slate-300/85">
        3D Crate Unsealing
      </div>
    </div>
  );
};
