import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { GiftWrapStyle } from '../shared/types';
import { createConfiguredRenderer, scheduleSoftwareFrame } from '../game/glUtils';

export type PresentAnimationStage = 'sealed' | 'untying' | 'burst' | 'revealed';

interface PresentGift3DStageProps {
  wrapStyle: GiftWrapStyle;
  stage: PresentAnimationStage;
  senderColor?: string;
  onBoxClick?: () => void;
}

interface WrapPalette {
  paperBase: string;
  paperPattern: string;
  paperHighlight: string;
  ribbonHex: number;
  ribbonEmissive: number;
  innerVelvetHex: number;
  rimLightHex: number;
  confettiHexes: number[];
}

const WRAP_PALETTES: Record<GiftWrapStyle, WrapPalette> = {
  crimson_gold: {
    paperBase: '#991b1b',
    paperPattern: '#b91c1c',
    paperHighlight: '#fbbf24',
    ribbonHex: 0xfbbf24,
    ribbonEmissive: 0x78350f,
    innerVelvetHex: 0x3b0712,
    rimLightHex: 0xfbbf24,
    confettiHexes: [0xfbbf24, 0xef4444, 0xfef3c7, 0xf59e0b],
  },
  frost_emerald: {
    paperBase: '#065f46',
    paperPattern: '#047857',
    paperHighlight: '#67e8f9',
    ribbonHex: 0x38bdf8,
    ribbonEmissive: 0x0c4a6e,
    innerVelvetHex: 0x042f2e,
    rimLightHex: 0x38bdf8,
    confettiHexes: [0x38bdf8, 0x34d399, 0xe0f2fe, 0xfbbf24],
  },
  royal_obsidian: {
    paperBase: '#1e1b4b',
    paperPattern: '#312e81',
    paperHighlight: '#f59e0b',
    ribbonHex: 0xf59e0b,
    ribbonEmissive: 0x78350f,
    innerVelvetHex: 0x0f172a,
    rimLightHex: 0xa855f7,
    confettiHexes: [0xf59e0b, 0xa855f7, 0xfef08a, 0x38bdf8],
  },
  candy_stripe: {
    paperBase: '#f8fafc',
    paperPattern: '#e11d48',
    paperHighlight: '#22c55e',
    ribbonHex: 0x10b981,
    ribbonEmissive: 0x064e3b,
    innerVelvetHex: 0x450a0a,
    rimLightHex: 0xf43f5e,
    confettiHexes: [0xe11d48, 0xf8fafc, 0x10b981, 0xfbbf24],
  },
};

// Pre-allocated math scratch objects for zero-GC animation ticks
const _mat4 = new THREE.Matrix4();
const _vec3Pos = new THREE.Vector3();
const _vec3Scale = new THREE.Vector3();
const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();
const _color = new THREE.Color();

function createGiftWrapTexture(style: GiftWrapStyle, maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const pal = WRAP_PALETTES[style];

  ctx.fillStyle = pal.paperBase;
  ctx.fillRect(0, 0, size, size);

  if (style === 'candy_stripe') {
    ctx.save();
    ctx.strokeStyle = pal.paperPattern;
    ctx.lineWidth = 42;
    for (let i = -size; i < size * 2; i += 88) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
    }
    ctx.strokeStyle = pal.paperHighlight;
    ctx.lineWidth = 8;
    for (let i = -size + 44; i < size * 2; i += 88) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
    }
    ctx.restore();
  } else {
    // Rich woven diagonal diamond lattice + subtle foil foil-stamped stars
    ctx.strokeStyle = pal.paperPattern;
    ctx.lineWidth = 14;
    for (let i = -size; i < size * 2; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i + size, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
    }

    ctx.fillStyle = pal.paperHighlight;
    ctx.globalAlpha = 0.24;
    for (let y = 32; y < size; y += 64) {
      for (let x = 32; x < size; x += 64) {
        const offset = (Math.floor(y / 64) % 2) * 32;
        const px = (x + offset) % size;
        ctx.beginPath();
        for (let p = 0; p < 8; p++) {
          const r = p % 2 === 0 ? 11 : 4.2;
          const a = (p * Math.PI) / 4;
          const sx = px + Math.cos(a) * r;
          const sy = y + Math.sin(a) * r;
          if (p === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 1.5);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function createBeveledBoxGeometry(width: number, height: number, depth: number, bevel = 0.045): THREE.ExtrudeGeometry {
  const hw = width / 2 - bevel;
  const hd = depth / 2 - bevel;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hd);
  shape.lineTo(hw, -hd);
  shape.lineTo(hw, hd);
  shape.lineTo(-hw, hd);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.05, height - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    const minY = geo.boundingBox.min.y;
    geo.translate(0, -minY, 0);
  }
  geo.computeVertexNormals();
  return geo;
}

function createBowLoopGeometry(): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.24, 0.25, 0.1),
      new THREE.Vector3(0.56, 0.34, 0.08),
      new THREE.Vector3(0.62, 0.14, 0),
      new THREE.Vector3(0.36, 0.03, -0.08),
      new THREE.Vector3(0, 0, 0),
    ],
    true,
  );
  return new THREE.TubeGeometry(curve, 32, 0.068, 12, true);
}

export const PresentGift3DStage: React.FC<PresentGift3DStageProps> = ({
  wrapStyle,
  stage,
  onBoxClick,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<PresentAnimationStage>(stage);
  stageRef.current = stage;
  const onBoxClickRef = useRef(onBoxClick);
  onBoxClickRef.current = onBoxClick;

  const [fallbackActive, setFallbackActive] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const pal = WRAP_PALETTES[wrapStyle] ?? WRAP_PALETTES.crimson_gold;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let disposed = false;
    let frameId = 0;
    let cancelPendingFrame: (() => void) | null = null;
    let envTexture: THREE.Texture | null = null;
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
    scene.background = new THREE.Color(0x070a14);
    scene.fog = new THREE.FogExp2(0x070a14, 0.042);

    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTexture;
      pmrem.dispose();
    } catch {
      envTexture = null;
    }

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 340;
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 80);
    camera.position.set(0, 2.55, 5.2);
    camera.lookAt(0, 0.85, 0);

    // Three-point studio lighting + burst interior light
    const hemi = new THREE.HemisphereLight(0xa5d8ff, 0x261420, 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.25);
    keyLight.position.set(4.8, 8.2, 5.4);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.left = -4;
    keyLight.shadow.camera.right = 4;
    keyLight.shadow.camera.top = 4;
    keyLight.shadow.camera.bottom = -4;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(pal.rimLightHex, 1.45);
    rimLight.position.set(-5.2, 3.6, -4.4);
    scene.add(rimLight);

    const burstLight = new THREE.PointLight(0xfbbf24, 0, 12, 1.4);
    burstLight.position.set(0, 1.35, 0.15);
    scene.add(burstLight);

    // Pedestal Stage & Grounding Discs
    const floorMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0a0f1c,
        roughness: 0.72,
        metalness: 0.25,
      }),
    );
    const floor = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(14, 48)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const pedestalMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x131a2b,
        roughness: 0.36,
        metalness: 0.75,
        clearcoat: 0.35,
      }),
    );
    const pedestal = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.92, 2.08, 0.16, 48)), pedestalMat);
    pedestal.position.y = 0.08;
    pedestal.receiveShadow = true;
    scene.add(pedestal);

    const brassTrimMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xfbbf24,
        roughness: 0.22,
        metalness: 0.92,
        clearcoat: 0.55,
      }),
    );
    const pedestalRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.94, 0.032, 12, 64)), brassTrimMat);
    pedestalRing.rotation.x = Math.PI / 2;
    pedestalRing.position.y = 0.162;
    scene.add(pedestalRing);

    const shadowMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    const contactShadow = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(1.45, 32)), shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.168;
    scene.add(contactShadow);

    // Gift Root Group seated squarely on pedestal (y = 0.165)
    const giftRoot = new THREE.Group();
    giftRoot.position.y = prefersReducedMotion ? 0.165 : 2.3;
    scene.add(giftRoot);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const wrapTex = trackTex(createGiftWrapTexture(wrapStyle, maxAniso));
    const paperMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: wrapTex,
        roughness: 0.44,
        metalness: 0.14,
        clearcoat: 0.28,
        clearcoatRoughness: 0.35,
      }),
    );

    const ribbonMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: pal.ribbonHex,
        emissive: pal.ribbonEmissive,
        emissiveIntensity: 0.45,
        roughness: 0.2,
        metalness: 0.82,
        clearcoat: 0.65,
      }),
    );

    const velvetMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: pal.innerVelvetHex,
        roughness: 0.88,
        metalness: 0.05,
      }),
    );

    const goldCoinMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xfacc15,
        emissive: 0x92400e,
        emissiveIntensity: 0.42,
        roughness: 0.16,
        metalness: 0.96,
        clearcoat: 0.6,
      }),
    );

    // 1. Lower Gift Box Body (1.42 x 1.02 x 1.42)
    const lowerGroup = new THREE.Group();
    giftRoot.add(lowerGroup);

    const boxShell = new THREE.Mesh(trackGeo(createBeveledBoxGeometry(1.42, 1.02, 1.42, 0.045)), paperMat);
    boxShell.castShadow = !isSoftwareGl;
    boxShell.receiveShadow = true;
    lowerGroup.add(boxShell);

    // Inner velvet bay top liner (visible when lid lifts off)
    const velvetBed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.24, 0.08, 1.24)), velvetMat);
    velvetBed.position.y = 0.99;
    lowerGroup.add(velvetBed);

    // Corner metallic accent brackets
    const cornerBracketGeo = trackGeo(new THREE.BoxGeometry(0.085, 0.94, 0.085));
    for (const [cx, cz] of [
      [-0.69, -0.69],
      [0.69, -0.69],
      [-0.69, 0.69],
      [0.69, 0.69],
    ] as const) {
      const bracket = new THREE.Mesh(cornerBracketGeo, brassTrimMat);
      bracket.position.set(cx, 0.49, cz);
      bracket.castShadow = !isSoftwareGl;
      lowerGroup.add(bracket);
    }

    // 4 Articulated Vertical Side Ribbons (uncurl outward when opening)
    const sideRibbonGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.98, 0.032));
    sideRibbonGeo.translate(0, 0.49, 0);
    const sideRibbons: Array<{ pivot: THREE.Group; axis: 'x' | 'z'; sign: number }> = [];
    const sideConfigs: Array<{ pos: [number, number, number]; rotY: number; axis: 'x' | 'z'; sign: number }> = [
      { pos: [0, 0.03, 0.722], rotY: 0, axis: 'x', sign: 1 },
      { pos: [0, 0.03, -0.722], rotY: Math.PI, axis: 'x', sign: -1 },
      { pos: [0.722, 0.03, 0], rotY: Math.PI / 2, axis: 'z', sign: -1 },
      { pos: [-0.722, 0.03, 0], rotY: -Math.PI / 2, axis: 'z', sign: 1 },
    ];
    for (const cfg of sideConfigs) {
      const pivot = new THREE.Group();
      pivot.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      pivot.rotation.y = cfg.rotY;
      const strip = new THREE.Mesh(sideRibbonGeo, ribbonMat);
      strip.castShadow = !isSoftwareGl;
      pivot.add(strip);
      lowerGroup.add(pivot);
      sideRibbons.push({ pivot, axis: cfg.axis, sign: cfg.sign });
    }

    // 2. Articulated Gift Box Lid + Sculpted 6-Loop Ribbon Bow + Foil Tag
    const lidGroup = new THREE.Group();
    lidGroup.position.set(0, 0.96, 0);
    giftRoot.add(lidGroup);

    const lidCap = new THREE.Mesh(trackGeo(createBeveledBoxGeometry(1.54, 0.28, 1.54, 0.042)), paperMat);
    lidCap.castShadow = !isSoftwareGl;
    lidCap.receiveShadow = true;
    lidGroup.add(lidCap);

    // Cross-top ribbons hugging the lid
    const lidCrossA = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.25, 0.305, 1.57)), ribbonMat);
    lidCrossA.position.y = 0.148;
    const lidCrossB = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.57, 0.305, 0.25)), ribbonMat);
    lidCrossB.position.y = 0.148;
    lidGroup.add(lidCrossA, lidCrossB);

    // Sculpted 3D Bow (6 radially angled curved ribbon loops + central satin knot + 2 curved tails)
    const bowGroup = new THREE.Group();
    bowGroup.position.set(0, 0.31, 0);
    lidGroup.add(bowGroup);

    const bowLoopGeo = trackGeo(createBowLoopGeometry());
    for (let i = 0; i < 6; i++) {
      const loop = new THREE.Mesh(bowLoopGeo, ribbonMat);
      loop.rotation.y = (i * Math.PI * 2) / 6;
      loop.scale.set(1, 1 + (i % 2) * 0.14, 0.72);
      loop.castShadow = !isSoftwareGl;
      bowGroup.add(loop);
    }

    const bowKnot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.14, 16, 12)), ribbonMat);
    bowKnot.scale.set(1.15, 0.8, 1.15);
    bowKnot.position.y = 0.05;
    bowGroup.add(bowKnot);

    // Hanging Foil Gift Tag on front right corner of bow
    const tagCord = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.045, 0.012, 8, 18)), brassTrimMat);
    tagCord.position.set(0.32, 0.02, 0.32);
    tagCord.rotation.y = Math.PI / 4;
    bowGroup.add(tagCord);

    const tagCard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.26, 0.024, 0.16)), brassTrimMat);
    tagCard.position.set(0.45, -0.02, 0.45);
    tagCard.rotation.y = Math.PI / 4;
    tagCard.rotation.x = 0.28;
    bowGroup.add(tagCard);

    // 3. Treasure Payload Inside Box (Rising Gold CR Coin Stack + Radiance Star + Volumetric Beam)
    const treasureGroup = new THREE.Group();
    treasureGroup.position.set(0, 0.75, 0);
    treasureGroup.scale.setScalar(0.01);
    giftRoot.add(treasureGroup);

    const coinCylinderGeo = trackGeo(new THREE.CylinderGeometry(0.36, 0.36, 0.075, 28));
    const coinRimGeo = trackGeo(new THREE.TorusGeometry(0.35, 0.028, 10, 28));
    for (let c = 0; c < 5; c++) {
      const coinWrap = new THREE.Group();
      coinWrap.position.set(Math.sin(c * 1.4) * 0.06, c * 0.11 - 0.12, Math.cos(c * 1.4) * 0.06);
      coinWrap.rotation.y = c * 0.55;
      coinWrap.rotation.z = (c % 2 === 0 ? 1 : -1) * 0.08;
      const coinMesh = new THREE.Mesh(coinCylinderGeo, goldCoinMat);
      const rimMesh = new THREE.Mesh(coinRimGeo, brassTrimMat);
      rimMesh.rotation.x = Math.PI / 2;
      coinWrap.add(coinMesh, rimMesh);
      treasureGroup.add(coinWrap);
    }

    const starMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfbbf24,
        emissiveIntensity: 2.3,
        roughness: 0.12,
        metalness: 0.4,
      }),
    );
    const starGem = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.28, 0)), starMat);
    starGem.position.y = 0.68;
    treasureGroup.add(starGem);

    const beamMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    const lightCone = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.92, 3.8, 24, 1, true)), beamMat);
    lightCone.position.y = 2.05;
    giftRoot.add(lightCone);

    // 4. Instanced Celebration Coins & Metallic Confetti Burst (80 particles)
    const PARTICLE_COUNT = 80;
    const confettiGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.025, 0.11));
    const confettiMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.24,
        metalness: 0.78,
        emissive: 0x332200,
        emissiveIntensity: 0.35,
      }),
    );
    const burstInstanced = new THREE.InstancedMesh(confettiGeo, confettiMat, PARTICLE_COUNT);
    burstInstanced.frustumCulled = false;
    burstInstanced.visible = false;
    scene.add(burstInstanced);

    interface BurstParticle {
      pos: THREE.Vector3;
      vel: THREE.Vector3;
      rot: THREE.Euler;
      rotVel: THREE.Vector3;
      scale: THREE.Vector3;
    }
    const particles: BurstParticle[] = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const isCoin = i < 36;
      const colHex = isCoin ? 0xfacc15 : pal.confettiHexes[i % pal.confettiHexes.length];
      _color.setHex(colHex);
      burstInstanced.setColorAt(i, _color);
      particles.push({
        pos: new THREE.Vector3(0, 1.1, 0),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
        ),
        scale: isCoin ? new THREE.Vector3(1.15, 1.35, 1.15) : new THREE.Vector3(0.9, 0.5, 1.5),
      });
    }
    if (burstInstanced.instanceColor) {
      burstInstanced.instanceColor.needsUpdate = true;
    }

    const triggerParticleBurst = () => {
      burstInstanced.visible = true;
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const p = particles[i];
        const angle = (i / PARTICLE_COUNT) * Math.PI * 2 + (Math.random() - 0.5) * 0.6;
        const radialSpeed = 1.4 + Math.random() * 2.8;
        p.pos.set((Math.random() - 0.5) * 0.45, 1.05 + Math.random() * 0.25, (Math.random() - 0.5) * 0.45);
        p.vel.set(Math.cos(angle) * radialSpeed, 4.4 + Math.random() * 3.8, Math.sin(angle) * radialSpeed);
      }
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Smooth interactive orbit inspection via pointer drag + click detection on box
    let dragging = false;
    let movedDuringDrag = false;
    let lastX = 0;
    let lastY = 0;
    let targetYaw = 0.36;
    let targetPitch = 0.22;
    let currentYaw = 0.36;
    let currentPitch = 0.22;

    const canvas = renderer.domElement;
    canvas.style.cursor = stageRef.current === 'sealed' ? 'pointer' : 'grab';

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      movedDuringDrag = false;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.style.cursor = 'grabbing';
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) movedDuringDrag = true;
      lastX = e.clientX;
      lastY = e.clientY;
      targetYaw += dx * 0.0085;
      targetPitch = THREE.MathUtils.clamp(targetPitch + dy * 0.0055, 0.05, 0.72);
    };
    const onPointerUp = () => {
      if (dragging && !movedDuringDrag && stageRef.current === 'sealed') {
        onBoxClickRef.current?.();
      }
      dragging = false;
      canvas.style.cursor = stageRef.current === 'sealed' ? 'pointer' : 'grab';
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const handleResize = () => {
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 340;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    const clock = new THREE.Clock();
    let elapsed = 0;
    let prevStage: PresentAnimationStage = stageRef.current;
    let burstTriggered = prevStage === 'burst' || prevStage === 'revealed';
    if (burstTriggered) triggerParticleBurst();

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      elapsed += dt;
      const curStage = stageRef.current;

      if (curStage !== prevStage) {
        if ((curStage === 'burst' || curStage === 'revealed') && !burstTriggered) {
          burstTriggered = true;
          triggerParticleBurst();
        }
        canvas.style.cursor = curStage === 'sealed' ? 'pointer' : dragging ? 'grabbing' : 'grab';
        prevStage = curStage;
      }

      if (!dragging) {
        targetYaw += dt * (curStage === 'sealed' ? 0.42 : 0.28);
      }
      currentYaw = THREE.MathUtils.damp(currentYaw, targetYaw, 8, dt);
      currentPitch = THREE.MathUtils.damp(currentPitch, targetPitch, 8, dt);

      // Gentle entrance drop onto turntable pedestal
      giftRoot.position.y = THREE.MathUtils.damp(giftRoot.position.y, 0.165, 11, dt);

      // Box rattle & anticipation squash during untying
      if (curStage === 'untying' && !prefersReducedMotion) {
        giftRoot.rotation.z = Math.sin(elapsed * 42) * 0.065;
        giftRoot.rotation.x = Math.cos(elapsed * 37) * 0.04;
        giftRoot.scale.set(
          1 + Math.sin(elapsed * 24) * 0.04,
          1 - Math.sin(elapsed * 24) * 0.035,
          1 + Math.sin(elapsed * 24) * 0.04,
        );
      } else {
        giftRoot.rotation.z = THREE.MathUtils.damp(giftRoot.rotation.z, 0, 12, dt);
        giftRoot.rotation.x = THREE.MathUtils.damp(giftRoot.rotation.x, 0, 12, dt);
        giftRoot.scale.x = THREE.MathUtils.damp(giftRoot.scale.x, 1, 12, dt);
        giftRoot.scale.y = THREE.MathUtils.damp(giftRoot.scale.y, 1, 12, dt);
        giftRoot.scale.z = THREE.MathUtils.damp(giftRoot.scale.z, 1, 12, dt);
      }

      // Side ribbons curl outward cleanly when untying/opened
      const openRibbons = curStage !== 'sealed';
      for (const sr of sideRibbons) {
        const targetAngle = openRibbons ? (curStage === 'untying' ? 0.62 : 1.38) * sr.sign : 0;
        if (sr.axis === 'x') {
          sr.pivot.rotation.x = THREE.MathUtils.damp(sr.pivot.rotation.x, targetAngle, 9.5, dt);
        } else {
          sr.pivot.rotation.z = THREE.MathUtils.damp(sr.pivot.rotation.z, targetAngle, 9.5, dt);
        }
      }

      // Lid spring launch & hover behind box cleanly once popped
      const isOpened = curStage === 'burst' || curStage === 'revealed';
      const targetLidY = isOpened ? 2.45 : curStage === 'untying' ? 1.06 : 0.96;
      const targetLidZ = isOpened ? -1.15 : 0;
      const targetLidRotX = isOpened ? -0.68 : 0;
      const targetLidRotZ = isOpened ? 0.16 : 0;
      lidGroup.position.y = THREE.MathUtils.damp(lidGroup.position.y, targetLidY, 7.5, dt);
      lidGroup.position.z = THREE.MathUtils.damp(lidGroup.position.z, targetLidZ, 7.5, dt);
      lidGroup.rotation.x = THREE.MathUtils.damp(lidGroup.rotation.x, targetLidRotX, 7.5, dt);
      lidGroup.rotation.z = THREE.MathUtils.damp(lidGroup.rotation.z, targetLidRotZ, 7.5, dt);

      // Rising Treasure Stack + Radiance Beam
      const targetTreasureY = isOpened ? 1.56 + Math.sin(elapsed * 3.1) * 0.06 : 0.72;
      const targetTreasureScale = isOpened ? 1.05 : 0.01;
      treasureGroup.position.y = THREE.MathUtils.damp(treasureGroup.position.y, targetTreasureY, 8.5, dt);
      const nextTS = THREE.MathUtils.damp(treasureGroup.scale.x, targetTreasureScale, 10, dt);
      treasureGroup.scale.setScalar(nextTS);
      treasureGroup.rotation.y += dt * (isOpened ? 1.65 : 0.3);
      starGem.rotation.y -= dt * 2.2;

      burstLight.intensity = THREE.MathUtils.damp(burstLight.intensity, isOpened ? 6.2 : curStage === 'untying' ? 1.8 : 0, 9, dt);
      beamMat.opacity = THREE.MathUtils.damp(beamMat.opacity, isOpened ? 0.22 : 0, 8, dt);
      lightCone.rotation.y += dt * 1.1;

      // Update Instanced Confetti & Gold Coins physics
      if (burstInstanced.visible) {
        for (let i = 0; i < PARTICLE_COUNT; i++) {
          const p = particles[i];
          if (p.pos.y > 0.19 || p.vel.y > 0) {
            p.vel.y -= 9.4 * dt;
            p.vel.x *= Math.max(0, 1 - 1.15 * dt);
            p.vel.z *= Math.max(0, 1 - 1.15 * dt);
            p.pos.addScaledVector(p.vel, dt);
            p.rot.x += p.rotVel.x * dt;
            p.rot.y += p.rotVel.y * dt;
            p.rot.z += p.rotVel.z * dt;
            if (p.pos.y <= 0.19) {
              p.pos.y = 0.19;
              if (Math.abs(p.vel.y) > 0.9) {
                p.vel.y = -p.vel.y * 0.34;
                p.vel.x *= 0.65;
                p.vel.z *= 0.65;
              } else {
                p.vel.set(0, 0, 0);
                p.rot.x = 0;
                p.rot.z = 0;
              }
            }
          }
          _vec3Pos.copy(p.pos);
          _euler.copy(p.rot);
          _quat.setFromEuler(_euler);
          _vec3Scale.copy(p.scale);
          _mat4.compose(_vec3Pos, _quat, _vec3Scale);
          burstInstanced.setMatrixAt(i, _mat4);
        }
        burstInstanced.instanceMatrix.needsUpdate = true;
      }

      // Orbit Camera Smoothly
      const dist = isOpened ? 4.95 : 5.25;
      const camX = Math.sin(currentYaw) * Math.cos(currentPitch) * dist;
      const camZ = Math.cos(currentYaw) * Math.cos(currentPitch) * dist;
      const camY = 1.15 + Math.sin(currentPitch) * dist;
      camera.position.set(camX, camY, camZ);
      camera.lookAt(0, isOpened ? 1.15 : 0.85, 0);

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
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', handleResize);
      if (envTexture) {
        envTexture.dispose();
        envTexture = null;
      }
      scene.environment = null;
      textures.forEach((t) => t.dispose());
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      cleanupGl();
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [wrapStyle]);

  if (fallbackActive) {
    return (
      <div className="w-full h-72 sm:h-80 rounded-xl bg-[#070a14] border border-amber-400/30 flex items-center justify-center p-6 text-center">
        <div className="space-y-1.5">
          <div className="font-display text-sm font-bold tracking-wider uppercase text-amber-300">
            3D Present Ready
          </div>
          <p className="text-xs text-slate-300">Click Open Present below to unwrap your coins.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-72 sm:h-80 rounded-xl overflow-hidden border border-amber-400/30 bg-[#070a14]">
      <div ref={mountRef} className="w-full h-full" />
      <div className="pointer-events-none absolute top-3 left-3.5 text-[11px] font-medium text-slate-300/85">
        {stage === 'sealed' ? 'Drag to rotate · Click box to unwrap' : 'Drag to inspect 3D gift'}
      </div>
    </div>
  );
};
