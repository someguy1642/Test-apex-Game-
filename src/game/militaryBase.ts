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

/**
 * Builds an 11-part composite 3D stealth military fighter jet (F-22 Apex Strike)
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

  const hullMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3a4352,
      roughness: 0.42,
      metalness: 0.62,
    }),
  );
  const darkArmorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e2532,
      roughness: 0.72,
      metalness: 0.35,
    }),
  );
  const titaniumMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.28,
      metalness: 0.88,
    }),
  );
  const canopyMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xd99b26,
      emissive: 0x3b2306,
      emissiveIntensity: 0.35,
      roughness: 0.08,
      metalness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.86,
    }),
  );
  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(accentHex),
      emissive: new THREE.Color(accentHex),
      emissiveIntensity: 0.75,
      roughness: 0.3,
      metalness: 0.4,
    }),
  );
  const flameOuterMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xff7b00,
      transparent: true,
      opacity: 0.88,
    }),
  );
  const flameCoreMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.95,
    }),
  );
  const missileTipMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff2e55 }));

  const airframe = new THREE.Group();
  airframe.position.y = 1.35;
  root.add(airframe);

  // 1. Primary stealth fuselage spine
  const fuselageGeo = trackGeo(new THREE.BoxGeometry(1.75, 0.92, 8.6));
  const fuselage = new THREE.Mesh(fuselageGeo, hullMat);
  fuselage.position.set(0, 0, 0.2);
  fuselage.castShadow = !isSoftwareGl;
  airframe.add(fuselage);

  // 2. Tapered radar nose cone pointing along -Z
  const noseGeo = trackGeo(new THREE.ConeGeometry(0.86, 3.8, 6));
  noseGeo.rotateX(-Math.PI / 2);
  noseGeo.scale(1.02, 0.56, 1.0);
  const nose = new THREE.Mesh(noseGeo, darkArmorMat);
  nose.position.set(0, -0.04, -5.95);
  nose.castShadow = !isSoftwareGl;
  airframe.add(nose);

  // Pitot sensor spike
  const pitotGeo = trackGeo(new THREE.CylinderGeometry(0.03, 0.05, 0.9, 6));
  pitotGeo.rotateX(-Math.PI / 2);
  const pitot = new THREE.Mesh(pitotGeo, titaniumMat);
  pitot.position.set(0, -0.04, -8.1);
  airframe.add(pitot);

  // 3. Swept Delta Main Wings (beveled ExtrudeGeometry)
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, -2.5);
  wingShape.lineTo(5.8, 1.8);
  wingShape.lineTo(5.8, 3.0);
  wingShape.lineTo(0.8, 3.3);
  wingShape.lineTo(-0.8, 3.3);
  wingShape.lineTo(-5.8, 3.0);
  wingShape.lineTo(-5.8, 1.8);
  wingShape.closePath();

  const wingGeo = trackGeo(
    new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.08,
      bevelSegments: 2,
    }),
  );
  wingGeo.rotateX(Math.PI / 2);
  const wings = new THREE.Mesh(wingGeo, hullMat);
  wings.position.set(0, 0.02, -0.35);
  wings.castShadow = !isSoftwareGl;
  airframe.add(wings);

  // Wingtip tactical navigation lights + accent stripes
  const stripeGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.22, 1.25));
  const leftTip = new THREE.Mesh(stripeGeo, accentMat);
  leftTip.position.set(-5.78, -0.04, 2.05);
  const rightTip = new THREE.Mesh(stripeGeo, accentMat);
  rightTip.position.set(5.78, -0.04, 2.05);
  airframe.add(leftTip, rightTip);

  // 4. Horizontal rear elevators
  const elevShape = new THREE.Shape();
  elevShape.moveTo(0, -0.7);
  elevShape.lineTo(2.9, 0.7);
  elevShape.lineTo(2.9, 1.35);
  elevShape.lineTo(0, 1.25);
  elevShape.lineTo(-2.9, 1.35);
  elevShape.lineTo(-2.9, 0.7);
  elevShape.closePath();
  const elevGeo = trackGeo(
    new THREE.ExtrudeGeometry(elevShape, {
      depth: 0.11,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.04,
      bevelSegments: 1,
    }),
  );
  elevGeo.rotateX(Math.PI / 2);
  const elevators = new THREE.Mesh(elevGeo, darkArmorMat);
  elevators.position.set(0, 0.0, 3.9);
  airframe.add(elevators);

  // 5. Twin canted stealth vertical tail fins
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(2.15, 0);
  finShape.lineTo(1.5, 1.95);
  finShape.lineTo(0.45, 1.95);
  finShape.closePath();
  const finGeo = trackGeo(
    new THREE.ExtrudeGeometry(finShape, {
      depth: 0.1,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.03,
      bevelSegments: 1,
    }),
  );
  finGeo.rotateY(Math.PI / 2);
  const leftFin = new THREE.Mesh(finGeo, hullMat);
  leftFin.position.set(-1.12, 0.22, 4.75);
  leftFin.rotation.z = 0.28;
  const rightFin = new THREE.Mesh(finGeo, hullMat);
  rightFin.position.set(1.02, 0.22, 4.75);
  rightFin.rotation.z = -0.28;
  airframe.add(leftFin, rightFin);

  // 6. Gold-tinted bubble cockpit canopy
  const canopyGeo = trackGeo(new THREE.SphereGeometry(0.68, 16, 12));
  canopyGeo.scale(0.88, 0.74, 2.65);
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.set(0, 0.56, -2.15);
  airframe.add(canopy);

  // 7. Side twin stealth air intakes
  const intakeGeo = trackGeo(new THREE.BoxGeometry(0.62, 0.58, 3.2));
  const leftIntake = new THREE.Mesh(intakeGeo, darkArmorMat);
  leftIntake.position.set(-1.12, -0.08, -1.65);
  const rightIntake = new THREE.Mesh(intakeGeo, darkArmorMat);
  rightIntake.position.set(1.12, -0.08, -1.65);
  airframe.add(leftIntake, rightIntake);

  // 8. Twin titanium thrust-vectoring exhaust nozzles
  const nozzleGeo = trackGeo(new THREE.CylinderGeometry(0.36, 0.44, 0.95, 12));
  nozzleGeo.rotateX(Math.PI / 2);
  const nozzleL = new THREE.Mesh(nozzleGeo, titaniumMat);
  nozzleL.position.set(-0.52, -0.02, 4.75);
  const nozzleR = new THREE.Mesh(nozzleGeo, titaniumMat);
  nozzleR.position.set(0.52, -0.02, 4.75);
  airframe.add(nozzleL, nozzleR);

  // 9. Twin animated afterburner plasma cones
  const outerConeGeo = trackGeo(new THREE.ConeGeometry(0.34, 2.4, 10));
  outerConeGeo.rotateX(Math.PI / 2);
  outerConeGeo.translate(0, 0, 1.2);
  const innerConeGeo = trackGeo(new THREE.ConeGeometry(0.19, 1.5, 8));
  innerConeGeo.rotateX(Math.PI / 2);
  innerConeGeo.translate(0, 0, 0.75);

  const flameL = new THREE.Group();
  flameL.position.set(-0.52, -0.02, 5.15);
  flameL.add(new THREE.Mesh(outerConeGeo, flameOuterMat), new THREE.Mesh(innerConeGeo, flameCoreMat));

  const flameR = new THREE.Group();
  flameR.position.set(0.52, -0.02, 5.15);
  flameR.add(new THREE.Mesh(outerConeGeo, flameOuterMat), new THREE.Mesh(innerConeGeo, flameCoreMat));
  airframe.add(flameL, flameR);

  // 10. Under-wing twin rocket pods with armed warheads
  const podGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 1.85, 8));
  podGeo.rotateX(Math.PI / 2);
  const warheadGeo = trackGeo(new THREE.ConeGeometry(0.16, 0.42, 8));
  warheadGeo.rotateX(-Math.PI / 2);
  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(podGeo, darkArmorMat);
    pod.position.set(side * 2.85, -0.32, 0.9);
    const tip = new THREE.Mesh(warheadGeo, missileTipMat);
    tip.position.set(side * 2.85, -0.32, -0.18);
    airframe.add(pod, tip);
  }

  // 11. Retractable landing gear (visible when parked on runway)
  const landingGear = new THREE.Group();
  const strutGeo = trackGeo(new THREE.CylinderGeometry(0.07, 0.07, 1.05, 8));
  const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.22, 10));
  wheelGeo.rotateZ(Math.PI / 2);
  const gearPositions: Array<[number, number]> = [
    [0, -3.6],
    [-1.45, 1.2],
    [1.45, 1.2],
  ];
  for (const [gx, gz] of gearPositions) {
    const strut = new THREE.Mesh(strutGeo, titaniumMat);
    strut.position.set(gx, -0.82, gz);
    const wheel = new THREE.Mesh(wheelGeo, darkArmorMat);
    wheel.position.set(gx, -1.18, gz);
    landingGear.add(strut, wheel);
  }
  airframe.add(landingGear);

  let animTime = 0;

  return {
    root,
    updateVisuals: ({ dt, throttle, afterburner, airborne }) => {
      animTime += dt;
      landingGear.visible = !airborne;
      const pulse = 0.88 + Math.sin(animTime * 46) * 0.14;
      const scaleZ = airborne
        ? (afterburner ? 1.85 : 0.72 + throttle * 0.7) * pulse
        : 0.25 * pulse;
      const scaleXY = afterburner ? 1.18 : 0.85;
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

  // Concrete apron base
  ctx.fillStyle = '#2a303c';
  ctx.fillRect(0, 0, 1024, 1024);

  // Subtle concrete panel grid seams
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

  // Main darker asphalt runway strip down the middle
  ctx.fillStyle = '#1b202b';
  ctx.fillRect(350, 28, 324, 968);

  // Runway side stripes
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(366, 36, 10, 952);
  ctx.fillRect(648, 36, 10, 952);

  // Runway threshold piano keys (north & south ends)
  for (let x = 394; x <= 624; x += 28) {
    ctx.fillRect(x, 54, 16, 62);
    ctx.fillRect(x, 908, 16, 62);
  }

  // Center dashed line
  ctx.fillStyle = '#f8fafc';
  for (let y = 160; y < 860; y += 64) {
    ctx.fillRect(506, y, 12, 36);
  }

  // Runway numbers
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 58px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('09', 512, 185);
  ctx.fillText('27', 512, 882);

  // Yellow taxi lines to hangars (west side) & missile pad (east side)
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

  // Helipad circle on East tactical pad
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(855, 512, 74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 74px sans-serif';
  ctx.fillText('H', 855, 538);

  // Caution hazard border around perimeter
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

  // 1. Concrete Foundation Apron & Runway Slab (grounded deep into plateau so nothing floats)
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

  // Shared military architectural materials (varied roughness & metalness)
  const oliveArmorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3f4a3c,
      roughness: 0.78,
      metalness: 0.22,
    }),
  );
  const corrugatedSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b5563,
      roughness: 0.42,
      metalness: 0.68,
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
      emissiveIntensity: 0.4,
      roughness: 0.55,
      metalness: 0.2,
    }),
  );
  const redBeaconMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff2e55 }));
  const cyanBeaconMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x00f0ff }));
  const towerGlassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.45,
      roughness: 0.1,
      metalness: 0.15,
      clearcoat: 1.0,
    }),
  );

  // 2. Two Composite Curved-Roof Aircraft Hangars (West Flank)
  const hangarArchGeo = trackGeo(new THREE.CylinderGeometry(12.5, 12.5, 34, 18, 1, false, 0, Math.PI));
  hangarArchGeo.rotateZ(Math.PI / 2);
  hangarArchGeo.rotateY(Math.PI / 2);
  const hangarSideGeo = trackGeo(new THREE.BoxGeometry(34, 5.2, 2.2));
  const hangarBackGeo = trackGeo(new THREE.BoxGeometry(2.0, 14.5, 25));
  const beaconSphereGeo = trackGeo(new THREE.SphereGeometry(0.55, 8, 8));

  for (const hz of [-34, 24]) {
    const hangar = new THREE.Group();
    hangar.position.set(-56, 0, hz);

    const leftWall = new THREE.Mesh(hangarSideGeo, oliveArmorMat);
    leftWall.position.set(0, 2.6, -11.8);
    const rightWall = new THREE.Mesh(hangarSideGeo, oliveArmorMat);
    rightWall.position.set(0, 2.6, 11.8);
    const backWall = new THREE.Mesh(hangarBackGeo, darkConcreteMat);
    backWall.position.set(-16.2, 7.25, 0);
    const roof = new THREE.Mesh(hangarArchGeo, corrugatedSteelMat);
    roof.position.set(0, 4.8, 0);
    roof.castShadow = !isSoftwareGl;

    const frontTrim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.0, 0.9, 25.4)), hazardMat);
    frontTrim.position.set(16.8, 5.0, 0);

    const beacon = new THREE.Mesh(beaconSphereGeo, redBeaconMat);
    beacon.position.set(14.5, 17.6, 0);

    hangar.add(leftWall, rightWall, backWall, roof, frontTrim, beacon);
    group.add(hangar);
  }

  // 3. Air Traffic Control Tower + Rotating Radar Dish (North-East corner overlooking the race track)
  const controlTower = new THREE.Group();
  controlTower.position.set(56, 0, -48);

  const towerBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11, 4, 11)), darkConcreteMat);
  towerBase.position.y = 2;
  const towerShaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.2, 4.5, 18, 8)), oliveArmorMat);
  towerShaft.position.y = 12;
  towerShaft.castShadow = !isSoftwareGl;
  const deckSlab = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(6.8, 5.4, 1.4, 8)), corrugatedSteelMat);
  deckSlab.position.y = 21.2;
  const cabGlass = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(6.2, 5.4, 3.8, 8)), towerGlassMat);
  cabGlass.position.y = 23.6;
  const cabRoof = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(6.9, 6.4, 1.1, 8)), darkConcreteMat);
  cabRoof.position.y = 25.9;
  const radarMast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.35, 0.5, 3.8, 8)), corrugatedSteelMat);
  radarMast.position.y = 28.2;

  const radarPivot = new THREE.Group();
  radarPivot.position.y = 30.2;
  const dishBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.2, 1.45, 0.45)), corrugatedSteelMat);
  const dishTrim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.4, 0.25, 0.55)), hazardMat);
  dishTrim.position.y = 0.65;
  radarPivot.add(dishBar, dishTrim);

  controlTower.add(towerBase, towerShaft, deckSlab, cabGlass, cabRoof, radarMast, radarPivot);
  group.add(controlTower);

  // 4. Tactical Missile Armory & Launch Battery (East Overlook facing the Helios Gorge Track)
  const missilePad = new THREE.Group();
  missilePad.position.set(60, 0, 28);
  const padPlinth = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(7.5, 8.2, 0.6, 12)), darkConcreteMat);
  padPlinth.position.y = 0.3;
  const launcherBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.6, 2.2, 5.2)), oliveArmorMat);
  launcherBase.position.set(0, 1.7, 0);
  const launcherRack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.8, 2.0, 3.8)), corrugatedSteelMat);
  launcherRack.position.set(0.5, 3.6, 0);
  launcherRack.rotation.z = 0.38; // angled east toward the canyon race track
  const glowRing = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(7.6, 8.5, 24)).rotateX(-Math.PI / 2),
    redBeaconMat,
  );
  glowRing.position.y = 0.12;
  missilePad.add(padPlinth, launcherBase, launcherRack, glowRing);
  group.add(missilePad);

  // 5. Four Corner Guard Watchtowers + Perimeter Concrete Barriers
  const guardLegGeo = trackGeo(new THREE.BoxGeometry(3.8, 9.5, 3.8));
  const guardCabGeo = trackGeo(new THREE.BoxGeometry(5.6, 3.2, 5.6));
  const guardRoofGeo = trackGeo(new THREE.BoxGeometry(6.4, 0.6, 6.4));
  const watchCoords: Array<[number, number]> = [
    [-74, -72],
    [74, -72],
    [-74, 72],
    [74, 72],
  ];
  for (const [wx, wz] of watchCoords) {
    const wt = new THREE.Group();
    wt.position.set(wx, 0, wz);
    const leg = new THREE.Mesh(guardLegGeo, darkConcreteMat);
    leg.position.y = 4.75;
    const cab = new THREE.Mesh(guardCabGeo, oliveArmorMat);
    cab.position.y = 10.6;
    const roof = new THREE.Mesh(guardRoofGeo, corrugatedSteelMat);
    roof.position.y = 12.5;
    const light = new THREE.Mesh(beaconSphereGeo, cyanBeaconMat);
    light.position.y = 13.3;
    wt.add(leg, cab, roof, light);
    group.add(wt);
  }

  // Runway Edge Stanchion Lights (InstancedMesh for high FPS)
  const lightGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.24, 0.85, 6));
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
