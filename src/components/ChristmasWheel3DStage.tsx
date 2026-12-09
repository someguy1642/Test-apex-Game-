import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildCarRig, type CarRig } from '../game/carMesh';
import { createConfiguredRenderer, disposeRenderer, scheduleSoftwareFrame } from '../game/glUtils';

export interface WheelSegmentMeta {
  index: number;
  label: string;
  shortLabel: string;
  color: string;
  accent: string;
  textColor: string;
  hex: number;
}

export const CHRISTMAS_WHEEL_SEGMENTS: WheelSegmentMeta[] = [
  {
    index: 0,
    label: 'Crimson Noel Sleigh #/359 (0.01%)',
    shortLabel: 'SLEIGH #/359',
    color: '#b91c1c',
    accent: '#fbbf24',
    textColor: '#fef08a',
    hex: 0xfbbf24,
  },
  {
    index: 1,
    label: '+126 CR Festive Jackpot',
    shortLabel: '+126 CR',
    color: '#d97706',
    accent: '#fde68a',
    textColor: '#ffffff',
    hex: 0xf59e0b,
  },
  {
    index: 2,
    label: 'Candy Cane Paint',
    shortLabel: 'CANDY PAINT',
    color: '#9f1239',
    accent: '#fda4af',
    textColor: '#ffffff',
    hex: 0xf43f5e,
  },
  {
    index: 3,
    label: '+63 CR Holiday Purse',
    shortLabel: '+63 CR',
    color: '#0369a1',
    accent: '#7dd3fc',
    textColor: '#ffffff',
    hex: 0x38bdf8,
  },
  {
    index: 4,
    label: 'Frostbite Mint Paint',
    shortLabel: 'MINT PAINT',
    color: '#0f766e',
    accent: '#5eead4',
    textColor: '#ffffff',
    hex: 0x2dd4bf,
  },
  {
    index: 5,
    label: '+38 CR Pit Stipend',
    shortLabel: '+38 CR',
    color: '#1d4ed8',
    accent: '#93c5fd',
    textColor: '#ffffff',
    hex: 0x60a5fa,
  },
  {
    index: 6,
    label: 'Noel Gold Underglow',
    shortLabel: 'GOLD GLOW',
    color: '#6d28d9',
    accent: '#fcd34d',
    textColor: '#fef3c7',
    hex: 0xa855f7,
  },
  {
    index: 7,
    label: '+19 CR Holiday Cash',
    shortLabel: '+19 CR',
    color: '#047857',
    accent: '#6ee7b7',
    textColor: '#ffffff',
    hex: 0x10b981,
  },
];

export interface WheelSpinCommand {
  spinId: number;
  targetSegment: number;
  fast?: boolean;
}

interface ChristmasWheel3DStageProps {
  spinCommand: WheelSpinCommand | null;
  skipSignal?: number;
  wheelUnlocked: boolean;
  lastWonSegment: number | null;
  onPegTick?: () => void;
  onSpinComplete: (spinId: number) => void;
}

function createWheelFaceTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;
  const outerR = size * 0.485;
  const innerR = size * 0.195;
  const segCount = CHRISTMAS_WHEEL_SEGMENTS.length;
  const sliceAngle = (Math.PI * 2) / segCount;

  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = '#090d16';
  ctx.beginPath();
  ctx.arc(cx, cy, outerR + 24, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < segCount; i++) {
    const seg = CHRISTMAS_WHEEL_SEGMENTS[i];
    const centerA = -Math.PI / 2 + i * sliceAngle;
    const startA = centerA - sliceAngle / 2;
    const endA = centerA + sliceAngle / 2;

    const grad = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.24, seg.color);
    grad.addColorStop(0.85, seg.color);
    grad.addColorStop(1, '#0b1220');

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, outerR, startA, endA);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Subtle inner bevel arc on each wedge
    ctx.beginPath();
    ctx.arc(cx, cy, outerR - 26, startA + 0.02, endA - 0.02);
    ctx.strokeStyle = i === 0 ? '#fbbf24' : 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = i === 0 ? 24 : 8;
    ctx.stroke();

    // Crisp metallic divider spoke line
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(startA) * outerR, cy + Math.sin(startA) * outerR);
    ctx.strokeStyle = 'rgba(253, 230, 138, 0.9)';
    ctx.lineWidth = 10;
    ctx.stroke();

    // Crisp radial label aligned cleanly to read at 12 o'clock
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(centerA + Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.font =
      i === 0
        ? '900 64px "Oxanium", system-ui, -apple-system, sans-serif'
        : '800 60px "Oxanium", system-ui, -apple-system, sans-serif';
    ctx.fillText(seg.shortLabel, 0, -outerR * 0.72 + 4);

    ctx.fillStyle = seg.textColor;
    ctx.fillText(seg.shortLabel, 0, -outerR * 0.72);

    ctx.fillStyle = seg.accent;
    ctx.font = '700 38px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(i === 0 ? '★ GRAND PRIZE ★' : 'HOLIDAY SPIN', 0, -outerR * 0.54);
    ctx.restore();
  }

  // Brushed center plate ring
  ctx.beginPath();
  ctx.arc(cx, cy, innerR + 24, 0, Math.PI * 2);
  ctx.fillStyle = '#0b101b';
  ctx.fill();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 16;
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

function createSparkleTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.3, 'rgba(255, 240, 190, 0.9)');
  g.addColorStop(0.7, 'rgba(255, 180, 60, 0.25)');
  g.addColorStop(1, 'rgba(255, 180, 60, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const ChristmasWheel3DStage: React.FC<ChristmasWheel3DStageProps> = ({
  spinCommand,
  skipSignal = 0,
  wheelUnlocked,
  lastWonSegment,
  onPegTick,
  onSpinComplete,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [fallbackActive, setFallbackActive] = useState(false);

  const onPegTickRef = useRef(onPegTick);
  onPegTickRef.current = onPegTick;
  const onSpinCompleteRef = useRef(onSpinComplete);
  onSpinCompleteRef.current = onSpinComplete;
  const unlockedRef = useRef(wheelUnlocked);
  unlockedRef.current = wheelUnlocked;
  const lastWonRef = useRef<number | null>(lastWonSegment);
  lastWonRef.current = lastWonSegment;

  const pendingSpinRef = useRef<WheelSpinCommand | null>(null);
  const handledSpinIdRef = useRef<number>(0);
  const skipRequestedRef = useRef<boolean>(false);
  const prevSkipSignalRef = useRef<number>(skipSignal);

  useEffect(() => {
    if (spinCommand && spinCommand.spinId !== handledSpinIdRef.current) {
      pendingSpinRef.current = spinCommand;
      skipRequestedRef.current = false;
    }
  }, [spinCommand]);

  useEffect(() => {
    if (skipSignal !== prevSkipSignalRef.current) {
      prevSkipSignalRef.current = skipSignal;
      skipRequestedRef.current = true;
    }
  }, [skipSignal]);

  // Fallback timer if WebGL cannot start
  useEffect(() => {
    if (!fallbackActive || !spinCommand) return;
    const delay = spinCommand.fast ? 800 : 2200;
    const timer = window.setTimeout(() => {
      onSpinCompleteRef.current(spinCommand.spinId);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [fallbackActive, spinCommand]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let disposed = false;
    let frameId = 0;
    let cancelPendingFrame: (() => void) | null = null;
    let envTexture: THREE.Texture | null = null;
    let sleighRig: CarRig | null = null;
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

    let glSetup: ReturnType<typeof createConfiguredRenderer> | null = null;
    try {
      glSetup = createConfiguredRenderer(container);
    } catch {
      setFallbackActive(true);
      return;
    }

    const { renderer, isSoftwareGl, cleanup: cleanupGl } = glSetup;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070a12);
    scene.fog = new THREE.FogExp2(0x070a12, 0.042);

    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTexture;
      pmrem.dispose();
    } catch {
      envTexture = null;
    }

    const width = container.clientWidth || 520;
    const height = container.clientHeight || 300;
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 80);
    camera.position.set(0, 2.55, 5.75);
    camera.lookAt(0, 1.56, 0);

    // 3-point festive studio lighting + celebratory burst light
    const hemi = new THREE.HemisphereLight(0xa5d8ff, 0x26121b, 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffe8c8, 2.25);
    keyLight.position.set(4.5, 8.0, 5.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const crimsonRim = new THREE.DirectionalLight(0xff3b5c, 1.4);
    crimsonRim.position.set(-5.2, 3.6, -3.5);
    scene.add(crimsonRim);

    const auroraRim = new THREE.DirectionalLight(0x38bdf8, 1.15);
    auroraRim.position.set(5.2, 3.0, -3.8);
    scene.add(auroraRim);

    const prizeSpot = new THREE.PointLight(0xfbbf24, 2.6, 10, 1.6);
    prizeSpot.position.set(0, 2.6, 2.2);
    scene.add(prizeSpot);

    // Pedestal floor & contact grounding
    const floorMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0b101b,
        roughness: 0.72,
        metalness: 0.3,
      }),
    );
    const floor = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(10, 64)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const floorRingMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xd97706,
        emissiveIntensity: 1.25,
        roughness: 0.25,
        metalness: 0.85,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    const floorRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(1.72, 1.85, 64)), floorRingMat);
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = 0.025;
    scene.add(floorRing);

    // Precision Stepped Pedestal & Twin-Strut Y-Yoke Rear Cradle
    const brushedGoldMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xf59e0b,
        metalness: 0.94,
        roughness: 0.16,
        clearcoat: 0.65,
      }),
    );
    const darkChassisMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x111827,
        metalness: 0.82,
        roughness: 0.28,
        clearcoat: 0.35,
      }),
    );
    const crimsonVelvetMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xb91c1c,
        metalness: 0.35,
        roughness: 0.3,
        clearcoat: 0.75,
      }),
    );

    const standGroup = new THREE.Group();
    scene.add(standGroup);

    // Tiered circular base plinth
    const baseLower = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.52, 1.68, 0.14, 56)), darkChassisMat);
    baseLower.position.y = 0.07;
    baseLower.receiveShadow = true;
    standGroup.add(baseLower);

    const baseUpper = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.18, 1.38, 0.12, 48)), darkChassisMat);
    baseUpper.position.y = 0.2;
    baseUpper.receiveShadow = true;
    standGroup.add(baseUpper);

    const baseTrim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.48, 0.036, 14, 64)), brushedGoldMat);
    baseTrim.rotation.x = Math.PI / 2;
    baseTrim.position.y = 0.15;
    standGroup.add(baseTrim);

    // Twin angled Y-yoke rear support pillars cradling the axle hub cleanly
    const yokeMount = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.46, 0.56, 0.16, 32)), darkChassisMat);
    yokeMount.position.set(0, 0.3, -0.45);
    standGroup.add(yokeMount);

    const strutGeo = trackGeo(new THREE.CylinderGeometry(0.085, 0.115, 1.56, 16));
    for (const side of [-1, 1]) {
      const strut = new THREE.Mesh(strutGeo, darkChassisMat);
      strut.position.set(side * 0.24, 0.98, -0.34);
      strut.rotation.z = side * 0.15;
      strut.rotation.x = 0.16;
      strut.castShadow = !isSoftwareGl;
      standGroup.add(strut);

      const collar = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.11, 0.022, 10, 24)), brushedGoldMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(side * 0.33, 0.38, -0.45);
      standGroup.add(collar);
    }

    const rearAxleHousing = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.28, 0.3, 0.32, 28)),
      brushedGoldMat,
    );
    rearAxleHousing.rotation.x = Math.PI / 2 - 0.38;
    rearAxleHousing.position.set(0, 1.72, -0.2);
    standGroup.add(rearAxleHousing);

    // Tilted Wheel Assembly (tilted 22° upward for crisp 3D depth)
    const wheelTiltPivot = new THREE.Group();
    wheelTiltPivot.position.set(0, 1.72, 0.05);
    wheelTiltPivot.rotation.x = -0.38;
    scene.add(wheelTiltPivot);

    const wheelSpinGroup = new THREE.Group();
    wheelTiltPivot.add(wheelSpinGroup);

    const wheelRadius = 1.62;
    const wheelTex = trackTex(createWheelFaceTexture(renderer.capabilities.getMaxAnisotropy()));

    // 1. High-segment backing drum
    const drumGeo = trackGeo(new THREE.CylinderGeometry(wheelRadius + 0.02, wheelRadius + 0.05, 0.24, 80));
    drumGeo.rotateX(Math.PI / 2);
    const drumMesh = new THREE.Mesh(drumGeo, darkChassisMat);
    drumMesh.position.z = -0.12;
    drumMesh.castShadow = !isSoftwareGl;
    wheelSpinGroup.add(drumMesh);

    // 2. Crimson outer bevel ring
    const crimsonBevel = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(wheelRadius + 0.04, 0.082, 18, 96)),
      crimsonVelvetMat,
    );
    crimsonBevel.position.z = 0.02;
    wheelSpinGroup.add(crimsonBevel);

    // 3. Gold inner trim ring
    const goldRim = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(wheelRadius - 0.02, 0.036, 14, 96)),
      brushedGoldMat,
    );
    goldRim.position.z = 0.04;
    wheelSpinGroup.add(goldRim);

    // 4. High-res 2048px 8-segment textured face disc
    const faceMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: wheelTex,
        roughness: 0.32,
        metalness: 0.14,
      }),
    );
    const faceDisc = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(wheelRadius - 0.02, 80)), faceMat);
    faceDisc.position.z = 0.025;
    wheelSpinGroup.add(faceDisc);

    // 5. Eight machined rim pegs + 16 recessed bezel LED marquee bulbs
    const pegGeo = trackGeo(new THREE.CylinderGeometry(0.028, 0.036, 0.13, 14));
    pegGeo.rotateX(Math.PI / 2);
    const pegCapGeo = trackGeo(new THREE.SphereGeometry(0.03, 12, 10));
    for (let i = 0; i < 8; i++) {
      const a = Math.PI / 2 - (i + 0.5) * (Math.PI / 4);
      const px = Math.cos(a) * (wheelRadius - 0.03);
      const py = Math.sin(a) * (wheelRadius - 0.03);
      const peg = new THREE.Mesh(pegGeo, brushedGoldMat);
      peg.position.set(px, py, 0.065);
      const pegCap = new THREE.Mesh(pegCapGeo, brushedGoldMat);
      pegCap.position.set(px, py, 0.13);
      wheelSpinGroup.add(peg, pegCap);
    }

    const bezelGeo = trackGeo(new THREE.CylinderGeometry(0.056, 0.064, 0.04, 16));
    bezelGeo.rotateX(Math.PI / 2);
    const bulbGeo = trackGeo(new THREE.SphereGeometry(0.042, 14, 12));
    const bulbMats: THREE.MeshStandardMaterial[] = [];
    const bulbColors = [0xfbbf24, 0xff3b5c, 0x38bdf8, 0x10b981];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const bx = Math.cos(a) * (wheelRadius + 0.062);
      const by = Math.sin(a) * (wheelRadius + 0.062);
      const bezel = new THREE.Mesh(bezelGeo, darkChassisMat);
      bezel.position.set(bx, by, 0.088);
      wheelSpinGroup.add(bezel);

      const bColor = bulbColors[i % bulbColors.length];
      const bMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: bColor,
          emissive: bColor,
          emissiveIntensity: 1.4,
          roughness: 0.15,
        }),
      );
      bulbMats.push(bMat);
      const bulb = new THREE.Mesh(bulbGeo, bMat);
      bulb.position.set(bx, by, 0.105);
      wheelSpinGroup.add(bulb);
    }

    // 6. Articulated Precision Extruded Gold Chevron Pointer (mounted on non-spinning tilt pivot)
    const clapperBracket = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 0.22, 24)), darkChassisMat);
    clapperBracket.rotation.x = Math.PI / 2;
    clapperBracket.position.set(0, wheelRadius + 0.18, 0.08);
    wheelTiltPivot.add(clapperBracket);

    const clapperPivot = new THREE.Group();
    clapperPivot.position.set(0, wheelRadius + 0.18, 0.14);
    wheelTiltPivot.add(clapperPivot);

    const needleShape = new THREE.Shape();
    needleShape.moveTo(0, -0.32);
    needleShape.lineTo(0.11, 0.02);
    needleShape.quadraticCurveTo(0, 0.09, -0.11, 0.02);
    needleShape.closePath();

    const pointerGeo = trackGeo(
      new THREE.ExtrudeGeometry(needleShape, {
        depth: 0.075,
        bevelEnabled: true,
        bevelThickness: 0.015,
        bevelSize: 0.014,
        bevelSegments: 2,
      }),
    );
    pointerGeo.translate(0, 0, -0.0375);

    const pointerMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xfde047,
        emissive: 0xd97706,
        emissiveIntensity: 0.45,
        metalness: 0.92,
        roughness: 0.14,
        clearcoat: 0.85,
      }),
    );
    const pointerMesh = new THREE.Mesh(pointerGeo, pointerMat);
    pointerMesh.position.y = -0.02;
    clapperPivot.add(pointerMesh);

    const jewelPinMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff2e55,
        emissive: 0xff2e55,
        emissiveIntensity: 1.5,
        roughness: 0.1,
      }),
    );
    const jewelPin = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.052, 16, 12)), jewelPinMat);
    jewelPin.position.set(0, 0, 0.05);
    clapperPivot.add(jewelPin);

    // 7. Center Pre-built 3D Crimson Noel Sleigh Showcase Turntable Hub
    const centerHubGroup = new THREE.Group();
    centerHubGroup.position.set(0, 0, 0.12);
    wheelTiltPivot.add(centerHubGroup);

    const hubPedestal = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.46, 0.54, 0.14, 48)),
      darkChassisMat,
    );
    hubPedestal.rotation.x = Math.PI / 2;
    centerHubGroup.add(hubPedestal);

    const hubHalo = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.49, 0.028, 14, 56)),
      brushedGoldMat,
    );
    hubHalo.position.z = 0.07;
    centerHubGroup.add(hubHalo);

    const sleighPivot = new THREE.Group();
    sleighPivot.position.set(0, -0.07, 0.25);
    sleighPivot.rotation.x = 0.38;
    centerHubGroup.add(sleighPivot);

    sleighRig = buildCarRig({
      carModel: 'sleigh',
      paintColor: '#e11d48',
      customization: {
        livery: 'stripes',
        rimFinish: 'bronze',
        underglowColor: '#fbbf24',
      },
      isSoftwareGl,
    });
    sleighRig.root.scale.setScalar(0.165);
    sleighPivot.add(sleighRig.root);

    // 8. Expanding 3D Landing Shockwave Ring
    const shockwaveMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    const shockwaveRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.92, 1.05, 56)), shockwaveMat);
    shockwaveRing.position.z = 0.14;
    wheelTiltPivot.add(shockwaveRing);

    // 9. GPU-friendly 3D Spin Vortex & Burst Particles
    const particleCount = isSoftwareGl ? 60 : 120;
    const pPositions = new Float32Array(particleCount * 3);
    const pColors = new Float32Array(particleCount * 3);
    const pPhases = new Float32Array(particleCount);
    const palette = [
      new THREE.Color(0xfbbf24),
      new THREE.Color(0xff3b5c),
      new THREE.Color(0x38bdf8),
      new THREE.Color(0x34d399),
    ];

    for (let i = 0; i < particleCount; i++) {
      const a = (i / particleCount) * Math.PI * 2;
      const rad = 1.65 + (i % 5) * 0.14;
      pPositions[i * 3] = Math.cos(a) * rad;
      pPositions[i * 3 + 1] = 1.72 + Math.sin(a) * rad * 0.9;
      pPositions[i * 3 + 2] = (Math.random() - 0.5) * 0.9;
      pPhases[i] = Math.random() * Math.PI * 2;

      const c = palette[i % palette.length];
      pColors[i * 3] = c.r;
      pColors[i * 3 + 1] = c.g;
      pColors[i * 3 + 2] = c.b;
    }

    const particleGeo = trackGeo(new THREE.BufferGeometry());
    particleGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    particleGeo.setAttribute('color', new THREE.BufferAttribute(pColors, 3));
    const sparkleTex = trackTex(createSparkleTexture());
    const particleMat = trackMat(
      new THREE.PointsMaterial({
        size: 0.2,
        map: sparkleTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    const particlePoints = new THREE.Points(particleGeo, particleMat);
    scene.add(particlePoints);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const handleResize = () => {
      const w = container.clientWidth || 520;
      const h = container.clientHeight || 300;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    resizeObserver?.observe(container);

    // Spin & physics state
    const clock = new THREE.Clock();
    const TAU = Math.PI * 2;
    let currentRotZ = 0;
    let spinning = false;
    let activeSpinId = 0;
    let spinStartRotZ = 0;
    let spinTargetRotZ = 0;
    let spinElapsed = 0;
    let activeSpinDuration = prefersReducedMotion ? 0.55 : 3.35;
    let lastPegBucket = Math.floor((currentRotZ + Math.PI / 8) / (Math.PI / 4));
    let clapperKick = 0;
    let burstProgress = 1;
    let winGlowBoost = 0;
    let elapsedTotal = 0;

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      elapsedTotal += dt;

      // Consume new spin command
      if (pendingSpinRef.current) {
        const cmd = pendingSpinRef.current;
        pendingSpinRef.current = null;
        handledSpinIdRef.current = cmd.spinId;
        skipRequestedRef.current = false;

        spinning = true;
        activeSpinId = cmd.spinId;
        spinStartRotZ = currentRotZ;
        spinElapsed = 0;
        winGlowBoost = 0;
        activeSpinDuration = prefersReducedMotion
          ? 0.45
          : cmd.fast
          ? 1.4
          : 3.35;

        const jitter = (Math.random() - 0.5) * 0.22;
        const desiredMod = (((cmd.targetSegment * (Math.PI / 4) + jitter) % TAU) + TAU) % TAU;
        const currentMod = ((spinStartRotZ % TAU) + TAU) % TAU;
        let deltaMod = desiredMod - currentMod;
        if (deltaMod > 0) deltaMod -= TAU;
        const fullSpins = (prefersReducedMotion ? 2 : cmd.fast ? 3 : 6) * TAU;
        spinTargetRotZ = spinStartRotZ - fullSpins + deltaMod;
        lastPegBucket = Math.floor((currentRotZ + Math.PI / 8) / (Math.PI / 4));
      }

      let spinSpeedNorm = 0;
      if (spinning) {
        if (skipRequestedRef.current) {
          skipRequestedRef.current = false;
          spinElapsed = activeSpinDuration;
        } else {
          spinElapsed += dt;
        }
        const t = Math.min(1, spinElapsed / activeSpinDuration);
        const ease = 1 - Math.pow(1 - t, 4);
        const prevRot = currentRotZ;
        currentRotZ = THREE.MathUtils.lerp(spinStartRotZ, spinTargetRotZ, ease);
        spinSpeedNorm = Math.min(1, Math.abs(currentRotZ - prevRot) / Math.max(0.001, dt * 16));

        const pegBucket = Math.floor((currentRotZ + Math.PI / 8) / (Math.PI / 4));
        if (pegBucket !== lastPegBucket) {
          lastPegBucket = pegBucket;
          clapperKick = 0.58;
          onPegTickRef.current?.();
        }

        if (t >= 1) {
          spinning = false;
          currentRotZ = spinTargetRotZ;
          burstProgress = 0;
          winGlowBoost = 1;
          const finishedId = activeSpinId;
          onSpinCompleteRef.current(finishedId);
        }
      } else if (unlockedRef.current) {
        if (lastWonRef.current === null && handledSpinIdRef.current === 0) {
          currentRotZ -= dt * 0.14;
        }
      }

      wheelSpinGroup.rotation.z = currentRotZ;

      clapperKick = THREE.MathUtils.damp(clapperKick, 0, 16, dt);
      clapperPivot.rotation.z = clapperKick;

      const chaseSpeed = spinning ? 18 : 4.2;
      for (let i = 0; i < bulbMats.length; i++) {
        const wave = Math.sin(elapsedTotal * chaseSpeed - i * 0.78);
        bulbMats[i].emissiveIntensity = unlockedRef.current ? (wave > 0.15 ? 2.6 : 0.45) : 0.22;
      }

      sleighPivot.rotation.y += dt * (spinning ? 4.8 : winGlowBoost > 0.1 ? 1.85 : 0.9);
      const sleighCelebrate = spinning || (lastWonRef.current === 0 && winGlowBoost > 0.05);
      sleighRig?.updateVisuals({
        dt,
        speed: spinning ? 26 : 6,
        steerAngle: Math.sin(elapsedTotal * 1.5) * 0.16,
        pitch: spinning ? -0.06 : 0,
        roll: 0,
        bounceY: Math.sin(elapsedTotal * 3.1) * 0.03,
        nitroActive: sleighCelebrate,
        shieldActive: lastWonRef.current === 0,
        braking: false,
        spinning: false,
      });

      if (burstProgress < 1) {
        burstProgress = Math.min(1, burstProgress + dt * 1.65);
        const s = THREE.MathUtils.lerp(0.65, 2.55, burstProgress);
        shockwaveRing.scale.setScalar(s);
        shockwaveMat.opacity = (1 - burstProgress) * 0.75;
        const winSeg = lastWonRef.current;
        if (winSeg !== null && CHRISTMAS_WHEEL_SEGMENTS[winSeg]) {
          shockwaveMat.color.setHex(CHRISTMAS_WHEEL_SEGMENTS[winSeg].hex);
        }
      } else {
        shockwaveMat.opacity = 0;
      }

      winGlowBoost = THREE.MathUtils.damp(winGlowBoost, 0, 1.4, dt);
      prizeSpot.intensity = 2.4 + spinSpeedNorm * 3.2 + winGlowBoost * 4.5;

      const posAttr = particleGeo.attributes.position as THREE.BufferAttribute;
      const orbitRate = spinning ? 3.2 : 0.48;
      const expand = burstProgress < 1 ? (1 - burstProgress) * 0.75 : 0;
      for (let i = 0; i < particleCount; i++) {
        const phase = pPhases[i] + elapsedTotal * orbitRate * (i % 2 === 0 ? 1 : -0.75);
        const baseR = 1.68 + (i % 5) * 0.16 + expand + Math.sin(elapsedTotal * 2 + i) * 0.08;
        posAttr.setXYZ(
          i,
          Math.cos(phase) * baseR,
          1.72 + Math.sin(phase) * baseR * 0.92,
          Math.sin(elapsedTotal * 1.8 + i * 0.6) * 0.55,
        );
      }
      posAttr.needsUpdate = true;
      particleMat.opacity = unlockedRef.current ? 0.55 + spinSpeedNorm * 0.45 + winGlowBoost * 0.3 : 0.2;

      const targetCamZ = spinning ? 5.25 : 5.75;
      const targetCamY = spinning ? 2.45 : 2.55;
      camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamZ, 4.5, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamY, 4.5, dt);
      camera.lookAt(0, 1.62, 0);

      renderer.render(scene, camera);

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
      sleighRig?.dispose();
      sleighRig = null;
      if (envTexture) {
        envTexture.dispose();
        envTexture = null;
      }
      scene.environment = null;
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      cleanupGl();
      disposeRenderer(renderer);
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (fallbackActive) {
    return (
      <div className="w-full h-72 rounded-xl bg-[#07080d] border border-[#eef0f5]/12 flex flex-col items-center justify-center gap-2">
        <div className="font-display text-sm font-semibold text-amber-300">
          3D holiday wheel ready
        </div>
        <div className="text-xs text-[#a1a7b3]">
          {spinCommand ? 'Spinning holiday wheel' : 'Click Spin below to roll for the 359-copy Sleigh'}
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-72 sm:h-80 rounded-xl overflow-hidden border border-[#eef0f5]/12 bg-[#07080d]">
      <div ref={mountRef} className="w-full h-full" />
      <div className="pointer-events-none absolute top-2.5 left-3 rounded-md bg-[#0b0d14]/90 border border-[#eef0f5]/12 px-2 py-0.5 font-mono text-[10px] text-[#a1a7b3]">
        3D holiday wheel · Sleigh showcase
      </div>
    </div>
  );
};
