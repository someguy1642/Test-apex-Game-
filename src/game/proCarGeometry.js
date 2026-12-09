import * as THREE from 'three';

/**
 * High-craft automotive 3D geometry & procedural PBR texture builders.
 * Produces sculpted multi-station lofted car bodies, flared wheel arches,
 * curved automotive glass, interior cockpits, deep-dish forged alloy wheels,
 * projector headlights, side mirrors, and metallic-flake clearcoat textures.
 */

let sharedFlakeNormalTex = null;
let sharedTireTreadTex = null;
let sharedRotorTex = null;

export function getCarPaintFlakeNormalTexture() {
    if (sharedFlakeNormalTex) return sharedFlakeNormalTex;
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(size, size);
    const data = img.data;
    // Subtle deterministic metallic flake normal map (tangent space centered at 128,128,255)
    let seed = 1337;
    const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < size * size; i++) {
        const idx = i * 4;
        const isFlake = rand() > 0.72;
        data[idx] = isFlake ? 116 + Math.floor(rand() * 24) : 128;
        data[idx + 1] = isFlake ? 116 + Math.floor(rand() * 24) : 128;
        data[idx + 2] = 255;
        data[idx + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(14, 14);
    sharedFlakeNormalTex = tex;
    return tex;
}

export function getTireTreadTexture() {
    if (sharedTireTreadTex) return sharedTireTreadTex;
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#181b22';
    ctx.fillRect(0, 0, 128, 256);
    // Center circumferential rain grooves
    ctx.fillStyle = '#090b0f';
    for (const gx of [36, 60, 84]) {
        ctx.fillRect(gx, 0, 6, 256);
    }
    // Angled directional performance sipes
    ctx.strokeStyle = '#0a0c10';
    ctx.lineWidth = 4;
    for (let y = -16; y < 272; y += 22) {
        ctx.beginPath();
        ctx.moveTo(8, y + 10);
        ctx.lineTo(36, y);
        ctx.moveTo(120, y + 10);
        ctx.lineTo(90, y);
        ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 5);
    sharedTireTreadTex = tex;
    return tex;
}

export function getDrilledRotorTexture() {
    if (sharedRotorTex) return sharedRotorTex;
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#bcc7d6';
    ctx.fillRect(0, 0, 128, 128);
    // Concentric brushed steel wear grooves
    for (let r = 20; r < 62; r += 3) {
        ctx.strokeStyle = r % 6 === 0 ? 'rgba(90,104,124,0.38)' : 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(64, 64, r, 0, Math.PI * 2);
        ctx.stroke();
    }
    // Cross-drilled ventilation holes & slots
    ctx.fillStyle = '#262f3e';
    for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2;
        for (let d = 0; d < 3; d++) {
            const rad = 32 + d * 10;
            const x = 64 + Math.cos(ang + d * 0.08) * rad;
            const y = 64 + Math.sin(ang + d * 0.08) * rad;
            ctx.beginPath();
            ctx.arc(x, y, 2.2, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    sharedRotorTex = tex;
    return tex;
}

/**
 * Builds a smooth, watertight, multi-station lofted car lower body shell.
 * Nose is at -Z, tail is at +Z, Y is up.
 * Automatically recesses the lower body inward around wheel wells so spinning
 * forged wheels, brake rotors, and calipers are 100% unobstructed.
 */
export function createLoftedShellGeometry(stations, wheelWells = null) {
    const ringCount = stations.length;
    const buildRing = (st) => {
        const pts = [];
        const flare = st.archFlare ?? 0;
        const wBot = st.wBot;
        const wMid = Math.max(st.wBot, st.wBelt) + flare;
        const wBelt = st.wBelt + flare * 0.55;
        const yBot = st.yBot;
        const yMid = yBot + (st.yBelt - yBot) * 0.52;
        const yBelt = st.yBelt;
        const yTop = st.yTop;
        const deckW = st.deckW ?? wBelt * 0.72;
        const pinch = st.pinch ?? 0;

        // Right side bottom -> mid fender -> beltline -> deck shoulder -> center top
        const rightHalf = [
            [0, yBot],
            [wBot * 0.82, yBot],
            [wBot, yBot + (yMid - yBot) * 0.35],
            [wMid, yMid],
            [wBelt, yBelt - (yBelt - yMid) * 0.18],
            [wBelt * 0.94, yBelt],
            [deckW, yBelt + (yTop - yBelt) * 0.68],
            [deckW * 0.45, yTop - pinch],
            [0, yTop],
        ];
        for (let i = 0; i < rightHalf.length; i++) {
            pts.push(rightHalf[i]);
        }
        for (let i = rightHalf.length - 2; i >= 1; i--) {
            pts.push([-rightHalf[i][0], rightHalf[i][1]]);
        }
        return pts;
    };

    const rawRings = stations.map(buildRing);
    const ringPts = rawRings[0].length;
    const zVals = stations.map((s) => s.z);
    const interpSamples = Math.max(ringCount * 4, 48);

    const curves = [];
    for (let p = 0; p < ringPts; p++) {
        const ctrl = [];
        for (let s = 0; s < ringCount; s++) {
            ctrl.push(new THREE.Vector3(rawRings[s][p][0], rawRings[s][p][1], zVals[s]));
        }
        curves.push(new THREE.CatmullRomCurve3(ctrl, false, 'centripetal', 0.4));
    }

    const positions = [];
    const uvs = [];
    const indices = [];
    const zMin = zVals[0];
    const zSpan = Math.max(0.01, zVals[zVals.length - 1] - zMin);

    for (let i = 0; i <= interpSamples; i++) {
        const t = i / interpSamples;
        for (let p = 0; p < ringPts; p++) {
            const v = curves[p].getPoint(t);
            let vx = v.x;
            let vy = v.y;
            // Carve smooth circular wheel-well recesses so body never clips through tires or rims
            if (wheelWells && Math.abs(vx) > 0.35) {
                const signX = vx < 0 ? -1 : 1;
                for (const well of wheelWells) {
                    const dz = v.z - well.z;
                    const dy = vy - well.y;
                    const dist = Math.hypot(dz, dy);
                    const clearR = well.r + 0.095;
                    if (dist < clearR && vy < well.y + clearR * 0.92) {
                        const blend = Math.cos((dist / clearR) * Math.PI * 0.5);
                        const innerLimit = well.innerX;
                        const absX = Math.abs(vx);
                        if (absX > innerLimit) {
                            const targetX = innerLimit + (absX - innerLimit) * (1 - Math.min(1, blend * 1.35));
                            vx = signX * Math.max(innerLimit, targetX);
                        }
                    }
                }
            }
            positions.push(vx, vy, v.z);
            uvs.push(p / ringPts, (v.z - zMin) / zSpan);
        }
    }

    const stride = ringPts;
    for (let i = 0; i < interpSamples; i++) {
        const rowA = i * stride;
        const rowB = (i + 1) * stride;
        for (let p = 0; p < ringPts; p++) {
            const pNext = (p + 1) % ringPts;
            const a = rowA + p;
            const b = rowA + pNext;
            const c = rowB + pNext;
            const d = rowB + p;
            // Outward-facing CCW winding
            indices.push(a, c, d);
            indices.push(a, b, c);
        }
    }

    // Front nose cap
    const frontCenterIdx = positions.length / 3;
    let fcy = 0;
    for (let p = 0; p < ringPts; p++) fcy += positions[p * 3 + 1];
    fcy /= ringPts;
    positions.push(0, fcy, zVals[0]);
    uvs.push(0.5, 0);
    for (let p = 0; p < ringPts; p++) {
        const pNext = (p + 1) % ringPts;
        indices.push(frontCenterIdx, pNext, p);
    }

    // Rear tail cap
    const lastRow = interpSamples * stride;
    const rearCenterIdx = positions.length / 3;
    let rcy = 0;
    for (let p = 0; p < ringPts; p++) rcy += positions[(lastRow + p) * 3 + 1];
    rcy /= ringPts;
    positions.push(0, rcy, zVals[zVals.length - 1]);
    uvs.push(0.5, 1);
    for (let p = 0; p < ringPts; p++) {
        const pNext = (p + 1) % ringPts;
        indices.push(rearCenterIdx, lastRow + p, lastRow + pNext);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
}

/**
 * Builds a sculpted greenhouse / glass canopy shell with tumblehome curvature.
 */
export function createGreenhouseGeometry(stations) {
    const ringCount = stations.length;
    const buildRing = (st) => {
        const wB = st.wBase;
        const wR = st.wRoof;
        const yB = st.yBase;
        const yR = st.yRoof;
        const crown = st.crown ?? 0.04;
        const half = [
            [0, yB],
            [wB, yB],
            [wB * 0.92 + wR * 0.08, yB + (yR - yB) * 0.42],
            [wR, yR - crown * 0.45],
            [wR * 0.52, yR],
            [0, yR + crown],
        ];
        const pts = [];
        for (let i = 0; i < half.length; i++) pts.push(half[i]);
        for (let i = half.length - 2; i >= 1; i--) pts.push([-half[i][0], half[i][1]]);
        return pts;
    };

    const rawRings = stations.map(buildRing);
    const ringPts = rawRings[0].length;
    const zVals = stations.map((s) => s.z);
    const interpSamples = Math.max(ringCount * 3, 24);

    const curves = [];
    for (let p = 0; p < ringPts; p++) {
        const ctrl = [];
        for (let s = 0; s < ringCount; s++) {
            ctrl.push(new THREE.Vector3(rawRings[s][p][0], rawRings[s][p][1], zVals[s]));
        }
        curves.push(new THREE.CatmullRomCurve3(ctrl, false, 'centripetal', 0.35));
    }

    const positions = [];
    const uvs = [];
    const indices = [];
    for (let i = 0; i <= interpSamples; i++) {
        const t = i / interpSamples;
        for (let p = 0; p < ringPts; p++) {
            const v = curves[p].getPoint(t);
            positions.push(v.x, v.y, v.z);
            uvs.push(p / ringPts, t);
        }
    }

    const stride = ringPts;
    for (let i = 0; i < interpSamples; i++) {
        const rowA = i * stride;
        const rowB = (i + 1) * stride;
        for (let p = 0; p < ringPts; p++) {
            const pNext = (p + 1) % ringPts;
            indices.push(rowA + p, rowB + pNext, rowB + p);
            indices.push(rowA + p, rowA + pNext, rowB + pNext);
        }
    }

    // Front & rear glass caps
    const fcIdx = positions.length / 3;
    let fcy = 0;
    for (let p = 0; p < ringPts; p++) fcy += positions[p * 3 + 1];
    positions.push(0, fcy / ringPts, zVals[0]);
    uvs.push(0.5, 0);
    for (let p = 0; p < ringPts; p++) {
        indices.push(fcIdx, (p + 1) % ringPts, p);
    }

    const lastRow = interpSamples * stride;
    const rcIdx = positions.length / 3;
    let rcy = 0;
    for (let p = 0; p < ringPts; p++) rcy += positions[(lastRow + p) * 3 + 1];
    positions.push(0, rcy / ringPts, zVals[zVals.length - 1]);
    uvs.push(0.5, 1);
    for (let p = 0; p < ringPts; p++) {
        indices.push(rcIdx, lastRow + p, lastRow + ((p + 1) % ringPts));
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
}

/**
 * Builds a realistic contoured radial performance tire + deep-dish forged 10-spoke alloy wheel,
 * cross-drilled brake rotor, and multi-piston caliper.
 */
export function buildProWheelAssembly({
    radius,
    width,
    isLeft,
    isSoftwareGl,
    tireMat,
    rimMat,
    rimAccentMat,
    rotorMat,
    caliperMat,
    hubMat,
    trackGeo,
}) {
    const spinGroup = new THREE.Group();
    const hw = width * 0.5;
    const rimR = radius * 0.67;
    const shoulderR = radius * 0.93;

    // 1. Contoured tire profile via LatheGeometry (axis Y -> rotated to X)
    const tireProfile = [
        new THREE.Vector2(rimR * 0.96, -hw * 0.84),
        new THREE.Vector2(rimR * 1.03, -hw * 0.96),
        new THREE.Vector2(shoulderR, -hw),
        new THREE.Vector2(radius, -hw * 0.78),
        new THREE.Vector2(radius * 1.008, 0),
        new THREE.Vector2(radius, hw * 0.78),
        new THREE.Vector2(shoulderR, hw),
        new THREE.Vector2(rimR * 1.03, hw * 0.96),
        new THREE.Vector2(rimR * 0.96, hw * 0.84),
    ];
    const tireGeo = trackGeo(new THREE.LatheGeometry(tireProfile, isSoftwareGl ? 20 : 36));
    tireGeo.rotateZ(Math.PI / 2);
    const tireMesh = new THREE.Mesh(tireGeo, tireMat);
    tireMesh.castShadow = !isSoftwareGl;
    tireMesh.receiveShadow = true;
    spinGroup.add(tireMesh);

    // 2. Deep-dish alloy rim barrel + machined outer lip
    const barrelProfile = [
        new THREE.Vector2(rimR * 0.97, -hw * 0.82),
        new THREE.Vector2(rimR * 0.88, -hw * 0.76),
        new THREE.Vector2(rimR * 0.86, hw * 0.76),
        new THREE.Vector2(rimR * 0.97, hw * 0.82),
        new THREE.Vector2(rimR * 1.01, hw * 0.78),
        new THREE.Vector2(rimR * 1.01, -hw * 0.78),
    ];
    const barrelGeo = trackGeo(new THREE.LatheGeometry(barrelProfile, isSoftwareGl ? 18 : 32));
    barrelGeo.rotateZ(Math.PI / 2);
    const barrelMesh = new THREE.Mesh(barrelGeo, rimMat);
    spinGroup.add(barrelMesh);

    const outerSign = isLeft ? -1 : 1;
    const lipRingGeo = trackGeo(new THREE.TorusGeometry(rimR * 0.97, radius * 0.032, 10, isSoftwareGl ? 20 : 36));
    lipRingGeo.rotateY(Math.PI / 2);
    const lipRing = new THREE.Mesh(lipRingGeo, rimAccentMat);
    lipRing.position.x = outerSign * (hw * 0.74);
    spinGroup.add(lipRing);

    // 3. Forged Y-split 5x2 (10) tapered spokes with concave depth toward center hub
    const spokeLen = rimR * 0.78;
    const spokeGeo = trackGeo(new THREE.CylinderGeometry(radius * 0.026, radius * 0.038, spokeLen, 6));
    const spokeHubX = outerSign * (hw * 0.42);
    for (let i = 0; i < 5; i++) {
        const baseAng = (i / 5) * Math.PI * 2;
        for (const splay of [-0.14, 0.14]) {
            const spoke = new THREE.Mesh(spokeGeo, rimMat);
            const ang = baseAng + splay;
            const midR = rimR * 0.52;
            spoke.position.set(
                spokeHubX + outerSign * 0.02,
                Math.cos(ang) * midR,
                Math.sin(ang) * midR
            );
            spoke.rotation.x = ang;
            spoke.rotation.z = outerSign * -0.14;
            spinGroup.add(spoke);
        }
    }

    // 4. Machined center-lock hub cap + anodized nut
    const hubCapGeo = trackGeo(new THREE.CylinderGeometry(rimR * 0.25, rimR * 0.29, width * 0.2, 18));
    hubCapGeo.rotateZ(Math.PI / 2);
    const hubCap = new THREE.Mesh(hubCapGeo, hubMat);
    hubCap.position.x = outerSign * (hw * 0.36);
    spinGroup.add(hubCap);

    const centerNutGeo = trackGeo(new THREE.CylinderGeometry(rimR * 0.12, rimR * 0.15, width * 0.12, 8));
    centerNutGeo.rotateZ(Math.PI / 2);
    const centerNut = new THREE.Mesh(centerNutGeo, caliperMat);
    centerNut.position.x = outerSign * (hw * 0.48);
    spinGroup.add(centerNut);

    // 5. Cross-drilled ventilated steel brake rotor (spins with wheel)
    const rotorGeo = trackGeo(new THREE.CylinderGeometry(rimR * 0.78, rimR * 0.78, width * 0.09, 24));
    rotorGeo.rotateZ(Math.PI / 2);
    const rotorMesh = new THREE.Mesh(rotorGeo, rotorMat);
    rotorMesh.position.x = outerSign * (hw * 0.08);
    spinGroup.add(rotorMesh);

    // 6. Contoured Brembo-style brake caliper (returned separately for pivot)
    const caliperGroup = new THREE.Group();
    const calShape = new THREE.Shape();
    const calR = rimR * 0.44;
    calShape.absarc(0, 0, calR * 0.52, -0.55, 0.55, false);
    calShape.absarc(0, 0, calR * 0.92, 0.55, -0.55, true);
    calShape.closePath();
    const caliperGeo = trackGeo(new THREE.ExtrudeGeometry(calShape, {
        depth: width * 0.22,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.01,
        bevelSegments: 2,
    }));
    caliperGeo.center();
    caliperGeo.rotateY(Math.PI / 2);
    const caliperMesh = new THREE.Mesh(caliperGeo, caliperMat);
    caliperMesh.position.set(outerSign * (hw * 0.12), rimR * 0.28, rimR * 0.44);
    caliperMesh.rotation.x = -0.35;
    caliperGroup.add(caliperMesh);

    return { spinGroup, caliperGroup };
}

/**
 * Archetype blueprints for all 9 wheeled chassis.
 * Every station array produces a genuinely distinct automotive silhouette.
 */
export const PRO_CAR_BLUEPRINTS = {
    // Mid-engine Italian/British GT Supercar (Ferrari 296 / McLaren 720S proportions)
    viper: {
        style: 'supercar',
        tireWidth: 0.44,
        wheelPositions: {
            fl: [-1.04, 0.46, -1.36],
            fr: [1.04, 0.46, -1.36],
            rl: [-1.08, 0.48, 1.32],
            rr: [1.08, 0.48, 1.32],
        },
        wheelRadius: 0.47,
        bodyStations: [
            { z: -2.32, wBot: 0.74, wBelt: 0.76, yBot: 0.26, yBelt: 0.42, yTop: 0.48, deckW: 0.58 },
            { z: -2.02, wBot: 1.02, wBelt: 1.06, yBot: 0.22, yBelt: 0.62, yTop: 0.68, deckW: 0.82 },
            { z: -1.36, wBot: 1.12, wBelt: 1.16, yBot: 0.22, yBelt: 0.84, yTop: 0.84, deckW: 0.86, archFlare: 0.14, pinch: 0.04 },
            { z: -0.68, wBot: 1.08, wBelt: 1.12, yBot: 0.22, yBelt: 0.86, yTop: 0.88, deckW: 0.88 },
            { z: 0.15, wBot: 1.10, wBelt: 1.14, yBot: 0.22, yBelt: 0.90, yTop: 0.92, deckW: 0.90 },
            { z: 1.32, wBot: 1.16, wBelt: 1.22, yBot: 0.24, yBelt: 0.96, yTop: 0.98, deckW: 0.94, archFlare: 0.16 },
            { z: 2.02, wBot: 1.08, wBelt: 1.14, yBot: 0.28, yBelt: 0.90, yTop: 0.92, deckW: 0.88 },
            { z: 2.30, wBot: 0.92, wBelt: 0.98, yBot: 0.34, yBelt: 0.82, yTop: 0.84, deckW: 0.76 },
        ],
        cabinStations: [
            { z: -0.92, wBase: 0.86, wRoof: 0.74, yBase: 0.82, yRoof: 0.94, crown: 0.03 },
            { z: -0.26, wBase: 0.88, wRoof: 0.68, yBase: 0.86, yRoof: 1.34, crown: 0.05 },
            { z: 0.44, wBase: 0.86, wRoof: 0.64, yBase: 0.88, yRoof: 1.33, crown: 0.04 },
            { z: 1.38, wBase: 0.80, wRoof: 0.56, yBase: 0.92, yRoof: 1.02, crown: 0.02 },
        ],
        hasHoodScoop: false,
        hasSideIntakes: true,
        hasEngineLouvers: true,
        mirrorsY: 0.92,
        mirrorsZ: -0.62,
    },

    // Widebody Pursuit Muscle Sedan (Dodge Charger / GT-R Pursuit)
    interceptor: {
        style: 'pursuit',
        tireWidth: 0.42,
        wheelPositions: {
            fl: [-1.06, 0.47, -1.42],
            fr: [1.06, 0.47, -1.42],
            rl: [-1.08, 0.47, 1.38],
            rr: [1.08, 0.47, 1.38],
        },
        wheelRadius: 0.47,
        bodyStations: [
            { z: -2.42, wBot: 0.96, wBelt: 0.98, yBot: 0.28, yBelt: 0.74, yTop: 0.80, deckW: 0.82 },
            { z: -2.08, wBot: 1.10, wBelt: 1.12, yBot: 0.24, yBelt: 0.86, yTop: 0.92, deckW: 0.92 },
            { z: -1.42, wBot: 1.14, wBelt: 1.16, yBot: 0.24, yBelt: 0.94, yTop: 0.98, deckW: 0.94, archFlare: 0.11 },
            { z: -0.62, wBot: 1.12, wBelt: 1.14, yBot: 0.24, yBelt: 0.98, yTop: 1.00, deckW: 0.94 },
            { z: 0.48, wBot: 1.12, wBelt: 1.14, yBot: 0.24, yBelt: 1.00, yTop: 1.02, deckW: 0.94 },
            { z: 1.38, wBot: 1.16, wBelt: 1.18, yBot: 0.25, yBelt: 1.02, yTop: 1.04, deckW: 0.95, archFlare: 0.13 },
            { z: 2.18, wBot: 1.10, wBelt: 1.12, yBot: 0.29, yBelt: 0.96, yTop: 0.98, deckW: 0.90 },
            { z: 2.46, wBot: 0.98, wBelt: 1.00, yBot: 0.34, yBelt: 0.88, yTop: 0.90, deckW: 0.82 },
        ],
        cabinStations: [
            { z: -0.78, wBase: 0.94, wRoof: 0.80, yBase: 0.96, yRoof: 1.04, crown: 0.03 },
            { z: -0.18, wBase: 0.94, wRoof: 0.78, yBase: 0.98, yRoof: 1.56, crown: 0.05 },
            { z: 0.86, wBase: 0.92, wRoof: 0.76, yBase: 1.00, yRoof: 1.55, crown: 0.04 },
            { z: 1.62, wBase: 0.88, wRoof: 0.68, yBase: 1.00, yRoof: 1.08, crown: 0.02 },
        ],
        hasHoodScoop: true,
        hasPushBar: true,
        mirrorsY: 1.04,
        mirrorsZ: -0.54,
    },

    // Baja Widebody Trophy Truck
    titan: {
        style: 'truck',
        tireWidth: 0.52,
        wheelPositions: {
            fl: [-1.14, 0.54, -1.44],
            fr: [1.14, 0.54, -1.44],
            rl: [-1.14, 0.54, 1.36],
            rr: [1.14, 0.54, 1.36],
        },
        wheelRadius: 0.54,
        bodyStations: [
            { z: -2.42, wBot: 1.00, wBelt: 1.04, yBot: 0.42, yBelt: 0.96, yTop: 1.04, deckW: 0.88 },
            { z: -2.02, wBot: 1.14, wBelt: 1.18, yBot: 0.36, yBelt: 1.08, yTop: 1.16, deckW: 0.98 },
            { z: -1.44, wBot: 1.18, wBelt: 1.24, yBot: 0.36, yBelt: 1.16, yTop: 1.20, deckW: 1.02, archFlare: 0.18 },
            { z: -0.58, wBot: 1.14, wBelt: 1.18, yBot: 0.36, yBelt: 1.16, yTop: 1.18, deckW: 1.00 },
            { z: 0.48, wBot: 1.14, wBelt: 1.18, yBot: 0.36, yBelt: 1.16, yTop: 1.18, deckW: 1.00 },
            { z: 1.36, wBot: 1.18, wBelt: 1.24, yBot: 0.38, yBelt: 1.18, yTop: 1.20, deckW: 1.02, archFlare: 0.18 },
            { z: 2.22, wBot: 1.12, wBelt: 1.16, yBot: 0.42, yBelt: 1.12, yTop: 1.14, deckW: 0.96 },
            { z: 2.44, wBot: 1.02, wBelt: 1.06, yBot: 0.46, yBelt: 1.06, yTop: 1.08, deckW: 0.88 },
        ],
        cabinStations: [
            { z: -0.74, wBase: 0.98, wRoof: 0.84, yBase: 1.14, yRoof: 1.22, crown: 0.03 },
            { z: -0.22, wBase: 0.98, wRoof: 0.82, yBase: 1.16, yRoof: 1.84, crown: 0.05 },
            { z: 0.62, wBase: 0.96, wRoof: 0.80, yBase: 1.16, yRoof: 1.82, crown: 0.04 },
            { z: 0.82, wBase: 0.94, wRoof: 0.78, yBase: 1.16, yRoof: 1.24, crown: 0.02 },
        ],
        hasHoodScoop: true,
        hasTruckBed: true,
        mirrorsY: 1.26,
        mirrorsZ: -0.52,
    },

    // WRC Widebody Rally Hyper-Hatch
    phantom: {
        style: 'rally',
        tireWidth: 0.44,
        wheelPositions: {
            fl: [-1.04, 0.46, -1.34],
            fr: [1.04, 0.46, -1.34],
            rl: [-1.06, 0.46, 1.30],
            rr: [1.06, 0.46, 1.30],
        },
        wheelRadius: 0.46,
        bodyStations: [
            { z: -2.26, wBot: 0.88, wBelt: 0.92, yBot: 0.25, yBelt: 0.66, yTop: 0.72, deckW: 0.76 },
            { z: -1.94, wBot: 1.04, wBelt: 1.08, yBot: 0.22, yBelt: 0.80, yTop: 0.86, deckW: 0.88 },
            { z: -1.34, wBot: 1.10, wBelt: 1.16, yBot: 0.22, yBelt: 0.92, yTop: 0.96, deckW: 0.92, archFlare: 0.16 },
            { z: -0.55, wBot: 1.06, wBelt: 1.10, yBot: 0.22, yBelt: 0.96, yTop: 0.98, deckW: 0.90 },
            { z: 0.48, wBot: 1.08, wBelt: 1.12, yBot: 0.22, yBelt: 0.98, yTop: 1.00, deckW: 0.92 },
            { z: 1.30, wBot: 1.12, wBelt: 1.18, yBot: 0.24, yBelt: 1.00, yTop: 1.02, deckW: 0.94, archFlare: 0.17 },
            { z: 2.04, wBot: 1.04, wBelt: 1.08, yBot: 0.28, yBelt: 0.96, yTop: 0.98, deckW: 0.88 },
            { z: 2.26, wBot: 0.92, wBelt: 0.96, yBot: 0.34, yBelt: 0.90, yTop: 0.92, deckW: 0.78 },
        ],
        cabinStations: [
            { z: -0.80, wBase: 0.90, wRoof: 0.76, yBase: 0.92, yRoof: 1.02, crown: 0.03 },
            { z: -0.18, wBase: 0.90, wRoof: 0.76, yBase: 0.96, yRoof: 1.56, crown: 0.05 },
            { z: 1.18, wBase: 0.88, wRoof: 0.74, yBase: 0.98, yRoof: 1.54, crown: 0.04 },
            { z: 1.98, wBase: 0.84, wRoof: 0.68, yBase: 0.96, yRoof: 1.08, crown: 0.02 },
        ],
        hasHoodScoop: true,
        hasSideIntakes: true,
        mirrorsY: 1.02,
        mirrorsZ: -0.52,
    },

    // Le Mans Hypercar / LMDh Endurance Prototype
    volt: {
        style: 'hypercar',
        tireWidth: 0.48,
        wheelPositions: {
            fl: [-1.06, 0.46, -1.36],
            fr: [1.06, 0.46, -1.36],
            rl: [-1.10, 0.48, 1.44],
            rr: [1.10, 0.48, 1.44],
        },
        wheelRadius: 0.47,
        bodyStations: [
            { z: -2.40, wBot: 0.72, wBelt: 0.74, yBot: 0.20, yBelt: 0.36, yTop: 0.42, deckW: 0.56 },
            { z: -2.04, wBot: 1.06, wBelt: 1.10, yBot: 0.18, yBelt: 0.64, yTop: 0.66, deckW: 0.86, pinch: 0.08 },
            { z: -1.36, wBot: 1.14, wBelt: 1.18, yBot: 0.18, yBelt: 0.84, yTop: 0.82, deckW: 0.92, archFlare: 0.15, pinch: 0.10 },
            { z: -0.52, wBot: 1.04, wBelt: 1.08, yBot: 0.18, yBelt: 0.78, yTop: 0.78, deckW: 0.84 },
            { z: 0.38, wBot: 1.08, wBelt: 1.14, yBot: 0.18, yBelt: 0.84, yTop: 0.84, deckW: 0.88 },
            { z: 1.44, wBot: 1.16, wBelt: 1.22, yBot: 0.20, yBelt: 0.92, yTop: 0.90, deckW: 0.94, archFlare: 0.17, pinch: 0.06 },
            { z: 2.16, wBot: 1.08, wBelt: 1.14, yBot: 0.24, yBelt: 0.84, yTop: 0.84, deckW: 0.88 },
            { z: 2.40, wBot: 0.94, wBelt: 1.00, yBot: 0.28, yBelt: 0.76, yTop: 0.78, deckW: 0.78 },
        ],
        cabinStations: [
            { z: -0.98, wBase: 0.66, wRoof: 0.48, yBase: 0.74, yRoof: 0.86, crown: 0.04 },
            { z: -0.24, wBase: 0.72, wRoof: 0.50, yBase: 0.78, yRoof: 1.24, crown: 0.06 },
            { z: 0.48, wBase: 0.66, wRoof: 0.42, yBase: 0.82, yRoof: 1.22, crown: 0.05 },
            { z: 1.56, wBase: 0.50, wRoof: 0.22, yBase: 0.86, yRoof: 0.94, crown: 0.02 },
        ],
        hasSideIntakes: true,
        hasDorsalFin: true,
        mirrorsY: 0.84,
        mirrorsZ: -0.68,
    },

    // Formula 1 Open-Wheel Grand Prix Car
    valkyrie: {
        style: 'f1',
        tireWidth: 0.52,
        wheelPositions: {
            fl: [-1.06, 0.46, -1.42],
            fr: [1.06, 0.46, -1.42],
            rl: [-1.10, 0.48, 1.48],
            rr: [1.10, 0.48, 1.48],
        },
        wheelRadius: 0.47,
        bodyStations: [
            { z: -2.44, wBot: 0.14, wBelt: 0.16, yBot: 0.24, yBelt: 0.34, yTop: 0.38, deckW: 0.12 },
            { z: -1.80, wBot: 0.24, wBelt: 0.28, yBot: 0.22, yBelt: 0.48, yTop: 0.54, deckW: 0.22 },
            { z: -1.04, wBot: 0.36, wBelt: 0.40, yBot: 0.20, yBelt: 0.68, yTop: 0.74, deckW: 0.32 },
            { z: -0.34, wBot: 0.78, wBelt: 0.82, yBot: 0.18, yBelt: 0.74, yTop: 0.82, deckW: 0.62 },
            { z: 0.56, wBot: 0.74, wBelt: 0.78, yBot: 0.18, yBelt: 0.78, yTop: 0.96, deckW: 0.46 },
            { z: 1.38, wBot: 0.46, wBelt: 0.50, yBot: 0.20, yBelt: 0.72, yTop: 0.86, deckW: 0.30 },
            { z: 2.18, wBot: 0.28, wBelt: 0.30, yBot: 0.24, yBelt: 0.58, yTop: 0.66, deckW: 0.20 },
        ],
        cabinStations: [
            { z: -0.64, wBase: 0.36, wRoof: 0.28, yBase: 0.72, yRoof: 0.82, crown: 0.02 },
            { z: -0.02, wBase: 0.38, wRoof: 0.26, yBase: 0.74, yRoof: 1.04, crown: 0.04 },
            { z: 0.42, wBase: 0.32, wRoof: 0.20, yBase: 0.78, yRoof: 1.12, crown: 0.03 },
            { z: 1.02, wBase: 0.24, wRoof: 0.12, yBase: 0.76, yRoof: 0.88, crown: 0.02 },
        ],
        isOpenWheel: true,
        hasDorsalFin: true,
        mirrorsY: 0.76,
        mirrorsZ: -0.42,
    },

    // JDM Widebody Track Coupe (Nissan GT-R / Supra GT300)
    kurogane: {
        style: 'jdm',
        tireWidth: 0.46,
        wheelPositions: {
            fl: [-1.06, 0.46, -1.36],
            fr: [1.06, 0.46, -1.36],
            rl: [-1.10, 0.47, 1.34],
            rr: [1.10, 0.47, 1.34],
        },
        wheelRadius: 0.47,
        bodyStations: [
            { z: -2.36, wBot: 0.90, wBelt: 0.94, yBot: 0.22, yBelt: 0.60, yTop: 0.66, deckW: 0.76 },
            { z: -2.02, wBot: 1.08, wBelt: 1.12, yBot: 0.20, yBelt: 0.78, yTop: 0.84, deckW: 0.90 },
            { z: -1.36, wBot: 1.14, wBelt: 1.20, yBot: 0.20, yBelt: 0.88, yTop: 0.92, deckW: 0.92, archFlare: 0.17 },
            { z: -0.58, wBot: 1.10, wBelt: 1.14, yBot: 0.20, yBelt: 0.92, yTop: 0.94, deckW: 0.90 },
            { z: 0.42, wBot: 1.12, wBelt: 1.16, yBot: 0.20, yBelt: 0.94, yTop: 0.96, deckW: 0.92 },
            { z: 1.34, wBot: 1.16, wBelt: 1.24, yBot: 0.22, yBelt: 0.98, yTop: 1.00, deckW: 0.96, archFlare: 0.19 },
            { z: 2.12, wBot: 1.08, wBelt: 1.14, yBot: 0.26, yBelt: 0.92, yTop: 0.94, deckW: 0.88 },
            { z: 2.36, wBot: 0.96, wBelt: 1.00, yBot: 0.30, yBelt: 0.84, yTop: 0.86, deckW: 0.80 },
        ],
        cabinStations: [
            { z: -0.78, wBase: 0.90, wRoof: 0.76, yBase: 0.88, yRoof: 0.98, crown: 0.03 },
            { z: -0.14, wBase: 0.90, wRoof: 0.74, yBase: 0.92, yRoof: 1.44, crown: 0.05 },
            { z: 0.72, wBase: 0.88, wRoof: 0.70, yBase: 0.94, yRoof: 1.42, crown: 0.04 },
            { z: 1.62, wBase: 0.84, wRoof: 0.62, yBase: 0.94, yRoof: 1.02, crown: 0.02 },
        ],
        hasHoodScoop: true,
        hasSideIntakes: true,
        mirrorsY: 0.98,
        mirrorsZ: -0.52,
    },

    // Armored Tactical SUV (Rezvani / Brabus G-Class)
    blockster: {
        style: 'suv',
        tireWidth: 0.50,
        wheelPositions: {
            fl: [-1.12, 0.53, -1.42],
            fr: [1.12, 0.53, -1.42],
            rl: [-1.12, 0.53, 1.38],
            rr: [1.12, 0.53, 1.38],
        },
        wheelRadius: 0.53,
        bodyStations: [
            { z: -2.40, wBot: 1.02, wBelt: 1.06, yBot: 0.38, yBelt: 0.98, yTop: 1.06, deckW: 0.92 },
            { z: -2.02, wBot: 1.14, wBelt: 1.18, yBot: 0.34, yBelt: 1.12, yTop: 1.18, deckW: 1.02 },
            { z: -1.42, wBot: 1.18, wBelt: 1.22, yBot: 0.34, yBelt: 1.18, yTop: 1.22, deckW: 1.04, archFlare: 0.16 },
            { z: -0.52, wBot: 1.14, wBelt: 1.18, yBot: 0.34, yBelt: 1.20, yTop: 1.22, deckW: 1.02 },
            { z: 0.60, wBot: 1.14, wBelt: 1.18, yBot: 0.34, yBelt: 1.20, yTop: 1.22, deckW: 1.02 },
            { z: 1.38, wBot: 1.18, wBelt: 1.22, yBot: 0.36, yBelt: 1.20, yTop: 1.22, deckW: 1.04, archFlare: 0.16 },
            { z: 2.24, wBot: 1.12, wBelt: 1.16, yBot: 0.40, yBelt: 1.16, yTop: 1.18, deckW: 0.98 },
            { z: 2.44, wBot: 1.02, wBelt: 1.06, yBot: 0.44, yBelt: 1.10, yTop: 1.12, deckW: 0.90 },
        ],
        cabinStations: [
            { z: -0.78, wBase: 1.02, wRoof: 0.90, yBase: 1.18, yRoof: 1.28, crown: 0.03 },
            { z: -0.28, wBase: 1.02, wRoof: 0.88, yBase: 1.20, yRoof: 1.88, crown: 0.04 },
            { z: 1.62, wBase: 1.00, wRoof: 0.86, yBase: 1.20, yRoof: 1.86, crown: 0.04 },
            { z: 2.18, wBase: 0.96, wRoof: 0.82, yBase: 1.18, yRoof: 1.32, crown: 0.02 },
        ],
        hasHoodScoop: true,
        hasPushBar: true,
        mirrorsY: 1.28,
        mirrorsZ: -0.54,
    },

    // Vision Concept Hypercar (Bugatti Bolide / Aston Valkyrie)
    nebula: {
        style: 'vision',
        tireWidth: 0.50,
        wheelPositions: {
            fl: [-1.08, 0.47, -1.38],
            fr: [1.08, 0.47, -1.38],
            rl: [-1.12, 0.49, 1.44],
            rr: [1.12, 0.49, 1.44],
        },
        wheelRadius: 0.48,
        bodyStations: [
            { z: -2.42, wBot: 0.66, wBelt: 0.70, yBot: 0.19, yBelt: 0.34, yTop: 0.40, deckW: 0.52 },
            { z: -2.02, wBot: 1.06, wBelt: 1.12, yBot: 0.18, yBelt: 0.66, yTop: 0.64, deckW: 0.88, pinch: 0.10 },
            { z: -1.38, wBot: 1.16, wBelt: 1.22, yBot: 0.18, yBelt: 0.86, yTop: 0.80, deckW: 0.96, archFlare: 0.16, pinch: 0.12 },
            { z: -0.46, wBot: 1.02, wBelt: 1.06, yBot: 0.18, yBelt: 0.76, yTop: 0.76, deckW: 0.80 },
            { z: 0.42, wBot: 1.10, wBelt: 1.16, yBot: 0.18, yBelt: 0.86, yTop: 0.86, deckW: 0.88 },
            { z: 1.44, wBot: 1.18, wBelt: 1.24, yBot: 0.20, yBelt: 0.94, yTop: 0.92, deckW: 0.96, archFlare: 0.18, pinch: 0.08 },
            { z: 2.18, wBot: 1.10, wBelt: 1.16, yBot: 0.24, yBelt: 0.84, yTop: 0.84, deckW: 0.90 },
            { z: 2.42, wBot: 0.96, wBelt: 1.02, yBot: 0.28, yBelt: 0.76, yTop: 0.78, deckW: 0.80 },
        ],
        cabinStations: [
            { z: -1.02, wBase: 0.64, wRoof: 0.44, yBase: 0.72, yRoof: 0.84, crown: 0.04 },
            { z: -0.22, wBase: 0.70, wRoof: 0.46, yBase: 0.76, yRoof: 1.22, crown: 0.07 },
            { z: 0.52, wBase: 0.64, wRoof: 0.38, yBase: 0.80, yRoof: 1.20, crown: 0.05 },
            { z: 1.68, wBase: 0.46, wRoof: 0.20, yBase: 0.84, yRoof: 0.94, crown: 0.02 },
        ],
        hasSideIntakes: true,
        hasDorsalFin: true,
        hasEngineLouvers: true,
        mirrorsY: 0.84,
        mirrorsZ: -0.70,
    },
};

/**
 * Attaches the complete sculpted pro automotive chassis, greenhouse, interior cockpit,
 * wheel-well liners, grille, mirrors, F1 suspension/halo, and custom details to bodyGroup.
 */
export function buildProCarBody({
    carModel,
    bodyGroup,
    paintMat,
    carbonMat,
    glassMat,
    darkInteriorMat,
    chromeMat,
    accentMat,
    drlMat,
    isSoftwareGl,
    trackGeo,
}) {
    const bp = PRO_CAR_BLUEPRINTS[carModel] ?? PRO_CAR_BLUEPRINTS.viper;
    const group = new THREE.Group();

    // Compute wheel-well carve volumes from blueprint wheel positions (skip for open-wheel F1)
    const wheelWells = bp.isOpenWheel
        ? null
        : [
            {
                z: bp.wheelPositions.fl[2],
                y: bp.wheelPositions.fl[1],
                r: bp.wheelRadius,
                innerX: Math.abs(bp.wheelPositions.fl[0]) - bp.tireWidth * 0.62,
            },
            {
                z: bp.wheelPositions.rl[2],
                y: bp.wheelPositions.rl[1],
                r: bp.wheelRadius,
                innerX: Math.abs(bp.wheelPositions.rl[0]) - bp.tireWidth * 0.62,
            },
        ];

    // 1. Sculpted multi-station lofted bodywork with carved wheel-well clearances
    const bodyGeo = trackGeo(createLoftedShellGeometry(bp.bodyStations, wheelWells));
    const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
    bodyMesh.castShadow = !isSoftwareGl;
    bodyMesh.receiveShadow = true;
    group.add(bodyMesh);

    // 2. Sculpted dark glossy automotive greenhouse / canopy
    const cabinGeo = trackGeo(createGreenhouseGeometry(bp.cabinStations));
    const cabinMesh = new THREE.Mesh(cabinGeo, glassMat);
    cabinMesh.castShadow = !isSoftwareGl;
    cabinMesh.receiveShadow = true;
    group.add(cabinMesh);

    // 3. Sculpted flush roof panel cap following the greenhouse curvature (except F1/open cockpit)
    if (!bp.isOpenWheel) {
        const st1 = bp.cabinStations[1];
        const st2 = bp.cabinStations[2];
        const roofStations = [
            { z: st1.z + 0.06, wBase: st1.wRoof * 0.92, wRoof: st1.wRoof * 0.84, yBase: st1.yRoof - 0.02, yRoof: st1.yRoof + 0.02, crown: st1.crown ?? 0.04 },
            { z: (st1.z + st2.z) * 0.5, wBase: (st1.wRoof + st2.wRoof) * 0.48, wRoof: (st1.wRoof + st2.wRoof) * 0.44, yBase: (st1.yRoof + st2.yRoof) * 0.5 - 0.01, yRoof: (st1.yRoof + st2.yRoof) * 0.5 + 0.03, crown: 0.05 },
            { z: st2.z - 0.04, wBase: st2.wRoof * 0.92, wRoof: st2.wRoof * 0.84, yBase: st2.yRoof - 0.02, yRoof: st2.yRoof + 0.02, crown: st2.crown ?? 0.04 },
        ];
        const roofGeo = trackGeo(createGreenhouseGeometry(roofStations));
        const roofMesh = new THREE.Mesh(roofGeo, bp.style === 'hypercar' || bp.style === 'vision' ? carbonMat : paintMat);
        roofMesh.castShadow = !isSoftwareGl;
        roofMesh.receiveShadow = true;
        group.add(roofMesh);
    }

    // 3b. Tight-fitting Sculpted Carbon Wheel Arch Lips (hugging the upper tire fender crest)
    if (!bp.isOpenWheel) {
        const archR = bp.wheelRadius + 0.045;
        const archGeo = trackGeo(new THREE.TorusGeometry(archR, 0.032, 8, 22, Math.PI * 0.88));
        archGeo.rotateY(Math.PI / 2);
        archGeo.rotateX(0.19);
        for (const wk of ['fl', 'fr', 'rl', 'rr']) {
            const [wx, wy, wz] = bp.wheelPositions[wk];
            const side = wx < 0 ? -1 : 1;
            const arch = new THREE.Mesh(archGeo, carbonMat);
            arch.position.set(wx + side * (bp.tireWidth * 0.34), wy - 0.04, wz);
            group.add(arch);
        }
    }

    // 4. Recessed dark inner wheel-well arches & underbody carbon floor pan
    const firstSt = bp.bodyStations[0];
    const lastSt = bp.bodyStations[bp.bodyStations.length - 1];
    const floorPanGeo = trackGeo(new THREE.BoxGeometry(1.72, 0.06, (lastSt.z - firstSt.z) * 0.86));
    const floorPan = new THREE.Mesh(floorPanGeo, darkInteriorMat);
    floorPan.position.set(0, firstSt.yBot + 0.01, (firstSt.z + lastSt.z) * 0.5);
    group.add(floorPan);

    // 5. Recessed Front Performance Grille / Air Dam with Mesh Louvers
    const noseZ = firstSt.z;
    const grilleW = bp.isOpenWheel ? 0.34 : firstSt.wBot * 1.48;
    const grilleH = bp.isOpenWheel ? 0.14 : (firstSt.yBelt - firstSt.yBot) * 0.72;
    const grilleY = firstSt.yBot + grilleH * 0.52;
    const grilleMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(grilleW, grilleH, 0.12)), darkInteriorMat);
    grilleMesh.position.set(0, grilleY, noseZ + 0.03);
    group.add(grilleMesh);

    if (!bp.isOpenWheel) {
        // Chrome/carbon horizontal grille slats + glowing nose accent
        const slatGeo = trackGeo(new THREE.BoxGeometry(grilleW * 0.94, 0.022, 0.04));
        for (let i = -1; i <= 1; i++) {
            const slat = new THREE.Mesh(slatGeo, i === 0 ? accentMat : chromeMat);
            slat.position.set(0, grilleY + i * (grilleH * 0.26), noseZ - 0.025);
            group.add(slat);
        }
    }

    // 6. Sculpted Side Air Intakes (supercars, hypercars, rally, JDM)
    if (bp.hasSideIntakes) {
        const intakeGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.34, 0.78));
        const bladeGeo = trackGeo(new THREE.BoxGeometry(0.05, 0.28, 0.62));
        for (const side of [-1, 1]) {
            const intake = new THREE.Mesh(intakeGeo, darkInteriorMat);
            intake.position.set(side * 1.07, 0.58, 0.42);
            const blade = new THREE.Mesh(bladeGeo, carbonMat);
            blade.position.set(side * 1.13, 0.58, 0.46);
            blade.rotation.y = side * -0.14;
            group.add(intake, blade);
        }
    }

    // 7. Vented Carbon Hood Scoop / Power Bulge
    if (bp.hasHoodScoop) {
        const scoopGeo = trackGeo(new THREE.BoxGeometry(0.62, 0.09, 0.76));
        const scoop = new THREE.Mesh(scoopGeo, carbonMat);
        const hoodY = bp.bodyStations[2].yTop + 0.02;
        scoop.position.set(0, hoodY, -1.24);
        scoop.rotation.x = 0.08;
        const ventSlot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.52, 0.05, 0.1)), darkInteriorMat);
        ventSlot.position.set(0, hoodY + 0.02, -1.60);
        group.add(scoop, ventSlot);
    }

    // 8. Rear Engine Deck Carbon Louvers (mid-engine supercars / hypercars)
    if (bp.hasEngineLouvers) {
        const louverGeo = trackGeo(new THREE.BoxGeometry(0.96, 0.03, 0.14));
        for (let i = 0; i < 4; i++) {
            const louver = new THREE.Mesh(louverGeo, carbonMat);
            louver.position.set(0, 0.96 - i * 0.015, 0.92 + i * 0.22);
            louver.rotation.x = 0.22;
            group.add(louver);
        }
    }

    // 9. Aerodynamic Wing Mirrors (both doors)
    const stalkGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.035, 0.07));
    const capGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.09, 0.14));
    for (const side of [-1, 1]) {
        const xBase = bp.isOpenWheel ? 0.56 : 0.96;
        const stalk = new THREE.Mesh(stalkGeo, carbonMat);
        stalk.position.set(side * (xBase + 0.06), bp.mirrorsY, bp.mirrorsZ);
        stalk.rotation.z = side * 0.24;
        const cap = new THREE.Mesh(capGeo, paintMat);
        cap.position.set(side * (xBase + 0.16), bp.mirrorsY + 0.04, bp.mirrorsZ);
        group.add(stalk, cap);
    }

    // 10. Dorsal Aero Shark Fin (LMDh / F1 / Vision)
    if (bp.hasDorsalFin) {
        const finShape = new THREE.Shape();
        finShape.moveTo(0, 0);
        finShape.lineTo(1.25, 0);
        finShape.lineTo(1.32, 0.26);
        finShape.lineTo(0.15, 0.34);
        finShape.closePath();
        const finGeo = trackGeo(new THREE.ExtrudeGeometry(finShape, { depth: 0.035, bevelEnabled: false }));
        finGeo.rotateY(-Math.PI / 2);
        const finMesh = new THREE.Mesh(finGeo, carbonMat);
        finMesh.position.set(0.017, bp.isOpenWheel ? 0.86 : 0.96, 0.56);
        group.add(finMesh);
    }

    // 11. Pursuit / Tactical Push Bumper
    if (bp.hasPushBar) {
        const barMat = darkInteriorMat;
        const uprightGeo = trackGeo(new THREE.BoxGeometry(0.09, 0.44, 0.14));
        for (const bx of [-0.52, 0.52]) {
            const upright = new THREE.Mesh(uprightGeo, barMat);
            upright.position.set(bx, firstSt.yBot + 0.26, noseZ - 0.08);
            group.add(upright);
        }
        const crossGeo = trackGeo(new THREE.BoxGeometry(1.16, 0.075, 0.09));
        for (const cy of [firstSt.yBot + 0.14, firstSt.yBot + 0.38]) {
            const cross = new THREE.Mesh(crossGeo, chromeMat);
            cross.position.set(0, cy, noseZ - 0.11);
            group.add(cross);
        }
    }

    // 12. Baja Trophy Truck Recessed Bed + Twin Spare Tires
    if (bp.hasTruckBed) {
        const bedFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.76, 0.12, 1.38)), darkInteriorMat);
        bedFloor.position.set(0, 1.06, 1.56);
        const spareGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.32, 18));
        spareGeo.rotateZ(Math.PI / 2);
        for (const sx of [-0.46, 0.46]) {
            const spare = new THREE.Mesh(spareGeo, darkInteriorMat);
            spare.position.set(sx, 1.24, 1.62);
            spare.rotation.y = Math.PI / 2;
            spare.rotation.x = 0.25;
            group.add(spare);
        }
        group.add(bedFloor);
    }

    // 13. Formula 1 Open-Wheel Specifics: Halo, Driver Helmet, Exposed Carbon Wishbones, Multi-Element Front Wing
    if (bp.isOpenWheel) {
        // Exposed double-wishbone carbon suspension arms
        const armGeo = trackGeo(new THREE.BoxGeometry(0.76, 0.035, 0.065));
        for (const side of [-1, 1]) {
            for (const az of [-1.42, 1.48]) {
                for (const ay of [0.36, 0.54]) {
                    const arm = new THREE.Mesh(armGeo, carbonMat);
                    arm.position.set(side * 0.64, ay, az);
                    arm.rotation.y = side * (az < 0 ? 0.12 : -0.12);
                    group.add(arm);
                }
            }
        }
        // Titanium Halo Cockpit Protection Bar
        const haloGeo = trackGeo(new THREE.TorusGeometry(0.32, 0.038, 8, 20, Math.PI));
        haloGeo.rotateX(Math.PI / 2);
        const halo = new THREE.Mesh(haloGeo, carbonMat);
        halo.position.set(0, 0.96, -0.06);
        const haloPillar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.032, 0.038, 0.24, 8)), carbonMat);
        haloPillar.position.set(0, 0.85, -0.36);
        haloPillar.rotation.x = 0.35;
        // Driver Racing Helmet + Glossy Visor
        const helmet = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.165, 16, 14)), accentMat);
        helmet.position.set(0, 0.92, 0.06);
        const visor = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.17, 14, 10, -Math.PI * 0.32, Math.PI * 0.64, Math.PI * 0.32, Math.PI * 0.24)), glassMat);
        visor.position.copy(helmet.position);
        visor.rotation.y = Math.PI;
        // F1 Multi-Element Front Wing Endplates
        const fEpGeo = trackGeo(new THREE.BoxGeometry(0.045, 0.24, 0.48));
        for (const side of [-1, 1]) {
            const ep = new THREE.Mesh(fEpGeo, accentMat);
            ep.position.set(side * 1.12, 0.30, -2.26);
            group.add(ep);
        }
        group.add(halo, haloPillar, helmet, visor);
    }

    // 14. Sleek Flush-Mounted LED Projector Headlight Pods + Angled DRL Signatures
    const hlSt = bp.bodyStations[1];
    const hlZ = (firstSt.z + hlSt.z) * 0.5 + 0.08;
    const hlY = bp.isOpenWheel ? 0.44 : (firstSt.yBelt + hlSt.yBelt) * 0.50 + 0.02;
    const hlX = bp.isOpenWheel ? 0.24 : (firstSt.wBelt + hlSt.wBelt) * 0.35;
    const hlHousingGeo = trackGeo(new THREE.BoxGeometry(0.34, 0.065, 0.24));
    const hlBladeGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.026, 0.22));
    for (const side of [-1, 1]) {
        const pod = new THREE.Group();
        pod.position.set(side * hlX, hlY, hlZ);
        pod.rotation.y = side * -0.26;
        pod.rotation.x = 0.24;
        const housing = new THREE.Mesh(hlHousingGeo, darkInteriorMat);
        const blade = new THREE.Mesh(hlBladeGeo, drlMat);
        blade.position.set(0, 0.022, -0.015);
        pod.add(housing, blade);
        group.add(pod);
    }

    bodyGroup.add(group);
    return { blueprint: bp, group };
}