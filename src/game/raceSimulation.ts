import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as CANNON from 'cannon-es';
import type { Socket } from 'socket.io-client';
import type {
  AiDifficulty,
  CarModelId,
  GameMode,
  HudSnapshot,
  LobbyPlayer,
  PlayerCustomization,
  PlayerProfile,
  PodiumEntry,
  PowerUpType,
  RaceMissionStats,
  RaceReplayData,
  RacerNetState,
  ReplayCameraAngle,
  ReplayHudState,
  ReplayKeyframe,
  ReplayRacerMeta,
  ReplayRacerSample,
  TrackMapId,
  TrollActionType,
  TrollEventPayload,
  TuningConfig,
  UpgradeLevels,
} from '../shared/types';
import { applyCreditEarnRate, computeCarStats, DEFAULT_CUSTOMIZATION, DEFAULT_TUNING, PODIUM_REWARDS, type ComputedCarStats } from './catalog';
import { DEFAULT_TRACK_MAP_ID, getTrackMapConfig } from './maps';
import { createProceduralTextures, type ProceduralTextureSet } from './materials';
import { buildCarRig, prefetchRaceAssets, preloadPublicCarModels, type CarRig } from './carMesh';
import { createTrackWorld, TRACK_HALF_WIDTH, TRACK_SAMPLES, TOTAL_CHECKPOINTS, type TrackWorld } from './track';
import {
  buildMilitaryJetRig,
  createMilitaryBaseWorld,
  MILITARY_BASE_BOUNDS,
  MILITARY_CAR_SPAWN_POS,
  MILITARY_JET_PARK_POS,
  type MilitaryBaseWorld,
  type MilitaryJetRig,
} from './militaryBase';
import {
  RaceEffectsManager,
  type CryoMineActor,
  type IonStrikeActor,
  type MissileActor,
} from './effects';
import { createConfiguredRenderer, disposeRenderer, scheduleSoftwareFrame } from './glUtils';
import { soundFX } from './audio';
import { areChristmasPowerupsUnlocked } from './christmasEvent';

export interface GhostSample {
  t: number;
  p: [number, number, number];
  q: [number, number, number, number];
}

export interface InputState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  drift: boolean;
  jetClimb: boolean;
  jetDive: boolean;
  useItemPressed: boolean;
  joystickActive: boolean;
  joystickSteer: number; // -1 (right) .. +1 (left)
  joystickThrottle: number; // -1 (brake/reverse) .. +1 (full gas)
}

interface RacerEntity {
  id: string;
  name: string;
  isPlayer: boolean;
  isBot: boolean;
  isRemoteHuman: boolean;
  carModel: CarModelId;
  paintColor: string;
  customization: PlayerCustomization;
  gridSlot: number;
  stats: ComputedCarStats;
  rig: CarRig;
  body: CANNON.Body | null;
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  vel: THREE.Vector3;
  targetRemotePos: THREE.Vector3;
  targetRemoteQuat: THREE.Quaternion;
  speed: number;
  steerAngle: number;
  nearestIdx: number;
  lap: number;
  checkpoint: number;
  totalProgress: number;
  lapStartTimeMs: number;
  bestLapMs: number | null;
  finished: boolean;
  finishTimeMs: number | null;
  eliminated: boolean;
  activePowerUp: PowerUpType | null;
  nitroTimer: number;
  shieldTimer: number;
  phaseWarpTimer: number;
  spinTimer: number;
  empSlowTimer: number;
  boostPadCooldown: number;
  oilCooldown: number;
  hazardCooldown: number;
  driftCharge: number;
  driftChain: number;
  driftChainTimer: number;
  prevDriftTier: 0 | 1 | 2 | 3;
  slipstreamRatio: number;
  isDrifting: boolean;
  wasDrifting: boolean;
  grounded: boolean;
  suspensionBounce: number;
  suspensionVel: number;
  botLaneOffset: number;
  botItemDelay: number;
  skidAccum: number;
  trailAccum?: number;
  vehicleMode: 'car' | 'jet';
  remoteJetRig: MilitaryJetRig | null;
  reverseTimer: number;
  freezeTimer: number;
  sizeTimer: number;
  targetScale: number;
  currentScale: number;
  hyperChaosTimer: number;
  wedgeTimer?: number;
  botPace?: number;
  botCornerSkill?: number;
  botPhase?: number;
}

interface FloatingPopupInternal {
  id: number;
  text: string;
  color: string;
  worldPos: THREE.Vector3;
  life: number;
  maxLife: number;
}

const TOTAL_LAPS = 3;

function rollWeightedPowerUp(
  position: number,
  totalRacers: number,
  difficulty: AiDifficulty,
  allowChristmasPowerups: boolean,
): PowerUpType {
  const rankRatio = totalRacers <= 1 ? 0.5 : (position - 1) / (totalRacers - 1);
  const diffBias = difficulty === 'ace' ? 0.05 : 0;

  let weights: ReadonlyArray<{ type: PowerUpType; weight: number }>;
  if (!allowChristmasPowerups) {
    if (rankRatio <= 0.34) {
      weights = [
        { type: 'shield', weight: 42 },
        { type: 'emp', weight: 24 },
        { type: 'nitro', weight: 22 },
        { type: 'missile', weight: 12 },
      ];
    } else if (rankRatio <= 0.7) {
      weights = [
        { type: 'nitro', weight: 28 },
        { type: 'missile', weight: 28 },
        { type: 'shield', weight: 24 },
        { type: 'emp', weight: 20 + diffBias * 20 },
      ];
    } else {
      weights = [
        { type: 'nitro', weight: 42 },
        { type: 'missile', weight: 32 },
        { type: 'shield', weight: 16 },
        { type: 'emp', weight: 10 },
      ];
    }
  } else if (rankRatio <= 0.34) {
    // Leader / Front-pack: defensive & trap biased
    weights = [
      { type: 'shield', weight: 32 },
      { type: 'cryo_mine', weight: 26 },
      { type: 'emp', weight: 16 },
      { type: 'nitro', weight: 14 },
      { type: 'missile', weight: 8 },
      { type: 'phase_warp', weight: 4 },
    ];
  } else if (rankRatio <= 0.7) {
    // Mid-pack: full tactical arsenal
    weights = [
      { type: 'nitro', weight: 22 },
      { type: 'missile', weight: 20 },
      { type: 'shield', weight: 20 },
      { type: 'cryo_mine', weight: 14 },
      { type: 'emp', weight: 12 },
      { type: 'phase_warp', weight: 8 },
      { type: 'ion_strike', weight: 4 + diffBias * 20 },
    ];
  } else {
    // Catch-up pack: high-impact recovery items
    weights = [
      { type: 'phase_warp', weight: 26 },
      { type: 'nitro', weight: 24 },
      { type: 'ion_strike', weight: 18 },
      { type: 'missile', weight: 18 },
      { type: 'shield', weight: 10 },
      { type: 'emp', weight: 4 },
    ];
  }

  const total = weights.reduce((acc, w) => acc + w.weight, 0);
  let cursor = Math.random() * total;
  for (const entry of weights) {
    cursor -= entry.weight;
    if (cursor <= 0) return entry.type;
  }
  return 'nitro';
}

function getChassisMass(carModel: CarModelId): number {
  switch (carModel) {
    case 'titan':
      return 180;
    case 'blockster':
      return 168;
    case 'sleigh':
      return 150;
    case 'valkyrie':
    case 'nebula':
      return 130;
    case 'interceptor':
    case 'kurogane':
      return 138;
    default:
      return 145;
  }
}

// Module-scope reusable math objects (zero GC in render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _m1 = new THREE.Matrix4();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _projVec = new THREE.Vector3();
// Reused per-frame options so a race never builds a new object per racer per frame.
const _visOpts = {
  dt: 0,
  speed: 0,
  steerAngle: 0,
  pitch: 0,
  roll: 0,
  bounceY: 0,
  nitroActive: false,
  shieldActive: false,
  braking: false,
  spinning: false,
  phaseWarpActive: false,
};
const _jetVisOpts = { dt: 0, throttle: 0, afterburner: false, airborne: false };

type FreeCamKey = 'forward' | 'back' | 'left' | 'right' | 'up' | 'down';

export interface RaceEngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onRaceFinished: (
    standings: PodiumEntry[],
    coinsEarned: number,
    bestLapMs: number | null,
    missionStats: RaceMissionStats,
  ) => void;
  onReplayUpdate?: (replayHud: ReplayHudState) => void;
  onContextLost?: () => void;
}

export class RaceSimulationEngine {
  private container: HTMLElement;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private cleanupGl: () => void;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  private maxAniso: number;
  private currentMapId: TrackMapId = DEFAULT_TRACK_MAP_ID;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private track: TrackWorld;
  private militaryBase: MilitaryBaseWorld;
  private effects: RaceEffectsManager;
  private world: CANNON.World;

  private clock = new THREE.Clock();
  private elapsed = 0;
  private frameId = 0;
  // Adaptive resolution: scale the render resolution down when frames run
  // long and back up when there is headroom, keeping motion smooth.
  private pixelRatioScale = 1;
  private frameTimeEmaMs = 16.7;
  private lastResolutionAdjustMs = 0;
  private cancelPendingFrame: (() => void) | null = null;
  private envTexture: THREE.Texture | null = null;
  private disposed = false;

  private mode: 'title' | 'racing' | 'paused' | 'finished' | 'replay' = 'title';
  private pausedAtMs: number | null = null;
  private titleCarKey = '';
  private racers: RacerEntity[] = [];
  private missiles: MissileActor[] = [];
  private cryoMines: CryoMineActor[] = [];
  private ionStrikes: IonStrikeActor[] = [];
  private popups: FloatingPopupInternal[] = [];
  private popupNextId = 1;

  // Game mode, AI difficulty, Cup, Threat, Time Trial Ghost & Holiday Snow state
  private gameMode: GameMode = 'gp';
  private aiDifficulty: AiDifficulty = 'pro';
  private cupRound = 1;
  private cupTotalRounds = 3;
  private threatBeepCooldown = 0;
  private knockoutTimer = 28;
  private ghostFrames: GhostSample[] | null = null;
  private ghostRig: CarRig | null = null;
  private currentLapSamples: GhostSample[] = [];
  private bestLapSamples: GhostSample[] | null = null;
  private ghostSampleAccum = 0;
  private winterSnowEnabled = false;
  private snowPoints: THREE.Points | null = null;
  private snowPositions: Float32Array | null = null;
  private cachedTrollRacersKey = '';
  private cachedTrollRacers: HudSnapshot['trollRacers'] = [];

  // Post-race replay recording & playback state
  private replayFrames: ReplayKeyframe[] = [];
  private replayRacersMeta: ReplayRacerMeta[] = [];
  private replaySampleAccum = 0;
  private lastFinishedReplay: RaceReplayData | null = null;
  private replayRecorderFocusId = 'local-player';
  private replayRecorderName = 'RACER';

  private activeReplay: RaceReplayData | null = null;
  private replayPlaying = false;
  private replayTimeMs = 0;
  private replaySpeed: 0.5 | 1 | 2 | 4 = 1;
  private replayCameraAngle: ReplayCameraAngle = 'chase';
  private replayFocusId = '';
  private replayOrbitYaw = 0.65;
  private replayCinematicPos = new THREE.Vector3();
  private replayCinematicValid = false;
  private replayHudAccum = 0;
  private replayEntities: Map<
    string,
    {
      meta: ReplayRacerMeta;
      rig: CarRig;
      jetRig: MilitaryJetRig | null;
      pos: THREE.Vector3;
      quat: THREE.Quaternion;
      speed: number;
      steerAngle: number;
      lap: number;
      prog: number;
      nitro: boolean;
      shield: boolean;
      drifting: boolean;
      spinning: boolean;
      isJet: boolean;
      scale: number;
      skidAccum: number;
    }
  > = new Map();

  private playerId = 'local-player';
  private isHost = true;
  private socket: Socket | null = null;
  private raceStartTimeMs = 0;
  private lastCountdownStep = 4;
  private raceCoinsEarned = 0;
  private combatHits = 0;
  private powerUpsUsed = 0;
  private driftBoosts = 0;
  private boostPadsHit = 0;
  private lapsCompleted = 0;
  private bannerText: string | null = null;
  private bannerTone: HudSnapshot['bannerTone'] = 'info';
  private bannerTimer = 0;
  private cameraShake = 0;

  // Optional race-only free camera. It moves only the camera, never the race state.
  private freeCamActive = false;
  private freeCamPos = new THREE.Vector3();
  private freeCamVel = new THREE.Vector3();
  private freeCamYaw = 0;
  private freeCamPitch = 0;
  private freeCamSpeed = 18;
  private freeCamDragging = false;
  private freeCamPointerId: number | null = null;
  private freeCamLastX = 0;
  private freeCamLastY = 0;
  private freeCamKeys: Record<FreeCamKey, boolean> = {
    forward: false,
    back: false,
    left: false,
    right: false,
    up: false,
    down: false,
  };
  // Frozen car controls while the camera is free. The car keeps the exact
  // steering and throttle the player had at that moment. No AI drives it.
  private freeCamCarThrottle = 0;
  private freeCamCarSteer = 0;
  // The race fog suits the chase view but hides the map from far away, so the
  // free camera keeps a lighter copy and puts the race value back on exit.
  private freeCamFogDensity: number | null = null;
  private hitstopTimer = 0;
  private netSyncAccum = 0;
  private hudAccum = 0;
  // Reused by the 20 Hz HUD snapshot so each tick does not copy and sort the racer list.
  private hudSortedScratch: RacerEntity[] = [];
  private playerRpmRatio = 0.14;
  private playerGear = 1;
  private playerSmoothedSteer = 0;

  // Secret Military Base & F-22 Fighter Jet state
  private militaryMode: 'none' | 'base' | 'jet' = 'none';
  private playerJetRig: MilitaryJetRig | null = null;
  private jetPos = new THREE.Vector3();
  private jetYaw = 0;
  private jetPitch = 0;
  private jetRoll = 0;
  private jetSpeed = 64;
  private rocketCooldown = 0;
  private rocketWingSide = 1;
  private moonGravity = false;
  private isSpectating = false;
  private isTrackWait = false;
  private spectatorOnly = false;
  private spectateTargetId: string | null = null;
  private spectateCamMode: 'chase' | 'heli' = 'chase';
  private playerNoShieldStreak = 0;

  private input: InputState = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    drift: false,
    jetClimb: false,
    jetDive: false,
    useItemPressed: false,
    joystickActive: false,
    joystickSteer: 0,
    joystickThrottle: 0,
  };

  private callbacks: RaceEngineCallbacks;
  private titleCarRig: CarRig | null = null;

  constructor(container: HTMLElement, callbacks: RaceEngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    preloadPublicCarModels();
    // Warm every car model and holiday prop while the menu is idle, so no model
    // is fetched, parsed or uploaded after the race starts.
    const idleCallback = (
      window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void }
    ).requestIdleCallback;
    if (typeof idleCallback === 'function') {
      idleCallback(() => prefetchRaceAssets(), { timeout: 4000 });
    } else {
      window.setTimeout(() => prefetchRaceAssets(), 1500);
    }
    const glSetup = createConfiguredRenderer(container, callbacks.onContextLost);
    this.renderer = glSetup.renderer;
    this.isSoftwareGl = glSetup.isSoftwareGl;
    this.cleanupGl = glSetup.cleanup;

    const initMapCfg = getTrackMapConfig(this.currentMapId);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(initMapCfg.skyHex);
    this.scene.fog = new THREE.FogExp2(initMapCfg.fogHex, initMapCfg.fogDensity);

    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environment = this.envTexture;
      pmrem.dispose();
    } catch {
      this.envTexture = null;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.4, 950);
    this.attachFreeCameraInput();

    // 3-point warm/cool outdoor studio rig
    this.hemiLight = new THREE.HemisphereLight(
      initMapCfg.hemiSkyHex,
      initMapCfg.hemiGroundHex,
      initMapCfg.hemiIntensity,
    );
    this.scene.add(this.hemiLight);

    const sun = new THREE.DirectionalLight(initMapCfg.sunHex, initMapCfg.sunIntensity);
    sun.position.set(160, 210, 90);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.width = 1024;
    sun.shadow.mapSize.height = 1024;
    sun.shadow.camera.near = 20;
    sun.shadow.camera.far = 520;
    const d = 190;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    this.sunLight = sun;
    this.scene.add(sun);

    this.rimLight = new THREE.DirectionalLight(initMapCfg.rimHex, initMapCfg.rimIntensity);
    this.rimLight.position.set(-140, 80, -120);
    this.scene.add(this.rimLight);

    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(this.maxAniso);
    this.track = createTrackWorld(this.textures, this.isSoftwareGl, this.currentMapId, this.maxAniso);
    this.scene.add(this.track.group);
    if (initMapCfg.propTheme === 'christmas' || initMapCfg.propTheme === 'glacier') {
      this.setWinterSnow(true);
    }

    this.militaryBase = createMilitaryBaseWorld(this.isSoftwareGl, this.maxAniso);
    this.scene.add(this.militaryBase.group);

    this.playerJetRig = buildMilitaryJetRig(this.isSoftwareGl, '#00f0ff');
    this.playerJetRig.root.visible = false;
    this.scene.add(this.playerJetRig.root);

    this.effects = new RaceEffectsManager(this.scene);

    this.world = new CANNON.World({
      gravity: new CANNON.Vec3(0, -26, 0),
    });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.defaultContactMaterial.restitution = 0.25;
    this.world.defaultContactMaterial.friction = 0.05;

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    this.startLoop();
  }

  public setTrackMap(mapId: TrackMapId): Array<{ x: number; z: number }> {
    const targetCfg = getTrackMapConfig(mapId);
    if (this.currentMapId === targetCfg.id && this.track) {
      return this.track.minimapPath;
    }

    this.currentMapId = targetCfg.id;
    this.scene.background = new THREE.Color(targetCfg.skyHex);
    this.scene.fog = new THREE.FogExp2(targetCfg.fogHex, targetCfg.fogDensity);
    this.hemiLight.color.setHex(targetCfg.hemiSkyHex);
    this.hemiLight.groundColor.setHex(targetCfg.hemiGroundHex);
    this.hemiLight.intensity = targetCfg.hemiIntensity;
    this.sunLight.color.setHex(targetCfg.sunHex);
    this.sunLight.intensity = targetCfg.sunIntensity;
    this.rimLight.color.setHex(targetCfg.rimHex);
    this.rimLight.intensity = targetCfg.rimIntensity;

    this.scene.remove(this.track.group);
    this.track.dispose();
    this.track = createTrackWorld(this.textures, this.isSoftwareGl, targetCfg.id, this.maxAniso);
    this.scene.add(this.track.group);
    this.setWinterSnow(targetCfg.propTheme === 'christmas' || targetCfg.propTheme === 'glacier');

    if (this.mode === 'title' && this.titleCarRig) {
      const grid = this.track.getGridTransform(0);
      this.titleCarRig.root.position.copy(grid.position);
      this.titleCarRig.root.quaternion.copy(grid.quaternion);
    } else if (this.mode === 'racing' && this.isTrackWait) {
      const player = this.getPlayerRacer();
      const grid = this.track.getGridTransform(0);
      if (player) {
        player.pos.copy(grid.position);
        player.quat.copy(grid.quaternion);
        player.vel.set(0, 0, 0);
        player.speed = 0;
        player.nearestIdx = this.track.findNearestSample(grid.position).index;
        if (player.body) {
          player.body.position.set(grid.position.x, grid.position.y + 0.42, grid.position.z);
          player.body.quaternion.set(grid.quaternion.x, grid.quaternion.y, grid.quaternion.z, grid.quaternion.w);
          player.body.velocity.set(0, 0, 0);
          player.body.angularVelocity.set(0, 0, 0);
        }
        _forward.set(0, 0, -1).applyQuaternion(grid.quaternion);
        this.camera.position.copy(grid.position).addScaledVector(_forward, -8.4);
        this.camera.position.y += 3.65;
      }
      this.showBanner(`CIRCUIT UPDATED · ${targetCfg.shortName}`, 'info', 1.6);
    }

    return this.track.minimapPath;
  }

  public getTrackMapId(): TrackMapId {
    return this.currentMapId;
  }

  public setWinterSnow(enabled: boolean): void {
    this.winterSnowEnabled = enabled;
    if (enabled && !this.snowPoints) {
      const count = this.isSoftwareGl ? 180 : 320;
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 160;
        positions[i * 3 + 1] = Math.random() * 55;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 160;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.PointsMaterial({
        color: 0xf8fafc,
        size: 0.72,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      this.snowPositions = positions;
      this.snowPoints = new THREE.Points(geo, mat);
      this.snowPoints.frustumCulled = false;
      this.scene.add(this.snowPoints);
    }
    if (this.snowPoints) {
      this.snowPoints.visible = enabled;
    }
  }

  public getBestLapGhostSamples(): GhostSample[] | null {
    return this.bestLapSamples;
  }

  public setTitleShowcase(profile: PlayerProfile): void {
    // Leaving the race for the title must never keep the free camera alive.
    this.exitFreeCamera();
    const custom = { ...DEFAULT_CUSTOMIZATION, ...(profile.customization ?? {}) };
    const key = `${profile.carModel}:${profile.paintColor}:${profile.upgrades.engine}-${profile.upgrades.turbo}-${profile.upgrades.handling}-${profile.upgrades.armor}:${custom.livery}:${custom.rimFinish}:${custom.underglowColor}:${custom.trailEffect ?? 'none'}`;
    if (this.mode === 'title' && this.titleCarRig && this.titleCarKey === key) {
      return;
    }

    this.clearReplayEntities();
    this.clearRaceEntities();
    this.mode = 'title';
    this.isTrackWait = false;
    this.militaryMode = 'none';
    if (this.playerJetRig) this.playerJetRig.root.visible = false;
    this.militaryBase.setParkedJetVisible(true);
    this.pausedAtMs = null;
    soundFX.stopEngineLoop();

    if (this.titleCarRig) {
      this.scene.remove(this.titleCarRig.root);
      this.titleCarRig.dispose();
    }
    this.titleCarKey = key;
    this.titleCarRig = buildCarRig({
      carModel: profile.carModel,
      paintColor: profile.paintColor,
      upgrades: profile.upgrades,
      customization: custom,
      isSoftwareGl: this.isSoftwareGl,
      contactShadowMap: this.textures.contactShadowMap,
      realistic: true,
      heroLivery: true,
    });
    const grid = this.track.getGridTransform(0);
    this.titleCarRig.root.position.copy(grid.position);
    this.titleCarRig.root.quaternion.copy(grid.quaternion);
    this.scene.add(this.titleCarRig.root);
  }

  public startRace(options: {
    roster: LobbyPlayer[];
    localPlayerId: string;
    isHost: boolean;
    socket: Socket | null;
    startTimeMs: number;
    profile: PlayerProfile;
    spectator?: boolean;
    mapId?: TrackMapId;
    gameMode?: GameMode;
    aiDifficulty?: AiDifficulty;
    cupRound?: number;
    cupTotalRounds?: number;
    ghostFrames?: GhostSample[] | null;
  }): void {
    if (options.mapId) {
      this.setTrackMap(options.mapId);
    }
    this.clearReplayEntities();
    this.clearRaceEntities();
    if (this.titleCarRig) {
      this.scene.remove(this.titleCarRig.root);
      this.titleCarRig.dispose();
      this.titleCarRig = null;
    }

    this.gameMode = options.gameMode ?? 'gp';
    this.aiDifficulty = options.aiDifficulty ?? 'pro';
    this.cupRound = options.cupRound ?? 1;
    this.cupTotalRounds = options.cupTotalRounds ?? 3;
    this.knockoutTimer = 28;
    this.threatBeepCooldown = 0;
    this.ghostFrames = options.ghostFrames ?? null;
    this.currentLapSamples = [];
    this.bestLapSamples = null;
    this.ghostSampleAccum = 0;

    const effectiveRoster =
      this.gameMode === 'time_trial'
        ? options.roster.filter((lp) => lp.id === options.localPlayerId)
        : options.roster;

    this.replayFrames = [];
    this.replayRacersMeta = [];
    this.replaySampleAccum = 0.05;
    this.lastFinishedReplay = null;
    this.replayRecorderFocusId = options.spectator
      ? (effectiveRoster[0]?.id ?? options.localPlayerId)
      : options.localPlayerId;
    this.replayRecorderName = options.profile.playerName;

    this.mode = 'racing';
    this.isTrackWait = false;
    this.pausedAtMs = null;
    soundFX.setPaused(false);
    this.input.useItemPressed = false;
    this.clock.getDelta();
    this.playerId = options.localPlayerId;
    this.isHost = options.isHost;
    this.socket = options.socket;
    this.raceStartTimeMs = options.startTimeMs;
    this.lastCountdownStep = options.startTimeMs > Date.now() ? 4 : 0;
    this.raceCoinsEarned = 0;
    this.combatHits = 0;
    this.powerUpsUsed = 0;
    this.driftBoosts = 0;
    this.boostPadsHit = 0;
    this.lapsCompleted = 0;
    this.bannerText = null;
    this.bannerTimer = 0;
    this.cameraShake = 0;
    this.hitstopTimer = 0;
    this.playerRpmRatio = 0.14;
    this.playerGear = 1;
    this.playerSmoothedSteer = 0;
    this.playerNoShieldStreak = 0;
    this.militaryMode = 'none';
    this.rocketCooldown = 0;
    this.moonGravity = false;
    this.spectatorOnly = Boolean(options.spectator);
    this.isSpectating = this.spectatorOnly;
    this.spectateTargetId = null;
    this.spectateCamMode = 'chase';
    this.exitFreeCamera();
    this.world.gravity.set(0, -26, 0);
    if (this.playerJetRig) this.playerJetRig.root.visible = false;
    this.militaryBase.setParkedJetVisible(true);

    // Reset track collectibles & scatter props
    for (const box of this.track.itemBoxes) {
      box.active = true;
      box.respawnTimer = 0;
      box.respawnAtMs = 0;
      box.mesh.visible = true;
    }
    for (const coin of this.track.coins) {
      coin.active = true;
      coin.respawnTimer = 0;
      coin.mesh.visible = true;
    }
    for (const sp of this.track.scatterProps) {
      sp.hit = false;
      sp.respawnTimer = 0;
      sp.position.copy(sp.basePos);
      sp.vel.set(0, 0, 0);
      sp.angVel.set(0, 0, 0);
      sp.mesh.position.copy(sp.basePos);
      sp.mesh.quaternion.copy(sp.baseQuat);
    }

    for (const lp of effectiveRoster) {
      const isPlayer = !this.spectatorOnly && lp.id === this.playerId;
      const isBot = lp.isBot;
      const isRemoteHuman = !isPlayer && !isBot;
      const simulatedLocally = isPlayer || (isBot && this.isHost);

      const upgrades: UpgradeLevels = isPlayer ? options.profile.upgrades : lp.upgrades;
      const carModel: CarModelId = isPlayer ? options.profile.carModel : lp.carModel;
      const paintColor: string = isPlayer ? options.profile.paintColor : lp.paintColor;
      const tuning: TuningConfig = isPlayer
        ? { ...DEFAULT_TUNING, ...(options.profile.tuning ?? {}) }
        : { ...DEFAULT_TUNING, ...(lp.tuning ?? {}) };
      const customization: PlayerCustomization = isPlayer
        ? { ...DEFAULT_CUSTOMIZATION, ...(options.profile.customization ?? {}) }
        : { ...DEFAULT_CUSTOMIZATION, ...(lp.customization ?? {}) };

      const rig = buildCarRig({
        carModel,
        paintColor,
        upgrades,
        customization,
        isSoftwareGl: this.isSoftwareGl,
        contactShadowMap: this.textures.contactShadowMap,
        realistic: !this.isSoftwareGl,
        heroLivery: isPlayer,
      });

      const grid = this.track.getGridTransform(lp.gridSlot);
      rig.root.position.copy(grid.position);
      rig.root.quaternion.copy(grid.quaternion);
      this.scene.add(rig.root);

      let body: CANNON.Body | null = null;
      if (simulatedLocally) {
        body = new CANNON.Body({
          mass: getChassisMass(carModel),
          shape: new CANNON.Box(new CANNON.Vec3(1.05, 0.45, 2.2)),
          position: new CANNON.Vec3(grid.position.x, grid.position.y + 0.42, grid.position.z),
          quaternion: new CANNON.Quaternion(grid.quaternion.x, grid.quaternion.y, grid.quaternion.z, grid.quaternion.w),
          linearDamping: 0.14,
          angularDamping: 0.88,
        });
        body.allowSleep = false;
        this.world.addBody(body);
      }

      const nearest = this.track.findNearestSample(grid.position);

      this.racers.push({
        id: lp.id,
        name: lp.name,
        isPlayer,
        isBot,
        isRemoteHuman,
        carModel,
        paintColor,
        customization,
        gridSlot: lp.gridSlot,
        stats: computeCarStats(carModel, upgrades, tuning),
        rig,
        body,
        pos: grid.position.clone(),
        quat: grid.quaternion.clone(),
        vel: new THREE.Vector3(),
        targetRemotePos: grid.position.clone(),
        targetRemoteQuat: grid.quaternion.clone(),
        speed: 0,
        steerAngle: 0,
        nearestIdx: nearest.index,
        lap: 1,
        checkpoint: 0,
        totalProgress: -0.04 + lp.gridSlot * -0.004,
        lapStartTimeMs: options.startTimeMs,
        bestLapMs: null,
        finished: false,
        finishTimeMs: null,
        eliminated: false,
        activePowerUp: null,
        nitroTimer: 0,
        shieldTimer: 0,
        phaseWarpTimer: 0,
        spinTimer: 0,
        empSlowTimer: 0,
        boostPadCooldown: 0,
        oilCooldown: 0,
        hazardCooldown: 0,
        driftCharge: 0,
        driftChain: 0,
        driftChainTimer: 0,
        prevDriftTier: 0,
        slipstreamRatio: 0,
        isDrifting: false,
        wasDrifting: false,
        grounded: true,
        suspensionBounce: 0,
        suspensionVel: 0,
        botLaneOffset: ((lp.gridSlot % 3) - 1) * 3.8,
        botItemDelay: 1.5 + lp.gridSlot * 0.6,
        skidAccum: 0,
        vehicleMode: 'car',
        remoteJetRig: null,
        reverseTimer: 0,
        freezeTimer: 0,
        sizeTimer: 0,
        targetScale: 1,
        currentScale: 1,
        hyperChaosTimer: 0,
      });
    }

    // Spawn Time Trial Holographic Ghost Car if prior best lap exists
    if (this.gameMode === 'time_trial' && this.ghostFrames && this.ghostFrames.length >= 2) {
      this.ghostRig = buildCarRig({
        carModel: options.profile.carModel,
        paintColor: '#38bdf8',
        upgrades: options.profile.upgrades,
        customization: options.profile.customization,
        isSoftwareGl: this.isSoftwareGl,
        contactShadowMap: this.textures.contactShadowMap,
      });
      this.ghostRig.setGhostMode(true);
      const grid = this.track.getGridTransform(0);
      this.ghostRig.root.position.copy(grid.position);
      this.ghostRig.root.quaternion.copy(grid.quaternion);
      this.scene.add(this.ghostRig.root);
    }

    // Bind collision event on player body for camera shake & bump audio
    const player = this.getPlayerRacer();
    if (player?.body) {
      player.body.addEventListener('collide', (ev: { body: CANNON.Body }) => {
        if (ev.body && ev.body !== player.body) {
          this.cameraShake = Math.max(this.cameraShake, 0.45);
          this.effects.spawnBurst(player.pos, 10, 0xffaa00, 9, 0.4, 0.8);
        }
      });
    }

      if (this.spectatorOnly && this.racers.length > 0) {
      const lead = this.racers[0];
      this.spectateTargetId = lead.id;
      const grid = this.track.getGridTransform(lead.gridSlot);
      _forward.set(0, 0, -1).applyQuaternion(grid.quaternion);
      this.camera.position.copy(grid.position).addScaledVector(_forward, -10);
      this.camera.position.y += 4.6;
      this.showBanner(`SPECTATING RACE · ${lead.name}`, 'info', 2.2);
    }

    this.replayRacersMeta = this.racers.map((r) => ({
      id: r.id,
      name: r.name,
      isBot: r.isBot,
      isPlayer: r.isPlayer,
      carModel: r.carModel,
      paintColor: r.paintColor,
      upgrades:
        r.isPlayer
          ? { ...options.profile.upgrades }
          : (options.roster.find((lp) => lp.id === r.id)?.upgrades ?? {
              engine: 1,
              turbo: 1,
              handling: 1,
              armor: 1,
            }),
      gridSlot: r.gridSlot,
    }));

    // Pre-warm car, nitro flame, shield, and effect shaders before countdown finishes
    // so first nitro boost or shield activation never triggers a synchronous WebGL compile hitch.
    if (!this.isSoftwareGl) {
      const restoreVis: Array<{ obj: THREE.Object3D; vis: boolean }> = [];
      for (const r of this.racers) {
        for (const fl of r.rig.nitroFlames) {
          if (!fl.visible) {
            restoreVis.push({ obj: fl, vis: false });
            fl.visible = true;
          }
        }
        if (!r.rig.shieldMesh.visible) {
          restoreVis.push({ obj: r.rig.shieldMesh, vis: false });
          r.rig.shieldMesh.visible = true;
        }
      }
      try {
        this.renderer.compile(this.scene, this.camera);
      } finally {
        for (const item of restoreVis) {
          item.obj.visible = item.vis;
        }
      }
    }

    soundFX.startEngineLoop();
  }

  public startTrackWait(options: {
    localPlayerId: string;
    socket: Socket | null;
    profile: PlayerProfile;
    mapId?: TrackMapId;
    remoteWaiters?: RacerNetState[];
  }): void {
    if (options.mapId) {
      this.setTrackMap(options.mapId);
    }
    this.clearReplayEntities();
    this.clearRaceEntities();
    if (this.titleCarRig) {
      this.scene.remove(this.titleCarRig.root);
      this.titleCarRig.dispose();
      this.titleCarRig = null;
    }

    this.replayFrames = [];
    this.replayRacersMeta = [];
    this.lastFinishedReplay = null;
    this.mode = 'racing';
    this.isTrackWait = true;
    this.pausedAtMs = null;
    soundFX.setPaused(false);
    this.input.useItemPressed = false;
    this.clock.getDelta();
    this.playerId = options.localPlayerId;
    this.isHost = true;
    this.socket = options.socket;
    this.raceStartTimeMs = Date.now();
    this.lastCountdownStep = 0;
    this.raceCoinsEarned = 0;
    this.combatHits = 0;
    this.powerUpsUsed = 0;
    this.driftBoosts = 0;
    this.boostPadsHit = 0;
    this.lapsCompleted = 0;
    this.bannerText = null;
    this.bannerTimer = 0;
    this.cameraShake = 0;
    this.hitstopTimer = 0;
    this.playerRpmRatio = 0.14;
    this.playerGear = 1;
    this.playerSmoothedSteer = 0;
    this.playerNoShieldStreak = 0;
    this.militaryMode = 'none';
    this.rocketCooldown = 0;
    this.moonGravity = false;
    this.spectatorOnly = false;
    this.isSpectating = false;
    this.spectateTargetId = null;
    this.spectateCamMode = 'chase';
    this.exitFreeCamera();
    this.world.gravity.set(0, -26, 0);
    if (this.playerJetRig) this.playerJetRig.root.visible = false;
    this.militaryBase.setParkedJetVisible(true);

    for (const box of this.track.itemBoxes) {
      box.active = true;
      box.respawnTimer = 0;
      box.respawnAtMs = 0;
      box.mesh.visible = true;
    }
    for (const coin of this.track.coins) {
      coin.active = true;
      coin.respawnTimer = 0;
      coin.mesh.visible = true;
    }

    const rig = buildCarRig({
      carModel: options.profile.carModel,
      paintColor: options.profile.paintColor,
      upgrades: options.profile.upgrades,
      customization: options.profile.customization,
      isSoftwareGl: this.isSoftwareGl,
      contactShadowMap: this.textures.contactShadowMap,
      realistic: true,
      heroLivery: true,
    });
    const grid = this.track.getGridTransform(0);
    rig.root.position.copy(grid.position);
    rig.root.quaternion.copy(grid.quaternion);
    this.scene.add(rig.root);

    const mass = getChassisMass(options.profile.carModel);
    const body = new CANNON.Body({
      mass,
      shape: new CANNON.Box(new CANNON.Vec3(1.05, 0.45, 2.2)),
      position: new CANNON.Vec3(grid.position.x, grid.position.y + 0.42, grid.position.z),
      quaternion: new CANNON.Quaternion(grid.quaternion.x, grid.quaternion.y, grid.quaternion.z, grid.quaternion.w),
      linearDamping: 0.14,
      angularDamping: 0.88,
    });
    body.allowSleep = false;
    this.world.addBody(body);

    const nearest = this.track.findNearestSample(grid.position);
    const localPlayer: RacerEntity = {
      id: options.localPlayerId,
      name: options.profile.playerName,
      isPlayer: true,
      isBot: false,
      isRemoteHuman: false,
      carModel: options.profile.carModel,
      paintColor: options.profile.paintColor,
      customization: { ...DEFAULT_CUSTOMIZATION, ...(options.profile.customization ?? {}) },
      gridSlot: 0,
      stats: computeCarStats(options.profile.carModel, options.profile.upgrades, options.profile.tuning),
      rig,
      body,
      pos: grid.position.clone(),
      quat: grid.quaternion.clone(),
      vel: new THREE.Vector3(),
      targetRemotePos: grid.position.clone(),
      targetRemoteQuat: grid.quaternion.clone(),
      speed: 0,
      steerAngle: 0,
      nearestIdx: nearest.index,
      lap: 1,
      checkpoint: 0,
      totalProgress: 0,
      lapStartTimeMs: Date.now(),
      bestLapMs: null,
      finished: false,
      finishTimeMs: null,
      eliminated: false,
      activePowerUp: null,
      nitroTimer: 0,
      shieldTimer: 0,
      phaseWarpTimer: 0,
      spinTimer: 0,
      empSlowTimer: 0,
      boostPadCooldown: 0,
      oilCooldown: 0,
      hazardCooldown: 0,
      driftCharge: 0,
      driftChain: 0,
      driftChainTimer: 0,
      prevDriftTier: 0,
      slipstreamRatio: 0,
      isDrifting: false,
      wasDrifting: false,
      grounded: true,
      suspensionBounce: 0,
      suspensionVel: 0,
      botLaneOffset: 0,
      botItemDelay: 2.0,
      skidAccum: 0,
      vehicleMode: 'car',
      remoteJetRig: null,
      reverseTimer: 0,
      freezeTimer: 0,
      sizeTimer: 0,
      targetScale: 1,
      currentScale: 1,
      hyperChaosTimer: 0,
    };
    body.addEventListener('collide', (ev: { body: CANNON.Body }) => {
      if (ev.body && ev.body !== body) {
        this.cameraShake = Math.max(this.cameraShake, 0.35);
        this.effects.spawnBurst(localPlayer.pos, 8, 0xffaa00, 8, 0.35, 0.7);
      }
    });
    this.racers.push(localPlayer);

    _forward.set(0, 0, -1).applyQuaternion(grid.quaternion);
    this.camera.position.copy(grid.position).addScaledVector(_forward, -8.4);
    this.camera.position.y += 3.65;

    if (options.remoteWaiters) {
      for (const w of options.remoteWaiters) {
        this.upsertRemoteWaiter(w);
      }
    }

    this.showBanner('WAITING ON TRACK · FREE DRIVE', 'info', 2.2);
    this.hudAccum = 1;
    soundFX.startEngineLoop();
  }

  public upsertRemoteWaiter(state: RacerNetState): void {
    if (!this.isTrackWait || (this.mode !== 'racing' && this.mode !== 'paused')) return;
    if (!state || !state.id || state.id === this.playerId) return;
    const existing = this.racers.find((r) => r.id === state.id);
    if (existing) {
      this.applyRemoteRacerState(state);
      return;
    }

    const upgrades: UpgradeLevels = { engine: 2, turbo: 2, handling: 2, armor: 2 };
    const customization = { ...DEFAULT_CUSTOMIZATION, ...(state.customization ?? {}) };
    const rig = buildCarRig({
      carModel: state.carModel || 'viper',
      paintColor: state.paintColor || '#38bdf8',
      upgrades,
      customization,
      realistic: !this.isSoftwareGl,
      isSoftwareGl: this.isSoftwareGl,
      contactShadowMap: this.textures.contactShadowMap,
    });
    const pos = new THREE.Vector3(state.pos?.x ?? 0, state.pos?.y ?? 0, state.pos?.z ?? 0);
    const quat = new THREE.Quaternion(state.quat?.x ?? 0, state.quat?.y ?? 0, state.quat?.z ?? 0, state.quat?.w ?? 1).normalize();
    rig.root.position.copy(pos);
    rig.root.quaternion.copy(quat);
    this.scene.add(rig.root);

    this.racers.push({
      id: state.id,
      name: state.name || 'RACER',
      isPlayer: false,
      isBot: false,
      isRemoteHuman: true,
      carModel: state.carModel || 'viper',
      paintColor: state.paintColor || '#38bdf8',
      customization,
      gridSlot: this.racers.length,
      stats: computeCarStats(state.carModel || 'viper', upgrades),
      rig,
      body: null,
      pos: pos.clone(),
      quat: quat.clone(),
      vel: new THREE.Vector3(),
      targetRemotePos: pos.clone(),
      targetRemoteQuat: quat.clone(),
      speed: state.speed ?? 0,
      steerAngle: state.steerAngle ?? 0,
      nearestIdx: 0,
      lap: 1,
      checkpoint: 0,
      totalProgress: 0,
      lapStartTimeMs: Date.now(),
      bestLapMs: null,
      finished: false,
      finishTimeMs: null,
      eliminated: false,
      activePowerUp: null,
      nitroTimer: 0,
      shieldTimer: 0,
      phaseWarpTimer: 0,
      spinTimer: 0,
      empSlowTimer: 0,
      boostPadCooldown: 0,
      oilCooldown: 0,
      hazardCooldown: 0,
      driftCharge: 0,
      driftChain: 0,
      driftChainTimer: 0,
      prevDriftTier: 0,
      slipstreamRatio: 0,
      isDrifting: false,
      wasDrifting: false,
      grounded: true,
      suspensionBounce: 0,
      suspensionVel: 0,
      botLaneOffset: 0,
      botItemDelay: 2.0,
      skidAccum: 0,
      vehicleMode: state.vehicleMode === 'jet' ? 'jet' : 'car',
      remoteJetRig: null,
      reverseTimer: 0,
      freezeTimer: 0,
      sizeTimer: 0,
      targetScale: 1,
      currentScale: 1,
      hyperChaosTimer: 0,
    });
    this.applyRemoteRacerState(state);
  }

  public removeRemoteWaiter(id: string): void {
    if (!this.isTrackWait) return;
    this.removeRemotePlayer(id);
  }

  public setSpectating(enabled: boolean, targetId?: string | null): void {
    if (this.spectatorOnly && !enabled) return;
    this.isSpectating = enabled;
    if (enabled) {
      this.clearInputs();
      if (targetId && this.racers.some((r) => r.id === targetId)) {
        this.spectateTargetId = targetId;
      } else if (!this.spectateTargetId || !this.racers.some((r) => r.id === this.spectateTargetId)) {
        const preferred = this.racers.find((r) => !r.isPlayer) ?? this.racers[0];
        this.spectateTargetId = preferred?.id ?? null;
      }
      const target = this.racers.find((r) => r.id === this.spectateTargetId);
      this.showBanner(target ? `SPECTATING · ${target.name}` : 'SPECTATOR MODE', 'info', 1.4);
    } else {
      this.showBanner('DRIVER CONTROL RESTORED', 'boost', 1.2);
    }
    this.hudAccum = 1;
  }

  public setSpectateTarget(targetId: string): void {
    const target = this.racers.find((r) => r.id === targetId);
    if (!target) return;
    this.spectateTargetId = target.id;
    if (!this.isSpectating && !this.spectatorOnly) {
      this.isSpectating = true;
      this.clearInputs();
    }
    this.showBanner(`CAM: ${target.name}`, 'info', 1.1);
    this.hudAccum = 1;
  }

  public cycleSpectateTarget(dir: 1 | -1): void {
    if (this.racers.length === 0) return;
    const currentIdx = this.racers.findIndex((r) => r.id === this.spectateTargetId);
    const startIdx = currentIdx >= 0 ? currentIdx : 0;
    const nextIdx = (startIdx + dir + this.racers.length) % this.racers.length;
    this.setSpectateTarget(this.racers[nextIdx].id);
  }

  public toggleSpectateCamMode(): void {
    this.spectateCamMode = this.spectateCamMode === 'chase' ? 'heli' : 'chase';
    this.showBanner(this.spectateCamMode === 'heli' ? 'HELI OVERVIEW CAM' : 'CHASE CAM', 'info', 1.1);
    this.hudAccum = 1;
  }

  /**
   * Turns the race-only free camera on or off. Ignored outside a running race;
   * returns true only when the camera state changed.
   */
  public toggleFreeCamera(): boolean {
    if (this.mode !== 'racing') return false;
    if (this.freeCamActive) {
      this.exitFreeCamera();
    } else {
      this.enterFreeCamera();
    }
    this.hudAccum = 1;
    return true;
  }

  public isFreeCameraActive(): boolean {
    return this.freeCamActive;
  }

  private enterFreeCamera(): void {
    if (this.freeCamActive || this.mode !== 'racing') return;
    this.freeCamActive = true;
    this.freeCamPos.copy(this.camera.position);
    this.freeCamVel.set(0, 0, 0);
    _euler.setFromQuaternion(this.camera.quaternion, 'YXZ');
    this.freeCamPitch = THREE.MathUtils.clamp(_euler.x, -1.45, 1.45);
    this.freeCamYaw = _euler.y;
    this.freeCamDragging = false;
    this.freeCamPointerId = null;
    this.resetFreeCamKeys();
    // Freeze the player's own controls. The car coasts on the same steering and
    // throttle it has right now; no autopilot and no AI take over.
    const kbThrottle = (this.input.forward ? 1 : 0) - (this.input.backward ? 1 : 0);
    this.freeCamCarThrottle =
      kbThrottle !== 0 ? kbThrottle : this.input.joystickActive ? this.input.joystickThrottle : 0;
    this.freeCamCarSteer = this.playerSmoothedSteer;
    // The free camera can cross the whole map, so widen the far clip plane.
    this.camera.near = 0.5;
    this.camera.far = 6000;
    this.camera.updateProjectionMatrix();
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.freeCamFogDensity = this.scene.fog.density;
      this.scene.fog.density = Math.min(this.scene.fog.density, 0.0006);
    }
  }

  private exitFreeCamera(): void {
    if (!this.freeCamActive) return;
    this.freeCamActive = false;
    // Drop the item key that was pressed while the camera was free.
    this.input.useItemPressed = false;
    this.freeCamDragging = false;
    this.freeCamPointerId = null;
    this.freeCamVel.set(0, 0, 0);
    this.resetFreeCamKeys();
    this.cameraShake = 0;
    // Hand control back with the keys the player holds now. Only the smoothed
    // steering is carried over, so the car does not snap to a new angle.
    this.playerSmoothedSteer = this.freeCamCarSteer;
    this.freeCamCarThrottle = 0;
    this.freeCamCarSteer = 0;
    // Back to the normal race camera clip planes.
    this.camera.near = 0.4;
    this.camera.far = 950;
    this.camera.updateProjectionMatrix();
    if (this.freeCamFogDensity !== null && this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = this.freeCamFogDensity;
    }
    this.freeCamFogDensity = null;
  }

  private resetFreeCamKeys(): void {
    this.freeCamKeys.forward = false;
    this.freeCamKeys.back = false;
    this.freeCamKeys.left = false;
    this.freeCamKeys.right = false;
    this.freeCamKeys.up = false;
    this.freeCamKeys.down = false;
  }

  private freeCamKeyFor(code: string): FreeCamKey | null {
    switch (code) {
      case 'KeyW':
      case 'ArrowUp':
        return 'forward';
      case 'KeyS':
      case 'ArrowDown':
        return 'back';
      case 'KeyA':
      case 'ArrowLeft':
        return 'left';
      case 'KeyD':
      case 'ArrowRight':
        return 'right';
      case 'Space':
      case 'KeyE':
        return 'up';
      case 'ShiftLeft':
      case 'ShiftRight':
      case 'KeyQ':
        return 'down';
      default:
        return null;
    }
  }

  private attachFreeCameraInput(): void {
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.handleFreeCamPointerDown);
    window.addEventListener('pointermove', this.handleFreeCamPointerMove);
    window.addEventListener('pointerup', this.handleFreeCamPointerUp);
    window.addEventListener('pointercancel', this.handleFreeCamPointerUp);
    window.addEventListener('wheel', this.handleFreeCamWheel, { passive: false });
    window.addEventListener('keydown', this.handleFreeCamKeyDown);
    window.addEventListener('keyup', this.handleFreeCamKeyUp);
    window.addEventListener('blur', this.handleFreeCamBlur);
  }

  private detachFreeCameraInput(): void {
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.handleFreeCamPointerDown);
    window.removeEventListener('pointermove', this.handleFreeCamPointerMove);
    window.removeEventListener('pointerup', this.handleFreeCamPointerUp);
    window.removeEventListener('pointercancel', this.handleFreeCamPointerUp);
    window.removeEventListener('wheel', this.handleFreeCamWheel);
    window.removeEventListener('keydown', this.handleFreeCamKeyDown);
    window.removeEventListener('keyup', this.handleFreeCamKeyUp);
    window.removeEventListener('blur', this.handleFreeCamBlur);
  }

  private handleFreeCamBlur = (): void => {
    this.freeCamDragging = false;
    this.freeCamPointerId = null;
    this.resetFreeCamKeys();
  };

  private handleFreeCamPointerDown = (e: PointerEvent): void => {
    if (!this.freeCamActive || e.button !== 0) return;
    this.freeCamDragging = true;
    this.freeCamPointerId = e.pointerId;
    this.freeCamLastX = e.clientX;
    this.freeCamLastY = e.clientY;
    try {
      this.renderer.domElement.setPointerCapture(e.pointerId);
    } catch {
      // Pointer capture is optional; the window listeners still follow the drag.
    }
  };

  private handleFreeCamPointerMove = (e: PointerEvent): void => {
    if (!this.freeCamActive || !this.freeCamDragging) return;
    const dx = e.clientX - this.freeCamLastX;
    const dy = e.clientY - this.freeCamLastY;
    this.freeCamLastX = e.clientX;
    this.freeCamLastY = e.clientY;
    this.freeCamYaw -= dx * 0.0032;
    this.freeCamPitch = THREE.MathUtils.clamp(this.freeCamPitch - dy * 0.0032, -1.45, 1.45);
  };

  private handleFreeCamPointerUp = (): void => {
    if (!this.freeCamDragging) return;
    if (
      this.freeCamPointerId !== null &&
      this.renderer.domElement.hasPointerCapture(this.freeCamPointerId)
    ) {
      this.renderer.domElement.releasePointerCapture(this.freeCamPointerId);
    }
    this.freeCamDragging = false;
    this.freeCamPointerId = null;
  };

  private handleFreeCamWheel = (e: WheelEvent): void => {
    if (!this.freeCamActive || this.mode !== 'racing') return;
    e.preventDefault();
    const factor = Math.exp(-e.deltaY * 0.0015);
    this.freeCamSpeed = THREE.MathUtils.clamp(this.freeCamSpeed * factor, 4, 400);
    this.hudAccum = 1;
  };

  private handleFreeCamKeyDown = (e: KeyboardEvent): void => {
    if (!this.freeCamActive || this.mode !== 'racing') return;
    const target = e.target as HTMLElement | null;
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      (target instanceof HTMLElement && target.isContentEditable)
    ) {
      return;
    }
    const key = this.freeCamKeyFor(e.code);
    if (!key) return;
    this.freeCamKeys[key] = true;
    e.preventDefault();
  };

  private handleFreeCamKeyUp = (e: KeyboardEvent): void => {
    if (this.mode !== 'racing') return;
    const key = this.freeCamKeyFor(e.code);
    if (key) this.freeCamKeys[key] = false;
  };

  public skipCountdown(): void {
    if (this.mode !== 'racing') return;
    const nowMs = Date.now();
    if (this.raceStartTimeMs > nowMs) {
      this.raceStartTimeMs = nowMs;
      this.lastCountdownStep = 0;
      for (const r of this.racers) {
        r.lapStartTimeMs = nowMs;
      }
      soundFX.playCountdownBeep(true);
      this.showBanner('RACE STARTED BY ADMIN', 'boost', 1.6);
      this.hudAccum = 1;
    }
  }

  public forceFinishRace(): void {
    if (this.mode !== 'racing' && this.mode !== 'paused') return;
    if (this.pausedAtMs !== null) {
      this.pausedAtMs = null;
      soundFX.setPaused(false);
    }
    const subject = this.getPlayerRacer() ?? this.racers[0];
    this.exitFreeCamera();
    if (!subject) {
      this.mode = 'finished';
      soundFX.stopEngineLoop();
      this.callbacks.onRaceFinished([], 0, null, {
        place: 1,
        coinsCollected: 0,
        powerUpsUsed: 0,
        combatHits: 0,
        driftBoosts: 0,
        boostPadsHit: 0,
        lapsCompleted: 0,
      });
      return;
    }
    this.finishRace(subject);
  }

  public showAdminBanner(text: string): void {
    this.showBanner(text, 'combat', 2.8);
    this.hudAccum = 1;
  }

  public grantAdminBoost(): void {
    const player = this.getPlayerRacer();
    if (!player) return;
    player.nitroTimer = Math.max(player.nitroTimer, 4.5);
    player.shieldTimer = Math.max(player.shieldTimer, 15.0);
    if (player.body) {
      _forward.set(0, 0, -1).applyQuaternion(player.quat);
      player.body.velocity.x += _forward.x * 26;
      player.body.velocity.z += _forward.z * 26;
    }
    soundFX.playNitroBoost();
    this.showBanner('ADMIN OVERDRIVE · NITRO + SHIELD', 'boost', 1.5);
    this.hudAccum = 1;
  }

  public setPaused(paused: boolean): void {
    if (this.mode === 'racing' && paused) {
      // A pause or a quit must give the mouse wheel and the fly keys back to the menus.
      this.exitFreeCamera();
      this.mode = 'paused';
      this.pausedAtMs = Date.now();
      soundFX.setPaused(true);
    } else if (this.mode === 'paused' && !paused) {
      if (this.pausedAtMs !== null) {
        const pauseDelta = Math.max(0, Date.now() - this.pausedAtMs);
        this.pausedAtMs = null;
        this.raceStartTimeMs += pauseDelta;
        for (const r of this.racers) {
          r.lapStartTimeMs += pauseDelta;
        }
        for (const box of this.track.itemBoxes) {
          if (box.respawnAtMs > 0) box.respawnAtMs += pauseDelta;
        }
      }
      this.mode = 'racing';
      soundFX.setPaused(false);
      this.clock.getDelta();
    }
  }

  public setInput(next: Partial<InputState>): void {
    soundFX.ensureUnlocked();
    if (next.useItemPressed) {
      this.input.useItemPressed = true;
    }
    if (typeof next.forward === 'boolean') this.input.forward = next.forward;
    if (typeof next.backward === 'boolean') this.input.backward = next.backward;
    if (typeof next.left === 'boolean') this.input.left = next.left;
    if (typeof next.right === 'boolean') this.input.right = next.right;
    if (typeof next.drift === 'boolean') this.input.drift = next.drift;
    if (typeof next.jetClimb === 'boolean') this.input.jetClimb = next.jetClimb;
    if (typeof next.jetDive === 'boolean') this.input.jetDive = next.jetDive;
    if (typeof next.joystickActive === 'boolean') this.input.joystickActive = next.joystickActive;
    if (typeof next.joystickSteer === 'number') {
      this.input.joystickSteer = THREE.MathUtils.clamp(next.joystickSteer, -1, 1);
    }
    if (typeof next.joystickThrottle === 'number') {
      this.input.joystickThrottle = THREE.MathUtils.clamp(next.joystickThrottle, -1, 1);
    }
  }

  public clearInputs(): void {
    this.input.forward = false;
    this.input.backward = false;
    this.input.left = false;
    this.input.right = false;
    this.input.drift = false;
    this.input.jetClimb = false;
    this.input.jetDive = false;
    this.input.useItemPressed = false;
    this.input.joystickActive = false;
    this.input.joystickSteer = 0;
    this.input.joystickThrottle = 0;
    this.playerSmoothedSteer = 0;
  }

  public getMilitaryMode(): 'none' | 'base' | 'jet' {
    return this.militaryMode;
  }

  public teleportToMilitaryBase(enterJetImmediately = false): void {
    const player = this.getPlayerRacer();
    if (!player || !player.body) return;

    // Skip remaining countdown if teleported early via cheat command
    const nowMs = Date.now();
    if (this.raceStartTimeMs > nowMs) {
      this.raceStartTimeMs = nowMs;
      this.lastCountdownStep = 0;
    }

    this.militaryMode = 'base';
    this.rocketCooldown = 0;
    player.vehicleMode = 'car';
    player.rig.root.visible = true;
    if (this.playerJetRig) this.playerJetRig.root.visible = false;
    this.militaryBase.setParkedJetVisible(true);

    player.body.position.set(
      MILITARY_CAR_SPAWN_POS.x,
      MILITARY_CAR_SPAWN_POS.y + 0.42,
      MILITARY_CAR_SPAWN_POS.z,
    );
    player.body.velocity.set(0, 0, 0);
    player.body.angularVelocity.set(0, 0, 0);
    // Face north along the runway toward the parked fighter jet
    player.body.quaternion.set(0, 0, 0, 1);
    player.pos.copy(MILITARY_CAR_SPAWN_POS);
    player.quat.set(0, 0, 0, 1);
    player.speed = 0;
    player.spinTimer = 0;

    this.camera.position.set(
      MILITARY_CAR_SPAWN_POS.x,
      MILITARY_CAR_SPAWN_POS.y + 4.2,
      MILITARY_CAR_SPAWN_POS.z + 10.5,
    );
    this.effects.spawnBurst(MILITARY_CAR_SPAWN_POS, 24, 0x00f0ff, 12, 0.55, 1.1);
    soundFX.playTeleportWhoosh();

    if (enterJetImmediately) {
      this.toggleMilitaryJet();
    } else {
      this.showBanner('FORT HELIOS AIRBASE · ROCKETS ARMED', 'combat', 2.4);
    }
  }

  public toggleMilitaryJet(): void {
    const player = this.getPlayerRacer();
    if (!player || !player.body) return;
    if (this.militaryMode === 'none') return;

    if (this.militaryMode === 'base') {
      // Board & launch the F-22 Fighter Jet!
      this.militaryMode = 'jet';
      player.vehicleMode = 'jet';
      player.rig.root.visible = false;
      this.militaryBase.setParkedJetVisible(false);
      if (this.playerJetRig) this.playerJetRig.root.visible = true;

      this.jetPos.set(MILITARY_JET_PARK_POS.x, MILITARY_JET_PARK_POS.y + 18, MILITARY_JET_PARK_POS.z);
      // Point east-northeast toward the Helios Gorge race circuit so players are right ahead!
      this.jetYaw = -Math.PI * 0.45;
      this.jetPitch = 0.08;
      this.jetRoll = 0;
      this.jetSpeed = 72;
      this.rocketCooldown = 0;

      player.body.velocity.set(0, 0, 0);
      player.body.angularVelocity.set(0, 0, 0);
      _euler.set(this.jetPitch * 0.6, this.jetYaw, 0, 'YXZ');
      _q2.setFromEuler(_euler);
      _forward.set(0, 0, -1).applyQuaternion(_q2).normalize();
      this.camera.position
        .copy(this.jetPos)
        .addScaledVector(_forward, -16.2)
        .add(new THREE.Vector3(0, 5.4, 0));
      this.effects.spawnBurst(this.jetPos, 24, 0xff8a00, 14, 0.55, 1.25);
      soundFX.playNitroBoost();
      this.showBanner('F-22 APEX STRIKE AIRBORNE · SPACE TO FIRE ROCKETS', 'boost', 2.4);
    } else if (this.militaryMode === 'jet') {
      // Exit Fighter Jet back to car on Fort Helios runway
      this.militaryMode = 'base';
      player.vehicleMode = 'car';
      if (this.playerJetRig) this.playerJetRig.root.visible = false;
      this.militaryBase.setParkedJetVisible(true);
      player.rig.root.visible = true;

      player.body.position.set(
        MILITARY_CAR_SPAWN_POS.x,
        MILITARY_CAR_SPAWN_POS.y + 0.42,
        MILITARY_CAR_SPAWN_POS.z,
      );
      player.body.velocity.set(0, 0, 0);
      player.body.angularVelocity.set(0, 0, 0);
      player.body.quaternion.set(0, 0, 0, 1);
      player.pos.copy(MILITARY_CAR_SPAWN_POS);
      player.quat.set(0, 0, 0, 1);
      player.speed = 0;

      this.camera.position.set(
        MILITARY_CAR_SPAWN_POS.x,
        MILITARY_CAR_SPAWN_POS.y + 4.2,
        MILITARY_CAR_SPAWN_POS.z + 10.5,
      );
      soundFX.playTeleportWhoosh();
      this.showBanner('EXITED JET · FORT HELIOS RUNWAY', 'info', 1.8);
    }
  }

  public returnToRaceTrack(): void {
    const player = this.getPlayerRacer();
    if (!player || !player.body) return;
    if (this.militaryMode === 'none') return;

    this.militaryMode = 'none';
    player.vehicleMode = 'car';
    if (this.playerJetRig) this.playerJetRig.root.visible = false;
    this.militaryBase.setParkedJetVisible(true);
    player.rig.root.visible = true;

    const sample = this.track.samples[player.nearestIdx % TRACK_SAMPLES];
    const forward = sample.tangent.clone().normalize();
    const right = sample.right.clone().normalize();
    const up = sample.up.clone().normalize();
    _m1.makeBasis(right, up, forward.clone().negate());
    _q1.setFromRotationMatrix(_m1);

    player.body.position.set(sample.point.x, sample.point.y + 0.45, sample.point.z);
    player.body.velocity.set(0, 0, 0);
    player.body.angularVelocity.set(0, 0, 0);
    player.body.quaternion.set(_q1.x, _q1.y, _q1.z, _q1.w);
    player.pos.copy(sample.point);
    player.quat.copy(_q1);
    player.speed = 0;
    this.camera.position
      .copy(sample.point)
      .addScaledVector(forward, -9.0)
      .add(new THREE.Vector3(0, 4.0, 0));

    this.effects.spawnBurst(sample.point, 20, 0x00f0ff, 10, 0.45, 1.0);
    soundFX.playTeleportWhoosh();
    this.showBanner('BACK ON HELIOS GORGE CIRCUIT', 'info', 1.8);
  }

  public fireMilitaryRocket(): void {
    const player = this.getPlayerRacer();
    if (!player || this.militaryMode === 'none' || this.rocketCooldown > 0) return;

    const target = this.findMilitaryRocketTarget(player);
    this.rocketCooldown = 0.42;

    if (this.militaryMode === 'jet' && this.playerJetRig) {
      _forward.set(0, 0, -1).applyQuaternion(this.playerJetRig.root.quaternion).normalize();
      _right.set(1, 0, 0).applyQuaternion(this.playerJetRig.root.quaternion).normalize();
      this.rocketWingSide *= -1;
      const spawnPos = this.jetPos
        .clone()
        .addScaledVector(_forward, 2.5)
        .addScaledVector(_right, this.rocketWingSide * 2.8)
        .add(new THREE.Vector3(0, -0.45, 0));

      const launchDir = target
        ? _v1.subVectors(target.pos, spawnPos).add(new THREE.Vector3(0, 0.7, 0)).normalize().clone()
        : _forward.clone();
      // Blend slightly with nose direction for dramatic wing launch arc
      launchDir.lerp(_forward, 0.35).normalize();

      this.spawnHomingRocket(player.id, spawnPos, launchDir, target, 134, 8.0);
    } else {
      // Firing from Military Base tarmac (elevated arc over the canyon toward the locked racer!)
      _forward.set(0, 0, -1).applyQuaternion(player.quat).normalize();
      const spawnPos = player.pos.clone().add(new THREE.Vector3(0, 1.85, 0));
      const launchDir = target
        ? _v1.subVectors(target.pos, spawnPos).add(new THREE.Vector3(0, 22, 0)).normalize().clone()
        : _forward.clone().add(new THREE.Vector3(0, 0.25, 0)).normalize();

      this.spawnHomingRocket(player.id, spawnPos, launchDir, target, 128, 8.5);
    }

    soundFX.playMissileLaunch();
    this.cameraShake = Math.max(this.cameraShake, 0.2);
    this.showBanner(target ? `ROCKET LOCK: ${target.name}` : 'ROCKET FIRED!', 'combat', 0.9);
  }

  private findMilitaryRocketTarget(player: RacerEntity): RacerEntity | null {
    let best: RacerEntity | null = null;
    let bestScore = Infinity;
    const origin = this.militaryMode === 'jet' ? this.jetPos : player.pos;
    const aimDir =
      this.militaryMode === 'jet' && this.playerJetRig
        ? _forward.set(0, 0, -1).applyQuaternion(this.playerJetRig.root.quaternion).normalize()
        : _forward.set(0, 0, -1).applyQuaternion(player.quat).normalize();

    for (const other of this.racers) {
      if (other.id === player.id) continue;
      const dist = origin.distanceTo(other.pos);
      _v2.subVectors(other.pos, origin).normalize();
      const alignBonus = (1 - Math.max(0, _v2.dot(aimDir))) * 140;
      const humanPriority = !other.isBot ? -55 : 0;
      const score = dist + alignBonus + humanPriority;
      if (score < bestScore) {
        bestScore = score;
        best = other;
      }
    }
    return best;
  }

  private spawnHomingRocket(
    ownerId: string,
    spawnPos: THREE.Vector3,
    direction: THREE.Vector3,
    target: RacerEntity | null,
    speed: number,
    life: number,
  ): void {
    const missileId = `rkt-${ownerId}-${Date.now()}-${Math.floor(Math.random() * 999)}`;
    const mesh = this.effects.createMissileMesh();
    mesh.position.copy(spawnPos);
    _v1.copy(spawnPos).add(direction);
    mesh.lookAt(_v1);

    this.missiles.push({
      id: missileId,
      ownerId,
      targetId: target?.id ?? null,
      mesh,
      pos: spawnPos,
      vel: direction.clone().multiplyScalar(speed),
      life,
      isRemote: false,
    });

    if (this.socket && !this.isTrackWait) {
      this.socket.emit('race:fire_missile', {
        missileId,
        ownerId,
        position: { x: spawnPos.x, y: spawnPos.y, z: spawnPos.z },
        direction: { x: direction.x, y: direction.y, z: direction.z },
        targetId: target?.id ?? null,
      });
    }
  }

  // Incoming network handlers
  public applyRemoteRacerState(state: RacerNetState): void {
    const r = this.racers.find((x) => x.id === state.id);
    if (!r || r.isPlayer || (r.isBot && this.isHost)) return;
    if (
      !Number.isFinite(state.pos?.x) ||
      !Number.isFinite(state.pos?.y) ||
      !Number.isFinite(state.pos?.z) ||
      !Number.isFinite(state.quat?.x) ||
      !Number.isFinite(state.quat?.y) ||
      !Number.isFinite(state.quat?.z) ||
      !Number.isFinite(state.quat?.w)
    ) {
      return;
    }
    r.targetRemotePos.set(state.pos.x, state.pos.y, state.pos.z);
    r.targetRemoteQuat.set(state.quat.x, state.quat.y, state.quat.z, state.quat.w).normalize();
    if (Number.isFinite(state.vel?.x) && Number.isFinite(state.vel?.y) && Number.isFinite(state.vel?.z)) {
      r.vel.set(state.vel.x, state.vel.y, state.vel.z);
    }
    r.speed = Number.isFinite(state.speed) ? state.speed : 0;
    r.steerAngle = Number.isFinite(state.steerAngle) ? state.steerAngle : 0;
    r.lap = state.lap;
    r.checkpoint = state.checkpoint;
    r.totalProgress = Number.isFinite(state.totalProgress) ? state.totalProgress : r.totalProgress;
    r.activePowerUp = state.activePowerUp;
    r.shieldTimer = state.shieldActive ? Math.max(r.shieldTimer, 0.5) : 0;
    r.nitroTimer = state.nitroActive ? Math.max(r.nitroTimer, 0.3) : 0;
    r.phaseWarpTimer = state.phaseWarpActive ? Math.max(r.phaseWarpTimer, 0.3) : 0;
    r.eliminated = Boolean(state.eliminated);
    r.spinTimer = state.spinning ? Math.max(r.spinTimer, 0.3) : 0;
    r.empSlowTimer = state.empSlowed ? Math.max(r.empSlowTimer, 0.3) : 0;
    r.finished = state.finished;
    r.finishTimeMs = state.finishTimeMs;
    r.bestLapMs = state.bestLapMs;
    r.vehicleMode = state.vehicleMode === 'jet' ? 'jet' : 'car';
    if (r.vehicleMode === 'jet' && !r.remoteJetRig) {
      r.remoteJetRig = buildMilitaryJetRig(this.isSoftwareGl, r.paintColor);
      this.scene.add(r.remoteJetRig.root);
    }
  }

  public spawnRemoteMissile(payload: {
    missileId: string;
    ownerId: string;
    position: { x: number; y: number; z: number };
    direction: { x: number; y: number; z: number };
    targetId: string | null;
  }): void {
    const mesh = this.effects.createMissileMesh();
    const pos = new THREE.Vector3(payload.position.x, payload.position.y, payload.position.z);
    const vel = new THREE.Vector3(payload.direction.x, payload.direction.y, payload.direction.z).multiplyScalar(115);
    mesh.position.copy(pos);
    _v1.copy(pos).add(vel);
    mesh.lookAt(_v1);
    this.missiles.push({
      id: payload.missileId,
      ownerId: payload.ownerId,
      targetId: payload.targetId,
      mesh,
      pos,
      vel,
      life: 8.0,
      isRemote: true,
    });
  }

  public handleRemoteEmp(payload: { ownerId: string; position: { x: number; y: number; z: number } }): void {
    const origin = new THREE.Vector3(payload.position.x, payload.position.y, payload.position.z);
    this.effects.spawnEmpRing(origin);
    soundFX.playEmpPulse();
    const player = this.getPlayerRacer();
    if (player && player.id !== payload.ownerId && player.pos.distanceTo(origin) < 17) {
      this.applyHitToRacer(player, 'emp', payload.ownerId);
    }
  }

  public handleRemoteCryoMine(payload: { mineId: string; ownerId: string; position: { x: number; y: number; z: number } }): void {
    const pos = new THREE.Vector3(payload.position.x, payload.position.y, payload.position.z);
    const mesh = this.effects.createCryoMineMesh();
    mesh.position.copy(pos);
    this.cryoMines.push({
      id: payload.mineId,
      ownerId: payload.ownerId,
      mesh,
      pos,
      life: 16,
      armDelay: 0.45,
    });
  }

  public handleRemoteIonStrike(payload: { strikeId: string; ownerId: string; targetId: string | null; position: { x: number; y: number; z: number } }): void {
    const pos = new THREE.Vector3(payload.position.x, payload.position.y, payload.position.z);
    const beamMesh = this.effects.createIonBeamMesh();
    beamMesh.position.copy(pos);
    this.ionStrikes.push({
      id: payload.strikeId,
      ownerId: payload.ownerId,
      targetId: payload.targetId,
      pos,
      beamMesh,
      timer: 1.35,
      maxTimer: 1.35,
      detonated: false,
    });
  }

  public handleRemoteItemConsumed(boxId: string, respawnAtMs: number): void {
    const box = this.track.itemBoxes.find((b) => b.id === boxId);
    if (!box) return;
    box.active = false;
    box.respawnAtMs = respawnAtMs;
    box.respawnTimer = 3.0;
    box.mesh.visible = false;
  }

  public handleRemotePlayerHit(targetId: string, attackerId: string, sourceType: 'missile' | 'emp' | 'cryo' | 'ion'): void {
    const target = this.racers.find((r) => r.id === targetId);
    if (!target) return;
    if (target.isPlayer) {
      this.applyHitToRacer(target, sourceType, attackerId);
    }
  }

  public grantGodShield(): void {
    const player = this.getPlayerRacer();
    if (!player) return;
    player.shieldTimer = Math.max(player.shieldTimer, 15.0);
    soundFX.playShieldActivate();
    this.effects.spawnBurst(player.pos, 18, 0x38bdf8, 10, 0.45, 0.9);
    this.showBanner('MEGA SHIELD ONLINE (15s)', 'info', 1.5);
  }

  public triggerTrollAction(
    action: TrollActionType,
    targetId: string | 'opponents' | 'all',
    senderName: string,
  ): void {
    const nextMoon = action === 'moon_gravity' ? !this.moonGravity : undefined;
    const payload: TrollEventPayload = {
      action,
      senderId: this.playerId,
      senderName,
      targetId,
      enabled: nextMoon,
    };
    this.applyTrollPayload(payload, false);
    if (this.socket && !this.isTrackWait) {
      this.socket.emit('race:troll_action', payload);
    }
  }

  public handleRemoteTrollEffect(payload: TrollEventPayload): void {
    this.applyTrollPayload(payload, true);
  }

  private applyTrollPayload(payload: TrollEventPayload, isRemote: boolean): void {
    if (payload.action === 'moon_gravity') {
      const enabled = typeof payload.enabled === 'boolean' ? payload.enabled : !this.moonGravity;
      this.moonGravity = enabled;
      this.world.gravity.set(0, enabled ? -9.5 : -26, 0);
      soundFX.playTeleportWhoosh();
      this.showBanner(
        enabled ? `MOON GRAVITY ON (${payload.senderName})` : 'NORMAL GRAVITY RESTORED',
        'boost',
        1.8,
      );
      return;
    }

    const targets = this.racers.filter((r) => {
      if (payload.targetId === 'all') return true;
      if (payload.targetId === 'opponents') return r.id !== payload.senderId;
      return r.id === payload.targetId;
    });

    if (targets.length === 0) return;

    const actionLabels: Record<Exclude<TrollActionType, 'moon_gravity'>, string> = {
      yeet: 'SKY LAUNCH!',
      reverse: 'CONTROLS REVERSED!',
      freeze: 'FROZEN SOLID!',
      oil_rain: 'OIL AMBUSH!',
      rocket_barrage: 'ROCKET BARRAGE!',
      tiny: 'MINI CAR!',
      giant: 'GIANT MONSTER CAR!',
      hyper_chaos: 'HYPER SPEED CHAOS!',
      emp_storm: 'EMP STORM!',
    };

    for (const r of targets) {
      const locallyOwned = Boolean(r.body) && (r.isPlayer || (r.isBot && this.isHost));

      if (payload.action === 'yeet') {
        this.effects.spawnBurst(r.pos, 22, 0xffaa00, 14, 0.55, 1.2);
        this.addPopup('YEET!', '#facc15', r.pos);
        if (r.isPlayer && this.militaryMode === 'jet') {
          this.jetPos.y = Math.min(118, this.jetPos.y + 22);
          this.jetSpeed = Math.min(165, this.jetSpeed + 34);
          r.spinTimer = Math.max(r.spinTimer, 1.35);
        } else if (locallyOwned && r.body) {
          r.body.velocity.y = Math.max(r.body.velocity.y + 28, 28);
          r.spinTimer = Math.max(r.spinTimer, 1.35);
        }
        if (r.isPlayer) {
          this.cameraShake = Math.max(this.cameraShake, 0.7);
          soundFX.playExplosion();
        }
      } else if (payload.action === 'reverse') {
        r.reverseTimer = 7.0;
        this.effects.spawnBurst(r.pos, 16, 0xe879f9, 10, 0.45, 0.9);
        this.addPopup('INVERTED!', '#e879f9', r.pos);
        if (r.isPlayer) soundFX.playEmpPulse();
      } else if (payload.action === 'freeze') {
        r.freezeTimer = 3.5;
        this.effects.spawnBurst(r.pos, 20, 0x38bdf8, 9, 0.55, 1.0);
        this.addPopup('FROZEN!', '#38bdf8', r.pos);
        if (locallyOwned && r.body) {
          r.body.velocity.set(0, 0, 0);
        }
        if (r.isPlayer) soundFX.playShieldActivate();
      } else if (payload.action === 'oil_rain') {
        this.effects.spawnBurst(r.pos, 22, 0x334155, 11, 0.55, 1.15);
        this.addPopup('OIL AMBUSH!', '#fb923c', r.pos);
        if (locallyOwned && r.body) {
          r.spinTimer = Math.max(r.spinTimer, 1.8);
          r.body.velocity.x *= 0.4;
          r.body.velocity.z *= 0.4;
        }
        if (r.isPlayer) {
          this.cameraShake = Math.max(this.cameraShake, 0.55);
          soundFX.playExplosion();
        }
      } else if (payload.action === 'rocket_barrage') {
        // Only the sender spawns authoritative rockets (broadcast automatically to peers via spawnHomingRocket)
        if (!isRemote) {
          for (let k = 0; k < 3; k++) {
            const angle = (k / 3) * Math.PI * 2;
            const spawnPos = r.pos
              .clone()
              .add(new THREE.Vector3(Math.cos(angle) * 26, 36 + k * 7, Math.sin(angle) * 26));
            const dir = r.pos.clone().sub(spawnPos).normalize();
            this.spawnHomingRocket(payload.senderId, spawnPos, dir, r, 118, 6.0);
          }
        }
        this.addPopup('INCOMING!', '#ff3b5c', r.pos);
      } else if (payload.action === 'tiny') {
        r.targetScale = 0.46;
        r.sizeTimer = 10.0;
        this.effects.spawnBurst(r.pos, 16, 0x34d399, 9, 0.4, 0.85);
        this.addPopup('MINI!', '#34d399', r.pos);
      } else if (payload.action === 'giant') {
        r.targetScale = 1.95;
        r.sizeTimer = 10.0;
        this.effects.spawnBurst(r.pos, 18, 0x38bdf8, 11, 0.45, 1.1);
        this.addPopup('GIANT!', '#38bdf8', r.pos);
      } else if (payload.action === 'hyper_chaos') {
        r.hyperChaosTimer = 4.0;
        r.nitroTimer = Math.max(r.nitroTimer, 4.0);
        this.effects.spawnBurst(r.pos, 22, 0xff2e55, 14, 0.5, 1.1);
        this.addPopup('HYPER CHAOS!', '#ff2e55', r.pos);
        if (locallyOwned && r.body) {
          _forward.set(0, 0, -1).applyQuaternion(r.quat).normalize();
          r.body.velocity.x += _forward.x * 38;
          r.body.velocity.z += _forward.z * 38;
        }
        if (r.isPlayer) soundFX.playNitroBoost();
      } else if (payload.action === 'emp_storm') {
        this.effects.spawnEmpRing(r.pos);
        this.addPopup('EMP STORM!', '#c084fc', r.pos);
        if (locallyOwned) {
          r.empSlowTimer = Math.max(r.empSlowTimer, 4.0);
        }
      }
    }

    if (payload.action === 'rocket_barrage') {
      soundFX.playMissileLaunch();
    } else if (payload.action === 'emp_storm') {
      soundFX.playEmpPulse();
    } else if (payload.action === 'tiny' || payload.action === 'giant') {
      soundFX.playPowerUpChime();
    } else if (!isRemote) {
      soundFX.playExplosion();
    }

    // Flush HUD immediately so debuff badges & Moon Grav state update right away
    this.hudAccum = 1;

    const hitLocalPlayer = targets.some((t) => t.isPlayer);
    const label = actionLabels[payload.action];
    if (hitLocalPlayer && isRemote) {
      this.showBanner(`${payload.senderName}: ${label}`, 'warning', 1.8);
    } else if (!isRemote) {
      this.showBanner(`TROLL: ${label}`, 'combat', 1.4);
    }
  }

  public removeRemotePlayer(id: string): void {
    const idx = this.racers.findIndex((r) => r.id === id);
    if (idx === -1) return;
    const r = this.racers[idx];
    this.scene.remove(r.rig.root);
    r.rig.dispose();
    if (r.remoteJetRig) {
      this.scene.remove(r.remoteJetRig.root);
      r.remoteJetRig.dispose();
      r.remoteJetRig = null;
    }
    if (r.body) this.world.removeBody(r.body);
    this.racers.splice(idx, 1);
  }

  public promoteToHost(): void {
    if (this.isHost) return;
    this.isHost = true;
    for (const r of this.racers) {
      if (r.isBot && !r.body) {
        const body = new CANNON.Body({
          mass: getChassisMass(r.carModel),
          shape: new CANNON.Box(new CANNON.Vec3(1.05, 0.45, 2.2)),
          position: new CANNON.Vec3(r.pos.x, r.pos.y + 0.42, r.pos.z),
          quaternion: new CANNON.Quaternion(r.quat.x, r.quat.y, r.quat.z, r.quat.w),
          velocity: new CANNON.Vec3(r.vel.x, r.vel.y, r.vel.z),
          linearDamping: 0.14,
          angularDamping: 0.88,
        });
        body.allowSleep = false;
        this.world.addBody(body);
        r.body = body;
      }
    }
  }

  private getPlayerRacer(): RacerEntity | undefined {
    return this.racers.find((r) => r.isPlayer);
  }

  private showBanner(text: string, tone: HudSnapshot['bannerTone'], duration = 1.6): void {
    this.bannerText = text;
    this.bannerTone = tone;
    this.bannerTimer = duration;
  }

  private addPopup(text: string, color: string, worldPos: THREE.Vector3): void {
    const popupPos = worldPos.clone();
    popupPos.y += 2.2;
    this.popups.push({
      id: this.popupNextId++,
      text,
      color,
      worldPos: popupPos,
      life: 1.15,
      maxLife: 1.15,
    });
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const rawDt = this.clock.getDelta();
      const dt = Math.min(rawDt, 0.05);
      this.elapsed += dt;

      if (this.mode === 'title') {
        this.updateTitleCamera(dt);
        this.track.updateDynamicProps(dt, this.elapsed);
      } else if (this.mode === 'replay') {
        this.stepReplay(dt);
      } else if (this.mode === 'racing') {
        if (this.hitstopTimer > 0) {
          this.hitstopTimer -= dt;
        } else {
          this.stepRace(dt);
        }
      }

      if (this.winterSnowEnabled && this.snowPoints && this.snowPoints.visible && this.snowPositions) {
        this.snowPoints.position.set(this.camera.position.x, 0, this.camera.position.z);
        const pos = this.snowPositions;
        const n = pos.length / 3;
        for (let i = 0; i < n; i++) {
          pos[i * 3] += Math.sin(this.elapsed * 0.9 + i) * dt * 2.2;
          pos[i * 3 + 1] -= (7.5 + (i % 5) * 1.1) * dt;
          if (pos[i * 3 + 1] < -2) {
            pos[i * 3 + 1] = 48 + Math.random() * 8;
          }
        }
        (this.snowPoints.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      }

      this.renderer.render(this.scene, this.camera);
      this.adaptResolution(rawDt);

      if (this.isSoftwareGl) {
        this.cancelPendingFrame = scheduleSoftwareFrame(this.renderer, tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.cancelPendingFrame = scheduleSoftwareFrame(this.renderer, tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private adaptResolution(rawDt: number): void {
    if (this.isSoftwareGl || rawDt <= 0 || rawDt > 0.25) return;
    this.frameTimeEmaMs = this.frameTimeEmaMs * 0.95 + rawDt * 1000 * 0.05;
    const nowMs = performance.now();
    if (nowMs - this.lastResolutionAdjustMs < 2000) return;
    let nextScale = this.pixelRatioScale;
    if (this.frameTimeEmaMs > 20 && nextScale > 0.6) nextScale = Math.max(0.6, nextScale - 0.15);
    else if (this.frameTimeEmaMs < 13.5 && nextScale < 1) nextScale = Math.min(1, nextScale + 0.1);
    if (nextScale === this.pixelRatioScale) return;
    this.pixelRatioScale = nextScale;
    this.lastResolutionAdjustMs = nowMs;
    const baseRatio = Math.min(window.devicePixelRatio || 1, 1.25);
    this.renderer.setPixelRatio(baseRatio * nextScale);
    this.handleResize();
  }

  private updateTitleCamera(dt: number): void {
    const grid = this.track.getGridTransform(0);
    const orbitAngle = this.elapsed * 0.28;
    const radius = 8.4;
    const targetCamX = grid.position.x + Math.cos(orbitAngle) * radius;
    const targetCamZ = grid.position.z + Math.sin(orbitAngle) * radius;
    const targetCamY = grid.position.y + 3.0 + Math.sin(this.elapsed * 0.6) * 0.45;

    this.camera.position.set(
      THREE.MathUtils.damp(this.camera.position.x, targetCamX, 4, dt),
      THREE.MathUtils.damp(this.camera.position.y, targetCamY, 4, dt),
      THREE.MathUtils.damp(this.camera.position.z, targetCamZ, 4, dt),
    );
    _v1.set(grid.position.x, grid.position.y + 0.9, grid.position.z);
    this.camera.lookAt(_v1);
    if (this.titleCarRig) {
      _visOpts.dt = dt;
      _visOpts.speed = 0;
      _visOpts.steerAngle = Math.sin(this.elapsed * 0.8) * 0.25;
      _visOpts.pitch = 0;
      _visOpts.roll = 0;
      _visOpts.bounceY = Math.sin(this.elapsed * 2.4) * 0.015;
      _visOpts.nitroActive = false;
      _visOpts.shieldActive = false;
      _visOpts.braking = false;
      _visOpts.spinning = false;
      _visOpts.phaseWarpActive = false;
      this.titleCarRig.updateVisuals(_visOpts);
    }
  }

  private stepRace(dt: number): void {
    const nowMs = Date.now();
    const untilStartMs = this.isTrackWait ? 0 : this.raceStartTimeMs - nowMs;
    const raceActive = this.isTrackWait || untilStartMs <= 0;

    // Countdown audio & banner
    let countdownText: string | null = null;
    if (!this.isTrackWait) {
      if (untilStartMs > 0) {
        const sec = Math.ceil(untilStartMs / 1000);
        countdownText = String(Math.min(3, sec));
        if (sec < this.lastCountdownStep && sec >= 1 && sec <= 3) {
          this.lastCountdownStep = sec;
          soundFX.playCountdownBeep(false);
        }
      } else if (untilStartMs > -900) {
        countdownText = 'GO!';
        if (this.lastCountdownStep > 0) {
          this.lastCountdownStep = 0;
          soundFX.playCountdownBeep(true);
        }
      }
    }

    this.track.updateDynamicProps(dt, this.elapsed);
    this.militaryBase.update(dt, this.elapsed);
    if (this.rocketCooldown > 0) this.rocketCooldown = Math.max(0, this.rocketCooldown - dt);

    // 1. Apply racer steering/propulsion BEFORE physics integration
    for (const r of this.racers) {
      if (r.eliminated) continue;
      if (r.isPlayer && this.militaryMode === 'jet') {
        this.stepJetFlight(r, dt);
        continue;
      }
      if (r.body && (r.isPlayer || (r.isBot && this.isHost))) {
        if (raceActive) {
          this.stepSimulatedRacer(r, dt, nowMs);
        } else {
          // Hold racers on their starting grid X/Z until GO!, while still allowing Troll vertical launches & spinouts
          const grid = this.track.getGridTransform(r.gridSlot);
          r.body.position.x = grid.position.x;
          r.body.position.z = grid.position.z;
          r.body.velocity.x = 0;
          r.body.velocity.z = 0;
          r.body.angularVelocity.set(0, 0, 0);
          if (r.spinTimer > 0) r.spinTimer = Math.max(0, r.spinTimer - dt);
          if (r.freezeTimer > 0) r.freezeTimer = Math.max(0, r.freezeTimer - dt);
        }
      }
    }

    // 2. Step Cannon-es physics world smoothly at 60Hz substeps (analytic walls & separation handle containment)
    if (raceActive) {
      this.world.step(1 / 60, dt, 3);
    } else {
      // Allow vertical Troll launches ("yeet") and moon gravity bounce during countdown without leaving grid slots
      this.world.step(1 / 60, dt, 2);
      for (const r of this.racers) {
        if (r.body && (r.isPlayer || (r.isBot && this.isHost))) {
          const grid = this.track.getGridTransform(r.gridSlot);
          const minY = grid.position.y + 0.42;
          r.body.position.x = grid.position.x;
          r.body.position.z = grid.position.z;
          r.body.velocity.x = 0;
          r.body.velocity.z = 0;
          if (r.body.position.y < minY) {
            r.body.position.y = minY;
            if (r.body.velocity.y < 0) r.body.velocity.y = 0;
          }
        }
      }
    }

    // 3. Post-step separation BEFORE hard map containment so car-to-car pushes never noclip through walls
    if (raceActive) {
      this.enforceCarSeparation();
      for (const r of this.racers) {
        if (r.eliminated) continue;
        if (r.isPlayer && this.militaryMode === 'jet') continue;
        if (r.body && (r.isPlayer || (r.isBot && this.isHost))) {
          this.enforceMapContainment(r, dt);
        }
      }
    }

    // 4. Sync render transforms & visuals
    for (const r of this.racers) {
      if (r.eliminated) {
        r.rig.root.visible = false;
        if (r.remoteJetRig) r.remoteJetRig.root.visible = false;
        continue;
      }
      if (r.isPlayer && this.militaryMode === 'jet') {
        r.rig.root.visible = false;
        continue;
      }

      if (r.body && (r.isPlayer || (r.isBot && this.isHost))) {
        r.pos.set(r.body.position.x, r.body.position.y - 0.42, r.body.position.z);
        r.quat.set(r.body.quaternion.x, r.body.quaternion.y, r.body.quaternion.z, r.body.quaternion.w);
      } else {
        r.pos.lerp(r.targetRemotePos, 1 - Math.exp(-12 * dt));
        r.quat.slerp(r.targetRemoteQuat, 1 - Math.exp(-12 * dt));
      }

      const isRemoteJet = !r.isPlayer && r.vehicleMode === 'jet' && r.remoteJetRig;
      if (isRemoteJet && r.remoteJetRig) {
        r.rig.root.visible = false;
        r.remoteJetRig.root.visible = true;
        r.remoteJetRig.root.position.copy(r.pos);
        r.remoteJetRig.root.quaternion.copy(r.quat);
        _jetVisOpts.dt = dt;
        _jetVisOpts.throttle = Math.min(1, r.speed / 100);
        _jetVisOpts.afterburner = r.speed > 85;
        _jetVisOpts.airborne = true;
        r.remoteJetRig.updateVisuals(_jetVisOpts);
        continue;
      } else if (r.remoteJetRig) {
        r.remoteJetRig.root.visible = false;
      }

      // Smooth visual scale animation for Tiny / Giant Troll effects
      if (r.sizeTimer > 0) {
        r.sizeTimer = Math.max(0, r.sizeTimer - dt);
        if (r.sizeTimer <= 0) r.targetScale = 1;
      }
      r.currentScale = THREE.MathUtils.damp(r.currentScale, r.targetScale, 8, dt);

      r.rig.root.visible = true;
      r.rig.root.position.copy(r.pos);
      r.rig.root.quaternion.copy(r.quat);
      r.rig.root.scale.setScalar(r.currentScale);

      if (r.freezeTimer > 0 && Math.random() < 0.35) {
        this.effects.spawnBurst(r.pos, 1, 0x7dd3fc, 2.6, 0.25, 0.65);
      }

      const isBraking = r.isPlayer
        ? (this.input.backward || (this.input.joystickActive && this.input.joystickThrottle < -0.15)) && r.speed > 2
        : false;
      const pitch = THREE.MathUtils.clamp((r.nitroTimer > 0 ? 0.05 : 0) + (isBraking ? -0.05 : 0), -0.08, 0.08);
      const roll = THREE.MathUtils.clamp(-r.steerAngle * (r.speed / 60) * 0.14, -0.14, 0.14);

      _visOpts.dt = dt;
      _visOpts.speed = r.speed;
      _visOpts.steerAngle = r.steerAngle;
      _visOpts.pitch = pitch;
      _visOpts.roll = roll;
      _visOpts.bounceY = r.suspensionBounce;
      _visOpts.nitroActive = r.nitroTimer > 0 || r.phaseWarpTimer > 0;
      _visOpts.shieldActive = r.shieldTimer > 0;
      _visOpts.braking = isBraking;
      _visOpts.spinning = r.spinTimer > 0;
      _visOpts.phaseWarpActive = r.phaseWarpTimer > 0;
      r.rig.updateVisuals(_visOpts);

      // Drift sparks & tire skid marks
      if (r.isDrifting && r.grounded && r.speed > 18) {
        r.skidAccum += dt;
        if (r.skidAccum >= 0.032) {
          r.skidAccum = 0;
          _right.set(1, 0, 0).applyQuaternion(r.quat);
          _forward.set(0, 0, -1).applyQuaternion(r.quat);
          _v1.copy(r.pos).addScaledVector(_forward, -1.45).addScaledVector(_right, -0.95);
          _v2.copy(r.pos).addScaledVector(_forward, -1.45).addScaledVector(_right, 0.95);
          this.effects.spawnSkid(_v1, r.quat);
          this.effects.spawnSkid(_v2, r.quat);

          const tier = (r.driftCharge >= 1 ? 3 : r.driftCharge >= 0.7 ? 2 : r.driftCharge >= 0.35 ? 1 : 0) as 0 | 1 | 2 | 3;
          const intensity = THREE.MathUtils.clamp(r.speed / 55, 0.35, 1);
          _v3.copy(_forward).multiplyScalar(-r.speed);
          // Dense comic smoke: two puffs per rear wheel per tick for the
          // player, one for bots, so the cloud billows like the reference.
          const puffs = r.isPlayer ? 2 : 1;
          for (let k = 0; k < puffs; k++) {
            this.effects.spawnDriftSmoke(_v1, _v3, tier, intensity);
            this.effects.spawnDriftSmoke(_v2, _v3, tier, intensity);
          }
          // Big orange spark explosions at both rear tires, always.
          this.effects.spawnBurst(_v1, 3 + tier * 2, 0xff8a00, 8.5, 0.38, 0.85);
          this.effects.spawnBurst(_v2, 3 + tier * 2, 0xffb000, 8.5, 0.38, 0.85);
          this.effects.spawnBurst(_v1, 2, 0xfff3b0, 6, 0.26, 0.6);
          this.effects.spawnBurst(_v2, 2, 0xfff3b0, 6, 0.26, 0.6);
        }
      }

      // Sleigh twin Aurora Jet Booster plume & Door 24 Custom Winter Snow + Mini Christmas Tree Trail
      const hasChristmasTrail = r.customization.trailEffect === 'aurora_holiday';
      const isSleigh = r.carModel === 'sleigh';
      if ((hasChristmasTrail || isSleigh) && Math.abs(r.speed) > 4) {
        _forward.set(0, 0, -1).applyQuaternion(r.quat);
        _right.set(1, 0, 0).applyQuaternion(r.quat);

        if (hasChristmasTrail) {
          r.trailAccum = (r.trailAccum ?? 0) + dt * (1 + Math.min(1.4, Math.abs(r.speed) / 48));
          const treeInterval = r.nitroTimer > 0 ? 0.14 : 0.19;
          const spawnTree = r.trailAccum >= treeInterval;
          if (spawnTree) {
            r.trailAccum = 0;
          }
          if (spawnTree || Math.random() < (r.nitroTimer > 0 ? 0.92 : 0.72)) {
            this.effects.spawnChristmasTrail(r.pos, _forward, _right, r.nitroTimer > 0, spawnTree);
          }
        } else if (Math.random() < (r.nitroTimer > 0 ? 0.78 : 0.34)) {
          // Sleigh jet thruster golden/cyan exhaust glow
          _v1.copy(r.pos).addScaledVector(_forward, -2.15).addScaledVector(_right, Math.random() < 0.5 ? -0.44 : 0.44);
          _v1.y += 0.38;
          this.effects.spawnBurst(_v1, 1, r.nitroTimer > 0 ? 0xffd700 : 0x38f9ff, 2.8, 0.26, 0.65);
        }
      }
    }

    // Update missiles, cryo mines, ion strikes, and Time Trial Ghost
    this.stepMissiles(dt);
    this.stepCryoMines(dt);
    this.stepIonStrikes(dt);

    if (this.threatBeepCooldown > 0) this.threatBeepCooldown = Math.max(0, this.threatBeepCooldown - dt);

    // Knockout mode periodic elimination check (host / local authoritative)
    if (raceActive && this.gameMode === 'knockout' && !this.isTrackWait) {
      const activeRacers = this.racers.filter((r) => !r.eliminated);
      if (activeRacers.length > 1) {
        this.knockoutTimer -= dt;
        if (this.knockoutTimer <= 0) {
          const candidates = activeRacers.filter((r) => !r.finished);
          if (candidates.length > 1) {
            candidates.sort((a, b) => a.totalProgress - b.totalProgress);
            const victim = candidates[0];
            victim.eliminated = true;
            this.effects.spawnBurst(victim.pos, 26, 0xff2e55, 14, 0.6, 1.3);
            soundFX.playExplosion();
            this.showBanner(`KNOCKOUT: ${victim.name} ELIMINATED!`, 'warning', 2.0);
            if (victim.isPlayer) {
              this.isSpectating = true;
              const nextAlive = activeRacers.find((x) => x.id !== victim.id);
              if (nextAlive) this.spectateTargetId = nextAlive.id;
            }
            const remaining = this.racers.filter((r) => !r.eliminated);
            if (remaining.length <= 1) {
              const survivor = remaining[0];
              if (survivor) {
                survivor.finished = true;
                survivor.finishTimeMs = Math.max(0, nowMs - this.raceStartTimeMs);
                this.finishRace(this.getPlayerRacer() ?? survivor);
                return;
              }
            }
          }
          this.knockoutTimer = 18;
        }
      }
    }

    // Time Trial Ghost Sampling & Playback
    const ttPlayer = this.getPlayerRacer();
    if (raceActive && this.gameMode === 'time_trial' && ttPlayer && !ttPlayer.finished) {
      const lapMs = Math.max(0, nowMs - ttPlayer.lapStartTimeMs);
      this.ghostSampleAccum += dt;
      if (this.ghostSampleAccum >= 0.05 && this.currentLapSamples.length < 4000) {
        this.ghostSampleAccum = 0;
        this.currentLapSamples.push({
          t: Math.round(lapMs),
          p: [
            Math.round(ttPlayer.pos.x * 100) / 100,
            Math.round(ttPlayer.pos.y * 100) / 100,
            Math.round(ttPlayer.pos.z * 100) / 100,
          ],
          q: [
            Math.round(ttPlayer.quat.x * 1000) / 1000,
            Math.round(ttPlayer.quat.y * 1000) / 1000,
            Math.round(ttPlayer.quat.z * 1000) / 1000,
            Math.round(ttPlayer.quat.w * 1000) / 1000,
          ],
        });
      }
      if (this.ghostRig && this.ghostFrames && this.ghostFrames.length >= 2) {
        const gf = this.ghostFrames;
        const maxT = gf[gf.length - 1].t;
        const t = Math.min(maxT, lapMs);
        let lo = 0;
        let hi = gf.length - 1;
        while (lo < hi - 1) {
          const mid = (lo + hi) >> 1;
          if (gf[mid].t <= t) lo = mid;
          else hi = mid;
        }
        const a = gf[lo];
        const b = gf[hi];
        const span = Math.max(1, b.t - a.t);
        const alpha = b === a ? 0 : THREE.MathUtils.clamp((t - a.t) / span, 0, 1);
        this.ghostRig.root.position.set(
          THREE.MathUtils.lerp(a.p[0], b.p[0], alpha),
          THREE.MathUtils.lerp(a.p[1], b.p[1], alpha),
          THREE.MathUtils.lerp(a.p[2], b.p[2], alpha),
        );
        _q1.set(a.q[0], a.q[1], a.q[2], a.q[3]);
        _q2.set(b.q[0], b.q[1], b.q[2], b.q[3]);
        this.ghostRig.root.quaternion.copy(_q1).slerp(_q2, alpha);
        _visOpts.dt = dt;
        _visOpts.speed = 55;
        _visOpts.steerAngle = 0;
        _visOpts.pitch = 0;
        _visOpts.roll = 0;
        _visOpts.bounceY = 0;
        _visOpts.nitroActive = false;
        _visOpts.shieldActive = false;
        _visOpts.braking = false;
        _visOpts.spinning = false;
        _visOpts.phaseWarpActive = false;
        this.ghostRig.updateVisuals(_visOpts);
      }
    }

    // Update particles & rings
    this.effects.update(dt);

    // Update popups
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life -= dt;
      p.worldPos.y += dt * 2.2;
      if (p.life <= 0) this.popups.splice(i, 1);
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerText = null;
    }

    // Update Player / Spectator Camera & Dynamic RPM-Driven Engine Audio
    const player = this.getPlayerRacer();
    let spectateTarget = this.isSpectating
      ? this.racers.find((r) => r.id === this.spectateTargetId && !r.eliminated) ??
        this.racers.find((r) => !r.eliminated) ??
        this.racers[0]
      : undefined;
    if (spectateTarget) {
      this.spectateTargetId = spectateTarget.id;
    }
    const cameraSubject = this.isSpectating ? (spectateTarget ?? player ?? this.racers[0]) : (player ?? this.racers[0]);

    if (cameraSubject) {
      if (this.freeCamActive) {
        this.updateFreeCamera(dt);
      } else if (!this.isSpectating && player && this.militaryMode === 'jet') {
        this.updateJetCamera(dt);
      } else if (this.isSpectating && this.spectateCamMode === 'heli') {
        this.updateSpectatorHeliCamera(cameraSubject, dt);
      } else {
        this.updateChaseCamera(cameraSubject, dt);
      }
      this.updatePlayerEngineAudio(cameraSubject, dt, raceActive);
    }

    // Network sync @ 25Hz
    if (this.socket && raceActive) {
      this.netSyncAccum += dt;
      if (this.netSyncAccum >= 0.04) {
        this.netSyncAccum = 0;
        if (this.isTrackWait) {
          if (player) {
            this.socket.emit('wait:state', this.serializeRacer(player));
          }
        } else {
          for (const r of this.racers) {
            if (r.isPlayer || (r.isBot && this.isHost)) {
              this.socket.emit('race:state', this.serializeRacer(r));
            }
          }
        }
      }
    }

    // Check race finish
    if (this.mode === 'racing' && !this.isTrackWait) {
      if (!this.spectatorOnly && player && player.finished) {
        this.finishRace(player);
      } else if (this.spectatorOnly || (this.gameMode === 'knockout' && player?.eliminated)) {
        const finishedLeader = this.racers.find((r) => r.finished);
        if (finishedLeader) {
          this.finishRace(player ?? finishedLeader);
        }
      }
    }

    // Record post-race replay keyframe @ 20Hz while race is live
    if (raceActive && this.mode === 'racing' && !this.isTrackWait && this.replayFrames.length < 12000) {
      this.replaySampleAccum += dt;
      if (this.replaySampleAccum >= 0.05) {
        this.replaySampleAccum = 0;
        this.captureReplayKeyframe(Math.max(0, nowMs - this.raceStartTimeMs));
      }
    }

    // Emit HUD snapshot @ ~20Hz (critical events flush immediately via hudAccum = 1)
    this.hudAccum += dt;
    if (this.hudAccum >= 0.05 && cameraSubject) {
      this.hudAccum = 0;
      this.emitHudSnapshot(cameraSubject, nowMs, countdownText, untilStartMs > 0);
    }
  }

  private stepSimulatedRacer(r: RacerEntity, dt: number, nowMs: number): void {
    const body = r.body!;

    // Timers
    if (r.nitroTimer > 0) r.nitroTimer = Math.max(0, r.nitroTimer - dt);
    if (r.shieldTimer > 0) r.shieldTimer = Math.max(0, r.shieldTimer - dt);
    if (r.phaseWarpTimer > 0) r.phaseWarpTimer = Math.max(0, r.phaseWarpTimer - dt);
    if (r.spinTimer > 0) r.spinTimer = Math.max(0, r.spinTimer - dt);
    if (r.empSlowTimer > 0) r.empSlowTimer = Math.max(0, r.empSlowTimer - dt);
    if (r.boostPadCooldown > 0) r.boostPadCooldown = Math.max(0, r.boostPadCooldown - dt);
    if (r.oilCooldown > 0) r.oilCooldown = Math.max(0, r.oilCooldown - dt);
    if (r.hazardCooldown > 0) r.hazardCooldown = Math.max(0, r.hazardCooldown - dt);
    if (r.reverseTimer > 0) r.reverseTimer = Math.max(0, r.reverseTimer - dt);
    if (r.freezeTimer > 0) r.freezeTimer = Math.max(0, r.freezeTimer - dt);
    if (r.hyperChaosTimer > 0) r.hyperChaosTimer = Math.max(0, r.hyperChaosTimer - dt);
    if (r.driftChainTimer > 0) {
      r.driftChainTimer = Math.max(0, r.driftChainTimer - dt);
      if (r.driftChainTimer <= 0) r.driftChain = 0;
    }

    // Determine controls (player or Smarter AI bot / spectator autopilot)
    let throttle = 0;
    let steerInput = 0;
    let wantDrift = false;
    let wantUseItem = false;

    if (r.finished) {
      // A finished racer coasts on zero input and never joins the AI branch.
      throttle = 0;
      steerInput = 0;
    } else if (r.isPlayer && !this.isSpectating) {
      if (this.freeCamActive) {
        // The camera is free: keep the player's last steering and throttle and
        // let the car coast on them. Nothing else drives it.
        throttle = this.freeCamCarThrottle;
        steerInput = this.freeCamCarSteer;
      } else {
        const kbThrottle = (this.input.forward ? 1 : 0) - (this.input.backward ? 1 : 0);
        const kbSteer = (this.input.left ? 1 : 0) - (this.input.right ? 1 : 0);
        throttle = kbThrottle !== 0 ? kbThrottle : this.input.joystickActive ? this.input.joystickThrottle : 0;
        const rawSteer =
          kbSteer !== 0 ? kbSteer : this.input.joystickActive ? this.input.joystickSteer * 0.95 : 0;
        const steerDampRate = kbSteer !== 0 ? 11.5 : 15.0;
        this.playerSmoothedSteer = THREE.MathUtils.damp(this.playerSmoothedSteer, rawSteer, steerDampRate, dt);
        steerInput = this.playerSmoothedSteer;
        wantDrift = this.input.drift;
        if (this.input.useItemPressed) {
          wantUseItem = true;
          this.input.useItemPressed = false;
        }
      }
    } else {
      // Smarter AI Navigation with Difficulty Tiers + Hazard/Item Awareness
      const lookStep = this.aiDifficulty === 'ace' ? 16 : this.aiDifficulty === 'pro' ? 13 : 10;
      const lookIdx = (r.nearestIdx + lookStep) % TRACK_SAMPLES;
      const farIdx = (r.nearestIdx + lookStep + 12) % TRACK_SAMPLES;
      const curSample = this.track.samples[r.nearestIdx % TRACK_SAMPLES];
      const targetSample = this.track.samples[lookIdx];
      const farSample = this.track.samples[farIdx];

      let desiredLane = r.botLaneOffset + Math.sin(this.elapsed * 0.3 + (r.botPhase ?? r.gridSlot)) * 1.1;
      // Pull out to overtake a slower racer directly ahead
      for (const other of this.racers) {
        if (other.id === r.id || other.eliminated) continue;
        const ahead = other.totalProgress - r.totalProgress;
        if (ahead > 0 && ahead < 0.012 && other.speed < r.speed - 2) {
          desiredLane = THREE.MathUtils.clamp(desiredLane + (r.gridSlot % 2 === 0 ? 4.2 : -4.2), -7.5, 7.5);
          break;
        }
      }
      // Nudge toward active Boost Pads or Lucky Blocks ahead
      if (!r.activePowerUp) {
        for (const box of this.track.itemBoxes) {
          if (!box.active) continue;
          const dist = r.pos.distanceTo(box.position);
          if (dist < 28) {
            _v2.subVectors(box.position, curSample.point);
            desiredLane = THREE.MathUtils.clamp(_v2.dot(curSample.right), -7.5, 7.5);
            break;
          }
        }
      }
      if (this.aiDifficulty !== 'rookie') {
        // Avoid nearby active steam vents, cryo mines, oil slicks, and moving gates
        for (const vent of this.track.steamVents) {
          if (!vent.active && !vent.warningActive) continue;
          if (r.pos.distanceTo(vent.position) < 22) {
            _v2.subVectors(vent.position, targetSample.point);
            const vLat = _v2.dot(targetSample.right);
            desiredLane = vLat >= 0 ? -5.5 : 5.5;
          }
        }
        for (const mine of this.cryoMines) {
          if (mine.ownerId !== r.id && r.pos.distanceTo(mine.pos) < 20) {
            _v2.subVectors(mine.pos, targetSample.point);
            const mLat = _v2.dot(targetSample.right);
            desiredLane = mLat >= 0 ? -5.8 : 5.8;
          }
        }
        for (const gate of this.track.movingGates) {
          if (r.pos.distanceTo(gate.worldPos) < 24) {
            desiredLane = gate.currentOffset >= 0 ? -6.2 : 6.2;
          }
        }
      }

      _v1.copy(targetSample.point).addScaledVector(targetSample.right, desiredLane);
      _v2.subVectors(_v1, r.pos);
      _forward.set(0, 0, -1).applyQuaternion(r.quat);
      _right.set(1, 0, 0).applyQuaternion(r.quat);

      const rightDot = _v2.dot(_right);
      const fwdDot = _v2.dot(_forward);
      const angleErr = Math.atan2(rightDot, fwdDot);
      const upcomingCurve = 1 - Math.max(-1, curSample.tangent.dot(farSample.tangent));

      // Per-bot personality: every bot gets its own pace, cornering skill
      // and phase so the field spreads out instead of driving in lockstep
      // at one identical speed.
      if (r.botPace === undefined) {
        const seed = Math.sin((r.gridSlot + 1) * 127.1) * 43758.5453;
        const frac = seed - Math.floor(seed);
        const seed2 = Math.sin((r.gridSlot + 1) * 311.7) * 12543.123;
        const frac2 = seed2 - Math.floor(seed2);
        r.botPace = 0.93 + frac * 0.14; // 0.93 .. 1.07 of car top speed
        r.botCornerSkill = 0.82 + frac2 * 0.36; // how much speed they carry in corners
        r.botPhase = frac * Math.PI * 2;
      }
      const diffSpeedScale =
        this.aiDifficulty === 'ace' ? 1.05 : this.aiDifficulty === 'pro' ? 0.99 : 0.88;

      // Mild rubber-banding against the player keeps the pack in touch
      // without making every bot equally fast.
      const playerRacer = this.racers.find((o) => o.isPlayer);
      const progressGap = playerRacer ? playerRacer.totalProgress - r.totalProgress : 0;
      const rubberBand = THREE.MathUtils.clamp(progressGap * 0.55, -0.045, 0.07);

      // Target speed from curvature: fast on straights, each bot brakes
      // differently for corners instead of one shared binary slowdown.
      const curveLoad = upcomingCurve * 0.85 + Math.abs(angleErr) * 0.38;
      const cornerFactor = THREE.MathUtils.clamp(
        1.12 - curveLoad * (1.25 - (r.botCornerSkill ?? 1) * 0.45),
        0.5,
        1.05,
      );
      const paceWobble = 1 + Math.sin(this.elapsed * 0.45 + (r.botPhase ?? 0)) * 0.018;
      const targetSpeed =
        r.stats.maxSpeed * diffSpeedScale * (r.botPace ?? 1) * (1 + rubberBand) * cornerFactor * paceWobble;

      steerInput = THREE.MathUtils.clamp(-angleErr * (this.aiDifficulty === 'ace' ? 2.5 : 2.15), -1, 1);
      throttle =
        r.speed < targetSpeed
          ? THREE.MathUtils.clamp(0.55 + (targetSpeed - r.speed) / 18, 0.55, 1)
          : THREE.MathUtils.clamp(1 - (r.speed - targetSpeed) / 9, 0.12, 1);
      wantDrift = Math.abs(angleErr) > 0.5 && Math.abs(angleErr) < 1.8 && r.speed > 33 && this.aiDifficulty !== 'rookie';

      if (r.activePowerUp && !r.finished) {
        r.botItemDelay -= dt;
        if (r.botItemDelay <= 0) {
          const item = r.activePowerUp;
          if (item === 'emp') {
            wantUseItem = this.racers.some((o) => o.id !== r.id && !o.eliminated && o.pos.distanceTo(r.pos) < 15.5);
          } else if (item === 'cryo_mine') {
            wantUseItem = this.racers.some(
              (o) => o.id !== r.id && !o.eliminated && o.totalProgress < r.totalProgress && o.pos.distanceTo(r.pos) < 24,
            );
          } else if (item === 'nitro' || item === 'phase_warp') {
            wantUseItem = Math.abs(angleErr) < 0.35;
          } else {
            wantUseItem = true;
          }
          if (wantUseItem) {
            r.botItemDelay = this.aiDifficulty === 'ace' ? 1.1 + Math.random() * 1.2 : 2.0 + Math.random() * 1.8;
          }
        }
      }
    }

    if (r.reverseTimer > 0) {
      steerInput = -steerInput;
    }

    if (r.hyperChaosTimer > 0) {
      throttle = 1;
    }

    if (r.freezeTimer > 0) {
      throttle = 0;
      steerInput = 0;
      wantDrift = false;
      body.velocity.x *= Math.exp(-16 * dt);
      body.velocity.z *= Math.exp(-16 * dt);
    }

    if (r.spinTimer > 0) {
      throttle = 0;
      steerInput = 0;
      wantDrift = false;
    }

    if (wantUseItem) {
      if (r.isPlayer && this.militaryMode === 'base') {
        this.fireMilitaryRocket();
      } else if (r.activePowerUp) {
        this.activatePowerUp(r);
      }
    }

    // Prevent physics collisions from tumbling chassis through the road
    body.angularVelocity.set(0, 0, 0);

    const inBase = r.isPlayer && this.militaryMode === 'base';
    let surfaceUp: THREE.Vector3;
    let surfaceY: number;
    let rampLiftSlope = 0;

    if (inBase) {
      surfaceUp = _up.set(0, 1, 0);
      surfaceY = MILITARY_BASE_BOUNDS.floorY;
    } else {
      // Track surface query (exact banked height) + Ramp height
      _v1.set(body.position.x, body.position.y, body.position.z);
      const nearest = this.track.findNearestSample(_v1, r.nearestIdx);
      r.nearestIdx = nearest.index;
      surfaceUp = nearest.up;
      surfaceY = nearest.surfaceY;

      for (const ramp of this.track.ramps) {
        _v2.subVectors(_v1, ramp.position);
        const along = _v2.dot(ramp.tangent);
        const across = _v2.dot(ramp.right);
        if (Math.abs(along) <= ramp.length * 0.5 && Math.abs(across) <= ramp.width * 0.54) {
          const frac = (along + ramp.length * 0.5) / ramp.length;
          const rampTopY =
            ramp.position.y +
            ramp.tangent.y * along +
            ramp.right.y * across +
            ramp.up.y * (frac * ramp.height);
          if (body.position.y >= rampTopY - 0.55) {
            surfaceY = Math.max(surfaceY, rampTopY);
            rampLiftSlope = ramp.height / ramp.length;
          }
        }
      }
    }

    const carCenterTargetY = surfaceY + 0.42;
    const heightDiff = body.position.y - carCenterTargetY;
    const wasGrounded = r.grounded;
    r.grounded = heightDiff <= 0.75;

    // Suspension bounce spring
    if (r.grounded && !wasGrounded && body.velocity.y < -4) {
      r.suspensionVel = Math.max(-0.9, body.velocity.y * 0.08);
      if (r.isPlayer) this.cameraShake = Math.max(this.cameraShake, 0.22);
    }
    const springF = -68 * r.suspensionBounce - 11 * r.suspensionVel;
    r.suspensionVel += springF * dt;
    r.suspensionBounce = THREE.MathUtils.clamp(r.suspensionBounce + r.suspensionVel * dt, -0.22, 0.22);

    const slopeTangentVy =
      -(body.velocity.x * surfaceUp.x + body.velocity.z * surfaceUp.z) / Math.max(0.5, surfaceUp.y);

    if (body.position.y <= carCenterTargetY + 0.04) {
      body.position.y = carCenterTargetY;
      if (rampLiftSlope === 0) {
        body.velocity.y = Math.max(body.velocity.y, slopeTangentVy);
      }
    } else if (r.grounded && rampLiftSlope === 0) {
      body.velocity.y = THREE.MathUtils.lerp(body.velocity.y, slopeTangentVy - 1.8, Math.min(1, 14 * dt));
    }

    // Current orientation vectors
    _q1.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
    _forward.set(0, 0, -1).applyQuaternion(_q1).normalize();
    _right.set(1, 0, 0).applyQuaternion(_q1).normalize();
    _up.set(0, 1, 0).applyQuaternion(_q1).normalize();

    _v3.set(body.velocity.x, body.velocity.y, body.velocity.z);
    const forwardSpeed = _v3.dot(_forward);
    const lateralSpeed = _v3.dot(_right);
    r.speed = forwardSpeed;

    // Slipstream Drafting Detection (1.5m .. 26m cleanly behind another racer)
    let draftingNow = false;
    if (!inBase && forwardSpeed > 22 && !r.isDrifting) {
      for (const other of this.racers) {
        if (other.id === r.id || other.eliminated) continue;
        _v2.subVectors(other.pos, r.pos);
        const dist = _v2.length();
        if (dist > 2.2 && dist < 26) {
          _v2.divideScalar(dist);
          if (_v2.dot(_forward) > 0.88) {
            draftingNow = true;
            break;
          }
        }
      }
    }
    r.slipstreamRatio = draftingNow
      ? Math.min(1, r.slipstreamRatio + dt * 0.72)
      : Math.max(0, r.slipstreamRatio - dt * 1.45);

    // Align chassis up-axis smoothly with track surface normal when grounded
    if (r.grounded) {
      _q2.setFromUnitVectors(_up, surfaceUp);
      _q1.premultiply(_q2).normalize();
      body.quaternion.set(_q1.x, _q1.y, _q1.z, _q1.w);
    }

    // Ice patch traction check
    let onIcePatch = false;
    if (!inBase) {
      for (const patch of this.track.icePatches) {
        if (r.pos.distanceToSquared(patch.position) < patch.radius * patch.radius) {
          onIcePatch = true;
          break;
        }
      }
    }

    // Steering & 3-Tier Drift Boost Chaining
    const activeDrive = Math.abs(forwardSpeed) > 0.8 || Math.abs(throttle) > 0.08 || Math.abs(steerInput) > 0.08;
    const baseSpeedFactor = THREE.MathUtils.clamp(Math.abs(forwardSpeed) / 9, 0, 1);
    const speedFactor = activeDrive ? Math.max(0.58, baseSpeedFactor) : baseSpeedFactor;
    const reverseSign = forwardSpeed < -1.5 ? -1 : 1;
    r.isDrifting = wantDrift && r.grounded && Math.abs(forwardSpeed) > 12 && Math.abs(steerInput) > 0.1;

    if (r.isDrifting) {
      const iceBonus = onIcePatch ? 1.35 : 1.0;
      r.driftCharge = Math.min(1.15, r.driftCharge + dt * r.stats.driftChargeRate * iceBonus);
      const curTier: 0 | 1 | 2 | 3 =
        r.driftCharge >= 1 ? 3 : r.driftCharge >= 0.7 ? 2 : r.driftCharge >= 0.35 ? 1 : 0;
      if (r.isPlayer && curTier > r.prevDriftTier && curTier >= 1) {
        soundFX.playDriftTierChime(curTier as 1 | 2 | 3);
      }
      r.prevDriftTier = curTier;
    } else {
      if (r.wasDrifting && r.driftCharge >= 0.35) {
        r.driftChain = r.driftChainTimer > 0 ? Math.min(3, r.driftChain + 1) : 1;
        r.driftChainTimer = 2.6;
        const chainMult = 1 + (r.driftChain - 1) * 0.2;
        const baseImpulse = r.driftCharge >= 1 ? 24 : r.driftCharge >= 0.7 ? 16 : 10;
        const tierBoost = baseImpulse * chainMult;
        body.velocity.x += _forward.x * tierBoost;
        body.velocity.z += _forward.z * tierBoost;
        r.nitroTimer = Math.max(r.nitroTimer, (r.driftCharge >= 1 ? 1.15 : 0.68) * chainMult);
        if (r.isPlayer) {
          this.driftBoosts++;
          soundFX.playNitroBoost();
          if (r.driftChain >= 2) {
            const bonusCr = applyCreditEarnRate(r.driftChain * 12);
            this.raceCoinsEarned += bonusCr;
            this.addPopup(`CHAIN x${r.driftChain} +${bonusCr} CR`, '#d946ef', r.pos);
          }
          this.showBanner(
            r.driftChain >= 2 ? `DRIFT CHAIN x${r.driftChain}!` : 'DRIFT BOOST!',
            'boost',
            1.05,
          );
        }
      }
      r.driftCharge = 0;
      r.prevDriftTier = 0;
    }
    r.wasDrifting = r.isDrifting;

    r.steerAngle = THREE.MathUtils.damp(r.steerAngle, steerInput * 0.68, 14, dt);
    const turnMultiplier = r.isDrifting ? 1.32 : onIcePatch ? 1.18 : 1.12;
    const highSpeedSens = r.isPlayer
      ? THREE.MathUtils.lerp(1.0, 0.90, THREE.MathUtils.clamp(Math.abs(forwardSpeed) / r.stats.maxSpeed, 0, 1))
      : 1.0;
    const yawRate = steerInput * r.stats.turnRate * turnMultiplier * highSpeedSens * speedFactor * reverseSign;

    if (Math.abs(yawRate) > 0.001) {
      _q2.setFromAxisAngle(surfaceUp, yawRate * dt);
      _q1.premultiply(_q2).normalize();
      body.quaternion.set(_q1.x, _q1.y, _q1.z, _q1.w);
    }

    // Acceleration & Top Speed (with Phase Warp + Slipstream + Difficulty)
    const empPenalty = r.empSlowTimer > 0 ? 0.56 : 1.0;
    const hyperMult = r.hyperChaosTimer > 0 ? 1.65 : 1.0;
    const phaseMult = r.phaseWarpTimer > 0 ? 1.28 : 1.0;
    const nitroMult = r.nitroTimer > 0 ? 1.36 : 1.0;
    const slipMult = 1 + r.slipstreamRatio * 0.14;
    const botSpeedMult = r.isBot
      ? (this.aiDifficulty === 'ace' ? 1.05 : this.aiDifficulty === 'pro' ? 0.99 : 0.88) * (r.botPace ?? 1)
      : 1;
    const effectiveMaxSpeed =
      r.stats.maxSpeed * botSpeedMult * empPenalty * nitroMult * hyperMult * phaseMult * slipMult;
    const effectiveAccel =
      r.stats.accel * (r.nitroTimer > 0 ? 1.65 : 1.0) * hyperMult * empPenalty * (1 + r.slipstreamRatio * 0.22);

    if (r.grounded && throttle !== 0) {
      const accelPush = throttle > 0 ? effectiveAccel : effectiveAccel * 0.72;
      if (throttle > 0 && forwardSpeed < effectiveMaxSpeed) {
        body.velocity.x += _forward.x * throttle * accelPush * dt;
        body.velocity.z += _forward.z * throttle * accelPush * dt;
      } else if (throttle < 0 && forwardSpeed > -22) {
        body.velocity.x += _forward.x * throttle * accelPush * dt;
        body.velocity.z += _forward.z * throttle * accelPush * dt;
      }
    }

    // Ramp upward launch velocity
    if (rampLiftSlope > 0 && forwardSpeed > 18) {
      const targetVy = forwardSpeed * rampLiftSlope * 1.12 + slopeTangentVy;
      if (body.velocity.y < targetVy) {
        body.velocity.y = targetVy;
      }
    }

    // Lateral tire grip damping (ice patch reduces lateral grip smoothly)
    if (r.grounded) {
      const baseGrip = r.isDrifting ? 3.1 : r.stats.lateralGrip;
      const grip = onIcePatch ? Math.max(1.8, baseGrip * 0.38) : baseGrip;
      const latKill = lateralSpeed * Math.min(1, grip * dt);
      body.velocity.x -= _right.x * latKill;
      body.velocity.z -= _right.z * latKill;

      if (!r.isDrifting && forwardSpeed > 4 && Math.abs(latKill) > 0.05) {
        const cornerCarry = Math.abs(latKill) * 0.16;
        body.velocity.x += _forward.x * cornerCarry;
        body.velocity.z += _forward.z * cornerCarry;
      }

      if (throttle === 0) {
        const drag = Math.exp(-1.1 * dt);
        body.velocity.x *= drag;
        body.velocity.z *= drag;
      }
    }

    // Clamp excessive horizontal speed
    const horizSpeed = Math.hypot(body.velocity.x, body.velocity.z);
    if (horizSpeed > effectiveMaxSpeed * 1.15) {
      const scale = (effectiveMaxSpeed * 1.15) / horizSpeed;
      body.velocity.x *= scale;
      body.velocity.z *= scale;
    }

    // Track Interactions & Lap Progression (only on the race circuit)
    if (!inBase) {
      this.checkTrackInteractions(r, nowMs);
      if (this.isTrackWait) {
        r.totalProgress = r.nearestIdx / TRACK_SAMPLES;
      } else {
        this.updateLapProgress(r, r.nearestIdx, nowMs);
      }
    }
  }

  private stepJetFlight(player: RacerEntity, dt: number): void {
    // Tick Troll / status timers cleanly while airborne
    if (player.reverseTimer > 0) player.reverseTimer = Math.max(0, player.reverseTimer - dt);
    if (player.freezeTimer > 0) player.freezeTimer = Math.max(0, player.freezeTimer - dt);
    if (player.hyperChaosTimer > 0) player.hyperChaosTimer = Math.max(0, player.hyperChaosTimer - dt);
    if (player.empSlowTimer > 0) player.empSlowTimer = Math.max(0, player.empSlowTimer - dt);
    if (player.spinTimer > 0) player.spinTimer = Math.max(0, player.spinTimer - dt);
    if (player.shieldTimer > 0) player.shieldTimer = Math.max(0, player.shieldTimer - dt);
    if (player.sizeTimer > 0) {
      player.sizeTimer = Math.max(0, player.sizeTimer - dt);
      if (player.sizeTimer <= 0) player.targetScale = 1;
    }
    player.currentScale = THREE.MathUtils.damp(player.currentScale, player.targetScale, 8, dt);

    const kbThrottle = (this.input.forward ? 1 : 0) - (this.input.backward ? 1 : 0);
    const kbSteer = (this.input.left ? 1 : 0) - (this.input.right ? 1 : 0);
    let throttleInput = kbThrottle !== 0 ? kbThrottle : this.input.joystickActive ? this.input.joystickThrottle : 0;
    let rawSteer = kbSteer !== 0 ? kbSteer : this.input.joystickActive ? this.input.joystickSteer : 0;
    let climbInput = (this.input.drift || this.input.jetClimb ? 1 : 0) - (this.input.jetDive ? 1 : 0);

    if (player.reverseTimer > 0) {
      rawSteer = -rawSteer;
      climbInput = -climbInput;
    }
    if (player.hyperChaosTimer > 0) {
      throttleInput = 1;
    }
    if (player.freezeTimer > 0) {
      throttleInput = -1;
      rawSteer = 0;
      climbInput = 0;
    }

    this.playerSmoothedSteer = THREE.MathUtils.damp(this.playerSmoothedSteer, rawSteer, 8.5, dt);

    // Smooth yaw & dramatic wing banking (or spin barrel-roll on Yeet)
    this.jetYaw += this.playerSmoothedSteer * 1.55 * dt;
    const targetRoll = player.spinTimer > 0 ? this.jetRoll + dt * 11.5 : this.playerSmoothedSteer * 0.72;
    this.jetRoll = player.spinTimer > 0 ? targetRoll : THREE.MathUtils.damp(this.jetRoll, targetRoll, 7.5, dt);
    this.jetPitch = THREE.MathUtils.damp(this.jetPitch, climbInput * 0.28, 6.5, dt);

    // Cruise speed 64 m/s, Afterburner up to 124 m/s (168 in Hyper Chaos), Airbrake down to 34 m/s
    let targetSpeed =
      throttleInput > 0.15
        ? 64 + throttleInput * 60
        : throttleInput < -0.15
          ? 64 + throttleInput * 30
          : 64;
    if (player.hyperChaosTimer > 0) targetSpeed = 168;
    if (player.empSlowTimer > 0) targetSpeed *= 0.65;
    if (player.freezeTimer > 0) targetSpeed = 24;
    this.jetSpeed = THREE.MathUtils.damp(this.jetSpeed, targetSpeed, 3.6, dt);

    // Compute forward flight vector from yaw & pitch (nose is -Z)
    _euler.set(this.jetPitch, this.jetYaw, this.jetRoll, 'YXZ');
    _q1.setFromEuler(_euler);
    _forward.set(0, 0, -1).applyQuaternion(_q1).normalize();

    this.jetPos.addScaledVector(_forward, this.jetSpeed * dt);
    // Direct vertical altitude assist for responsive climbing/diving
    if (climbInput !== 0) {
      this.jetPos.y += climbInput * 14 * dt;
    }

    // Airspace ceiling & safe minimum canyon altitude clamp (zero ground noclip)
    this.jetPos.y = THREE.MathUtils.clamp(this.jetPos.y, 15, 118);
    this.jetPos.x = THREE.MathUtils.clamp(this.jetPos.x, -420, 420);
    this.jetPos.z = THREE.MathUtils.clamp(this.jetPos.z, -310, 450);

    if (this.playerJetRig) {
      this.playerJetRig.root.position.copy(this.jetPos);
      this.playerJetRig.root.quaternion.copy(_q1);
      this.playerJetRig.root.scale.setScalar(player.currentScale);
      this.playerJetRig.updateVisuals({
        dt,
        throttle: THREE.MathUtils.clamp((this.jetSpeed - 30) / 94, 0, 1),
        afterburner: throttleInput > 0.45,
        airborne: true,
      });

      // Afterburner exhaust vapor trail
      if (Math.random() < (throttleInput > 0.45 ? 0.85 : 0.35)) {
        _v1.copy(this.jetPos).addScaledVector(_forward, -5.6);
        this.effects.spawnBurst(_v1, 1, throttleInput > 0.45 ? 0x38bdf8 : 0x94a3b8, 2.5, 0.35, 0.7);
      }
    }

    // Sync player entity & physics proxy so multiplayer, radar, and HUD stay 100% consistent
    player.pos.copy(this.jetPos);
    player.quat.copy(_q1);
    player.speed = this.jetSpeed;
    player.vel.copy(_forward).multiplyScalar(this.jetSpeed);
    player.nitroTimer = throttleInput > 0.45 ? 0.25 : 0;
    if (player.body) {
      player.body.position.set(this.jetPos.x, this.jetPos.y, this.jetPos.z);
      player.body.velocity.set(0, 0, 0);
      player.body.angularVelocity.set(0, 0, 0);
      player.body.quaternion.set(_q1.x, _q1.y, _q1.z, _q1.w);
    }

    if (this.input.useItemPressed) {
      this.input.useItemPressed = false;
      this.fireMilitaryRocket();
    }
  }

  private checkTrackInteractions(r: RacerEntity, nowMs: number): void {
    const body = r.body!;
    // Use current car body center so elevated item boxes/coins and ground pads match accurately
    _v1.set(body.position.x, body.position.y, body.position.z);

    // Speed Boost Strips
    if (r.boostPadCooldown <= 0) {
      for (const pad of this.track.boostPads) {
        if (_v1.distanceToSquared(pad.position) < pad.radius * pad.radius) {
          r.boostPadCooldown = 0.85;
          r.nitroTimer = Math.max(r.nitroTimer, 1.35);
          body.velocity.x += pad.tangent.x * 24;
          body.velocity.z += pad.tangent.z * 24;
          if (r.isPlayer) {
            this.boostPadsHit++;
            soundFX.playNitroBoost();
            this.cameraShake = Math.max(this.cameraShake, 0.25);
            this.addPopup('BOOST PAD!', '#00f0ff', _v1);
          }
          break;
        }
      }
    }

    // Oil Slicks (with per-racer cooldown so car never gets stuck in an infinite spin-out loop)
    if (r.spinTimer <= 0 && r.oilCooldown <= 0 && r.phaseWarpTimer <= 0) {
      for (const oil of this.track.oilSlicks) {
        if (_v1.distanceToSquared(oil.position) < oil.radius * oil.radius) {
          r.oilCooldown = 2.6;
          if (r.shieldTimer > 0) {
            r.shieldTimer = 0;
            if (r.isPlayer) {
              soundFX.playShieldActivate();
              this.addPopup('SHIELD BLOCKED OIL!', '#00f0ff', _v1);
            }
          } else {
            r.spinTimer = r.stats.stunDuration;
            body.velocity.x *= 0.45;
            body.velocity.z *= 0.45;
            if (r.isPlayer) {
              soundFX.playExplosion();
              this.cameraShake = Math.max(this.cameraShake, 0.55);
              this.showBanner('OIL SLICK SPIN-OUT!', 'warning', 1.3);
            }
          }
          break;
        }
      }
    }

    // Dynamic Circuit Hazards: Timed Steam/Thermal Vents, Sweeping Barrier Gates, Scatterable Cones
    if (r.hazardCooldown <= 0 && r.phaseWarpTimer <= 0) {
      for (const vent of this.track.steamVents) {
        if (!vent.active) continue;
        if (_v1.distanceToSquared(vent.position) < vent.radius * vent.radius) {
          r.hazardCooldown = 1.6;
          if (r.shieldTimer > 0) {
            r.shieldTimer = 0;
            if (r.isPlayer) {
              soundFX.playShieldActivate();
              this.addPopup('SHIELD DEFLECTED VENT!', '#00f0ff', _v1);
            }
          } else {
            body.velocity.y += 14.5;
            body.velocity.x *= 0.65;
            body.velocity.z *= 0.65;
            r.spinTimer = Math.max(r.spinTimer, r.stats.stunDuration * 0.72);
            if (r.isPlayer) {
              soundFX.playExplosion();
              this.cameraShake = Math.max(this.cameraShake, 0.52);
              this.showBanner('THERMAL VENT ERUPTION!', 'warning', 1.25);
            }
          }
          break;
        }
      }

      if (r.hazardCooldown <= 0) {
        for (const gate of this.track.movingGates) {
          if (_v1.distanceToSquared(gate.worldPos) < gate.radius * gate.radius) {
            r.hazardCooldown = 0.9;
            if (r.shieldTimer > 0) {
              r.shieldTimer = 0;
              if (r.isPlayer) {
                soundFX.playShieldActivate();
                this.addPopup('SHIELD SMASHED GATE!', '#00f0ff', _v1);
              }
            } else {
              _v2.subVectors(_v1, gate.worldPos);
              _v2.y = 0;
              if (_v2.lengthSq() > 0.001) _v2.normalize();
              else _v2.set(0, 0, -1);
              body.velocity.x = body.velocity.x * 0.45 + _v2.x * 16;
              body.velocity.z = body.velocity.z * 0.45 + _v2.z * 16;
              this.effects.spawnBurst(gate.worldPos, 14, 0xffaa00, 10, 0.4, 0.9);
              if (r.isPlayer) {
                soundFX.playExplosion();
                this.cameraShake = Math.max(this.cameraShake, 0.5);
                this.showBanner('BARRIER IMPACT!', 'warning', 1.0);
              }
            }
            break;
          }
        }
      }
    }

    // Scatterable Trackside Cones / Barrels
    for (const sp of this.track.scatterProps) {
      if (sp.hit) continue;
      if (_v1.distanceToSquared(sp.position) < 2.2 * 2.2) {
        sp.hit = true;
        sp.respawnTimer = 8.5;
        sp.vel.set(
          body.velocity.x * 0.75 + (Math.random() - 0.5) * 10,
          7 + Math.random() * 6,
          body.velocity.z * 0.75 + (Math.random() - 0.5) * 10,
        );
        sp.angVel.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
        this.effects.spawnBurst(sp.position, 6, 0xf97316, 6, 0.3, 0.65);
        if (r.isPlayer) soundFX.playCoinPickup();
      }
    }

    // Mystery Lucky Blocks (3s respawn)
    for (const box of this.track.itemBoxes) {
      if (!box.active) continue;
      if (_v1.distanceToSquared(box.position) < 3.4 * 3.4) {
        box.active = false;
        box.respawnTimer = 3.0;
        box.respawnAtMs = nowMs + 3000;
        box.mesh.visible = false;
        this.effects.spawnBurst(box.position, 14, 0xffd166, 9, 0.45, 0.9);

        if (this.socket && !this.isTrackWait) {
          this.socket.emit('race:item_pickup', { boxId: box.id });
        }

        if (!r.activePowerUp) {
          const sorted = [...this.racers].sort((a, b) => b.totalProgress - a.totalProgress);
          const curPos = Math.max(1, sorted.findIndex((x) => x.id === r.id) + 1);
          let picked: PowerUpType;
          if (r.isPlayer && this.playerNoShieldStreak >= 3) {
            picked = 'shield';
          } else {
            picked = rollWeightedPowerUp(
              curPos,
              this.racers.length,
              this.aiDifficulty,
              areChristmasPowerupsUnlocked(),
            );
          }
          if (r.isPlayer) {
            this.playerNoShieldStreak = picked === 'shield' ? 0 : this.playerNoShieldStreak + 1;
          }
          r.activePowerUp = picked;
          if (r.isPlayer) {
            soundFX.playPowerUpChime();
            const label = picked.replace('_', ' ').toUpperCase() + '!';
            this.addPopup(label, picked === 'shield' ? '#38bdf8' : '#ffd166', _v1);
          }
        }
        break;
      }
    }

    // Coin Pickups
    if (r.isPlayer) {
      for (const coin of this.track.coins) {
        if (!coin.active) continue;
        if (_v1.distanceToSquared(coin.position) < 3.0 * 3.0) {
          coin.active = false;
          coin.respawnTimer = 10.0;
          coin.mesh.visible = false;
          this.raceCoinsEarned += applyCreditEarnRate(25);
          soundFX.playCoinPickup();
          this.effects.spawnBurst(coin.position, 8, 0xffd700, 7, 0.35, 0.7);
          this.addPopup('+25 COINS', '#ffd700', coin.position);
          break;
        }
      }
    }
  }

  private activatePowerUp(r: RacerEntity): void {
    const item = r.activePowerUp;
    if (!item) return;
    r.activePowerUp = null;
    if (r.isPlayer) this.powerUpsUsed++;

    if (item === 'nitro') {
      r.nitroTimer = r.stats.nitroDuration;
      if (r.body) {
        _forward.set(0, 0, -1).applyQuaternion(r.quat);
        r.body.velocity.x += _forward.x * 22;
        r.body.velocity.z += _forward.z * 22;
      }
      if (r.isPlayer) {
        soundFX.playNitroBoost();
        this.cameraShake = Math.max(this.cameraShake, 0.35);
        this.showBanner('NITRO SURGE!', 'boost', 1.2);
      }
    } else if (item === 'shield') {
      r.shieldTimer = r.stats.shieldDuration;
      if (r.isPlayer) {
        soundFX.playShieldActivate();
        this.showBanner('ENERGY SHIELD ONLINE', 'info', 1.2);
      }
    } else if (item === 'phase_warp') {
      r.phaseWarpTimer = 2.5;
      r.nitroTimer = Math.max(r.nitroTimer, 2.5);
      if (r.body) {
        _forward.set(0, 0, -1).applyQuaternion(r.quat);
        r.body.velocity.x += _forward.x * 24;
        r.body.velocity.z += _forward.z * 24;
      }
      this.effects.spawnBurst(r.pos, 22, 0x38bdf8, 12, 0.5, 1.0);
      if (r.isPlayer) {
        soundFX.playTeleportWhoosh();
        this.cameraShake = Math.max(this.cameraShake, 0.32);
        this.showBanner('PHASE WARP · GHOST OVERDRIVE!', 'boost', 1.5);
      }
    } else if (item === 'cryo_mine') {
      _forward.set(0, 0, -1).applyQuaternion(r.quat).normalize();
      const minePos = r.pos.clone().addScaledVector(_forward, -3.2);
      const mineId = `cryo-${r.id}-${Date.now()}`;
      const mesh = this.effects.createCryoMineMesh();
      mesh.position.copy(minePos);
      this.cryoMines.push({
        id: mineId,
        ownerId: r.id,
        mesh,
        pos: minePos,
        life: 16,
        armDelay: 0.55,
      });
      if (r.isPlayer) {
        soundFX.playPowerUpChime();
        this.showBanner('CRYO SPIKE MINE DEPLOYED!', 'combat', 1.15);
      }
      if (this.socket && !this.isTrackWait) {
        this.socket.emit('race:cryo_mine', {
          mineId,
          ownerId: r.id,
          position: { x: minePos.x, y: minePos.y, z: minePos.z },
        });
      }
    } else if (item === 'ion_strike') {
      let target: RacerEntity | null = null;
      let bestScore = -Infinity;
      for (const other of this.racers) {
        if (other.id === r.id || other.finished || other.eliminated) continue;
        if (other.totalProgress > bestScore) {
          bestScore = other.totalProgress;
          target = other;
        }
      }
      const strikePos = (target ? target.pos : r.pos).clone();
      const strikeId = `ion-${r.id}-${Date.now()}`;
      const beamMesh = this.effects.createIonBeamMesh();
      beamMesh.position.copy(strikePos);
      this.ionStrikes.push({
        id: strikeId,
        ownerId: r.id,
        targetId: target?.id ?? null,
        pos: strikePos,
        beamMesh,
        timer: 1.35,
        maxTimer: 1.35,
        detonated: false,
      });
      if (r.isPlayer) {
        soundFX.playMissileLaunch();
        this.showBanner(target ? `ION SKY-STRIKE: ${target.name}` : 'ION SKY-STRIKE LOCKED!', 'combat', 1.3);
      }
      if (this.socket && !this.isTrackWait) {
        this.socket.emit('race:ion_strike', {
          strikeId,
          ownerId: r.id,
          targetId: target?.id ?? null,
          position: { x: strikePos.x, y: strikePos.y, z: strikePos.z },
        });
      }
    } else if (item === 'emp') {
      this.effects.spawnEmpRing(r.pos);
      if (r.isPlayer) soundFX.playEmpPulse();
      if (this.socket && !this.isTrackWait) {
        this.socket.emit('race:emp_pulse', {
          ownerId: r.id,
          position: { x: r.pos.x, y: r.pos.y, z: r.pos.z },
        });
      }
      for (const other of this.racers) {
        if (other.id === r.id || other.eliminated) continue;
        if (other.pos.distanceTo(r.pos) < 17) {
          if (r.isPlayer) {
            this.combatHits++;
            this.raceCoinsEarned += applyCreditEarnRate(35);
            this.addPopup('EMP HIT +35', '#00f0ff', other.pos);
          }
          if (other.body) {
            this.applyHitToRacer(other, 'emp', r.id);
          } else if (this.socket && !this.isTrackWait) {
            this.socket.emit('race:hit_player', { targetId: other.id, attackerId: r.id, sourceType: 'emp' });
          }
        }
      }
    } else if (item === 'missile') {
      // Find nearest opponent ahead along progress (or nearest overall)
      let target: RacerEntity | null = null;
      let bestScore = Infinity;
      for (const other of this.racers) {
        if (other.id === r.id || other.finished || other.eliminated) continue;
        const deltaProg = other.totalProgress - r.totalProgress;
        const score = deltaProg >= -0.02 ? deltaProg : deltaProg + 4;
        if (score < bestScore) {
          bestScore = score;
          target = other;
        }
      }

      _forward.set(0, 0, -1).applyQuaternion(r.quat).normalize();
      const spawnPos = r.pos.clone().addScaledVector(_forward, 3.2);
      spawnPos.y += 0.9;
      const missileId = `msl-${r.id}-${Date.now()}`;
      const mesh = this.effects.createMissileMesh();
      mesh.position.copy(spawnPos);
      _v1.copy(spawnPos).add(_forward);
      mesh.lookAt(_v1);

      this.missiles.push({
        id: missileId,
        ownerId: r.id,
        targetId: target?.id ?? null,
        mesh,
        pos: spawnPos,
        vel: _forward.clone().multiplyScalar(92),
        life: 4.5,
        isRemote: false,
      });

      if (r.isPlayer) {
        soundFX.playMissileLaunch();
        this.showBanner(target ? `MISSILE LOCKED: ${target.name}` : 'MISSILE FIRED!', 'combat', 1.1);
      }

      if (this.socket && !this.isTrackWait) {
        this.socket.emit('race:fire_missile', {
          missileId,
          ownerId: r.id,
          position: { x: spawnPos.x, y: spawnPos.y, z: spawnPos.z },
          direction: { x: _forward.x, y: _forward.y, z: _forward.z },
          targetId: target?.id ?? null,
        });
      }
    }
  }

  private stepMissiles(dt: number): void {
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.life -= dt;

      // Homing guidance toward target (zero GC, preserves high rocket speeds)
      const missileSpeed = Math.max(92, m.vel.length());
      if (m.targetId) {
        const target = this.racers.find((r) => r.id === m.targetId && !r.eliminated);
        if (target) {
          _v1.subVectors(target.pos, m.pos);
          _v1.y += 0.7;
          _v1.normalize();
          const currentDir = _v2.copy(m.vel).normalize();
          currentDir.lerp(_v1, 1 - Math.exp(-7.2 * dt)).normalize();
          m.vel.copy(currentDir).multiplyScalar(missileSpeed);
        }
      }

      m.pos.addScaledVector(m.vel, dt);
      m.mesh.position.copy(m.pos);
      _v1.copy(m.pos).add(m.vel);
      m.mesh.lookAt(_v1);

      // Smoke trail
      if (Math.random() < 0.75) {
        this.effects.spawnBurst(m.pos, 1, 0xffaa44, 2.2, 0.25, 0.6);
      }

      // Check impact against racers (remote missiles detonate visually too)
      let impacted = false;
      const hitRadiusSq = missileSpeed > 105 ? 4.4 * 4.4 : 3.4 * 3.4;
      for (const r of this.racers) {
        if (r.id === m.ownerId || r.eliminated || r.phaseWarpTimer > 0) continue;
        if (r.pos.distanceToSquared(m.pos) < hitRadiusSq) {
          impacted = true;
          this.effects.spawnBurst(m.pos, 28, 0xff4d29, 15, 0.62, 1.35);
          soundFX.playExplosion();
          if (!m.isRemote) {
            if (m.ownerId === this.playerId) {
              this.hitstopTimer = 0.045;
              this.cameraShake = Math.max(this.cameraShake, 0.45);
              this.combatHits++;
              this.raceCoinsEarned += applyCreditEarnRate(50);
              this.addPopup('DIRECT HIT +50', '#ff3b5c', r.pos);
            }
            if (r.body) {
              this.applyHitToRacer(r, 'missile', m.ownerId);
            } else if (this.socket && !this.isTrackWait) {
              this.socket.emit('race:hit_player', {
                targetId: r.id,
                attackerId: m.ownerId,
                sourceType: 'missile',
              });
            }
          }
          break;
        }
      }

      // Detonate if hitting canyon ground floor
      if (!impacted && m.pos.y < -1.2) {
        impacted = true;
        this.effects.spawnBurst(m.pos, 18, 0xff6b2b, 11, 0.45, 1.1);
        soundFX.playExplosion();
      }

      if (impacted || m.life <= 0) {
        this.effects.removeMissileMesh(m.mesh);
        this.missiles.splice(i, 1);
      }
    }
  }

  private stepCryoMines(dt: number): void {
    for (let i = this.cryoMines.length - 1; i >= 0; i--) {
      const m = this.cryoMines[i];
      m.life -= dt;
      if (m.armDelay > 0) m.armDelay = Math.max(0, m.armDelay - dt);
      m.mesh.rotation.y += dt * 3.2;

      let triggered = false;
      if (m.armDelay <= 0) {
        for (const r of this.racers) {
          if (r.id === m.ownerId || r.eliminated || r.phaseWarpTimer > 0) continue;
          if (r.pos.distanceToSquared(m.pos) < 3.2 * 3.2) {
            triggered = true;
            this.effects.spawnBurst(m.pos, 22, 0x38bdf8, 12, 0.55, 1.2);
            soundFX.playCryoShatter();
            if (m.ownerId === this.playerId) {
              this.combatHits++;
              this.raceCoinsEarned += applyCreditEarnRate(40);
              this.addPopup('CRYO TRAP +40', '#38bdf8', r.pos);
            }
            if (r.body) {
              this.applyHitToRacer(r, 'cryo', m.ownerId);
            } else if (this.socket && !this.isTrackWait) {
              this.socket.emit('race:hit_player', {
                targetId: r.id,
                attackerId: m.ownerId,
                sourceType: 'cryo',
              });
            }
            break;
          }
        }
      }

      if (triggered || m.life <= 0) {
        this.effects.removeActorMesh(m.mesh);
        this.cryoMines.splice(i, 1);
      }
    }
  }

  private stepIonStrikes(dt: number): void {
    for (let i = this.ionStrikes.length - 1; i >= 0; i--) {
      const s = this.ionStrikes[i];
      s.timer -= dt;
      if (s.targetId) {
        const target = this.racers.find((r) => r.id === s.targetId && !r.eliminated);
        if (target) {
          s.pos.lerp(target.pos, 1 - Math.exp(-8 * dt));
        }
      }
      s.beamMesh.position.copy(s.pos);
      const pulse = 0.75 + Math.sin(this.elapsed * 22) * 0.25;
      s.beamMesh.scale.set(pulse, 1, pulse);

      if (s.timer <= 0 && !s.detonated) {
        s.detonated = true;
        this.effects.spawnBurst(s.pos, 32, 0xe879f9, 16, 0.65, 1.45);
        this.effects.spawnEmpRing(s.pos);
        soundFX.playIonStrike();
        for (const r of this.racers) {
          if (r.id === s.ownerId || r.eliminated || r.phaseWarpTimer > 0) continue;
          if (r.pos.distanceTo(s.pos) < 8.5) {
            if (s.ownerId === this.playerId) {
              this.combatHits++;
              this.raceCoinsEarned += applyCreditEarnRate(55);
              this.addPopup('ION STRIKE +55', '#e879f9', r.pos);
            }
            if (r.body) {
              this.applyHitToRacer(r, 'ion', s.ownerId);
            } else if (this.socket && !this.isTrackWait) {
              this.socket.emit('race:hit_player', {
                targetId: r.id,
                attackerId: s.ownerId,
                sourceType: 'ion',
              });
            }
          }
        }
        this.effects.removeActorMesh(s.beamMesh);
        this.ionStrikes.splice(i, 1);
      }
    }
  }

  private applyHitToRacer(
    target: RacerEntity,
    source: 'missile' | 'emp' | 'cryo' | 'ion',
    attackerId: string,
  ): void {
    void attackerId;
    if (target.phaseWarpTimer > 0) {
      if (target.isPlayer) {
        this.addPopup('PHASED!', '#38bdf8', target.pos);
      }
      return;
    }
    if (target.shieldTimer > 0) {
      target.shieldTimer = 0;
      this.effects.spawnBurst(target.pos, 16, 0x00f0ff, 10, 0.45, 0.9);
      if (target.isPlayer) {
        soundFX.playShieldActivate();
        this.showBanner('SHIELD ABSORBED HIT!', 'info', 1.2);
      }
      return;
    }

    if (source === 'missile' || source === 'ion') {
      target.spinTimer = target.stats.stunDuration;
      if (target.body) {
        target.body.velocity.x *= 0.35;
        target.body.velocity.z *= 0.35;
        target.body.velocity.y += source === 'ion' ? 9.5 : 7.5;
      }
      if (target.isPlayer) {
        soundFX.playExplosion();
        this.hitstopTimer = 0.05;
        this.cameraShake = Math.max(this.cameraShake, 0.72);
        this.showBanner(source === 'ion' ? 'ION STRIKE HIT!' : 'MISSILE IMPACT!', 'warning', 1.4);
      }
    } else if (source === 'cryo') {
      target.freezeTimer = Math.max(target.freezeTimer, 1.85);
      target.empSlowTimer = Math.max(target.empSlowTimer, 2.5);
      if (target.isPlayer) {
        soundFX.playCryoShatter();
        this.cameraShake = Math.max(this.cameraShake, 0.45);
        this.showBanner('CRYO FROZEN!', 'warning', 1.3);
      }
    } else if (source === 'emp') {
      target.empSlowTimer = 2.6;
      if (target.isPlayer) {
        this.cameraShake = Math.max(this.cameraShake, 0.4);
        this.showBanner('EMP SHOCKWAVE!', 'warning', 1.2);
      }
    }
  }

  private updateLapProgress(r: RacerEntity, sampleIdx: number, nowMs: number): void {
    // A finished racer never crosses the line again for a new time or a new lap.
    if (r.finished) return;
    const cp = Math.floor((sampleIdx / TRACK_SAMPLES) * TOTAL_CHECKPOINTS);
    const diff = (cp - r.checkpoint + TOTAL_CHECKPOINTS) % TOTAL_CHECKPOINTS;

    // Allow forward checkpoint advancement (1..4 checkpoints per tick)
    if (diff >= 1 && diff <= 4) {
      const prevCp = r.checkpoint;
      // Crossed finish line from checkpoint >= 12 into 0..2
      if (prevCp >= TOTAL_CHECKPOINTS - 4 && cp < 3) {
        const lapDuration = nowMs - r.lapStartTimeMs;
        if (lapDuration > 8000) {
          r.checkpoint = cp;
          if (r.bestLapMs === null || lapDuration < r.bestLapMs) {
            r.bestLapMs = lapDuration;
            if (r.isPlayer && this.gameMode === 'time_trial' && this.currentLapSamples.length >= 2) {
              this.bestLapSamples = [...this.currentLapSamples];
              this.ghostFrames = this.bestLapSamples;
              if (!this.ghostRig) {
                this.ghostRig = buildCarRig({
                  carModel: r.carModel,
                  paintColor: '#38bdf8',
                  upgrades: { engine: 2, turbo: 2, handling: 2, armor: 2 },
                  customization: r.customization,
                  isSoftwareGl: this.isSoftwareGl,
                  contactShadowMap: this.textures.contactShadowMap,
                });
                this.ghostRig.setGhostMode(true);
                this.scene.add(this.ghostRig.root);
              }
            }
          }
          if (r.isPlayer && this.gameMode === 'time_trial') {
            this.currentLapSamples = [];
          }
          r.lapStartTimeMs = nowMs;
          if (r.isPlayer) this.lapsCompleted++;
          if (r.lap >= TOTAL_LAPS) {
            r.finished = true;
            if (r.finishTimeMs === null) {
              r.finishTimeMs = Math.max(0, nowMs - this.raceStartTimeMs);
            }
          } else {
            r.lap += 1;
            if (r.isPlayer) {
              soundFX.playPowerUpChime();
              this.showBanner(r.lap === TOTAL_LAPS ? 'FINAL LAP!' : `LAP ${r.lap} / ${TOTAL_LAPS}`, 'info', 1.6);
            }
          }
        }
      } else {
        r.checkpoint = cp;
      }
    }

    const t = sampleIdx / TRACK_SAMPLES;
    // Prevent start-line reversal exploit on any lap when checkpoint <= 2
    if (r.checkpoint <= 2 && t > 0.75) {
      r.totalProgress = (r.lap - 1) + (t - 1);
    } else if (r.checkpoint >= TOTAL_CHECKPOINTS - 3 && t < 0.25) {
      r.totalProgress = r.lap + t;
    } else {
      r.totalProgress = (r.lap - 1) + t;
    }
  }

  private setCameraFov(targetFov: number, dampRate: number, dt: number): void {
    const nextFov = THREE.MathUtils.damp(this.camera.fov, targetFov, dampRate, dt);
    if (Math.abs(nextFov - this.camera.fov) > 0.015) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }
  }

  private updateChaseCamera(player: RacerEntity, dt: number): void {
    const targetFov = player.nitroTimer > 0 ? 78 : 62 + Math.min(8, (Math.abs(player.speed) / 70) * 8);
    this.setCameraFov(targetFov, 7, dt);

    _forward.set(0, 0, -1).applyQuaternion(player.quat);
    _up.set(0, 1, 0);

    const distBack = player.nitroTimer > 0 ? 9.4 : 8.4;
    const heightUp = 3.65;
    _v1.copy(player.pos).addScaledVector(_forward, -distBack).addScaledVector(_up, heightUp);

    this.camera.position.set(
      THREE.MathUtils.damp(this.camera.position.x, _v1.x, 10, dt),
      THREE.MathUtils.damp(this.camera.position.y, _v1.y, 8, dt),
      THREE.MathUtils.damp(this.camera.position.z, _v1.z, 10, dt),
    );

    if (this.cameraShake > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.cameraShake;
      this.camera.position.y += (Math.random() - 0.5) * this.cameraShake * 0.7;
      this.cameraShake = Math.max(0, this.cameraShake - dt * 2.4);
    }

    // Prevent chase camera from clipping below the banked road, military tarmac, or canyon terrain
    const minCamY =
      player.isPlayer && this.militaryMode === 'base'
        ? MILITARY_BASE_BOUNDS.floorY + 1.45
        : Math.max(-0.2, this.track.findNearestSample(this.camera.position, player.nearestIdx, false).surfaceY + 1.45);
    if (this.camera.position.y < minCamY) {
      this.camera.position.y = minCamY;
    }

    _v2.copy(player.pos).addScaledVector(_forward, 7.5).addScaledVector(_up, 1.25);
    this.camera.lookAt(_v2);
  }

  private updateFreeCamera(dt: number): void {
    _euler.set(this.freeCamPitch, this.freeCamYaw, 0, 'YXZ');
    _q2.setFromEuler(_euler);
    _forward.set(0, 0, -1).applyQuaternion(_q2);
    _right.set(1, 0, 0).applyQuaternion(_q2);

    const k = this.freeCamKeys;
    _v1.set(0, 0, 0);
    if (k.forward) _v1.add(_forward);
    if (k.back) _v1.sub(_forward);
    if (k.right) _v1.add(_right);
    if (k.left) _v1.sub(_right);
    if (k.up) _v1.y += 1;
    if (k.down) _v1.y -= 1;
    if (_v1.lengthSq() > 0) _v1.normalize().multiplyScalar(this.freeCamSpeed);

    // Fixed substeps keep the flight identical at any frame rate. There is no
    // position, height, track or world limit: the camera can cross the whole map.
    let remaining = Math.min(Math.max(dt, 0), 0.25);
    while (remaining > 0) {
      const step = Math.min(remaining, 1 / 60);
      remaining -= step;
      this.freeCamVel.x = THREE.MathUtils.damp(this.freeCamVel.x, _v1.x, 9, step);
      this.freeCamVel.y = THREE.MathUtils.damp(this.freeCamVel.y, _v1.y, 9, step);
      this.freeCamVel.z = THREE.MathUtils.damp(this.freeCamVel.z, _v1.z, 9, step);
      this.freeCamPos.addScaledVector(this.freeCamVel, step);
    }

    this.camera.position.copy(this.freeCamPos);
    this.camera.rotation.set(this.freeCamPitch, this.freeCamYaw, 0, 'YXZ');
    this.setCameraFov(70, 6, dt);
  }

  private updateSpectatorHeliCamera(target: RacerEntity, dt: number): void {
    this.setCameraFov(58, 6, dt);

    _forward.set(0, 0, -1).applyQuaternion(target.quat);
    _v1.copy(target.pos).addScaledVector(_forward, -16);
    _v1.y += 18;

    this.camera.position.set(
      THREE.MathUtils.damp(this.camera.position.x, _v1.x, 5.5, dt),
      THREE.MathUtils.damp(this.camera.position.y, _v1.y, 5.0, dt),
      THREE.MathUtils.damp(this.camera.position.z, _v1.z, 5.5, dt),
    );

    _v2.copy(target.pos).addScaledVector(_forward, 6);
    _v2.y += 1.2;
    this.camera.lookAt(_v2);
  }

  private updateJetCamera(dt: number): void {
    const afterburner = this.jetSpeed > 88;
    const targetFov = afterburner ? 84 : 68 + Math.min(8, ((this.jetSpeed - 34) / 90) * 8);
    this.setCameraFov(targetFov, 6, dt);

    _euler.set(this.jetPitch * 0.6, this.jetYaw, 0, 'YXZ');
    _q2.setFromEuler(_euler);
    _forward.set(0, 0, -1).applyQuaternion(_q2).normalize();
    _up.set(0, 1, 0);

    const distBack = afterburner ? 18.5 : 16.2;
    const heightUp = 5.4;
    _v1.copy(this.jetPos).addScaledVector(_forward, -distBack).addScaledVector(_up, heightUp);

    this.camera.position.set(
      THREE.MathUtils.damp(this.camera.position.x, _v1.x, 8.5, dt),
      THREE.MathUtils.damp(this.camera.position.y, _v1.y, 7.5, dt),
      THREE.MathUtils.damp(this.camera.position.z, _v1.z, 8.5, dt),
    );

    if (this.cameraShake > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.cameraShake;
      this.camera.position.y += (Math.random() - 0.5) * this.cameraShake * 0.7;
      this.cameraShake = Math.max(0, this.cameraShake - dt * 2.4);
    }

    if (this.camera.position.y < 6.0) {
      this.camera.position.y = 6.0;
    }

    _v2.copy(this.jetPos).addScaledVector(_forward, 24);
    _v2.y -= 1.8;
    this.camera.lookAt(_v2);
  }

  private enforceMapContainment(r: RacerEntity, dt: number): void {
    const body = r.body!;
    body.angularVelocity.set(0, 0, 0);

    // Fort Helios Military Base plateau containment with arcade wall-glide & anti-wedge deflection
    if (r.isPlayer && this.militaryMode === 'base') {
      let wallNx = 0;
      let wallNz = 0;

      if (body.position.x < MILITARY_BASE_BOUNDS.minX) {
        body.position.x = MILITARY_BASE_BOUNDS.minX + 0.18;
        if (body.velocity.x < 0) body.velocity.x = Math.max(2.4, Math.abs(body.velocity.x) * 0.25);
        wallNx = 1;
      } else if (body.position.x > MILITARY_BASE_BOUNDS.maxX) {
        body.position.x = MILITARY_BASE_BOUNDS.maxX - 0.18;
        if (body.velocity.x > 0) body.velocity.x = -Math.max(2.4, Math.abs(body.velocity.x) * 0.25);
        wallNx = -1;
      }
      if (body.position.z < MILITARY_BASE_BOUNDS.minZ) {
        body.position.z = MILITARY_BASE_BOUNDS.minZ + 0.18;
        if (body.velocity.z < 0) body.velocity.z = Math.max(2.4, Math.abs(body.velocity.z) * 0.25);
        wallNz = 1;
      } else if (body.position.z > MILITARY_BASE_BOUNDS.maxZ) {
        body.position.z = MILITARY_BASE_BOUNDS.maxZ - 0.18;
        if (body.velocity.z > 0) body.velocity.z = -Math.max(2.4, Math.abs(body.velocity.z) * 0.25);
        wallNz = -1;
      }

      if (wallNx !== 0 || wallNz !== 0) {
        // Gently rotate car's nose along the perimeter tangent so it never stays pinned at 0 KM/H
        _q1.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
        _forward.set(0, 0, -1).applyQuaternion(_q1).normalize();
        const wallNormal = _v1.set(wallNx, 0, wallNz).normalize();
        const noseIntoWall = -_forward.dot(wallNormal);
        if (noseIntoWall > 0.08) {
          // Pick tangent direction aligned with current forward vector
          _v2.set(-wallNormal.z, 0, wallNormal.x);
          if (_v2.dot(_forward) < 0) _v2.negate();
          _v2.addScaledVector(wallNormal, 0.28).normalize();
          _up.set(0, 1, 0);
          _right.crossVectors(_v2, _up).normalize();
          _v3.crossVectors(_up, _right).normalize();
          _m1.makeBasis(_right, _up, _v3.negate());
          _q2.setFromRotationMatrix(_m1);
          _q1.slerp(_q2, noseIntoWall > 0.5 ? 0.28 : 0.16).normalize();
          body.quaternion.set(_q1.x, _q1.y, _q1.z, _q1.w);
        }
      }

      const baseFloorY = MILITARY_BASE_BOUNDS.floorY + 0.42;
      if (body.position.y < baseFloorY) {
        body.position.y = baseFloorY;
        if (body.velocity.y < 0) body.velocity.y = 0;
      }
      return;
    }

    _v1.set(body.position.x, body.position.y, body.position.z);
    const nearest = this.track.findNearestSample(_v1, r.nearestIdx);
    r.nearestIdx = nearest.index;
    const trackRight = nearest.right;

    // 1. Arcade Wall-Glide Containment (keeps car inside neon barriers & auto-guides nose cleanly around curves)
    const maxLat = TRACK_HALF_WIDTH - 1.45;
    let effectiveLat = nearest.lateralOffset;
    if (Math.abs(effectiveLat) > maxLat) {
      const sign = Math.sign(effectiveLat);
      const pushIn = Math.abs(effectiveLat) - maxLat + 0.22;
      body.position.x -= trackRight.x * sign * pushIn;
      body.position.z -= trackRight.z * sign * pushIn;
      effectiveLat = sign * (maxLat - 0.22);

      const trackTan = nearest.tangent;
      const vn = body.velocity.x * trackRight.x + body.velocity.z * trackRight.z;
      const vTan = body.velocity.x * trackTan.x + body.velocity.z * trackTan.z;
      if (vn * sign > 0) {
        // Redirect impact along the curve tangent but keep most of the speed:
        // discarding the normal component used to kill ~90% of velocity when
        // the nose pointed into the rail, wedging the car at crawl speed.
        const speed = Math.hypot(body.velocity.x, body.velocity.z);
        const keptTan = Math.sign(vTan || 1) * Math.max(Math.abs(vTan) * 0.98, speed * 0.72);
        const inwardKick = Math.min(9, Math.max(3.5, Math.abs(vn) * 0.32));
        body.velocity.x = trackTan.x * keptTan - trackRight.x * sign * inwardKick;
        body.velocity.z = trackTan.z * keptTan - trackRight.z * sign * inwardKick;
        if (r.isPlayer && Math.abs(vn) > 7) {
          this.cameraShake = Math.max(this.cameraShake, 0.24);
          this.effects.spawnBurst(r.pos, 7, 0x00e5ff, 6, 0.3, 0.7);
        }
      }

      // Smoothly guide car's nose away from the barrier toward the curve tangent so it never wedges in a turn
      _q1.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
      _forward.set(0, 0, -1).applyQuaternion(_q1).normalize();
      const noseIntoWall = _forward.dot(trackRight) * sign;
      if (noseIntoWall > 0.04) {
        const travelSign = _forward.dot(trackTan) >= -0.25 ? 1 : -1;
        _v2.copy(trackTan).multiplyScalar(travelSign).addScaledVector(trackRight, -sign * 0.14).normalize();
        _up.copy(nearest.up).normalize();
        _right.crossVectors(_v2, _up).normalize();
        _v3.crossVectors(_up, _right).normalize();
        _m1.makeBasis(_right, _up, _v3.negate());
        _q2.setFromRotationMatrix(_m1);
        const alignRate = 1 - Math.exp(-(noseIntoWall > 0.45 ? 14 : 7) * Math.max(dt, 0.001));
        _q1.slerp(_q2, alignRate).normalize();
        body.quaternion.set(_q1.x, _q1.y, _q1.z, _q1.w);
      }
    }

    // Anti-wedge rescue: crawling along the rail under throttle means the
    // car is stuck against the barrier; free it along the tangent.
    {
      const speedNow = Math.hypot(body.velocity.x, body.velocity.z);
      const throttleOn = r.isPlayer
        ? this.input.forward || (this.input.joystickActive && this.input.joystickThrottle > 0.15)
        : true;
      if (Math.abs(effectiveLat) > maxLat - 0.35 && speedNow < 8 && throttleOn && !r.finished) {
        r.wedgeTimer = (r.wedgeTimer ?? 0) + dt;
        if (r.wedgeTimer > 0.6) {
          const sign = Math.sign(effectiveLat) || 1;
          const trackTan = nearest.tangent;
          body.velocity.x = trackTan.x * 14 - trackRight.x * sign * 4;
          body.velocity.z = trackTan.z * 14 - trackRight.z * sign * 4;
          _q1.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
          _v2.copy(trackTan).addScaledVector(trackRight, -sign * 0.14).normalize();
          _up.copy(nearest.up).normalize();
          _right.crossVectors(_v2, _up).normalize();
          _v3.crossVectors(_up, _right).normalize();
          _m1.makeBasis(_right, _up, _v3.negate());
          _q2.setFromRotationMatrix(_m1);
          _q1.slerp(_q2, 0.6).normalize();
          body.quaternion.set(_q1.x, _q1.y, _q1.z, _q1.w);
          r.wedgeTimer = 0;
        }
      } else {
        r.wedgeTimer = 0;
      }
    }

    // Exact banked road height at the clamped lateral offset
    const bankedFloorY = nearest.centerPoint.y + trackRight.y * effectiveLat;

    // 2. Solid Ramp Containment (rides smoothly on top, blocks clipping through sides/rear wall)
    let minFloorY = bankedFloorY + 0.42;
    for (const ramp of this.track.ramps) {
      _v2.set(
        body.position.x - ramp.position.x,
        body.position.y - ramp.position.y,
        body.position.z - ramp.position.z,
      );
      const along = _v2.dot(ramp.tangent);
      const across = _v2.dot(ramp.right);

      const halfLen = ramp.length * 0.5 + 1.4;
      const halfW = ramp.width * 0.5 + 1.05;
      if (Math.abs(along) < halfLen && Math.abs(across) < halfW) {
        const frac = THREE.MathUtils.clamp((along + ramp.length * 0.5) / ramp.length, 0, 1);
        const rampTopY =
          ramp.position.y +
          ramp.tangent.y * along +
          ramp.right.y * across +
          ramp.up.y * (frac * ramp.height);
        if (body.position.y >= rampTopY - 0.5) {
          minFloorY = Math.max(minFloorY, rampTopY + 0.42);
        } else {
          // Car collided with solid side or tall rear face of ramp: push outside ramp volume
          const penSide = halfW - Math.abs(across);
          const penRear = halfLen - along;
          if (penRear < penSide && along > 0) {
            body.position.x += ramp.tangent.x * penRear;
            body.position.z += ramp.tangent.z * penRear;
            const vAlong = body.velocity.x * ramp.tangent.x + body.velocity.z * ramp.tangent.z;
            if (vAlong < 0) {
              body.velocity.x -= ramp.tangent.x * vAlong * 1.2;
              body.velocity.z -= ramp.tangent.z * vAlong * 1.2;
            }
          } else {
            const sideSign = across >= 0 ? 1 : -1;
            body.position.x += ramp.right.x * sideSign * penSide;
            body.position.z += ramp.right.z * sideSign * penSide;
            const vSide = body.velocity.x * ramp.right.x + body.velocity.z * ramp.right.z;
            if (vSide * sideSign < 0) {
              body.velocity.x -= ramp.right.x * vSide * 1.2;
              body.velocity.z -= ramp.right.z * vSide * 1.2;
            }
          }
        }
      }
    }

    // 3. Strict Banked Road & Terrain Floor Clamp (never fall or clip below road/ground)
    if (body.position.y < minFloorY) {
      body.position.y = minFloorY;
      if (body.velocity.y < 0) body.velocity.y = 0;
    }
  }

  private enforceCarSeparation(): void {
    const minDist = 2.35;
    const minDistSq = minDist * minDist;
    for (let i = 0; i < this.racers.length; i++) {
      const a = this.racers[i];
      if (!a.body || a.eliminated || a.phaseWarpTimer > 0 || (a.isPlayer && this.militaryMode === 'jet')) continue;
      for (let j = i + 1; j < this.racers.length; j++) {
        const b = this.racers[j];
        if (b.eliminated || b.phaseWarpTimer > 0 || (b.isPlayer && this.militaryMode === 'jet') || b.vehicleMode === 'jet') continue;
        const bx = b.body ? b.body.position.x : b.pos.x;
        const by = b.body ? b.body.position.y : b.pos.y + 0.42;
        const bz = b.body ? b.body.position.z : b.pos.z;
        if (Math.abs(a.body.position.y - by) > 1.8) continue;

        const dx = bx - a.body.position.x;
        const dz = bz - a.body.position.z;
        const dSq = dx * dx + dz * dz;
        if (dSq > 0.0001 && dSq < minDistSq) {
          const d = Math.sqrt(dSq);
          const nx = dx / d;
          const nz = dz / d;
          const overlap = (minDist - d) * 0.5;
          if (b.body) {
            a.body.position.x -= nx * overlap;
            a.body.position.z -= nz * overlap;
            b.body.position.x += nx * overlap;
            b.body.position.z += nz * overlap;
          } else {
            a.body.position.x -= nx * overlap * 2;
            a.body.position.z -= nz * overlap * 2;
          }
        }
      }
    }
  }

  private finishRace(player: RacerEntity): void {
    this.mode = 'finished';
    this.exitFreeCamera();
    soundFX.stopEngineLoop();
    soundFX.playPowerUpChime();

    // Sort racers by finished time first, non-eliminated before eliminated, then totalProgress
    const sorted = [...this.racers].sort((a, b) => {
      if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
      if (a.finished && b.finished) return (a.finishTimeMs ?? 0) - (b.finishTimeMs ?? 0);
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });

    const standings: PodiumEntry[] = sorted.map((r, idx) => {
      const place = idx + 1;
      const baseReward = PODIUM_REWARDS[idx] ?? applyCreditEarnRate(50);
      const totalReward = r.isPlayer ? baseReward + this.raceCoinsEarned : baseReward;
      return {
        id: r.id,
        name: r.name,
        isBot: r.isBot,
        place,
        paintColor: r.paintColor,
        carModel: r.carModel,
        finishTimeMs: r.finishTimeMs,
        bestLapMs: r.bestLapMs,
        rewardCoins: totalReward,
      };
    });

    const playerStanding = standings.find((s) => s.id === player.id);

    // Finalize recorded post-race replay
    const finalElapsedMs = Math.max(0, Date.now() - this.raceStartTimeMs);
    if (this.replayFrames.length === 0) {
      this.captureReplayKeyframe(0);
    }
    this.captureReplayKeyframe(Math.max(finalElapsedMs, (this.replayFrames[this.replayFrames.length - 1]?.t ?? 0) + 50));
    const focusMeta =
      this.replayRacersMeta.find((m) => m.id === this.replayRecorderFocusId) ?? this.replayRacersMeta[0];
    this.lastFinishedReplay =
      this.replayFrames.length >= 2 && this.replayRacersMeta.length > 0
        ? {
            version: 1,
            mapId: this.currentMapId,
            trackName: this.track.config.name,
            recordedAt: new Date().toISOString(),
            playerName: this.replayRecorderName,
            focusRacerId: focusMeta?.id ?? player.id,
            durationMs: this.replayFrames[this.replayFrames.length - 1].t,
            bestLapMs: player.bestLapMs,
            standings,
            racers: this.replayRacersMeta,
            frames: this.replayFrames,
          }
        : null;

    const missionStats: RaceMissionStats = {
      place: playerStanding?.place ?? Math.max(1, this.racers.length),
      coinsCollected: this.raceCoinsEarned,
      powerUpsUsed: this.powerUpsUsed,
      combatHits: this.combatHits,
      driftBoosts: this.driftBoosts,
      boostPadsHit: this.boostPadsHit,
      lapsCompleted: this.lapsCompleted,
    };
    this.callbacks.onRaceFinished(
      standings,
      playerStanding?.rewardCoins ?? applyCreditEarnRate(150),
      player.bestLapMs,
      missionStats,
    );
  }

  private serializeRacer(r: RacerEntity): RacerNetState {
    return {
      id: r.id,
      name: r.name,
      isBot: r.isBot,
      carModel: r.carModel,
      paintColor: r.paintColor,
      customization: r.customization,
      gridSlot: r.gridSlot,
      pos: { x: r.pos.x, y: r.pos.y, z: r.pos.z },
      quat: { x: r.quat.x, y: r.quat.y, z: r.quat.z, w: r.quat.w },
      vel: r.body
        ? { x: r.body.velocity.x, y: r.body.velocity.y, z: r.body.velocity.z }
        : { x: r.vel.x, y: r.vel.y, z: r.vel.z },
      speed: r.speed,
      steerAngle: r.steerAngle,
      lap: r.lap,
      checkpoint: r.checkpoint,
      totalProgress: r.totalProgress,
      activePowerUp: r.activePowerUp,
      shieldActive: r.shieldTimer > 0,
      nitroActive: r.nitroTimer > 0,
      phaseWarpActive: r.phaseWarpTimer > 0,
      spinning: r.spinTimer > 0,
      empSlowed: r.empSlowTimer > 0,
      eliminated: r.eliminated,
      finished: r.finished,
      finishTimeMs: r.finishTimeMs,
      bestLapMs: r.bestLapMs,
      vehicleMode: r.vehicleMode,
    };
  }

  private updatePlayerEngineAudio(player: RacerEntity, dt: number, raceActive: boolean): void {
    const throttleLoad = this.input.forward
      ? 1
      : this.input.joystickActive && this.input.joystickThrottle > 0.08
        ? Math.min(1, this.input.joystickThrottle)
        : 0;

    if (this.militaryMode === 'jet') {
      const jetRpm = THREE.MathUtils.clamp((this.jetSpeed - 28) / 96, 0.25, 1.15);
      this.playerRpmRatio = THREE.MathUtils.damp(this.playerRpmRatio, jetRpm, 8, dt);
      this.playerGear = Math.max(1, Math.min(6, Math.ceil(this.playerRpmRatio * 6)));
      soundFX.updateEngine(this.playerRpmRatio, false, this.jetSpeed > 88, throttleLoad, this.playerGear, true);
      return;
    }

    if (!raceActive) {
      this.playerGear = 1;
      const revTarget = throttleLoad > 0.08 ? 0.2 + throttleLoad * 0.7 : 0.14;
      const limiterFlutter =
        throttleLoad > 0.75 && this.playerRpmRatio > 0.78 ? Math.sin(this.elapsed * 34) * 0.032 : 0;
      const rate = throttleLoad > 0.08 ? 10 : 5.5;
      this.playerRpmRatio = THREE.MathUtils.clamp(
        THREE.MathUtils.damp(this.playerRpmRatio, revTarget + limiterFlutter, rate, dt),
        0.12,
        1.0,
      );
      soundFX.updateEngine(this.playerRpmRatio, false, false, throttleLoad, 1);
      return;
    }

    const speedFrac = Math.min(1.22, Math.abs(player.speed) / Math.max(1, player.stats.maxSpeed));
    const gearEdges = [0, 0.21, 0.38, 0.55, 0.72, 0.88, 1.3];
    let nextGear = 1;
    for (let g = 1; g <= 6; g++) {
      if (speedFrac >= gearEdges[g - 1]) {
        nextGear = g;
      }
    }

    const prevGear = this.playerGear;
    if (nextGear > prevGear && throttleLoad > 0.18 && player.grounded) {
      soundFX.playGearShift(nextGear);
      // Brief RPM drop on sequential upshift for authentic rev climb
      this.playerRpmRatio = Math.max(0.36, this.playerRpmRatio - 0.22);
    }
    this.playerGear = nextGear;

    const bandMin = gearEdges[nextGear - 1];
    const bandMax = gearEdges[nextGear];
    const inGearFrac = THREE.MathUtils.clamp((speedFrac - bandMin) / Math.max(0.08, bandMax - bandMin), 0, 1);

    let targetRpm: number;
    if (speedFrac < 0.04) {
      targetRpm = 0.14 + throttleLoad * 0.44;
    } else {
      targetRpm =
        0.28 +
        inGearFrac * 0.66 +
        throttleLoad * 0.09 +
        (player.nitroTimer > 0 ? 0.15 : 0) +
        (player.isDrifting ? 0.05 : 0);
    }

    const dampRate = targetRpm > this.playerRpmRatio ? 11.5 : 6.0;
    this.playerRpmRatio = THREE.MathUtils.clamp(
      THREE.MathUtils.damp(this.playerRpmRatio, targetRpm, dampRate, dt),
      0.12,
      1.18,
    );

    soundFX.updateEngine(
      this.playerRpmRatio,
      player.isDrifting && player.grounded && player.speed > 16,
      player.nitroTimer > 0,
      throttleLoad,
      this.playerGear,
    );
  }

  private emitHudSnapshot(
    player: RacerEntity,
    nowMs: number,
    countdownText: string | null,
    countdownActive: boolean,
  ): void {
    const sorted = this.hudSortedScratch;
    sorted.length = 0;
    for (const racer of this.racers) sorted.push(racer);
    sorted.sort((a, b) => {
      if (a.finished && b.finished) return (a.finishTimeMs ?? 0) - (b.finishTimeMs ?? 0);
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });
    const position = Math.max(1, sorted.findIndex((r) => r.id === player.id) + 1);

    const speedKmh = Math.round(Math.abs(player.speed) * 3.6);
    const rpmRatio = THREE.MathUtils.clamp(this.playerRpmRatio, 0, 1);
    const gear = this.playerGear;

    // Wrong way detection (disabled while exploring Military Base, flying Fighter Jet, or Spectating)
    const activeMilitaryMode = !this.isSpectating && player.isPlayer ? this.militaryMode : 'none';
    const s = this.track.samples[player.nearestIdx];
    _forward.set(0, 0, -1).applyQuaternion(player.quat);
    const wrongWay = activeMilitaryMode === 'none' && !this.isSpectating && player.speed > 10 && _forward.dot(s.tangent) < -0.35;

    const lockedTarget = activeMilitaryMode !== 'none' ? this.findMilitaryRocketTarget(player) : null;
    const nearParkedJet =
      activeMilitaryMode === 'base' && player.pos.distanceTo(this.militaryBase.parkedJetPos) < 15;
    const altitudeM = activeMilitaryMode === 'jet' ? Math.max(0, Math.round(this.jetPos.y)) : 0;

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const floatingPopups = this.popups
      .map((p) => {
        _projVec.copy(p.worldPos).project(this.camera);
        if (_projVec.z > 1) return null;
        return {
          id: p.id,
          text: p.text,
          color: p.color,
          x: (_projVec.x * 0.5 + 0.5) * w,
          y: (-_projVec.y * 0.5 + 0.5) * h,
          opacity: Math.min(1, p.life / (p.maxLife * 0.4)),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const driftTier: 0 | 1 | 2 | 3 =
      player.driftCharge >= 1 ? 3 : player.driftCharge >= 0.7 ? 2 : player.driftCharge >= 0.35 ? 1 : 0;

    // Incoming Threat Detection + Beep cue
    let incomingThreat: 'missile' | 'ion_strike' | null = null;
    if (this.ionStrikes.some((st) => st.targetId === player.id || st.pos.distanceTo(player.pos) < 12)) {
      incomingThreat = 'ion_strike';
    } else if (this.missiles.some((m) => m.targetId === player.id && m.pos.distanceTo(player.pos) < 95)) {
      incomingThreat = 'missile';
    }
    if (incomingThreat && this.threatBeepCooldown <= 0 && !this.isSpectating) {
      this.threatBeepCooldown = 0.72;
      soundFX.playThreatBeep();
    }

    // Time Trial Ghost Delta calculation
    let ghostDeltaMs: number | null = null;
    if (this.gameMode === 'time_trial' && this.ghostRig && this.ghostFrames && this.ghostFrames.length >= 2) {
      const ghostSample = this.track.findNearestSample(this.ghostRig.root.position);
      let progDiff = player.nearestIdx / TRACK_SAMPLES - ghostSample.index / TRACK_SAMPLES;
      if (progDiff > 0.5) progDiff -= 1;
      if (progDiff < -0.5) progDiff += 1;
      const estLapMs = this.ghostFrames[this.ghostFrames.length - 1].t || 42000;
      ghostDeltaMs = Math.round(-progDiff * estLapMs);
    }

    this.callbacks.onHudUpdate({
      speedKmh,
      rpmRatio,
      gear,
      position,
      totalRacers: this.racers.length,
      lap: player.lap,
      totalLaps: TOTAL_LAPS,
      raceTimeMs: Math.max(0, nowMs - this.raceStartTimeMs),
      currentLapMs: Math.max(0, nowMs - player.lapStartTimeMs),
      bestLapMs: player.bestLapMs,
      activePowerUp: player.activePowerUp,
      shieldTimer: player.shieldTimer,
      maxShieldTimer: player.stats.shieldDuration,
      nitroTimer: player.nitroTimer,
      driftCharge: Math.min(1, player.driftCharge),
      driftTier,
      driftChain: player.driftChain,
      driftChainWindow: player.driftChainTimer,
      slipstreamRatio: player.slipstreamRatio,
      incomingThreat,
      gameMode: this.gameMode,
      knockoutNextElimSec:
        this.gameMode === 'knockout' && !this.isTrackWait
          ? Math.max(0, Math.ceil(this.knockoutTimer))
          : null,
      isEliminated: player.eliminated,
      ghostDeltaMs,
      cupRound: this.gameMode === 'cup' ? this.cupRound : undefined,
      cupTotalRounds: this.gameMode === 'cup' ? this.cupTotalRounds : undefined,
      isDrifting: player.isDrifting,
      countdownText,
      wrongWay,
      raceCoinsEarned: this.raceCoinsEarned,
      combatHits: this.combatHits,
      bannerText: this.bannerText,
      bannerTone: this.bannerTone,
      militaryMode: activeMilitaryMode,
      altitudeM,
      rocketReady: this.rocketCooldown <= 0,
      lockedTargetName: lockedTarget?.name ?? null,
      nearParkedJet,
      reversedTimer: player.reverseTimer,
      frozenTimer: player.freezeTimer,
      moonGravity: this.moonGravity,
      isSpectating: this.isSpectating,
      freeCam: this.freeCamActive,
      freeCamSpeed: Math.round(this.freeCamSpeed),
      isTrackWait: this.isTrackWait,
      spectatorOnly: this.spectatorOnly,
      spectateTargetId: this.isSpectating ? player.id : null,
      spectateTargetName: this.isSpectating ? player.name : null,
      spectateCamMode: this.spectateCamMode,
      countdownActive,
      trollRacers: (() => {
        const key = this.racers.map((r) => `${r.id}:${r.name}:${r.paintColor}`).join('|');
        if (key !== this.cachedTrollRacersKey) {
          this.cachedTrollRacersKey = key;
          this.cachedTrollRacers = this.racers.map((r) => ({
            id: r.id,
            name: r.name,
            color: r.paintColor,
            isPlayer: r.isPlayer,
            isBot: r.isBot,
          }));
        }
        return this.cachedTrollRacers;
      })(),
      minimapRacers: sorted.map((r, idx) => {
        if (r.isPlayer && this.militaryMode === 'jet') {
          _forward.set(-Math.sin(this.jetYaw), 0, -Math.cos(this.jetYaw));
        } else {
          _forward.set(0, 0, -1).applyQuaternion(r.quat);
        }
        const headingDeg = Math.round((Math.atan2(_forward.x, -_forward.z) * 180) / Math.PI);
        return {
          id: r.id,
          name: r.name,
          x: r.pos.x,
          z: r.pos.z,
          headingDeg,
          position: idx + 1,
          lap: r.lap,
          isPlayer: r.isPlayer,
          isBot: r.isBot,
          color: r.paintColor,
          isJet: r.vehicleMode === 'jet',
          finished: r.finished,
        };
      }),
      minimapMissiles: this.missiles.map((m) => ({ x: m.pos.x, z: m.pos.z })),
      floatingPopups,
    });
  }

  public getMinimapPath(): Array<{ x: number; z: number }> {
    return this.track.minimapPath;
  }

  public getLastReplay(): RaceReplayData | null {
    return this.lastFinishedReplay;
  }

  public isReplayActive(): boolean {
    return this.mode === 'replay';
  }

  private captureReplayKeyframe(timeMs: number): void {
    const rMap: Record<string, ReplayRacerSample> = {};
    const r3 = (n: number) => Math.round(n * 1000) / 1000;
    const r1 = (n: number) => Math.round(n * 10) / 10;

    for (const r of this.racers) {
      const isJet = r.vehicleMode === 'jet';
      let fl = 0;
      if (r.nitroTimer > 0) fl |= 1;
      if (r.shieldTimer > 0) fl |= 2;
      if (r.isDrifting) fl |= 4;
      if (r.spinTimer > 0) fl |= 8;
      if (isJet) fl |= 16;

      const sample: ReplayRacerSample = {
        p: [r3(r.pos.x), r3(r.pos.y), r3(r.pos.z)],
        q: [r3(r.quat.x), r3(r.quat.y), r3(r.quat.z), r3(r.quat.w)],
        s: r1(r.speed),
        st: r3(r.steerAngle),
        lap: r.lap,
        prog: r3(r.totalProgress),
        fl,
      };
      if (Math.abs(r.currentScale - 1) > 0.04) {
        sample.sc = r3(r.currentScale);
      }
      rMap[r.id] = sample;
    }

    this.replayFrames.push({
      t: Math.round(timeMs),
      r: rMap,
    });
  }

  public startReplay(replay: RaceReplayData): void {
    if (replay.mapId) {
      this.setTrackMap(replay.mapId);
    }
    this.clearReplayEntities();
    this.clearRaceEntities();
    if (this.titleCarRig) {
      this.scene.remove(this.titleCarRig.root);
      this.titleCarRig.dispose();
      this.titleCarRig = null;
    }
    soundFX.stopEngineLoop();
    this.titleCarKey = '';

    this.mode = 'replay';
    this.activeReplay = replay;
    this.replayPlaying = true;
    this.replayTimeMs = 0;
    this.replaySpeed = 1;
    this.replayCameraAngle = 'chase';
    this.replayFocusId = replay.racers.some((r) => r.id === replay.focusRacerId)
      ? replay.focusRacerId
      : replay.racers[0].id;
    this.replayOrbitYaw = 0.65;
    this.replayCinematicValid = false;
    this.replayHudAccum = 1;

    for (const meta of replay.racers) {
      const rig = buildCarRig({
        carModel: meta.carModel,
        paintColor: meta.paintColor,
        upgrades: meta.upgrades,
        realistic: !this.isSoftwareGl,
        isSoftwareGl: this.isSoftwareGl,
        contactShadowMap: this.textures.contactShadowMap,
      });
      const grid = this.track.getGridTransform(meta.gridSlot);
      rig.root.position.copy(grid.position);
      rig.root.quaternion.copy(grid.quaternion);
      this.scene.add(rig.root);

      this.replayEntities.set(meta.id, {
        meta,
        rig,
        jetRig: null,
        pos: grid.position.clone(),
        quat: grid.quaternion.clone(),
        speed: 0,
        steerAngle: 0,
        lap: 1,
        prog: 0,
        nitro: false,
        shield: false,
        drifting: false,
        spinning: false,
        isJet: false,
        scale: 1,
        skidAccum: 0,
      });
    }

    this.evaluateReplayAtTime(0, 0.016);
    const focusEnt = this.replayEntities.get(this.replayFocusId) ?? Array.from(this.replayEntities.values())[0];
    if (focusEnt) {
      _forward.set(0, 0, -1).applyQuaternion(focusEnt.quat);
      this.camera.position.copy(focusEnt.pos).addScaledVector(_forward, -8.8);
      this.camera.position.y += 3.8;
      _v2.copy(focusEnt.pos).addScaledVector(_forward, 7.0);
      _v2.y += 1.2;
      this.camera.lookAt(_v2);
    }
    this.emitReplayHudSnapshot();
  }

  public stopReplay(profile: PlayerProfile): void {
    this.clearReplayEntities();
    this.setTitleShowcase(profile);
  }

  public setReplayPlaying(playing: boolean): void {
    if (this.mode !== 'replay' || !this.activeReplay) return;
    if (playing && this.replayTimeMs >= Math.max(0, this.activeReplay.durationMs - 40)) {
      this.replayTimeMs = 0;
      this.replayCinematicValid = false;
    }
    this.replayPlaying = playing;
    this.emitReplayHudSnapshot();
  }

  public seekReplay(timeMs: number): void {
    if (this.mode !== 'replay' || !this.activeReplay) return;
    this.replayTimeMs = THREE.MathUtils.clamp(timeMs, 0, this.activeReplay.durationMs);
    this.replayCinematicValid = false;
    this.evaluateReplayAtTime(this.replayTimeMs, 0.016);
    this.updateReplayCamera(0.12);
    this.emitReplayHudSnapshot();
  }

  public setReplaySpeed(speed: 0.5 | 1 | 2 | 4): void {
    this.replaySpeed = speed;
    if (this.mode === 'replay') {
      this.emitReplayHudSnapshot();
    }
  }

  public setReplayCameraAngle(angle: ReplayCameraAngle): void {
    this.replayCameraAngle = angle;
    if (angle === 'cinematic') {
      this.replayCinematicValid = false;
    }
    if (this.mode === 'replay') {
      this.updateReplayCamera(0.18);
      this.emitReplayHudSnapshot();
    }
  }

  public setReplayFocusRacer(racerId: string): void {
    if (!this.replayEntities.has(racerId)) return;
    this.replayFocusId = racerId;
    this.replayCinematicValid = false;
    if (this.mode === 'replay') {
      this.updateReplayCamera(0.18);
      this.emitReplayHudSnapshot();
    }
  }

  public adjustReplayOrbitYaw(deltaRad: number): void {
    this.replayOrbitYaw += deltaRad;
  }

  private clearReplayEntities(): void {
    const wasReplay = this.mode === 'replay' || this.activeReplay !== null;
    for (const ent of this.replayEntities.values()) {
      this.scene.remove(ent.rig.root);
      ent.rig.dispose();
      if (ent.jetRig) {
        this.scene.remove(ent.jetRig.root);
        ent.jetRig.dispose();
      }
    }
    this.replayEntities.clear();
    this.activeReplay = null;
    this.replayPlaying = false;
    this.replayTimeMs = 0;
    this.replayCinematicValid = false;

    if (wasReplay) {
      this.callbacks.onReplayUpdate?.({
        active: false,
        playing: false,
        currentTimeMs: 0,
        durationMs: 0,
        speedMultiplier: 1,
        cameraAngle: 'chase',
        focusRacerId: '',
        focusRacerName: '',
        speedKmh: 0,
        lap: 1,
        position: 1,
        totalRacers: 0,
        racers: [],
      });
    }
  }

  private stepReplay(dt: number): void {
    if (!this.activeReplay) return;

    this.track.updateDynamicProps(dt, this.elapsed);
    this.militaryBase.update(dt, this.elapsed);
    this.effects.update(dt);

    if (this.replayPlaying) {
      this.replayTimeMs += dt * 1000 * this.replaySpeed;
      if (this.replayTimeMs >= this.activeReplay.durationMs) {
        this.replayTimeMs = this.activeReplay.durationMs;
        this.replayPlaying = false;
        this.replayHudAccum = 1;
      }
    }

    const animDt = this.replayPlaying ? dt * this.replaySpeed : dt * 0.25;
    this.evaluateReplayAtTime(this.replayTimeMs, animDt);
    this.updateReplayCamera(dt);

    this.replayHudAccum += dt;
    if (this.replayHudAccum >= 0.05) {
      this.replayHudAccum = 0;
      this.emitReplayHudSnapshot();
    }
  }

  private evaluateReplayAtTime(timeMs: number, animDt: number): void {
    const replay = this.activeReplay;
    if (!replay || replay.frames.length === 0) return;

    const frames = replay.frames;
    let lo = 0;
    let hi = frames.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (frames[mid].t <= timeMs) lo = mid;
      else hi = mid;
    }

    const fA = frames[lo];
    const fB = frames[hi];
    const span = Math.max(1, fB.t - fA.t);
    const alpha = fB === fA ? 0 : THREE.MathUtils.clamp((timeMs - fA.t) / span, 0, 1);

    for (const [id, ent] of this.replayEntities.entries()) {
      const sA = fA.r[id] ?? fB.r[id];
      const sB = fB.r[id] ?? sA;
      if (!sA || !sB) continue;

      _v1.set(sA.p[0], sA.p[1], sA.p[2]);
      _v2.set(sB.p[0], sB.p[1], sB.p[2]);
      ent.pos.copy(_v1).lerp(_v2, alpha);

      _q1.set(sA.q[0], sA.q[1], sA.q[2], sA.q[3]);
      _q2.set(sB.q[0], sB.q[1], sB.q[2], sB.q[3]);
      ent.quat.copy(_q1).slerp(_q2, alpha);

      ent.speed = THREE.MathUtils.lerp(sA.s, sB.s, alpha);
      ent.steerAngle = THREE.MathUtils.lerp(sA.st, sB.st, alpha);
      ent.lap = sA.lap;
      ent.prog = THREE.MathUtils.lerp(sA.prog, sB.prog, alpha);

      const flags = alpha < 0.5 ? sA.fl : sB.fl;
      ent.nitro = (flags & 1) !== 0;
      ent.shield = (flags & 2) !== 0;
      ent.drifting = (flags & 4) !== 0;
      ent.spinning = (flags & 8) !== 0;
      ent.isJet = (flags & 16) !== 0;
      ent.scale = THREE.MathUtils.lerp(sA.sc ?? 1, sB.sc ?? 1, alpha);

      if (ent.isJet) {
        if (!ent.jetRig) {
          ent.jetRig = buildMilitaryJetRig(this.isSoftwareGl, ent.meta.paintColor);
          this.scene.add(ent.jetRig.root);
        }
        ent.rig.root.visible = false;
        ent.jetRig.root.visible = true;
        ent.jetRig.root.position.copy(ent.pos);
        ent.jetRig.root.quaternion.copy(ent.quat);
        ent.jetRig.root.scale.setScalar(ent.scale);
        _jetVisOpts.dt = animDt;
        _jetVisOpts.throttle = Math.min(1, Math.abs(ent.speed) / 100);
        _jetVisOpts.afterburner = ent.nitro || ent.speed > 85;
        _jetVisOpts.airborne = true;
        ent.jetRig.updateVisuals(_jetVisOpts);
      } else {
        if (ent.jetRig) ent.jetRig.root.visible = false;
        ent.rig.root.visible = true;
        ent.rig.root.position.copy(ent.pos);
        ent.rig.root.quaternion.copy(ent.quat);
        ent.rig.root.scale.setScalar(ent.scale);
        const pitch = ent.nitro ? 0.045 : 0;
        const roll = THREE.MathUtils.clamp(-ent.steerAngle * (ent.speed / 60) * 0.14, -0.14, 0.14);
        _visOpts.dt = animDt;
        _visOpts.speed = ent.speed;
        _visOpts.steerAngle = ent.steerAngle;
        _visOpts.pitch = pitch;
        _visOpts.roll = roll;
        _visOpts.bounceY = 0;
        _visOpts.nitroActive = ent.nitro;
        _visOpts.shieldActive = ent.shield;
        _visOpts.braking = false;
        _visOpts.spinning = ent.spinning;
        _visOpts.phaseWarpActive = false;
        ent.rig.updateVisuals(_visOpts);

        if (this.replayPlaying && ent.drifting && ent.speed > 18) {
          ent.skidAccum += animDt;
          if (ent.skidAccum >= 0.05) {
            ent.skidAccum = 0;
            _right.set(1, 0, 0).applyQuaternion(ent.quat);
            _forward.set(0, 0, -1).applyQuaternion(ent.quat);
            _v1.copy(ent.pos).addScaledVector(_forward, -1.45).addScaledVector(_right, -0.95);
            _v2.copy(ent.pos).addScaledVector(_forward, -1.45).addScaledVector(_right, 0.95);
            this.effects.spawnBurst(_v1, 1, 0x00f0ff, 4.2, 0.25, 0.6);
            this.effects.spawnBurst(_v2, 1, 0x00f0ff, 4.2, 0.25, 0.6);
          }
        }
      }
    }
  }

  private updateReplayCamera(dt: number): void {
    const target = this.replayEntities.get(this.replayFocusId) ?? Array.from(this.replayEntities.values())[0];
    if (!target) return;

    _forward.set(0, 0, -1).applyQuaternion(target.quat).normalize();
    _right.set(1, 0, 0).applyQuaternion(target.quat).normalize();
    _up.set(0, 1, 0).applyQuaternion(target.quat).normalize();

    if (this.replayCameraAngle === 'chase') {
      const targetFov = target.nitro ? 76 : 62 + Math.min(8, (Math.abs(target.speed) / 70) * 8);
      this.setCameraFov(targetFov, 7, dt);

      const distBack = target.isJet ? 15.5 : target.nitro ? 9.4 : 8.4;
      const heightUp = target.isJet ? 5.2 : 3.65;
      _v1.copy(target.pos).addScaledVector(_forward, -distBack);
      _v1.y += heightUp;
      this.camera.position.set(
        THREE.MathUtils.damp(this.camera.position.x, _v1.x, 10, dt),
        THREE.MathUtils.damp(this.camera.position.y, _v1.y, 8, dt),
        THREE.MathUtils.damp(this.camera.position.z, _v1.z, 10, dt),
      );
      if (!target.isJet) {
        const minCamY = Math.max(-0.2, this.track.findNearestSample(this.camera.position).surfaceY + 1.4);
        if (this.camera.position.y < minCamY) this.camera.position.y = minCamY;
      }
      _v2.copy(target.pos).addScaledVector(_forward, 7.5);
      _v2.y += 1.25;
      this.camera.lookAt(_v2);
      return;
    }

    if (this.replayCameraAngle === 'hood') {
      const targetFov = target.nitro ? 84 : 70 + Math.min(8, (Math.abs(target.speed) / 70) * 8);
      this.setCameraFov(targetFov, 9, dt);

      _v1.copy(target.pos).addScaledVector(_forward, 0.95).addScaledVector(_up, 1.32);
      this.camera.position.copy(_v1);
      _v2.copy(target.pos).addScaledVector(_forward, 26).addScaledVector(_up, 1.05);
      this.camera.lookAt(_v2);
      return;
    }

    if (this.replayCameraAngle === 'side') {
      this.setCameraFov(60, 7, dt);

      _v1.copy(target.pos).addScaledVector(_forward, 3.2).addScaledVector(_right, 4.4);
      _v1.y += 1.45;
      this.camera.position.set(
        THREE.MathUtils.damp(this.camera.position.x, _v1.x, 10, dt),
        THREE.MathUtils.damp(this.camera.position.y, _v1.y, 8, dt),
        THREE.MathUtils.damp(this.camera.position.z, _v1.z, 10, dt),
      );
      const minCamY = Math.max(-0.2, this.track.findNearestSample(this.camera.position).surfaceY + 1.0);
      if (this.camera.position.y < minCamY) this.camera.position.y = minCamY;
      _v2.copy(target.pos).addScaledVector(_forward, 0.6);
      _v2.y += 0.85;
      this.camera.lookAt(_v2);
      return;
    }

    if (this.replayCameraAngle === 'heli') {
      this.setCameraFov(56, 6, dt);

      _v1.copy(target.pos).addScaledVector(_forward, -16);
      _v1.y += 21;
      this.camera.position.set(
        THREE.MathUtils.damp(this.camera.position.x, _v1.x, 5.5, dt),
        THREE.MathUtils.damp(this.camera.position.y, _v1.y, 5.0, dt),
        THREE.MathUtils.damp(this.camera.position.z, _v1.z, 5.5, dt),
      );
      _v2.copy(target.pos).addScaledVector(_forward, 6);
      _v2.y += 1.2;
      this.camera.lookAt(_v2);
      return;
    }

    if (this.replayCameraAngle === 'cinematic') {
      this.setCameraFov(52, 6, dt);

      if (!this.replayCinematicValid || this.replayCinematicPos.distanceTo(target.pos) > 85) {
        const nearest = this.track.findNearestSample(target.pos);
        const aheadIdx = (nearest.index + 24) % TRACK_SAMPLES;
        const aheadSample = this.track.samples[aheadIdx];
        const side = aheadIdx % 2 === 0 ? 1 : -1;
        this.replayCinematicPos
          .copy(aheadSample.point)
          .addScaledVector(aheadSample.right, side * (TRACK_HALF_WIDTH + 6.5));
        this.replayCinematicPos.y += 7.2;
        this.replayCinematicValid = true;
      }

      this.camera.position.set(
        THREE.MathUtils.damp(this.camera.position.x, this.replayCinematicPos.x, 8, dt),
        THREE.MathUtils.damp(this.camera.position.y, this.replayCinematicPos.y, 8, dt),
        THREE.MathUtils.damp(this.camera.position.z, this.replayCinematicPos.z, 8, dt),
      );
      _v2.copy(target.pos);
      _v2.y += 0.9;
      this.camera.lookAt(_v2);
      return;
    }

    // 'orbit' 360° interactive showcase orbit camera
    this.setCameraFov(58, 6, dt);
    if (this.replayPlaying) {
      this.replayOrbitYaw += dt * 0.42;
    }
    const orbitRadius = target.isJet ? 16 : 9.2;
    const camX = target.pos.x + Math.cos(this.replayOrbitYaw) * orbitRadius;
    const camZ = target.pos.z + Math.sin(this.replayOrbitYaw) * orbitRadius;
    const camY = target.pos.y + (target.isJet ? 4.8 : 3.25);

    this.camera.position.set(
      THREE.MathUtils.damp(this.camera.position.x, camX, 9, dt),
      THREE.MathUtils.damp(this.camera.position.y, camY, 8, dt),
      THREE.MathUtils.damp(this.camera.position.z, camZ, 9, dt),
    );
    const minCamY = Math.max(-0.2, this.track.findNearestSample(this.camera.position).surfaceY + 1.15);
    if (this.camera.position.y < minCamY) this.camera.position.y = minCamY;
    _v2.copy(target.pos);
    _v2.y += 0.95;
    this.camera.lookAt(_v2);
  }

  private emitReplayHudSnapshot(): void {
    if (!this.activeReplay) return;
    const entities = Array.from(this.replayEntities.values());
    const sorted = [...entities].sort((a, b) => b.prog - a.prog);
    const focusEnt = this.replayEntities.get(this.replayFocusId) ?? entities[0];
    const posIdx = focusEnt ? sorted.findIndex((e) => e.meta.id === focusEnt.meta.id) : 0;

    this.callbacks.onReplayUpdate?.({
      active: this.mode === 'replay',
      playing: this.replayPlaying,
      currentTimeMs: Math.round(this.replayTimeMs),
      durationMs: this.activeReplay.durationMs,
      speedMultiplier: this.replaySpeed,
      cameraAngle: this.replayCameraAngle,
      focusRacerId: focusEnt?.meta.id ?? '',
      focusRacerName: focusEnt?.meta.name ?? 'RACER',
      speedKmh: focusEnt ? Math.round(Math.abs(focusEnt.speed) * 3.6) : 0,
      lap: focusEnt?.lap ?? 1,
      position: Math.max(1, posIdx + 1),
      totalRacers: entities.length,
      racers: this.activeReplay.racers.map((r) => ({
        id: r.id,
        name: r.name,
        paintColor: r.paintColor,
      })),
    });
  }

  private clearRaceEntities(): void {
    for (const r of this.racers) {
      this.scene.remove(r.rig.root);
      r.rig.dispose();
      if (r.remoteJetRig) {
        this.scene.remove(r.remoteJetRig.root);
        r.remoteJetRig.dispose();
        r.remoteJetRig = null;
      }
      if (r.body) this.world.removeBody(r.body);
    }
    this.racers = [];

    if (this.ghostRig) {
      this.scene.remove(this.ghostRig.root);
      this.ghostRig.dispose();
      this.ghostRig = null;
    }

    for (const m of this.missiles) {
      this.effects.removeMissileMesh(m.mesh);
    }
    this.missiles = [];
    for (const c of this.cryoMines) {
      this.effects.removeActorMesh(c.mesh);
    }
    this.cryoMines = [];
    for (const s of this.ionStrikes) {
      this.effects.removeActorMesh(s.beamMesh);
    }
    this.ionStrikes = [];
    this.popups = [];
  }

  private handleResize = (): void => {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  public dispose(): void {
    this.disposed = true;
    soundFX.stopEngineLoop();
    cancelAnimationFrame(this.frameId);
    this.cancelPendingFrame?.();
    this.cancelPendingFrame = null;
    window.removeEventListener('resize', this.handleResize);
    this.detachFreeCameraInput();

    this.clearReplayEntities();
    this.clearRaceEntities();
    if (this.snowPoints) {
      this.scene.remove(this.snowPoints);
      this.snowPoints.geometry.dispose();
      (this.snowPoints.material as THREE.Material).dispose();
      this.snowPoints = null;
      this.snowPositions = null;
    }
    if (this.titleCarRig) {
      this.scene.remove(this.titleCarRig.root);
      this.titleCarRig.dispose();
    }
    if (this.envTexture) {
      this.envTexture.dispose();
      this.envTexture = null;
    }
    this.scene.environment = null;
    if (this.playerJetRig) {
      this.scene.remove(this.playerJetRig.root);
      this.playerJetRig.dispose();
      this.playerJetRig = null;
    }
    this.militaryBase.dispose();
    this.track.dispose();
    this.effects.dispose();
    this.textures.dispose();
    this.cleanupGl();
    disposeRenderer(this.renderer);
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
