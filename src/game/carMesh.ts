import * as THREE from 'three';
import type { CarModelId, UpgradeLevels } from '../shared/types';

export interface CarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Group[]; // [FL, FR, RL, RR]
  frontPivots: THREE.Group[]; // [FL, FR]
  shieldMesh: THREE.Mesh;
  nitroFlames: THREE.Mesh[];
  brakeLights: THREE.Mesh[];
  paintMaterial: THREE.MeshPhysicalMaterial;
  accentMaterial: THREE.MeshStandardMaterial;
  updateVisuals: (opts: {
    dt: number;
    speed: number;
    steerAngle: number;
    pitch: number;
    roll: number;
    bounceY: number;
    nitroActive: boolean;
    shieldActive: boolean;
    braking: boolean;
    spinning: boolean;
  }) => void;
  setPaint: (hex: string) => void;
  dispose: () => void;
}

function getAccentHexForModel(carModel: CarModelId): number {
  switch (carModel) {
    case 'phantom':
      return 0xff9f1c;
    case 'volt':
      return 0x38bdf8;
    case 'valkyrie':
      return 0xff3b1f;
    case 'titan':
      return 0xfacc15;
    case 'interceptor':
      return 0x22d3ee;
    default:
      return 0xff3b1f;
  }
}

let sharedCarbonWeaveTexture: THREE.CanvasTexture | null = null;

function getSharedCarbonWeaveTexture(): THREE.CanvasTexture {
  if (sharedCarbonWeaveTexture) return sharedCarbonWeaveTexture;

  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#14171f';
  ctx.fillRect(0, 0, 64, 64);

  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const diag = ((x + y) / 8) % 2 === 0;
      ctx.fillStyle = diag ? '#1d222e' : '#101319';
      ctx.fillRect(x, y, 4, 8);
      ctx.fillStyle = diag ? '#161a24' : '#242a38';
      ctx.fillRect(x + 4, y, 4, 8);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  sharedCarbonWeaveTexture = tex;
  return tex;
}

function createExtrudedProfile(
  shape: THREE.Shape,
  depth: number,
  bevelThickness = 0.055,
  bevelSize = 0.045,
  bevelSegments = 3,
  curveSegments = 14,
): THREE.ExtrudeGeometry {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevelThickness > 0 && bevelSize > 0,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments,
    steps: 1,
  });
  // Center only along extrusion axis so Shape X -> -Z and Shape Y -> exact world Y
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a rounded-shoulder motorsport tire using LatheGeometry (axle along X).
 */
function createTireGeometry(radius: number, width: number): THREE.LatheGeometry {
  const hw = width * 0.5;
  const rimR = radius * 0.64;
  const shoulderR = radius * 0.94;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(rimR, -hw * 0.84),
    new THREE.Vector2(radius * 0.8, -hw * 0.98),
    new THREE.Vector2(shoulderR, -hw),
    new THREE.Vector2(radius, -hw * 0.72),
    new THREE.Vector2(radius, hw * 0.72),
    new THREE.Vector2(shoulderR, hw),
    new THREE.Vector2(radius * 0.8, hw * 0.98),
    new THREE.Vector2(rimR, hw * 0.84),
  ];
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export function buildCarRig(options: {
  carModel: CarModelId;
  paintColor: string;
  upgrades?: UpgradeLevels;
  isSoftwareGl: boolean;
  contactShadowMap?: THREE.Texture;
}): CarRig {
  const { carModel, paintColor, isSoftwareGl, contactShadowMap, upgrades } = options;
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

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

  const carbonTex = getSharedCarbonWeaveTexture();

  // Automotive Clearcoat Body Paint
  const paintMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(paintColor),
      metalness: 0.82,
      roughness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    }),
  );

  // Secondary Satin Dark Trim (for two-tone contrast on roofs, vents, splitters)
  const carbonMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: carbonTex,
      metalness: 0.24,
      roughness: 0.56,
    }),
  );

  const matteDarkMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x10131a,
      metalness: 0.14,
      roughness: 0.82,
    }),
  );

  const satinGunmetalMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b5568,
      metalness: 0.85,
      roughness: 0.28,
    }),
  );

  const chromeMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe3eaf5,
      metalness: 0.94,
      roughness: 0.12,
    }),
  );

  const accentHex = getAccentHexForModel(carModel);
  const accentMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 1.45,
      metalness: 0.25,
      roughness: 0.25,
    }),
  );

  const canopyMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x09111f,
      metalness: 0.18,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.88,
    }),
  );

  const tireMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x14161c,
      metalness: 0.04,
      roughness: 0.9,
    }),
  );

  const brakeLightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff223d,
      emissive: 0xff1e38,
      emissiveIntensity: 1.25,
      roughness: 0.18,
    }),
  );

  const headlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4fbff,
      emissive: 0xc2f5ff,
      emissiveIntensity: 2.6,
      roughness: 0.12,
    }),
  );

  const caliperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: accentHex,
      metalness: 0.45,
      roughness: 0.3,
    }),
  );

  const isValkyrie = carModel === 'valkyrie';
  const isVolt = carModel === 'volt';
  const isPhantom = carModel === 'phantom';
  const isTitan = carModel === 'titan';
  const isInterceptor = carModel === 'interceptor';

  const width = isTitan
    ? 2.28
    : isVolt
      ? 2.22
      : isPhantom
        ? 2.18
        : isValkyrie
          ? 2.24
          : isInterceptor
            ? 2.02
            : 2.12;

  const length = isValkyrie
    ? 4.96
    : isInterceptor
      ? 4.8
      : isPhantom
        ? 4.72
        : isVolt
          ? 4.6
          : isTitan
            ? 4.46
            : 4.54;

  const halfL = length * 0.5;
  const engLvl = upgrades?.engine ?? 1;
  const turboLvl = upgrades?.turbo ?? 1;
  const handlingLvl = upgrades?.handling ?? 1;
  const armorLvl = upgrades?.armor ?? 1;

  const wheelRadius = isValkyrie ? 0.45 : isTitan ? 0.48 : 0.42;
  const frontWheelWidth = isValkyrie ? 0.4 : isTitan ? 0.4 : 0.34;
  const rearWheelWidth = isValkyrie ? 0.48 : isTitan ? 0.42 : 0.4;

  const wxFront = isValkyrie ? width * 0.49 : width * 0.47;
  const wxRear = isValkyrie ? width * 0.5 : width * 0.48;
  const wzFront = isValkyrie ? -length * 0.34 : -length * 0.31;
  const wzRear = length * 0.31;

  // =========================================================================
  // 1. SCULPTED PRIMARY MONOCOQUE / HULL (Smooth Bezier Side Profile)
  // Remember: Shape +X -> World -Z (Nose), Shape +Y -> Exact World Y
  // =========================================================================
  const hullDepth = isValkyrie ? 0.56 : isPhantom ? width * 0.48 : width * 0.64;
  const mainShape = new THREE.Shape();

  if (isValkyrie) {
    // Needle F1 nose tapering up to cockpit coaming & sculpted shark engine cover
    mainShape.moveTo(-halfL + 0.38, 0.24);
    mainShape.lineTo(halfL - 0.1, 0.22);
    mainShape.quadraticCurveTo(halfL + 0.14, 0.27, halfL - 0.1, 0.38);
    mainShape.quadraticCurveTo(halfL - 0.85, 0.62, 0.68, 0.72);
    mainShape.lineTo(0.28, 0.75);
    mainShape.lineTo(0.18, 0.54); // Cockpit dip
    mainShape.lineTo(-0.32, 0.54);
    mainShape.lineTo(-0.42, 0.84);
    mainShape.quadraticCurveTo(-0.85, 1.06, -1.65, 0.86);
    mainShape.lineTo(-halfL + 0.42, 0.52);
    mainShape.lineTo(-halfL + 0.28, 0.3);
  } else if (isPhantom) {
    // LMP endurance low central tub + fastback engine spine
    mainShape.moveTo(-halfL + 0.08, 0.23);
    mainShape.lineTo(halfL - 0.2, 0.22);
    mainShape.quadraticCurveTo(halfL + 0.1, 0.3, halfL - 0.12, 0.43);
    mainShape.quadraticCurveTo(halfL - 0.85, 0.66, 0.62, 0.72);
    mainShape.quadraticCurveTo(0.15, 0.78, -0.45, 0.8);
    mainShape.quadraticCurveTo(-1.3, 0.78, -halfL + 0.12, 0.65);
    mainShape.lineTo(-halfL + 0.04, 0.34);
  } else if (isVolt) {
    // Sleek cab-forward cyber hypercar wedge
    mainShape.moveTo(-halfL + 0.1, 0.24);
    mainShape.lineTo(halfL - 0.12, 0.22);
    mainShape.quadraticCurveTo(halfL + 0.14, 0.32, halfL - 0.12, 0.46);
    mainShape.quadraticCurveTo(halfL - 0.82, 0.72, 0.42, 0.8);
    mainShape.quadraticCurveTo(-0.45, 0.84, -halfL + 0.15, 0.71);
    mainShape.lineTo(-halfL + 0.04, 0.36);
  } else if (isInterceptor) {
    // Long-tail speedster: razor nose & flowing rear deck
    mainShape.moveTo(-halfL + 0.06, 0.24);
    mainShape.lineTo(halfL - 0.28, 0.22);
    mainShape.quadraticCurveTo(halfL + 0.15, 0.29, halfL - 0.14, 0.42);
    mainShape.quadraticCurveTo(halfL - 1.0, 0.7, 0.4, 0.81);
    mainShape.quadraticCurveTo(-0.55, 0.86, -halfL + 0.14, 0.66);
    mainShape.lineTo(-halfL + 0.04, 0.34);
  } else if (isTitan) {
    // Armored rally-raid bruiser with high stance
    mainShape.moveTo(-halfL + 0.06, 0.32);
    mainShape.lineTo(halfL - 0.12, 0.32);
    mainShape.lineTo(halfL + 0.04, 0.62);
    mainShape.quadraticCurveTo(halfL - 0.35, 0.94, 0.55, 0.99);
    mainShape.lineTo(-1.25, 1.02);
    mainShape.lineTo(-halfL + 0.04, 0.86);
    mainShape.lineTo(-halfL, 0.46);
  } else {
    // Viper GT: Classic front-mid supercar with sweeping hood and muscular haunches
    mainShape.moveTo(-halfL + 0.08, 0.25);
    mainShape.lineTo(halfL - 0.18, 0.24);
    mainShape.quadraticCurveTo(halfL + 0.1, 0.33, halfL - 0.15, 0.49);
    mainShape.quadraticCurveTo(halfL - 0.82, 0.76, 0.45, 0.84);
    mainShape.quadraticCurveTo(-0.4, 0.88, -halfL + 0.12, 0.76);
    mainShape.lineTo(-halfL + 0.04, 0.36);
  }
  mainShape.closePath();

  const mainHullGeo = trackGeo(createExtrudedProfile(mainShape, hullDepth, 0.055, 0.05, 3, 16));
  const mainHull = new THREE.Mesh(mainHullGeo, paintMaterial);
  mainHull.rotation.y = Math.PI / 2;
  mainHull.castShadow = !isSoftwareGl;
  mainHull.receiveShadow = true;
  bodyGroup.add(mainHull);

  // =========================================================================
  // 2. SCULPTED FENDER FLARES & RECESSED WHEEL WELLS (Closed-Wheel Cars)
  // =========================================================================
  if (!isValkyrie) {
    const fCenter = -wzFront; // positive shape-X
    const rCenter = -wzRear; // negative shape-X
    const archR = wheelRadius + 0.085;
    const fenderShape = new THREE.Shape();

    const rearTailX = -halfL + 0.12;
    const frontTipX = halfL - 0.16;
    const baseHeight = isTitan ? 0.34 : 0.25;
    const crestF = isTitan ? 0.92 : isPhantom ? 0.78 : 0.74;
    const waistY = isTitan ? 0.84 : isPhantom ? 0.62 : 0.68;
    const crestR = isTitan ? 0.96 : isPhantom ? 0.8 : 0.82;

    // Trace fender side profile WITH semicircular wheel-arch cutouts!
    fenderShape.moveTo(rearTailX, baseHeight);
    fenderShape.lineTo(rCenter - archR, baseHeight);
    fenderShape.absarc(rCenter, wheelRadius * 0.95, archR, Math.PI, 0, true);
    fenderShape.lineTo(fCenter - archR, baseHeight);
    fenderShape.absarc(fCenter, wheelRadius * 0.95, archR, Math.PI, 0, true);
    fenderShape.lineTo(frontTipX, baseHeight);
    fenderShape.quadraticCurveTo(frontTipX + 0.14, baseHeight + 0.16, fCenter + 0.45, crestF);
    fenderShape.quadraticCurveTo(0, waistY, rCenter - 0.45, crestR);
    fenderShape.quadraticCurveTo(rearTailX - 0.06, crestR - 0.08, rearTailX, baseHeight);
    fenderShape.closePath();

    const fenderDepth = isPhantom ? 0.34 : 0.25;
    const fenderGeo = trackGeo(createExtrudedProfile(fenderShape, fenderDepth, 0.045, 0.04, 2, 16));
    const fenderOffset = width * 0.5 - fenderDepth * 0.5 - 0.02;

    // Dark recessed wheel-well liner behind the wheels so no daylight shows through
    const linerGeo = trackGeo(new THREE.BoxGeometry(width * 0.84, 0.44, 0.92));
    for (const wz of [wzFront, wzRear]) {
      const liner = new THREE.Mesh(linerGeo, matteDarkMaterial);
      liner.position.set(0, wheelRadius + 0.16, wz);
      bodyGroup.add(liner);
    }

    for (const sx of [-1, 1]) {
      const fender = new THREE.Mesh(fenderGeo, paintMaterial);
      fender.rotation.y = Math.PI / 2;
      fender.position.x = sx * fenderOffset;
      fender.castShadow = !isSoftwareGl;
      fender.receiveShadow = true;
      bodyGroup.add(fender);

      // Side door intake recess / aerodynamic sill blade
      const sillBladeGeo = trackGeo(new THREE.BoxGeometry(0.12, 0.07, length * 0.42));
      const sillBlade = new THREE.Mesh(sillBladeGeo, carbonMaterial);
      sillBlade.position.set(sx * (width * 0.51), baseHeight + 0.04, 0.02);
      bodyGroup.add(sillBlade);

      const sideScoopGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.22, 0.56));
      const sideScoop = new THREE.Mesh(sideScoopGeo, matteDarkMaterial);
      sideScoop.position.set(sx * (width * 0.49), baseHeight + 0.25, 0.26);
      sideScoop.rotation.y = sx * -0.14;
      bodyGroup.add(sideScoop);

      const accentTrimGeo = trackGeo(new THREE.BoxGeometry(0.04, 0.035, length * 0.36));
      const accentTrim = new THREE.Mesh(accentTrimGeo, accentMaterial);
      accentTrim.position.set(sx * (width * 0.53), baseHeight + 0.09, 0.02);
      bodyGroup.add(accentTrim);
    }

    // Front wheel-arch louvers on Viper & Phantom
    if (isPhantom || !isTitan) {
      const louverGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.025, 0.34));
      for (const sx of [-1, 1]) {
        const louver = new THREE.Mesh(louverGeo, matteDarkMaterial);
        louver.position.set(sx * (width * 0.39), crestF + 0.035, wzFront);
        bodyGroup.add(louver);
      }
    }
  }

  // =========================================================================
  // 3. TAPERED UNDERBODY FLOOR, CURVED CARBON SPLITTER & DIFFUSER
  // =========================================================================
  const floorWidth = isValkyrie ? 1.44 : width + 0.02;
  const floorGeo = trackGeo(new THREE.BoxGeometry(floorWidth, 0.07, length - 0.2));
  const floorMesh = new THREE.Mesh(floorGeo, carbonMaterial);
  floorMesh.position.set(0, isTitan ? 0.3 : 0.22, 0);
  floorMesh.castShadow = !isSoftwareGl;
  bodyGroup.add(floorMesh);

  if (!isValkyrie) {
    // Swept plan-view front splitter blade
    const spW = width * 0.5 + 0.08;
    const splitterShape = new THREE.Shape();
    splitterShape.moveTo(-spW, 0);
    splitterShape.lineTo(spW, 0);
    splitterShape.lineTo(spW - 0.14, 0.42);
    splitterShape.quadraticCurveTo(0, 0.54, -(spW - 0.14), 0.42);
    splitterShape.closePath();

    const splitterGeo = trackGeo(createExtrudedProfile(splitterShape, 0.05, 0.015, 0.015, 1, 10));
    splitterGeo.rotateX(Math.PI / 2);
    const frontSplitter = new THREE.Mesh(splitterGeo, carbonMaterial);
    frontSplitter.position.set(0, isTitan ? 0.32 : 0.22, -halfL + 0.22);
    bodyGroup.add(frontSplitter);

    // Front recessed radiator grille mouth
    const grilleGeo = trackGeo(new THREE.BoxGeometry(width * 0.52, 0.15, 0.14));
    const grille = new THREE.Mesh(grilleGeo, matteDarkMaterial);
    grille.position.set(0, isTitan ? 0.44 : 0.33, -halfL + 0.04);
    bodyGroup.add(grille);

    // Dive plane canards (2 pairs when Handling >= 3)
    const canardCount = handlingLvl >= 3 ? 2 : 1;
    const canardGeo = trackGeo(new THREE.BoxGeometry(0.15, 0.032, 0.3));
    for (let c = 0; c < canardCount; c++) {
      for (const sx of [-1, 1]) {
        const canard = new THREE.Mesh(canardGeo, carbonMaterial);
        canard.position.set(sx * (width * 0.5 + 0.04), 0.32 + c * 0.1, -halfL + 0.24);
        canard.rotation.z = sx * 0.24;
        canard.rotation.y = sx * -0.2;
        bodyGroup.add(canard);
      }
    }
  }

  // Rear diffuser tray + 5 sculpted vertical strakes
  const diffW = isValkyrie ? 1.05 : width * 0.74;
  const diffuserBaseGeo = trackGeo(new THREE.BoxGeometry(diffW, 0.12, 0.36));
  const diffuserBase = new THREE.Mesh(diffuserBaseGeo, carbonMaterial);
  diffuserBase.position.set(0, isTitan ? 0.34 : 0.25, halfL - 0.02);
  diffuserBase.rotation.x = -0.26;
  bodyGroup.add(diffuserBase);

  const strakeGeo = trackGeo(new THREE.BoxGeometry(0.032, 0.14, 0.36));
  const strakeSpan = diffW * 0.84;
  for (let f = 0; f < 5; f++) {
    const fx = -strakeSpan * 0.5 + (f / 4) * strakeSpan;
    const strake = new THREE.Mesh(strakeGeo, matteDarkMaterial);
    strake.position.set(fx, isTitan ? 0.31 : 0.23, halfL + 0.02);
    bodyGroup.add(strake);
  }

  // =========================================================================
  // 4. SCULPTED COCKPIT, WINDSHIELD, SIDE MIRRORS & CLASS-SPECIFIC AERO
  // =========================================================================
  if (isValkyrie) {
    // Open-cockpit rim, helmet, visor, curved titanium Halo, overhead airbox, sculpted sidepods & F1 front wing
    const coamingGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.12, 0.96));
    const coaming = new THREE.Mesh(coamingGeo, carbonMaterial);
    coaming.position.set(0, 0.72, -0.02);
    bodyGroup.add(coaming);

    const helmetGeo = trackGeo(new THREE.SphereGeometry(0.175, 18, 14));
    const helmet = new THREE.Mesh(helmetGeo, chromeMaterial);
    helmet.position.set(0, 0.89, 0.08);
    bodyGroup.add(helmet);

    const visorGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.075, 0.12));
    const visor = new THREE.Mesh(visorGeo, accentMaterial);
    visor.position.set(0, 0.9, -0.06);
    bodyGroup.add(visor);

    // Titanium Halo Loop + Front Pylon
    const haloGeo = trackGeo(new THREE.TorusGeometry(0.32, 0.036, 10, 24, Math.PI * 1.15));
    haloGeo.rotateX(Math.PI / 2);
    haloGeo.rotateZ(-Math.PI * 0.075);
    const halo = new THREE.Mesh(haloGeo, chromeMaterial);
    halo.position.set(0, 0.98, 0.04);
    halo.scale.set(0.9, 1, 1.42);
    bodyGroup.add(halo);

    const haloPylonGeo = trackGeo(new THREE.BoxGeometry(0.05, 0.22, 0.06));
    const haloPylon = new THREE.Mesh(haloPylonGeo, carbonMaterial);
    haloPylon.position.set(0, 0.88, -0.42);
    haloPylon.rotation.x = 0.28;
    bodyGroup.add(haloPylon);

    // Sculpted F1 Airbox Scoop & Dorsal Fin
    const airboxShape = new THREE.Shape();
    airboxShape.moveTo(-1.45, 0.8);
    airboxShape.lineTo(0.08, 0.82);
    airboxShape.quadraticCurveTo(0.0, 1.24, -0.25, 1.25);
    airboxShape.quadraticCurveTo(-0.85, 1.22, -1.45, 0.88);
    airboxShape.closePath();
    const airboxGeo = trackGeo(createExtrudedProfile(airboxShape, 0.24, 0.04, 0.035, 2, 12));
    const airbox = new THREE.Mesh(airboxGeo, paintMaterial);
    airbox.rotation.y = Math.PI / 2;
    airbox.position.z = 0.3;
    bodyGroup.add(airbox);

    const airboxInletGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.16, 0.08));
    const airboxInlet = new THREE.Mesh(airboxInletGeo, matteDarkMaterial);
    airboxInlet.position.set(0, 1.12, 0.22);
    bodyGroup.add(airboxInlet);

    // Tapered Coke-bottle F1 sidepods
    const podShape = new THREE.Shape();
    podShape.moveTo(-1.1, 0.24);
    podShape.lineTo(0.85, 0.24);
    podShape.quadraticCurveTo(0.92, 0.54, 0.68, 0.59);
    podShape.quadraticCurveTo(0.0, 0.62, -1.1, 0.44);
    podShape.closePath();
    const podGeo = trackGeo(createExtrudedProfile(podShape, 0.38, 0.045, 0.04, 2, 12));
    const podInletGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.2, 0.1));
    const bargeGeo = trackGeo(new THREE.BoxGeometry(0.04, 0.26, 0.56));

    for (const sx of [-1, 1]) {
      const pod = new THREE.Mesh(podGeo, paintMaterial);
      pod.rotation.y = Math.PI / 2;
      pod.position.set(sx * 0.52, 0, 0.32);
      pod.rotation.z = sx * -0.02;
      pod.castShadow = !isSoftwareGl;
      bodyGroup.add(pod);

      const podInlet = new THREE.Mesh(podInletGeo, matteDarkMaterial);
      podInlet.position.set(sx * 0.52, 0.45, -0.56);
      bodyGroup.add(podInlet);

      const barge = new THREE.Mesh(bargeGeo, carbonMaterial);
      barge.position.set(sx * 0.74, 0.36, -0.78);
      barge.rotation.y = sx * 0.12;
      bodyGroup.add(barge);

      const podAccentGeo = trackGeo(new THREE.BoxGeometry(0.035, 0.04, 1.52));
      const podAccent = new THREE.Mesh(podAccentGeo, accentMaterial);
      podAccent.position.set(sx * 0.75, 0.46, 0.34);
      bodyGroup.add(podAccent);
    }

    // Swept Multi-Element F1 Front Wing + Endplates
    const fWingMainGeo = trackGeo(new THREE.BoxGeometry(width + 0.16, 0.045, 0.42));
    const fWingMain = new THREE.Mesh(fWingMainGeo, carbonMaterial);
    fWingMain.position.set(0, 0.22, -halfL - 0.02);
    bodyGroup.add(fWingMain);

    const fWingFlapGeo = trackGeo(new THREE.BoxGeometry(width + 0.06, 0.038, 0.22));
    const fWingFlap = new THREE.Mesh(fWingFlapGeo, paintMaterial);
    fWingFlap.position.set(0, 0.3, -halfL + 0.08);
    fWingFlap.rotation.x = 0.24;
    bodyGroup.add(fWingFlap);

    const fEndGeo = trackGeo(new THREE.BoxGeometry(0.045, 0.24, 0.52));
    for (const sx of [-1, 1]) {
      const fEnd = new THREE.Mesh(fEndGeo, paintMaterial);
      fEnd.position.set(sx * (width * 0.5 + 0.08), 0.3, -halfL);
      bodyGroup.add(fEnd);
    }

    // Exposed Carbon Double-Wishbone Suspension Arms (Front + Rear)
    const armGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.62, 8));
    armGeo.rotateZ(Math.PI / 2);
    for (const sx of [-1, 1]) {
      for (const wz of [wzFront, wzRear]) {
        const upperArm = new THREE.Mesh(armGeo, carbonMaterial);
        upperArm.position.set(sx * 0.68, 0.5, wz - 0.06);
        upperArm.rotation.y = sx * 0.18;
        upperArm.rotation.z = sx * -0.1;

        const lowerArm = new THREE.Mesh(armGeo, satinGunmetalMaterial);
        lowerArm.position.set(sx * 0.68, 0.35, wz + 0.08);
        lowerArm.rotation.y = sx * -0.16;

        bodyGroup.add(upperArm, lowerArm);
      }
    }
  } else if (isVolt) {
    // Seamless Panoramic Bubble Dome + Floating Roof Aero Spine + Mirrors
    const domeGeo = trackGeo(new THREE.SphereGeometry(0.68, 24, 16));
    domeGeo.scale(width * 0.48, 0.54, length * 0.34);
    const dome = new THREE.Mesh(domeGeo, canopyMaterial);
    dome.position.set(0, 0.84, 0.08);
    bodyGroup.add(dome);

    const spineGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.09, 1.38));
    const spine = new THREE.Mesh(spineGeo, paintMaterial);
    spine.position.set(0, 1.07, 0.65);
    spine.rotation.x = -0.2;
    bodyGroup.add(spine);
  } else {
    // Sculpted Curved Extruded Glasshouse Canopy
    const glassShape = new THREE.Shape();
    if (isPhantom) {
      glassShape.moveTo(-0.98, 0.72);
      glassShape.lineTo(0.86, 0.7);
      glassShape.quadraticCurveTo(0.32, 1.15, 0.0, 1.15);
      glassShape.quadraticCurveTo(-0.55, 1.15, -0.98, 0.72);
    } else if (isTitan) {
      glassShape.moveTo(-1.12, 0.96);
      glassShape.lineTo(0.82, 0.96);
      glassShape.lineTo(0.45, 1.38);
      glassShape.lineTo(-0.78, 1.38);
    } else if (isInterceptor) {
      glassShape.moveTo(-1.15, 0.76);
      glassShape.lineTo(0.9, 0.74);
      glassShape.quadraticCurveTo(0.36, 1.16, -0.06, 1.16);
      glassShape.quadraticCurveTo(-0.62, 1.16, -1.15, 0.76);
    } else {
      glassShape.moveTo(-1.08, 0.79);
      glassShape.lineTo(0.88, 0.77);
      glassShape.quadraticCurveTo(0.36, 1.2, -0.04, 1.2);
      glassShape.quadraticCurveTo(-0.58, 1.2, -1.08, 0.79);
    }
    glassShape.closePath();

    const glassWidth = isPhantom ? width * 0.44 : isTitan ? width * 0.62 : width * 0.56;
    const canopyGeo = trackGeo(createExtrudedProfile(glassShape, glassWidth, 0.045, 0.04, 2, 14));
    const canopyMesh = new THREE.Mesh(canopyGeo, canopyMaterial);
    canopyMesh.rotation.y = Math.PI / 2;
    canopyMesh.position.z = 0.14;
    bodyGroup.add(canopyMesh);

    // Body-colored Roof Crown Cap for crisp two-tone automotive realism
    if (!isTitan) {
      const capGeo = trackGeo(new THREE.BoxGeometry(glassWidth * 0.78, 0.045, 0.82));
      const cap = new THREE.Mesh(capGeo, isPhantom ? carbonMaterial : paintMaterial);
      cap.position.set(0, isPhantom ? 1.14 : 1.18, 0.25);
      bodyGroup.add(cap);

      // Roof Air Intake Scoop
      const scoopGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.09, 0.46));
      const scoop = new THREE.Mesh(scoopGeo, carbonMaterial);
      scoop.position.set(0, isPhantom ? 1.19 : 1.23, 0.42);
      bodyGroup.add(scoop);
    }
  }

  // Sculpted Aerodynamic Wing Mirrors (Closed-wheel cars)
  if (!isValkyrie) {
    const stalkGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.035, 0.05));
    const podGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.075, 0.11));
    for (const sx of [-1, 1]) {
      const stalk = new THREE.Mesh(stalkGeo, carbonMaterial);
      stalk.position.set(sx * (width * 0.44), isTitan ? 0.98 : 0.81, -0.58);
      stalk.rotation.z = sx * 0.22;

      const mirrorPod = new THREE.Mesh(podGeo, paintMaterial);
      mirrorPod.position.set(sx * (width * 0.51), isTitan ? 1.02 : 0.84, -0.57);
      bodyGroup.add(stalk, mirrorPod);
    }
  }

  // Phantom LMP Dorsal Shark Fin
  if (isPhantom) {
    const finShape = new THREE.Shape();
    finShape.moveTo(-1.72, 0.76);
    finShape.lineTo(-0.55, 0.78);
    finShape.lineTo(-0.62, 1.22);
    finShape.quadraticCurveTo(-1.2, 1.22, -1.72, 1.08);
    finShape.closePath();

    const sharkGeo = trackGeo(createExtrudedProfile(finShape, 0.045, 0.01, 0.01, 1, 10));
    const sharkFin = new THREE.Mesh(sharkGeo, paintMaterial);
    sharkFin.rotation.y = Math.PI / 2;
    bodyGroup.add(sharkFin);

    const trimGeo = trackGeo(new THREE.BoxGeometry(0.055, 0.04, 1.08));
    const trim = new THREE.Mesh(trimGeo, accentMaterial);
    trim.position.set(0, 1.21, 1.15);
    trim.rotation.x = 0.08;
    bodyGroup.add(trim);
  }

  // =========================================================================
  // 5. AIRFOIL REAR SPOILERS / ACTIVE WINGS
  // =========================================================================
  const wingBoost = Math.max(0, handlingLvl - 1) * 0.045;
  const wingY = (isVolt ? 1.14 : isValkyrie ? 1.26 : isTitan ? 1.38 : 1.18) + wingBoost;

  if (isVolt) {
    // Volt Hyperion: Twin Outward-Angled Active Aero Fins + Center Bridge Blade
    const bridgeGeo = trackGeo(new THREE.BoxGeometry(width * 0.86, 0.055, 0.34));
    const bridge = new THREE.Mesh(bridgeGeo, carbonMaterial);
    bridge.position.set(0, wingY - 0.04, halfL - 0.14);
    bridge.rotation.x = 0.14;
    bridge.castShadow = !isSoftwareGl;
    bodyGroup.add(bridge);

    const activeFinGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.36, 0.48));
    const finGlowGeo = trackGeo(new THREE.BoxGeometry(0.07, 0.045, 0.44));
    for (const sx of [-1, 1]) {
      const fin = new THREE.Mesh(activeFinGeo, paintMaterial);
      fin.position.set(sx * (width * 0.41), wingY + 0.04, halfL - 0.18);
      fin.rotation.z = sx * -0.26;
      bodyGroup.add(fin);

      const finGlow = new THREE.Mesh(finGlowGeo, accentMaterial);
      finGlow.position.set(sx * (width * 0.44), wingY + 0.18, halfL - 0.18);
      finGlow.rotation.z = sx * -0.26;
      bodyGroup.add(finGlow);
    }
  } else {
    // Airfoil Cross-Section Wing Blade
    const bladeW = isValkyrie ? 1.66 : width + 0.14;
    const foilShape = new THREE.Shape();
    foilShape.moveTo(-0.22, 0.03);
    foilShape.quadraticCurveTo(0.0, 0.075, 0.2, 0.01);
    foilShape.quadraticCurveTo(0.0, -0.01, -0.22, 0.03);
    foilShape.closePath();

    const wingBladeGeo = trackGeo(createExtrudedProfile(foilShape, bladeW, 0.01, 0.01, 1, 10));
    const wingBlade = new THREE.Mesh(wingBladeGeo, carbonMaterial);
    wingBlade.rotation.y = Math.PI / 2;
    wingBlade.position.set(0, wingY, halfL - 0.2);
    wingBlade.castShadow = !isSoftwareGl;
    bodyGroup.add(wingBlade);

    // Secondary Upper DRS Flap on Valkyrie or Handling >= 3
    if (isValkyrie || handlingLvl >= 3) {
      const drsGeo = trackGeo(new THREE.BoxGeometry(bladeW - 0.08, 0.038, 0.18));
      const drs = new THREE.Mesh(drsGeo, paintMaterial);
      drs.position.set(0, wingY + 0.11, halfL - 0.08);
      drs.rotation.x = 0.28;
      bodyGroup.add(drs);
    }

    // Endplates
    const endShape = new THREE.Shape();
    endShape.moveTo(-0.28, -0.14);
    endShape.lineTo(0.24, -0.1);
    endShape.lineTo(0.2, 0.16);
    endShape.lineTo(-0.24, 0.12);
    endShape.closePath();
    const endGeo = trackGeo(createExtrudedProfile(endShape, 0.04, 0.01, 0.01, 1, 6));
    for (const sx of [-1, 1]) {
      const endPlate = new THREE.Mesh(endGeo, paintMaterial);
      endPlate.rotation.y = Math.PI / 2;
      endPlate.position.set(sx * (bladeW * 0.5), wingY, halfL - 0.2);
      bodyGroup.add(endPlate);
    }

    // Wing Stanchions (Swan-neck vs F1 Central Pylon vs Dual Struts)
    if (isPhantom) {
      const swanGeo = trackGeo(new THREE.BoxGeometry(0.05, 0.4, 0.16));
      for (const sx of [-0.36, 0.36]) {
        const swan = new THREE.Mesh(swanGeo, chromeMaterial);
        swan.position.set(sx, wingY - 0.14, halfL - 0.24);
        swan.rotation.x = -0.28;
        bodyGroup.add(swan);
      }
    } else if (isValkyrie) {
      const pylonGeo = trackGeo(new THREE.BoxGeometry(0.065, 0.52, 0.22));
      const pylon = new THREE.Mesh(pylonGeo, carbonMaterial);
      pylon.position.set(0, wingY - 0.26, halfL - 0.22);
      bodyGroup.add(pylon);
    } else {
      const strutGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.38, 0.16));
      for (const sx of [-0.44, 0.44]) {
        const strut = new THREE.Mesh(strutGeo, satinGunmetalMaterial);
        strut.position.set(sx, wingY - 0.18, halfL - 0.25);
        strut.rotation.x = -0.14;
        bodyGroup.add(strut);
      }
    }
  }

  // =========================================================================
  // 6. RECESSED HEADLIGHTS, DRL BLADES & REAR BRAKE SIGNATURE
  // =========================================================================
  if (isVolt) {
    const frontBarGeo = trackGeo(new THREE.BoxGeometry(width * 0.84, 0.055, 0.1));
    const frontBar = new THREE.Mesh(frontBarGeo, headlightMat);
    frontBar.position.set(0, 0.43, -halfL + 0.02);
    bodyGroup.add(frontBar);
  } else if (!isValkyrie) {
    const housingGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.11, 0.14));
    const drlGeo = trackGeo(new THREE.BoxGeometry(isInterceptor ? 0.44 : 0.38, 0.045, 0.08));
    for (const sx of [-1, 1]) {
      const housing = new THREE.Mesh(housingGeo, matteDarkMaterial);
      housing.position.set(sx * (width * 0.33), isTitan ? 0.6 : 0.48, -halfL + 0.04);
      housing.rotation.y = sx * -0.16;

      const drl = new THREE.Mesh(drlGeo, headlightMat);
      drl.position.set(sx * (width * 0.33), isTitan ? 0.6 : 0.48, -halfL);
      drl.rotation.y = sx * -0.16;
      bodyGroup.add(housing, drl);
    }
  }

  const brakeLights: THREE.Mesh[] = [];
  if (isVolt || isPhantom) {
    const rearBarGeo = trackGeo(new THREE.BoxGeometry(width * 0.86, 0.065, 0.08));
    const rearBar = new THREE.Mesh(rearBarGeo, brakeLightMat);
    rearBar.position.set(0, 0.62, halfL - 0.02);
    bodyGroup.add(rearBar);
    brakeLights.push(rearBar);
  } else if (isValkyrie) {
    const rainLightGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.16, 0.08));
    const rainLight = new THREE.Mesh(rainLightGeo, brakeLightMat);
    rainLight.position.set(0, 0.42, halfL - 0.12);
    bodyGroup.add(rainLight);
    brakeLights.push(rainLight);
  } else {
    const brakeGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.075, 0.08));
    for (const sx of [-1, 1]) {
      const bl = new THREE.Mesh(brakeGeo, brakeLightMat);
      bl.position.set(sx * (width * 0.31), isTitan ? 0.68 : 0.6, halfL - 0.02);
      bodyGroup.add(bl);
      brakeLights.push(bl);
    }
  }

  // =========================================================================
  // 7. EXHAUST THRUSTERS, UPGRADE MODS & NITRO AFTERBURNER FLAMES
  // =========================================================================
  const exhaustOuterGeo = trackGeo(new THREE.CylinderGeometry(0.095, 0.115, 0.24, 14));
  exhaustOuterGeo.rotateX(Math.PI / 2);
  const exhaustInnerGeo = trackGeo(new THREE.CylinderGeometry(0.07, 0.07, 0.26, 12));
  exhaustInnerGeo.rotateX(Math.PI / 2);

  const flameMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: carModel === 'phantom' ? 0xff9f1c : carModel === 'valkyrie' ? 0xff5a36 : 0x38f9ff,
      transparent: true,
      opacity: 0.92,
    }),
  );
  const flameGeo = trackGeo(new THREE.ConeGeometry(0.13, 1.25, 10));
  flameGeo.rotateX(Math.PI / 2);
  flameGeo.translate(0, 0, 0.62);

  const nitroFlames: THREE.Mesh[] = [];
  if (isValkyrie) {
    const centerEx = new THREE.Mesh(exhaustOuterGeo, chromeMaterial);
    centerEx.position.set(0, 0.56, halfL - 0.12);
    const centerBore = new THREE.Mesh(exhaustInnerGeo, matteDarkMaterial);
    centerBore.position.set(0, 0.56, halfL - 0.11);
    bodyGroup.add(centerEx, centerBore);

    const flameC = new THREE.Mesh(flameGeo, flameMat);
    flameC.position.set(0, 0.56, halfL - 0.02);
    flameC.visible = false;
    bodyGroup.add(flameC);
    nitroFlames.push(flameC);
  } else {
    const exSpread = isTitan || engLvl >= 3 ? [0.28, 0.48] : [0.34];
    for (const offset of exSpread) {
      for (const sx of [-1, 1]) {
        const ex = new THREE.Mesh(exhaustOuterGeo, chromeMaterial);
        ex.position.set(sx * offset, 0.36, halfL - 0.02);
        const bore = new THREE.Mesh(exhaustInnerGeo, matteDarkMaterial);
        bore.position.set(sx * offset, 0.36, halfL - 0.01);
        bodyGroup.add(ex, bore);
      }
    }
    for (const sx of [-1, 1]) {
      const fl = new THREE.Mesh(flameGeo, flameMat);
      fl.position.set(sx * 0.34, 0.36, halfL + 0.08);
      fl.visible = false;
      bodyGroup.add(fl);
      nitroFlames.push(fl);
    }
  }

  // Upgrade-reactive Twin-Turbo Engine Deck Plenums
  if (engLvl >= 3 || turboLvl >= 3) {
    const plenumGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.09, 0.54));
    const plenum = new THREE.Mesh(plenumGeo, chromeMaterial);
    plenum.position.set(0, isTitan ? 1.05 : 0.85, 1.0);
    bodyGroup.add(plenum);
  }

  // Titan Armored Bull-Bar & Roof Spotlight Array + Armor Upgrades
  if (isTitan || armorLvl >= 3) {
    if (!isValkyrie) {
      const bumperGeo = trackGeo(new THREE.BoxGeometry(width * 0.92, 0.14, 0.18));
      const bumper = new THREE.Mesh(bumperGeo, satinGunmetalMaterial);
      bumper.position.set(0, isTitan ? 0.42 : 0.34, -halfL - 0.02);
      bodyGroup.add(bumper);
    }
    if (isTitan) {
      const bullbarGeo = trackGeo(new THREE.BoxGeometry(width * 0.68, 0.075, 0.08));
      const bullbar = new THREE.Mesh(bullbarGeo, accentMaterial);
      bullbar.position.set(0, 0.56, -halfL - 0.06);
      bodyGroup.add(bullbar);

      // Exo roll-cage rails + quad spotlights
      const railGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 1.55, 8));
      railGeo.rotateX(Math.PI / 2);
      for (const sx of [-0.56, 0.56]) {
        const rail = new THREE.Mesh(railGeo, satinGunmetalMaterial);
        rail.position.set(sx, 1.4, 0.2);
        bodyGroup.add(rail);
      }

      const spotGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.065, 0.09, 12));
      spotGeo.rotateX(Math.PI / 2);
      for (const lx of [-0.34, -0.11, 0.11, 0.34]) {
        const spot = new THREE.Mesh(spotGeo, headlightMat);
        spot.position.set(lx, 1.44, -0.16);
        bodyGroup.add(spot);
      }
    }
  }

  // =========================================================================
  // 8. HIGH-CRAFT LATHE TIRES, DEEP-DISH RIMS, SLOTTED DISCS & Y-SPOKES
  // =========================================================================
  const fTireGeo = trackGeo(createTireGeometry(wheelRadius, frontWheelWidth));
  const rTireGeo = trackGeo(createTireGeometry(wheelRadius, rearWheelWidth));

  const fRimBarrelGeo = trackGeo(
    new THREE.CylinderGeometry(wheelRadius * 0.64, wheelRadius * 0.64, frontWheelWidth * 0.86, 22, 1, true),
  );
  fRimBarrelGeo.rotateZ(Math.PI / 2);

  const rRimBarrelGeo = trackGeo(
    new THREE.CylinderGeometry(wheelRadius * 0.64, wheelRadius * 0.64, rearWheelWidth * 0.86, 22, 1, true),
  );
  rRimBarrelGeo.rotateZ(Math.PI / 2);

  const rimDishGeo = trackGeo(
    new THREE.CylinderGeometry(wheelRadius * 0.62, wheelRadius * 0.62, 0.06, 20),
  );
  rimDishGeo.rotateZ(Math.PI / 2);

  const rotorGeo = trackGeo(
    new THREE.CylinderGeometry(wheelRadius * 0.52, wheelRadius * 0.52, 0.05, 18),
  );
  rotorGeo.rotateZ(Math.PI / 2);

  const centerLockGeo = trackGeo(
    new THREE.CylinderGeometry(wheelRadius * 0.17, wheelRadius * 0.2, 0.1, 12),
  );
  centerLockGeo.rotateZ(Math.PI / 2);

  const caliperGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.19, 0.15));
  const spokeBarGeo = trackGeo(new THREE.BoxGeometry(0.045, 0.048, wheelRadius * 1.16));
  const voltRingGeo = trackGeo(new THREE.TorusGeometry(wheelRadius * 0.58, 0.028, 8, 24));
  voltRingGeo.rotateY(Math.PI / 2);

  const wheelPositions: Array<[number, number, number, boolean, number]> = [
    [-wxFront, wheelRadius, wzFront, true, -1],
    [wxFront, wheelRadius, wzFront, true, 1],
    [-wxRear, wheelRadius, wzRear, false, -1],
    [wxRear, wheelRadius, wzRear, false, 1],
  ];

  const wheels: THREE.Group[] = [];
  const frontPivots: THREE.Group[] = [];

  for (const [wx, wy, wz, isFront, sideSign] of wheelPositions) {
    const wWidth = isFront ? frontWheelWidth : rearWheelWidth;
    const pivot = new THREE.Group();
    pivot.position.set(wx, wy, wz);

    // Fixed steering-knuckle brake caliper slightly inboard behind spokes
    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    caliper.position.set(sideSign * (wWidth * 0.12), 0.07, -wheelRadius * 0.27);
    pivot.add(caliper);

    const wheelSpinGroup = new THREE.Group();
    const tire = new THREE.Mesh(isFront ? fTireGeo : rTireGeo, tireMaterial);
    tire.castShadow = !isSoftwareGl;

    const barrelMat = isPhantom || isTitan ? satinGunmetalMaterial : chromeMaterial;
    const rimBarrel = new THREE.Mesh(isFront ? fRimBarrelGeo : rRimBarrelGeo, barrelMat);
    const innerBackplate = new THREE.Mesh(rimDishGeo, matteDarkMaterial);
    innerBackplate.position.x = -sideSign * (wWidth * 0.22);

    const rotor = new THREE.Mesh(rotorGeo, chromeMaterial);
    rotor.position.x = -sideSign * (wWidth * 0.08);

    const hub = new THREE.Mesh(centerLockGeo, accentMaterial);
    hub.position.x = sideSign * (wWidth * 0.34);

    wheelSpinGroup.add(tire, rimBarrel, innerBackplate, rotor, hub);

    if (isValkyrie) {
      // Modern F1 Aero Wheel Cover Disc + Accent Ring
      const cover = new THREE.Mesh(rimDishGeo, carbonMaterial);
      cover.position.x = sideSign * (wWidth * 0.32);
      const aeroRing = new THREE.Mesh(voltRingGeo, accentMaterial);
      aeroRing.position.x = sideSign * (wWidth * 0.36);
      wheelSpinGroup.add(cover, aeroRing);
    } else {
      if (isVolt) {
        const plasmaRing = new THREE.Mesh(voltRingGeo, accentMaterial);
        plasmaRing.position.x = sideSign * (wWidth * 0.38);
        wheelSpinGroup.add(plasmaRing);
      }

      // Twin-Spoke Star Alloy Face placed near outer dish lip
      const spokeCount = isPhantom ? 4 : 3;
      const spokeMat = isTitan ? matteDarkMaterial : chromeMaterial;
      for (let s = 0; s < spokeCount; s++) {
        const angle = (s / spokeCount) * Math.PI;
        for (const offsetA of [-0.08, 0.08]) {
          const sp = new THREE.Mesh(spokeBarGeo, spokeMat);
          sp.position.x = sideSign * (wWidth * 0.32);
          sp.rotation.x = angle + offsetA;
          wheelSpinGroup.add(sp);
        }
      }
    }

    pivot.add(wheelSpinGroup);
    root.add(pivot);
    wheels.push(wheelSpinGroup);
    if (isFront) frontPivots.push(pivot);
  }

  // =========================================================================
  // 9. ENERGY SHIELD DOME & CONTACT SHADOW
  // =========================================================================
  const shieldGeo = trackGeo(new THREE.SphereGeometry(2.95, 24, 18));
  const shieldMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.28,
      wireframe: true,
      depthWrite: false,
    }),
  );
  const shieldMesh = new THREE.Mesh(shieldGeo, shieldMat);
  shieldMesh.position.y = 0.78;
  shieldMesh.renderOrder = 10;
  shieldMesh.visible = false;
  root.add(shieldMesh);

  if (contactShadowMap) {
    const shadowGeo = trackGeo(new THREE.PlaneGeometry(width * 1.65, length * 1.32));
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = trackMat(
      new THREE.MeshBasicMaterial({
        map: contactShadowMap,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
      }),
    );
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.position.y = 0.025;
    shadowPlane.renderOrder = 1;
    root.add(shadowPlane);
  }

  let spinAngle = 0;

  return {
    root,
    bodyGroup,
    wheels,
    frontPivots,
    shieldMesh,
    nitroFlames,
    brakeLights,
    paintMaterial,
    accentMaterial,
    setPaint: (hex: string) => {
      paintMaterial.color.set(hex);
    },
    updateVisuals: ({
      dt,
      speed,
      steerAngle,
      pitch,
      roll,
      bounceY,
      nitroActive,
      shieldActive,
      braking,
      spinning,
    }) => {
      const wheelRotDelta = (speed / wheelRadius) * dt;
      for (const w of wheels) {
        w.rotation.x -= wheelRotDelta;
      }
      for (const fp of frontPivots) {
        fp.rotation.y = THREE.MathUtils.damp(fp.rotation.y, steerAngle * 0.55, 14, dt);
      }

      if (spinning) {
        spinAngle = (spinAngle + dt * 13.5) % (Math.PI * 2);
      } else if (Math.abs(spinAngle) > 0.001) {
        if (spinAngle > Math.PI) spinAngle -= Math.PI * 2;
        if (spinAngle < -Math.PI) spinAngle += Math.PI * 2;
        spinAngle = THREE.MathUtils.damp(spinAngle, 0, 12, dt);
        if (Math.abs(spinAngle) < 0.002) spinAngle = 0;
      }

      bodyGroup.rotation.y = spinAngle;
      bodyGroup.rotation.x = THREE.MathUtils.damp(bodyGroup.rotation.x, pitch, 10, dt);
      bodyGroup.rotation.z = THREE.MathUtils.damp(bodyGroup.rotation.z, roll, 10, dt);
      bodyGroup.position.y = THREE.MathUtils.damp(bodyGroup.position.y, bounceY, 12, dt);

      brakeLightMat.emissiveIntensity = braking ? 3.5 : 1.05;

      for (let i = 0; i < nitroFlames.length; i++) {
        const fl = nitroFlames[i];
        fl.visible = nitroActive;
        if (nitroActive) {
          const flicker = 0.85 + Math.random() * 0.45;
          fl.scale.set(1, 1, flicker * (i === 0 ? 1 : 0.95));
        }
      }

      shieldMesh.visible = shieldActive;
      if (shieldActive) {
        shieldMesh.rotation.y += dt * 1.6;
        shieldMesh.rotation.z += dt * 0.8;
      }
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
