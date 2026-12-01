import * as THREE from 'three';

export const MILITARY_BASE_CENTER = new THREE.Vector3(-250, 4.0, 60);

export const MILITARY_BASE_BOUNDS = {
  minX: -328,
  maxX: -172,
  minZ: -16,
  maxZ: 136,
  floorY: 4.0,
};

export const MILITARY_CAR_SPAWN_POS = new THREE.Vector3(-262, 4.0, 102);
export const MILITARY_JET_PARK_POS = new THREE.Vector3(-244, 4.0, 52);

export interface MilitaryJetRig {
  root: THREE.Group;
  updateVisuals: (opts: {
    dt: number;
    throttle: number;
    afterburner: boolean;
    airborne: boolean;
    rollRate?: number;
  }) => void;
  dispose: () => void;
}

export interface MilitaryBaseWorld {
  group: THREE.Group;
  parkedJetPos: THREE.Vector3;
  setParkedJetVisible: (visible: boolean) => void;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

let sharedStealthHullTex: THREE.CanvasTexture | null = null;

function getStealthHullTexture(): THREE.CanvasTexture {
  if (sharedStealthHullTex) return sharedStealthHullTex;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Base radar-absorbent slate coating
  ctx.fillStyle = '#404a5a';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle metallic/RAM mottled texture
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const tone = Math.random() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(15,23,42,0.06)';
    ctx.fillStyle = tone;
    ctx.fillRect(x, y, 3 + Math.random() * 8, 2);
  }

  // Sawtooth stealth panel seams
  ctx.strokeStyle = 'rgba(20, 26, 36, 0.42)';
  ctx.lineWidth = 2;
  for (let y = 32; y < 512; y += 64) {
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 32) {
      const py = y + ((x / 32) % 2 === 0 ? -8 : 8);
      if (x === 0) ctx.moveTo(x, py);
      else ctx.lineTo(x, py);
    }
    ctx.stroke();
  }

  // Longitudinal access bay lines & rivets
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
  ctx.lineWidth = 1.5;
  for (let x = 64; x < 512; x += 128) {
    ctx.strokeRect(x, 48, 92, 180);
    ctx.strokeRect(x, 280, 92, 180);
  }

  // Low-vis stealth stencil bars
  ctx.fillStyle = 'rgba(203, 213, 225, 0.22)';
  ctx.fillRect(28, 240, 44, 6);
  ctx.fillRect(440, 240, 44, 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  sharedStealthHullTex = tex;
  return tex;
}

/**
 * Builds a high-detail composite 3D stealth military fighter jet (F-22 Apex Strike)
 * oriented nose-first along local -Z to match the simulation vehicle coordinate frame.
 */
export function buildMilitaryJetRig(isSoftwareGl: boolean, accentHex = '#38bdf8'): MilitaryJetRig {
  const root = new THREE.Group();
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

  const hullTex = getStealthHullTexture();

  const hullMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: hullTex,
      roughness: 0.4,
      metalness: 0.64,
    }),
  );
  const darkArmorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1c2330,
      roughness: 0.68,
      metalness: 0.38,
    }),
  );
  const carbonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f141d,
      roughness: 0.8,
      metalness: 0.25,
    }),
  );
  const titaniumMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7c8ea6,
      roughness: 0.24,
      metalness: 0.9,
    }),
  );
  const burntTiMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b5368,
      emissive: 0x1e293b,
      emissiveIntensity: 0.25,
      roughness: 0.28,
      metalness: 0.88,
    }),
  );
  const canopyMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xeab308,
      emissive: 0x451a03,
      emissiveIntensity: 0.32,
      roughness: 0.06,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: 0.78,
    }),
  );
  const hudGlassMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
    }),
  );
  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(accentHex),
      emissive: new THREE.Color(accentHex),
      emissiveIntensity: 0.9,
      roughness: 0.28,
      metalness: 0.45,
    }),
  );
  const navRedMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff2244 }));
  const navGreenMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x22ff77 }));
  const flameOuterMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xff7b00,
      transparent: true,
      opacity: 0.86,
    }),
  );
  const flameCoreMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.96,
    }),
  );
  const shockDiamondMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
    }),
  );
  const missileTipMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff2e55,
      emissive: 0x881337,
      emissiveIntensity: 0.65,
      roughness: 0.25,
    }),
  );

  const airframe = new THREE.Group();
  airframe.position.y = 1.38;
  root.add(airframe);

  // 1. Sculpted Chined Stealth Fuselage Spine (beveled octagonal cross-section extruded -Z to +Z)
  const fuseProfile = new THREE.Shape();
  fuseProfile.moveTo(-1.05, -0.14);
  fuseProfile.lineTo(-0.76, 0.34);
  fuseProfile.lineTo(-0.34, 0.48);
  fuseProfile.lineTo(0.34, 0.48);
  fuseProfile.lineTo(0.76, 0.34);
  fuseProfile.lineTo(1.05, -0.14);
  fuseProfile.lineTo(0.68, -0.44);
  fuseProfile.lineTo(-0.68, -0.44);
  fuseProfile.closePath();

  const fuselageGeo = trackGeo(
    new THREE.ExtrudeGeometry(fuseProfile, {
      depth: 8.2,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.08,
      bevelSegments: 2,
    }),
  );
  fuselageGeo.translate(0, 0, -4.1);
  const fuselage = new THREE.Mesh(fuselageGeo, hullMat);
  fuselage.position.set(0, 0.02, 0.35);
  fuselage.castShadow = !isSoftwareGl;
  airframe.add(fuselage);

  // Twin Dorsal Engine Nacelle Blisters feeding aft nozzles
  const nacelleGeo = trackGeo(new THREE.CylinderGeometry(0.41, 0.45, 5.1, 12));
  nacelleGeo.rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    const nacelle = new THREE.Mesh(nacelleGeo, hullMat);
    nacelle.position.set(side * 0.5, 0.18, 1.9);
    nacelle.scale.set(1.05, 0.82, 1.0);
    nacelle.castShadow = !isSoftwareGl;
    airframe.add(nacelle);
  }

  // Ventral Weapons Bay Ridge & Arrestor Hook
  const bayGeo = trackGeo(new THREE.BoxGeometry(1.12, 0.14, 4.4));
  const bay = new THREE.Mesh(bayGeo, darkArmorMat);
  bay.position.set(0, -0.44, 0.4);
  airframe.add(bay);

  const hookShaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.035, 0.04, 1.65, 6)), titaniumMat);
  hookShaft.rotation.x = Math.PI / 2 - 0.14;
  hookShaft.position.set(0, -0.36, 4.2);
  airframe.add(hookShaft);

  // 2. Contoured Ogive Stealth Radome Nose (pointing along -Z)
  const nosePts = [
    new THREE.Vector2(0.0, 2.15),
    new THREE.Vector2(0.18, 1.75),
    new THREE.Vector2(0.44, 1.1),
    new THREE.Vector2(0.72, 0.25),
    new THREE.Vector2(0.92, -0.75),
    new THREE.Vector2(0.98, -1.75),
  ];
  const noseGeo = trackGeo(new THREE.LatheGeometry(nosePts, 10));
  noseGeo.rotateX(-Math.PI / 2);
  noseGeo.scale(1.06, 0.52, 1.0);
  const nose = new THREE.Mesh(noseGeo, darkArmorMat);
  nose.position.set(0, -0.04, -5.45);
  nose.castShadow = !isSoftwareGl;
  airframe.add(nose);

  // IRST sensor turret & Pitot probe
  const irst = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.11, 8, 8)), hudGlassMat);
  irst.position.set(0, 0.24, -4.35);
  const pitotGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.048, 0.95, 6));
  pitotGeo.rotateX(-Math.PI / 2);
  const pitot = new THREE.Mesh(pitotGeo, titaniumMat);
  pitot.position.set(0, -0.05, -7.95);
  airframe.add(irst, pitot);

  // 3. Swept Delta Main Wings + Leading-Edge Root Extensions (LERX)
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, -3.55);
  wingShape.lineTo(1.25, -2.55);
  wingShape.lineTo(5.9, 1.65);
  wingShape.lineTo(5.9, 2.85);
  wingShape.lineTo(4.2, 3.05);
  wingShape.lineTo(1.15, 3.28);
  wingShape.lineTo(-1.15, 3.28);
  wingShape.lineTo(-4.2, 3.05);
  wingShape.lineTo(-5.9, 2.85);
  wingShape.lineTo(-5.9, 1.65);
  wingShape.lineTo(-1.25, -2.55);
  wingShape.closePath();

  const wingGeo = trackGeo(
    new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.09,
      bevelSegments: 2,
    }),
  );
  wingGeo.rotateX(Math.PI / 2);
  const wings = new THREE.Mesh(wingGeo, hullMat);
  wings.position.set(0, 0.04, -0.25);
  wings.castShadow = !isSoftwareGl;
  airframe.add(wings);

  // Wing accent tactical stripes + Wingtip Navigation Light Pods (Port Red / Starboard Green)
  const stripeGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.16, 1.15));
  const navGeo = trackGeo(new THREE.SphereGeometry(0.09, 8, 8));
  const leftTip = new THREE.Mesh(stripeGeo, accentMat);
  leftTip.position.set(-5.92, -0.02, 2.02);
  const rightTip = new THREE.Mesh(stripeGeo, accentMat);
  rightTip.position.set(5.92, -0.02, 2.02);
  const portNav = new THREE.Mesh(navGeo, navRedMat);
  portNav.position.set(-5.96, -0.01, 1.44);
  const stbdNav = new THREE.Mesh(navGeo, navGreenMat);
  stbdNav.position.set(5.96, -0.01, 1.44);
  airframe.add(leftTip, rightTip, portNav, stbdNav);

  // 4. Sculpted Horizontal Rear Stabilators
  const elevShape = new THREE.Shape();
  elevShape.moveTo(0, -0.75);
  elevShape.lineTo(3.05, 0.7);
  elevShape.lineTo(3.05, 1.38);
  elevShape.lineTo(1.2, 1.32);
  elevShape.lineTo(-1.2, 1.32);
  elevShape.lineTo(-3.05, 1.38);
  elevShape.lineTo(-3.05, 0.7);
  elevShape.closePath();
  const elevGeo = trackGeo(
    new THREE.ExtrudeGeometry(elevShape, {
      depth: 0.1,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.05,
      bevelSegments: 1,
    }),
  );
  elevGeo.rotateX(Math.PI / 2);
  const elevators = new THREE.Mesh(elevGeo, darkArmorMat);
  elevators.position.set(0, 0.0, 3.85);
  airframe.add(elevators);

  // 5. Twin Canted Stealth Vertical Tail Fins + Tip Accent Caps
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(2.2, 0);
  finShape.lineTo(1.55, 2.05);
  finShape.lineTo(0.45, 2.05);
  finShape.closePath();
  const finGeo = trackGeo(
    new THREE.ExtrudeGeometry(finShape, {
      depth: 0.09,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.035,
      bevelSegments: 1,
    }),
  );
  finGeo.rotateY(Math.PI / 2);
  const finCapGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.12, 1.1));
  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(finGeo, hullMat);
    fin.position.set(side * 1.08, 0.24, 4.72);
    fin.rotation.z = -side * 0.3;
    fin.castShadow = !isSoftwareGl;
    const finCap = new THREE.Mesh(finCapGeo, accentMat);
    finCap.position.set(side * 1.68, 2.18, 3.72);
    finCap.rotation.z = -side * 0.3;
    airframe.add(fin, finCap);
  }

  // 6. Detailed Cockpit Tub + Ejection Seat + Pilot Helmet + HUD + Framed Gold Canopy
  const tubGeo = trackGeo(new THREE.BoxGeometry(0.84, 0.34, 2.35));
  const tub = new THREE.Mesh(tubGeo, carbonMat);
  tub.position.set(0, 0.45, -2.18);
  const seatBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.44, 0.56, 0.2)), darkArmorMat);
  seatBack.position.set(0, 0.66, -1.78);
  seatBack.rotation.x = 0.22;
  const helmet = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.17, 10, 10)), hullMat);
  helmet.position.set(0, 0.78, -2.02);
  const visor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.1, 0.14)), canopyMat);
  visor.position.set(0, 0.78, -2.14);
  const hud = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.32, 0.22)), hudGlassMat);
  hud.position.set(0, 0.72, -2.72);
  hud.rotation.x = -0.45;
  airframe.add(tub, seatBack, helmet, visor, hud);

  const canopyGeo = trackGeo(new THREE.SphereGeometry(0.68, 18, 14));
  canopyGeo.scale(0.84, 0.72, 2.7);
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.set(0, 0.6, -2.12);

  // Structural canopy arch bow
  const bowGeo = trackGeo(new THREE.TorusGeometry(0.56, 0.045, 8, 16, Math.PI));
  bowGeo.scale(0.95, 0.82, 1.0);
  const bow = new THREE.Mesh(bowGeo, darkArmorMat);
  bow.position.set(0, 0.54, -2.6);
  bow.rotation.x = -0.25;
  airframe.add(canopy, bow);

  // 7. Caret Diverterless Air Intakes + Spinning Compressor Turbine Fans
  const intakeShellGeo = trackGeo(new THREE.BoxGeometry(0.68, 0.64, 3.45));
  const intakeMouthGeo = trackGeo(new THREE.BoxGeometry(0.52, 0.48, 0.12));
  const fanHubGeo = trackGeo(new THREE.CylinderGeometry(0.12, 0.12, 0.12, 8));
  fanHubGeo.rotateX(Math.PI / 2);
  const fanBladeGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.05, 0.03));

  const turbineFans: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const intake = new THREE.Mesh(intakeShellGeo, hullMat);
    intake.position.set(side * 1.14, -0.06, -1.65);
    intake.rotation.y = side * 0.06;
    const lip = new THREE.Mesh(intakeMouthGeo, carbonMat);
    lip.position.set(side * 1.24, -0.06, -3.35);
    lip.rotation.y = side * 0.14;
    airframe.add(intake, lip);

    const fan = new THREE.Group();
    fan.position.set(side * 1.22, -0.06, -3.26);
    fan.add(new THREE.Mesh(fanHubGeo, titaniumMat));
    for (let b = 0; b < 6; b++) {
      const blade = new THREE.Mesh(fanBladeGeo, titaniumMat);
      blade.rotation.z = (b * Math.PI) / 6;
      fan.add(blade);
    }
    airframe.add(fan);
    turbineFans.push(fan);
  }

  // 8. Multi-Petal Titanium Thrust-Vectoring Exhaust Nozzles
  const nozzleOuterPts = [
    new THREE.Vector2(0.48, -0.45),
    new THREE.Vector2(0.46, 0.05),
    new THREE.Vector2(0.37, 0.45),
    new THREE.Vector2(0.32, 0.45),
    new THREE.Vector2(0.39, -0.45),
  ];
  const nozzleGeo = trackGeo(new THREE.LatheGeometry(nozzleOuterPts, 16));
  nozzleGeo.rotateX(Math.PI / 2);

  const nozzlePetalGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.04, 0.46));
  const coreRingGeo = trackGeo(new THREE.RingGeometry(0.12, 0.3, 14));

  for (const side of [-1, 1]) {
    const nx = side * 0.5;
    const nz = 4.78;
    const nozzle = new THREE.Mesh(nozzleGeo, burntTiMat);
    nozzle.position.set(nx, 0.06, nz);
    airframe.add(nozzle);

    for (let p = 0; p < 10; p++) {
      const ang = (p * Math.PI * 2) / 10;
      const petal = new THREE.Mesh(nozzlePetalGeo, titaniumMat);
      petal.position.set(nx + Math.cos(ang) * 0.37, 0.06 + Math.sin(ang) * 0.37, nz + 0.25);
      petal.rotation.z = ang + Math.PI / 2;
      petal.rotation.x = 0.14;
      airframe.add(petal);
    }

    const core = new THREE.Mesh(coreRingGeo, flameOuterMat);
    core.position.set(nx, 0.06, nz + 0.28);
    airframe.add(core);
  }

  // 9. Twin Animated Afterburner Cones + Shock-Diamond Rings
  const outerConeGeo = trackGeo(new THREE.ConeGeometry(0.35, 2.65, 14));
  outerConeGeo.rotateX(Math.PI / 2);
  outerConeGeo.translate(0, 0, 1.32);
  const innerConeGeo = trackGeo(new THREE.ConeGeometry(0.2, 1.65, 12));
  innerConeGeo.rotateX(Math.PI / 2);
  innerConeGeo.translate(0, 0, 0.82);
  const diamondGeo = trackGeo(new THREE.TorusGeometry(0.16, 0.025, 6, 12));

  const createBurner = (x: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0.06, 5.18);
    g.add(new THREE.Mesh(outerConeGeo, flameOuterMat), new THREE.Mesh(innerConeGeo, flameCoreMat));
    for (let d = 0; d < 3; d++) {
      const ring = new THREE.Mesh(diamondGeo, shockDiamondMat);
      ring.position.z = 0.45 + d * 0.52;
      ring.scale.setScalar(1 - d * 0.22);
      g.add(ring);
    }
    return g;
  };
  const flameL = createBurner(-0.5);
  const flameR = createBurner(0.5);
  airframe.add(flameL, flameR);

  // 10. Under-Wing Weapon Pylons + Finned AGM Missiles
  const pylonGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.24, 1.25));
  const missileBodyGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 1.95, 10));
  missileBodyGeo.rotateX(Math.PI / 2);
  const warheadGeo = trackGeo(new THREE.ConeGeometry(0.11, 0.42, 10));
  warheadGeo.rotateX(-Math.PI / 2);
  const wingMissileFinGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.02, 0.26));

  for (const side of [-1, 1]) {
    const px = side * 2.85;
    const pylon = new THREE.Mesh(pylonGeo, darkArmorMat);
    pylon.position.set(px, -0.14, 0.85);
    const body = new THREE.Mesh(missileBodyGeo, hullMat);
    body.position.set(px, -0.32, 0.88);
    const tip = new THREE.Mesh(warheadGeo, missileTipMat);
    tip.position.set(px, -0.32, -0.28);
    const finA = new THREE.Mesh(wingMissileFinGeo, darkArmorMat);
    finA.position.set(px, -0.32, 1.65);
    const finB = new THREE.Mesh(wingMissileFinGeo, darkArmorMat);
    finB.position.set(px, -0.32, 1.65);
    finB.rotation.z = Math.PI / 2;
    airframe.add(pylon, body, tip, finA, finB);
  }

  // 11. Articulated Tricycle Landing Gear (oleo struts, drag braces, hubs & dual nose wheels)
  const landingGear = new THREE.Group();
  const strutGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.075, 1.08, 8));
  const braceGeo = trackGeo(new THREE.CylinderGeometry(0.035, 0.035, 0.92, 6));
  const tireGeo = trackGeo(new THREE.CylinderGeometry(0.3, 0.3, 0.22, 14));
  tireGeo.rotateZ(Math.PI / 2);
  const hubGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.16, 0.24, 10));
  hubGeo.rotateZ(Math.PI / 2);

  // Dual-wheel nose gear
  const noseStrut = new THREE.Mesh(strutGeo, titaniumMat);
  noseStrut.position.set(0, -0.84, -3.65);
  const noseBrace = new THREE.Mesh(braceGeo, darkArmorMat);
  noseBrace.position.set(0, -0.78, -3.28);
  noseBrace.rotation.x = -0.62;
  landingGear.add(noseStrut, noseBrace);
  for (const nwOffset of [-0.15, 0.15]) {
    const nw = new THREE.Mesh(tireGeo, carbonMat);
    nw.position.set(nwOffset, -1.24, -3.65);
    nw.scale.set(0.7, 0.82, 0.82);
    const nh = new THREE.Mesh(hubGeo, titaniumMat);
    nh.position.copy(nw.position);
    nh.scale.copy(nw.scale);
    landingGear.add(nw, nh);
  }

  // Main landing gear struts
  for (const side of [-1, 1]) {
    const gx = side * 1.48;
    const gz = 1.25;
    const strut = new THREE.Mesh(strutGeo, titaniumMat);
    strut.position.set(gx, -0.82, gz);
    strut.rotation.z = -side * 0.12;
    const brace = new THREE.Mesh(braceGeo, darkArmorMat);
    brace.position.set(gx * 0.82, -0.74, gz - 0.15);
    brace.rotation.z = side * 0.55;
    const tire = new THREE.Mesh(tireGeo, carbonMat);
    tire.position.set(gx * 1.05, -1.2, gz);
    const hub = new THREE.Mesh(hubGeo, titaniumMat);
    hub.position.copy(tire.position);
    landingGear.add(strut, brace, tire, hub);
  }
  airframe.add(landingGear);

  let animTime = 0;

  return {
    root,
    updateVisuals: ({ dt, throttle, afterburner, airborne }) => {
      animTime += dt;
      landingGear.visible = !airborne;

      const fanSpeed = airborne ? 26 + throttle * 16 : 9 + throttle * 12;
      for (const fan of turbineFans) {
        fan.rotation.z += dt * fanSpeed;
      }

      const pulse = 0.88 + Math.sin(animTime * 48) * 0.14;
      const scaleZ = airborne
        ? (afterburner ? 1.9 : 0.72 + throttle * 0.72) * pulse
        : 0.25 * pulse;
      const scaleXY = afterburner ? 1.2 : 0.85;
      flameL.scale.set(scaleXY, scaleXY, scaleZ);
      flameR.scale.set(scaleXY, scaleXY, scaleZ);
      flameL.visible = airborne || throttle > 0.05;
      flameR.visible = airborne || throttle > 0.05;
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

function createRunwayTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2a303c';
  ctx.fillRect(0, 0, 1024, 1024);

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 1024; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 1024);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(1024, i);
    ctx.stroke();
  }

  ctx.fillStyle = '#1b202b';
  ctx.fillRect(350, 28, 324, 968);

  // Subtle tire rubber touchdown marks on runway ends
  ctx.fillStyle = 'rgba(8, 10, 15, 0.35)';
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(450 + i * 22, 195, 8, 72);
    ctx.fillRect(450 + i * 22, 745, 8, 72);
  }

  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(366, 36, 10, 952);
  ctx.fillRect(648, 36, 10, 952);

  for (let x = 394; x <= 624; x += 28) {
    ctx.fillRect(x, 54, 16, 62);
    ctx.fillRect(x, 908, 16, 62);
  }

  ctx.fillStyle = '#f8fafc';
  for (let y = 160; y < 860; y += 64) {
    ctx.fillRect(506, y, 12, 36);
  }

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 58px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('09', 512, 185);
  ctx.fillText('27', 512, 882);

  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(350, 320);
  ctx.lineTo(170, 320);
  ctx.moveTo(350, 680);
  ctx.lineTo(170, 680);
  ctx.moveTo(674, 512);
  ctx.lineTo(860, 512);
  ctx.stroke();

  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(855, 512, 74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 74px sans-serif';
  ctx.fillText('H', 855, 538);

  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 8;
  ctx.setLineDash([24, 18]);
  ctx.strokeRect(18, 18, 988, 988);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Builds Fort Helios Military Airbase on the western canyon plateau (-250, 4, 60)
 * overlooking the Helios Gorge racing circuit.
 */
export function createMilitaryBaseWorld(
  isSoftwareGl: boolean,
  maxAnisotropy: number,
): MilitaryBaseWorld {
  const group = new THREE.Group();
  group.position.copy(MILITARY_BASE_CENTER);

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

  const runwayTex = createRunwayTexture(maxAnisotropy);
  textures.push(runwayTex);

  // 1. Concrete Foundation Apron & Runway Slab
  const foundationGeo = trackGeo(new THREE.BoxGeometry(168, 6.2, 164));
  const foundationMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x333a47,
      roughness: 0.9,
      metalness: 0.08,
    }),
  );
  const foundation = new THREE.Mesh(foundationGeo, foundationMat);
  foundation.position.y = -3.12;
  foundation.receiveShadow = true;
  group.add(foundation);

  const tarmacGeo = trackGeo(new THREE.PlaneGeometry(164, 160));
  tarmacGeo.rotateX(-Math.PI / 2);
  const tarmacMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: runwayTex,
      roughness: 0.84,
      metalness: 0.1,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const tarmac = new THREE.Mesh(tarmacGeo, tarmacMat);
  tarmac.position.y = 0.02;
  tarmac.receiveShadow = true;
  group.add(tarmac);

  // Shared military architectural materials
  const oliveArmorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3f4a3c,
      roughness: 0.76,
      metalness: 0.24,
    }),
  );
  const corrugatedSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b5563,
      roughness: 0.4,
      metalness: 0.72,
    }),
  );
  const gunmetalSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2a3342,
      roughness: 0.34,
      metalness: 0.82,
    }),
  );
  const darkConcreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1f2530,
      roughness: 0.88,
      metalness: 0.12,
    }),
  );
  const hazardMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0x78350f,
      emissiveIntensity: 0.45,
      roughness: 0.5,
      metalness: 0.25,
    }),
  );
  const warmLightMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffe4b5,
    }),
  );
  const redBeaconMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff2e55 }));
  const cyanBeaconMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x00f0ff }));
  const missileTipMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff2e55,
      emissive: 0x99112e,
      emissiveIntensity: 0.6,
      roughness: 0.25,
    }),
  );
  const towerGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.4,
      roughness: 0.08,
      metalness: 0.15,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.72,
    }),
  );

  // 2. Two Composite Arch-Ribbed Aircraft Hangars + Fuel Tanks (West Flank)
  const hangarArchGeo = trackGeo(new THREE.CylinderGeometry(12.5, 12.5, 34, 20, 1, false, 0, Math.PI));
  hangarArchGeo.rotateZ(Math.PI / 2);
  hangarArchGeo.rotateY(Math.PI / 2);
  const hangarRibGeo = trackGeo(new THREE.TorusGeometry(12.65, 0.36, 8, 22, Math.PI));
  hangarRibGeo.rotateY(Math.PI / 2);
  const hangarSideGeo = trackGeo(new THREE.BoxGeometry(34, 5.2, 2.2));
  const hangarButtressGeo = trackGeo(new THREE.BoxGeometry(1.1, 5.4, 1.3));
  const hangarBackGeo = trackGeo(new THREE.BoxGeometry(2.0, 15.0, 25));
  const bayLightGeo = trackGeo(new THREE.BoxGeometry(4.2, 0.22, 1.2));
  const hvacUnitGeo = trackGeo(new THREE.BoxGeometry(2.8, 1.25, 2.6));
  const beaconSphereGeo = trackGeo(new THREE.SphereGeometry(0.5, 10, 10));

  for (const hz of [-34, 24]) {
    const hangar = new THREE.Group();
    hangar.position.set(-56, 0, hz);

    const leftWall = new THREE.Mesh(hangarSideGeo, oliveArmorMat);
    leftWall.position.set(0, 2.6, -11.8);
    const rightWall = new THREE.Mesh(hangarSideGeo, oliveArmorMat);
    rightWall.position.set(0, 2.6, 11.8);
    const backWall = new THREE.Mesh(hangarBackGeo, darkConcreteMat);
    backWall.position.set(-16.2, 7.5, 0);
    const roof = new THREE.Mesh(hangarArchGeo, corrugatedSteelMat);
    roof.position.set(0, 4.8, 0);
    roof.castShadow = !isSoftwareGl;

    // External steel rib arches & side buttresses
    for (let r = -15; r <= 15; r += 6) {
      const rib = new THREE.Mesh(hangarRibGeo, gunmetalSteelMat);
      rib.position.set(r, 4.8, 0);
      hangar.add(rib);

      const buttL = new THREE.Mesh(hangarButtressGeo, darkConcreteMat);
      buttL.position.set(r, 2.7, -13.1);
      const buttR = new THREE.Mesh(hangarButtressGeo, darkConcreteMat);
      buttR.position.set(r, 2.7, 13.1);
      hangar.add(buttL, buttR);
    }

    // Interior overhead hangar bay lights
    for (const lx of [-8, 2, 11]) {
      const bayLight = new THREE.Mesh(bayLightGeo, warmLightMat);
      bayLight.position.set(lx, 15.6, 0);
      hangar.add(bayLight);
    }

    // Rooftop ventilation pods & front clearance header
    const hvac = new THREE.Mesh(hvacUnitGeo, gunmetalSteelMat);
    hvac.position.set(-6, 17.55, 0);
    const frontTrim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 1.0, 25.6)), hazardMat);
    frontTrim.position.set(16.8, 5.1, 0);
    const beacon = new THREE.Mesh(beaconSphereGeo, redBeaconMat);
    beacon.position.set(14.8, 17.7, 0);

    hangar.add(leftWall, rightWall, backWall, roof, hvac, frontTrim, beacon);
    group.add(hangar);
  }

  // Aviation Fuel Storage Tanks between hangars
  const fuelTankGroup = new THREE.Group();
  fuelTankGroup.position.set(-62, 0, -5);
  const tankGeo = trackGeo(new THREE.CylinderGeometry(2.1, 2.1, 11.5, 16));
  tankGeo.rotateZ(Math.PI / 2);
  const tankCapGeo = trackGeo(new THREE.SphereGeometry(2.1, 14, 10));
  const cradleGeo = trackGeo(new THREE.BoxGeometry(1.0, 1.4, 3.8));
  for (const tz of [-3.2, 3.2]) {
    const tank = new THREE.Mesh(tankGeo, corrugatedSteelMat);
    tank.position.set(0, 2.8, tz);
    tank.castShadow = !isSoftwareGl;
    const capL = new THREE.Mesh(tankCapGeo, corrugatedSteelMat);
    capL.position.set(-5.75, 2.8, tz);
    capL.scale.set(0.45, 1, 1);
    const capR = new THREE.Mesh(tankCapGeo, corrugatedSteelMat);
    capR.position.set(5.75, 2.8, tz);
    capR.scale.set(0.45, 1, 1);
    const band = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.16, 2.16, 0.7, 16)).rotateZ(Math.PI / 2), hazardMat);
    band.position.set(0, 2.8, tz);
    const cradleA = new THREE.Mesh(cradleGeo, darkConcreteMat);
    cradleA.position.set(-3.4, 0.7, tz);
    const cradleB = new THREE.Mesh(cradleGeo, darkConcreteMat);
    cradleB.position.set(3.4, 0.7, tz);
    fuelTankGroup.add(tank, capL, capR, band, cradleA, cradleB);
  }
  group.add(fuelTankGroup);

  // 3. Air Traffic Control Tower + Catwalk Railings + Parabolic Lathe Radar Dish
  const controlTower = new THREE.Group();
  controlTower.position.set(56, 0, -48);

  const towerBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.6, 4, 11.6)), darkConcreteMat);
  towerBase.position.y = 2;
  const towerShaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.2, 4.6, 18, 8)), oliveArmorMat);
  towerShaft.position.y = 12;
  towerShaft.castShadow = !isSoftwareGl;

  // Vertical exterior shaft ribs
  const shaftRibGeo = trackGeo(new THREE.BoxGeometry(0.55, 18, 0.65));
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + Math.PI / 4;
    const rib = new THREE.Mesh(shaftRibGeo, gunmetalSteelMat);
    rib.position.set(Math.cos(ang) * 3.85, 12, Math.sin(ang) * 3.85);
    rib.rotation.y = -ang;
    controlTower.add(rib);
  }

  const deckSlab = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(7.3, 5.6, 1.35, 8)), corrugatedSteelMat);
  deckSlab.position.y = 21.2;

  // Observation deck perimeter handrail + posts
  const railRingGeo = trackGeo(new THREE.TorusGeometry(7.1, 0.1, 6, 16));
  railRingGeo.rotateX(Math.PI / 2);
  const catwalkRail = new THREE.Mesh(railRingGeo, hazardMat);
  catwalkRail.position.y = 22.7;
  const postGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 1.0, 6));
  for (let p = 0; p < 8; p++) {
    const ang = (p * Math.PI) / 4;
    const post = new THREE.Mesh(postGeo, gunmetalSteelMat);
    post.position.set(Math.cos(ang) * 7.05, 22.2, Math.sin(ang) * 7.05);
    controlTower.add(post);
  }

  // Cab windows + diagonal steel mullions + interior radar console
  const cabGlass = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(6.35, 5.45, 3.8, 8)), towerGlassMat);
  cabGlass.position.y = 23.6;
  const mullionGeo = trackGeo(new THREE.BoxGeometry(0.24, 3.9, 0.28));
  for (let m = 0; m < 8; m++) {
    const ang = (m * Math.PI) / 4 + Math.PI / 8;
    const mullion = new THREE.Mesh(mullionGeo, gunmetalSteelMat);
    mullion.position.set(Math.cos(ang) * 5.95, 23.6, Math.sin(ang) * 5.95);
    mullion.rotation.y = -ang;
    mullion.rotation.z = -0.22;
    controlTower.add(mullion);
  }
  const consoleRing = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.4, 3.6, 1.1, 8)), darkConcreteMat);
  consoleRing.position.y = 22.5;
  const consoleGlow = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(3.3, 0.16, 6, 12)).rotateX(Math.PI / 2), cyanBeaconMat);
  consoleGlow.position.y = 23.15;

  const cabRoof = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(7.1, 6.45, 1.05, 8)), darkConcreteMat);
  cabRoof.position.y = 25.95;
  const radarMast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.32, 0.55, 3.8, 8)), gunmetalSteelMat);
  radarMast.position.y = 28.3;

  // Parabolic Lathe Radar Dish + Feed Horn
  const radarPivot = new THREE.Group();
  radarPivot.position.y = 30.25;
  const dishPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.75, 0.12),
    new THREE.Vector2(1.55, 0.42),
    new THREE.Vector2(2.35, 0.92),
    new THREE.Vector2(2.85, 1.38),
  ];
  const dishGeo = trackGeo(new THREE.LatheGeometry(dishPts, 18));
  dishGeo.rotateX(Math.PI / 2);
  dishGeo.scale(1.25, 0.62, 1.0);
  const dishMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.32,
      metalness: 0.78,
      side: THREE.DoubleSide,
    }),
  );
  const dishMesh = new THREE.Mesh(dishGeo, dishMat);
  dishMesh.position.z = -0.25;
  const feedArm = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.09, 1.85, 6)).rotateX(Math.PI / 2), gunmetalSteelMat);
  feedArm.position.z = 0.75;
  const feedTip = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.22, 8, 8)), hazardMat);
  feedTip.position.z = 1.65;
  const counterWeight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 0.75, 1.2)), darkConcreteMat);
  counterWeight.position.z = -0.95;
  radarPivot.add(dishMesh, feedArm, feedTip, counterWeight);

  controlTower.add(
    towerBase,
    towerShaft,
    deckSlab,
    catwalkRail,
    cabGlass,
    consoleRing,
    consoleGlow,
    cabRoof,
    radarMast,
    radarPivot,
  );
  group.add(controlTower);

  // 4. Tactical Quad-Tube SAM Missile Battery + Tracking Radar (East Overlook)
  const missilePad = new THREE.Group();
  missilePad.position.set(60, 0, 28);
  const padPlinth = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(7.6, 8.4, 0.65, 8)), darkConcreteMat);
  padPlinth.position.y = 0.32;

  const turretBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.8, 3.2, 1.6, 10)), oliveArmorMat);
  turretBase.position.y = 1.45;
  const armGeo = trackGeo(new THREE.BoxGeometry(1.1, 2.3, 0.65));
  const armL = new THREE.Mesh(armGeo, gunmetalSteelMat);
  armL.position.set(0, 2.75, -1.9);
  const armR = new THREE.Mesh(armGeo, gunmetalSteelMat);
  armR.position.set(0, 2.75, 1.9);

  // Quad-tube missile pod assembly angled east (+X) toward the race circuit
  const podPivot = new THREE.Group();
  podPivot.position.set(0.3, 3.75, 0);
  podPivot.rotation.z = -0.44;
  const podFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.1, 2.3, 2.5)), oliveArmorMat);
  podFrame.castShadow = !isSoftwareGl;
  podPivot.add(podFrame);

  const tubeGeo = trackGeo(new THREE.CylinderGeometry(0.46, 0.46, 5.5, 12));
  tubeGeo.rotateZ(Math.PI / 2);
  const samWarheadGeo = trackGeo(new THREE.ConeGeometry(0.34, 0.72, 10));
  samWarheadGeo.rotateZ(-Math.PI / 2);

  for (const ty of [-0.58, 0.58]) {
    for (const tz of [-0.62, 0.62]) {
      const tube = new THREE.Mesh(tubeGeo, gunmetalSteelMat);
      tube.position.set(0.15, ty, tz);
      const warhead = new THREE.Mesh(samWarheadGeo, missileTipMat);
      warhead.position.set(3.05, ty, tz);
      podPivot.add(tube, warhead);
    }
  }

  // Co-located tracking radar dome
  const trackBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.8, 1.0, 1.9, 8)), darkConcreteMat);
  trackBase.position.set(-4.2, 1.55, -3.5);
  const trackDome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1.05, 12, 10)), corrugatedSteelMat);
  trackDome.position.set(-4.2, 2.95, -3.5);

  const glowRing = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(7.7, 8.6, 24)).rotateX(-Math.PI / 2),
    redBeaconMat,
  );
  glowRing.position.y = 0.14;
  missilePad.add(padPlinth, turretBase, armL, armR, podPivot, trackBase, trackDome, glowRing);
  group.add(missilePad);

  // 5. Four Corner Truss-Frame Guard Watchtowers + Searchlights
  const legPillarGeo = trackGeo(new THREE.BoxGeometry(0.48, 9.6, 0.48));
  const braceBarGeo = trackGeo(new THREE.BoxGeometry(0.24, 5.4, 0.24));
  const guardDeckGeo = trackGeo(new THREE.BoxGeometry(6.4, 0.55, 6.4));
  const guardCabGeo = trackGeo(new THREE.BoxGeometry(5.1, 3.0, 5.1));
  const guardRoofGeo = trackGeo(new THREE.BoxGeometry(6.3, 0.55, 6.3));
  const spotHousingGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.45, 0.85, 10));
  spotHousingGeo.rotateX(Math.PI / 2);

  const watchCoords: Array<[number, number]> = [
    [-74, -72],
    [74, -72],
    [-74, 72],
    [74, 72],
  ];
  for (const [wx, wz] of watchCoords) {
    const wt = new THREE.Group();
    wt.position.set(wx, 0, wz);

    // 4 steel truss corner pillars + X-bracing
    for (const px of [-1.75, 1.75]) {
      for (const pz of [-1.75, 1.75]) {
        const pillar = new THREE.Mesh(legPillarGeo, gunmetalSteelMat);
        pillar.position.set(px, 4.8, pz);
        pillar.castShadow = !isSoftwareGl;
        wt.add(pillar);
      }
    }
    for (const side of [-1.75, 1.75]) {
      const braceA = new THREE.Mesh(braceBarGeo, darkConcreteMat);
      braceA.position.set(0, 4.8, side);
      braceA.rotation.z = 0.68;
      const braceB = new THREE.Mesh(braceBarGeo, darkConcreteMat);
      braceB.position.set(0, 4.8, side);
      braceB.rotation.z = -0.68;
      wt.add(braceA, braceB);
    }

    const deck = new THREE.Mesh(guardDeckGeo, darkConcreteMat);
    deck.position.y = 9.5;
    const cab = new THREE.Mesh(guardCabGeo, oliveArmorMat);
    cab.position.y = 11.15;
    const glassBand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.22, 1.15, 5.22)), towerGlassMat);
    glassBand.position.y = 11.55;
    const roof = new THREE.Mesh(guardRoofGeo, corrugatedSteelMat);
    roof.position.y = 12.9;

    // Angled searchlight aimed inward toward runway center
    const spot = new THREE.Mesh(spotHousingGeo, gunmetalSteelMat);
    spot.position.set(wx > 0 ? -2.4 : 2.4, 9.9, wz > 0 ? -2.4 : 2.4);
    spot.lookAt(wx > 0 ? -12 : 12, 2, wz > 0 ? -12 : 12);

    const light = new THREE.Mesh(beaconSphereGeo, cyanBeaconMat);
    light.position.y = 13.65;

    wt.add(deck, cab, glassBand, roof, spot, light);
    group.add(wt);
  }

  // Runway Edge Stanchion Lights (InstancedMesh for high FPS)
  const lightGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.28, 0.9, 8));
  const runwayLights = new THREE.InstancedMesh(lightGeo, cyanBeaconMat, 24);
  const dummy = new THREE.Object3D();
  let lIdx = 0;
  for (let i = 0; i < 12; i++) {
    const lz = -66 + i * 12;
    for (const lx of [-24, 24]) {
      dummy.position.set(lx, 0.45, lz);
      dummy.updateMatrix();
      runwayLights.setMatrixAt(lIdx++, dummy.matrix);
    }
  }
  runwayLights.instanceMatrix.needsUpdate = true;
  runwayLights.computeBoundingSphere();
  group.add(runwayLights);

  // Illuminated Windsock Mast beside Runway 09 Threshold
  const windsockMast = new THREE.Group();
  windsockMast.position.set(34, 0, -64);
  const mastPole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.12, 0.18, 7.2, 8)), gunmetalSteelMat);
  mastPole.position.y = 3.6;
  const sockConeGeo = trackGeo(new THREE.ConeGeometry(0.45, 2.4, 10, 1, true));
  sockConeGeo.rotateZ(-Math.PI / 2);
  const sockCone = new THREE.Mesh(sockConeGeo, hazardMat);
  sockCone.position.set(1.35, 6.85, 0);
  windsockMast.add(mastPole, sockCone);
  group.add(windsockMast);

  // Low perimeter jersey barriers around apron edges
  const barrierGeoX = trackGeo(new THREE.BoxGeometry(156, 1.35, 1.1));
  const barrierGeoZ = trackGeo(new THREE.BoxGeometry(1.1, 1.35, 152));
  const northBar = new THREE.Mesh(barrierGeoX, darkConcreteMat);
  northBar.position.set(0, 0.68, -79);
  const southBar = new THREE.Mesh(barrierGeoX, darkConcreteMat);
  southBar.position.set(0, 0.68, 79);
  const westBar = new THREE.Mesh(barrierGeoZ, darkConcreteMat);
  westBar.position.set(-81, 0.68, 0);
  const eastBar = new THREE.Mesh(barrierGeoZ, darkConcreteMat);
  eastBar.position.set(81, 0.68, 0);
  group.add(northBar, southBar, westBar, eastBar);

  // 6. Parked Boardable Military Fighter Jet on Runway + Glowing Boarding Halo
  const parkedJet = buildMilitaryJetRig(isSoftwareGl, '#00f0ff');
  parkedJet.root.position.set(
    MILITARY_JET_PARK_POS.x - MILITARY_BASE_CENTER.x,
    0,
    MILITARY_JET_PARK_POS.z - MILITARY_BASE_CENTER.z,
  );
  group.add(parkedJet.root);

  const jetHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const jetHalo = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(6.8, 7.6, 32)).rotateX(-Math.PI / 2),
    jetHaloMat,
  );
  jetHalo.position.set(parkedJet.root.position.x, 0.14, parkedJet.root.position.z);
  group.add(jetHalo);

  return {
    group,
    parkedJetPos: MILITARY_JET_PARK_POS.clone(),
    setParkedJetVisible: (visible: boolean) => {
      parkedJet.root.visible = visible;
      jetHalo.visible = visible;
    },
    update: (dt: number, elapsed: number) => {
      radarPivot.rotation.y += dt * 1.45;
      sockCone.rotation.y = Math.sin(elapsed * 2.1) * 0.22;
      jetHaloMat.opacity = 0.45 + Math.sin(elapsed * 4.5) * 0.25;
      if (parkedJet.root.visible) {
        parkedJet.updateVisuals({ dt, throttle: 0.12, afterburner: false, airborne: false });
      }
    },
    dispose: () => {
      parkedJet.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
