import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createConfiguredRenderer, disposeRenderer, scheduleSoftwareFrame } from '../game/glUtils';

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

function createChamferedBoxShape(w: number, d: number, chamfer: number): THREE.Shape {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const c = Math.min(chamfer, hw * 0.4, hd * 0.4);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + c, -hd);
  shape.lineTo(hw - c, -hd);
  shape.lineTo(hw, -hd + c);
  shape.lineTo(hw, hd - c);
  shape.lineTo(hw - c, hd);
  shape.lineTo(-hw + c, hd);
  shape.lineTo(-hw, hd - c);
  shape.lineTo(-hw, -hd + c);
  shape.closePath();
  return shape;
}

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

    const keyLight = new THREE.DirectionalLight(0xffe7cc, 2.15);
    keyLight.position.set(4.5, 7.5, 5.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(CASE_TRIM_HEX[caseId] ?? 0x38bdf8, 1.3);
    rimLight.position.set(-5.0, 3.2, -4.5);
    scene.add(rimLight);

    const rarityColor = RARITY_HEX[rarity];
    const coreLight = new THREE.PointLight(rarityColor, 0, 9, 1.5);
    coreLight.position.set(0, 1.05, 0.25);
    scene.add(coreLight);

    // Pedestal floor + contact shadow disc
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
    const padRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(1.48, 1.62, 64)), padRingMat);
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
    const contactShadow = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(1.38, 40)), shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.03;
    scene.add(contactShadow);

    // Composite chamfered 3D Apex Loot Crate
    const crateGroup = new THREE.Group();
    scene.add(crateGroup);

    const bodyColor = CASE_BODY_HEX[caseId] ?? 0x1e293b;
    const trimColor = CASE_TRIM_HEX[caseId] ?? 0xff3b1f;

    const armorMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: bodyColor,
        roughness: 0.42,
        metalness: 0.55,
        clearcoat: 0.45,
        clearcoatRoughness: 0.22,
      }),
    );
    const darkMetalMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0d121c,
        roughness: 0.34,
        metalness: 0.85,
      }),
    );
    const brushedMetalMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x94a3b8,
        roughness: 0.2,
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

    // 1. Chamfered heavy base plinth
    const plinthGeo = trackGeo(
      new THREE.ExtrudeGeometry(createChamferedBoxShape(2.14, 1.52, 0.16), {
        depth: 0.14,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.02,
        bevelSegments: 2,
      }),
    );
    plinthGeo.rotateX(-Math.PI / 2);
    const plinth = new THREE.Mesh(plinthGeo, darkMetalMat);
    plinth.position.y = 0.02;
    plinth.castShadow = !isSoftwareGl;
    plinth.receiveShadow = true;
    crateGroup.add(plinth);

    // 2. Chamfered lower vault hull
    const hullGeo = trackGeo(
      new THREE.ExtrudeGeometry(createChamferedBoxShape(1.94, 1.34, 0.14), {
        depth: 0.72,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.03,
        bevelSegments: 2,
      }),
    );
    hullGeo.rotateX(-Math.PI / 2);
    const lowerHull = new THREE.Mesh(hullGeo, armorMat);
    lowerHull.position.y = 0.17;
    lowerHull.castShadow = !isSoftwareGl;
    lowerHull.receiveShadow = true;
    crateGroup.add(lowerHull);

    // 3. Recessed neon energy seam belt around upper rim
    const beltGeo = trackGeo(
      new THREE.ExtrudeGeometry(createChamferedBoxShape(1.98, 1.38, 0.14), {
        depth: 0.075,
        bevelEnabled: false,
      }),
    );
    beltGeo.rotateX(-Math.PI / 2);
    const waistBand = new THREE.Mesh(beltGeo, neonTrimMat);
    waistBand.position.y = 0.83;
    crateGroup.add(waistBand);

    // 4. Four machined cylindrical/hex titanium corner armor bumpers
    const cornerGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.12, 0.9, 8));
    const corners: Array<[number, number]> = [
      [-0.92, -0.62],
      [0.92, -0.62],
      [-0.92, 0.62],
      [0.92, 0.62],
    ];
    for (const [cx, cz] of corners) {
      const col = new THREE.Mesh(cornerGeo, brushedMetalMat);
      col.position.set(cx, 0.49, cz);
      col.castShadow = !isSoftwareGl;
      crateGroup.add(col);
    }

    // 5. Rear machined hinge knuckles
    const hingeGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.24, 12));
    hingeGeo.rotateZ(Math.PI / 2);
    for (const hx of [-0.55, 0.55]) {
      const hinge = new THREE.Mesh(hingeGeo, brushedMetalMat);
      hinge.position.set(hx, 0.94, -0.68);
      crateGroup.add(hinge);
    }

    // 6. Two articulated chamfered front latches
    const latchGeo = trackGeo(
      new THREE.ExtrudeGeometry(createChamferedBoxShape(0.2, 0.08, 0.03), {
        depth: 0.26,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.012,
        bevelSegments: 2,
      }),
    );
    latchGeo.center();
    const latchL = new THREE.Mesh(latchGeo, brushedMetalMat);
    latchL.position.set(-0.46, 0.86, 0.72);
    const latchR = new THREE.Mesh(latchGeo, brushedMetalMat);
    latchR.position.set(0.46, 0.86, 0.72);
    crateGroup.add(latchL, latchR);

    // 7. Articulated chamfered top lid (pivots at back edge z = -0.68, y = 0.95)
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.95, -0.68);
    crateGroup.add(lidPivot);

    const lidMainGeo = trackGeo(
      new THREE.ExtrudeGeometry(createChamferedBoxShape(2.0, 1.4, 0.15), {
        depth: 0.22,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.03,
        bevelSegments: 2,
      }),
    );
    lidMainGeo.rotateX(-Math.PI / 2);
    const lidMain = new THREE.Mesh(lidMainGeo, armorMat);
    lidMain.position.set(0, 0.02, 0.68);
    lidMain.castShadow = !isSoftwareGl;
    lidPivot.add(lidMain);

    const lidCapGeo = trackGeo(
      new THREE.ExtrudeGeometry(createChamferedBoxShape(1.5, 1.0, 0.12), {
        depth: 0.09,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.02,
        bevelSegments: 2,
      }),
    );
    lidCapGeo.rotateX(-Math.PI / 2);
    const lidCap = new THREE.Mesh(lidCapGeo, darkMetalMat);
    lidCap.position.set(0, 0.27, 0.68);
    lidPivot.add(lidCap);

    const lidNeonBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.24, 0.04, 0.11)), neonTrimMat);
    lidNeonBar.position.set(0, 0.39, 0.68);
    lidPivot.add(lidNeonBar);

    // 8. Interior faceted rarity gem core + smooth counter-rotating gyroscopic rings + light beam
    const coreGroup = new THREE.Group();
    coreGroup.position.set(0, 0.65, 0);
    coreGroup.scale.setScalar(0.01);
    crateGroup.add(coreGroup);

    const crystalMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: rarityColor,
        emissive: rarityColor,
        emissiveIntensity: 1.9,
        roughness: 0.08,
        metalness: 0.15,
        clearcoat: 1.0,
      }),
    );
    const crystalCore = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.36, 0)), crystalMat);
    crystalCore.scale.set(0.88, 1.25, 0.88);
    coreGroup.add(crystalCore);

    const gyroRingMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xe2e8f0,
        emissive: rarityColor,
        emissiveIntensity: 0.5,
        metalness: 0.9,
        roughness: 0.15,
      }),
    );
    const gyroRingA = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.52, 0.022, 14, 52)), gyroRingMat);
    const gyroRingB = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.62, 0.016, 12, 52)), gyroRingMat);
    gyroRingB.rotation.x = Math.PI / 3;
    coreGroup.add(gyroRingA, gyroRingB);

    const beamMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: rarityColor,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    const beamMesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.72, 3.6, 24, 1, true)), beamMat);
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
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    resizeObserver?.observe(container);

    const clock = new THREE.Clock();
    let elapsed = 0;

    crateGroup.position.y = prefersReducedMotion ? 0 : 1.75;
    crateGroup.rotation.y = prefersReducedMotion ? 0.32 : -0.45;

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      elapsed += dt;
      const p = Math.min(1, elapsed / totalDuration);

      const dropEnd = 0.32;
      const latchEnd = 0.56;

      const targetY = p < dropEnd ? THREE.MathUtils.lerp(1.5, 0, Math.min(1, p / dropEnd) ** 2) : 0;
      crateGroup.position.y = THREE.MathUtils.damp(crateGroup.position.y, targetY, 18, dt);
      crateGroup.rotation.y = THREE.MathUtils.damp(crateGroup.rotation.y, 0.34, 6.5, dt);

      if (p >= dropEnd && p < latchEnd) {
        const shakeAmp = 0.045 * Math.sin(((p - dropEnd) / (latchEnd - dropEnd)) * Math.PI);
        crateGroup.rotation.z = Math.sin(elapsed * 48) * shakeAmp;
      } else {
        crateGroup.rotation.z = THREE.MathUtils.damp(crateGroup.rotation.z, 0, 14, dt);
      }

      const opened = p >= 0.4;
      const targetLatchRotX = opened ? 1.15 : 0;
      const targetLatchZ = opened ? 0.88 : 0.72;
      latchL.rotation.x = THREE.MathUtils.damp(latchL.rotation.x, targetLatchRotX, 16, dt);
      latchR.rotation.x = THREE.MathUtils.damp(latchR.rotation.x, targetLatchRotX, 16, dt);
      latchL.position.z = THREE.MathUtils.damp(latchL.position.z, targetLatchZ, 16, dt);
      latchR.position.z = THREE.MathUtils.damp(latchR.position.z, targetLatchZ, 16, dt);

      const targetLidAngle = opened ? -1.85 : 0;
      lidPivot.rotation.x = THREE.MathUtils.damp(lidPivot.rotation.x, targetLidAngle, 10.5, dt);

      const revealed = p >= 0.48;
      const targetCoreY = revealed ? 1.48 + Math.sin(elapsed * 5.2) * 0.05 : 0.65;
      const targetCoreScale = revealed ? 1.0 : 0.01;
      coreGroup.position.y = THREE.MathUtils.damp(coreGroup.position.y, targetCoreY, 9.5, dt);
      const nextScale = THREE.MathUtils.damp(coreGroup.scale.x, targetCoreScale, 11, dt);
      coreGroup.scale.setScalar(nextScale);
      crystalCore.rotation.y += dt * 3.4;
      gyroRingA.rotation.y -= dt * 2.4;
      gyroRingA.rotation.x += dt * 1.4;
      gyroRingB.rotation.z += dt * 2.1;
      gyroRingB.rotation.y += dt * 1.1;

      const targetLight = revealed ? 5.5 : 0;
      coreLight.intensity = THREE.MathUtils.damp(coreLight.intensity, targetLight, 10, dt);
      beamMat.opacity = THREE.MathUtils.damp(beamMat.opacity, revealed ? 0.24 : 0, 9, dt);
      beamMesh.rotation.y += dt * 1.4;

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
      resizeObserver?.disconnect();
      if (envTexture) {
        envTexture.dispose();
        envTexture = null;
      }
      scene.environment = null;
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      cleanupGl();
      disposeRenderer(renderer);
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [caseId, rarity]);

  if (fallbackActive) {
    return (
      <div className="w-full h-56 rounded-xl bg-[#07080d] border border-[#eef0f5]/12 flex items-center justify-center">
        <div className="text-xs font-display font-semibold text-amber-300">
          Unlocking vault crate
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-56 rounded-xl overflow-hidden border border-[#eef0f5]/12 bg-[#07080d]">
      <div ref={mountRef} className="w-full h-full" />
      <div className="pointer-events-none absolute top-2.5 left-3 font-mono text-[10px] text-[#a1a7b3]">
        3D crate unsealing
      </div>
    </div>
  );
};
