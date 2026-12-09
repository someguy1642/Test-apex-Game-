export type PowerUpType =
  | 'nitro'
  | 'missile'
  | 'shield'
  | 'emp'
  | 'cryo_mine'
  | 'phase_warp'
  | 'ion_strike';

export type CarModelId =
  | 'viper'
  | 'interceptor'
  | 'titan'
  | 'phantom'
  | 'volt'
  | 'valkyrie'
  | 'kurogane'
  | 'blockster'
  | 'nebula'
  | 'sleigh';

export type UpgradeKey = 'engine' | 'turbo' | 'handling' | 'armor';

export interface UpgradeLevels {
  engine: number; // 1..5
  turbo: number; // 1..5
  handling: number; // 1..5
  armor: number; // 1..5
}

export interface TuningConfig {
  gearRatio: number; // -5 (accel) .. +5 (top speed)
  suspension: number; // -5 (drift slip) .. +5 (grip)
  downforce: number; // -5 (low drag) .. +5 (cornering)
}

export type RimFinish = 'titanium' | 'bronze' | 'carbon' | 'neon';
export type LiveryPattern = 'none' | 'stripes' | 'carbon_hood' | 'two_tone';
export type TrailEffectId = 'none' | 'aurora_holiday';

export interface PlayerCustomization {
  livery: LiveryPattern;
  rimFinish: RimFinish;
  underglowColor: string;
  trailEffect?: TrailEffectId;
}

export type GameMode = 'gp' | 'knockout' | 'time_trial' | 'cup';
export type AiDifficulty = 'rookie' | 'pro' | 'ace';

export type MissionMetric =
  | 'top3'
  | 'win1'
  | 'coins'
  | 'powerups'
  | 'hits'
  | 'drifts'
  | 'boostpads'
  | 'laps';

export interface DailyMission {
  id: string;
  metric: MissionMetric;
  title: string;
  description: string;
  target: number;
  progress: number;
  rewardCoins: number;
  claimed: boolean;
}

export interface DailyMissionState {
  dateKey: string; // YYYY-MM-DD
  missions: DailyMission[];
}

export interface RaceMissionStats {
  place: number;
  coinsCollected: number;
  powerUpsUsed: number;
  combatHits: number;
  driftBoosts: number;
  boostPadsHit: number;
  lapsCompleted: number;
}

export interface LoginStreakState {
  currentStreak: number;
  longestStreak: number;
  lastLoginDateKey: string; // YYYY-MM-DD
  recentLoginDates?: string[]; // Sorted ascending YYYY-MM-DD check-in dates (max 45)
}

export type TrackMapId = 'christmas' | 'canyon' | 'voxel' | 'sakura' | 'orbital' | 'glacier' | 'foundry';

export interface PlayerProfile {
  playerName: string;
  nameChosen?: boolean;
  coins: number;
  carModel: CarModelId;
  paintColor: string;
  unlockedCars: CarModelId[];
  upgrades: UpgradeLevels;
  tuning?: TuningConfig;
  customization?: PlayerCustomization;
  unlockedTrails?: TrailEffectId[];
  wins: number;
  racesPlayed?: number;
  cupsWon?: number;
  knockoutWins?: number;
  bestLapMs: number | null;
  bestLapsByMap?: Partial<Record<TrackMapId, number>>;
  sleighSerial?: number | null;
  lastFreeSpinDateKey?: string;
  infiniteCoins?: boolean;
  dailyMissions?: DailyMissionState;
  loginStreak?: LoginStreakState;
  adventClaims?: Record<number, boolean>;
}

export interface LeaderboardEntry {
  uid: string;
  playerName: string;
  carModel: CarModelId;
  paintColor: string;
  bestLapMs: number;
  bestLapsByMap?: Partial<Record<TrackMapId, number>>;
  wins: number;
  cupsWon?: number;
  racesPlayed: number;
}

export type GiftWrapStyle = 'crimson_gold' | 'frost_emerald' | 'royal_obsidian' | 'candy_stripe';
export type GiftStatus = 'pending' | 'claimed';

export interface RacerDirectoryEntry {
  uid: string;
  playerName: string;
  carModel: CarModelId;
  paintColor: string;
  updatedAtMs?: number;
}

export interface MoneyGiftRecord {
  id: string;
  senderUid: string;
  senderName: string;
  senderColor: string;
  recipientUid: string;
  recipientName: string;
  amount: number;
  wrapStyle: GiftWrapStyle;
  message: string;
  status: GiftStatus;
  createdAtMs: number;
  claimedAtMs: number | null;
}

export interface CarModelSpec {
  id: CarModelId;
  name: string;
  tagline: string;
  cost: number;
  wheelOnly?: boolean;
  limitedTotal?: number;
  baseSpeedBonus: number;
  baseHandlingBonus: number;
  baseArmorBonus: number;
}

export interface PaintOption {
  id: string;
  name: string;
  hex: string;
  accentHex: string;
  cost?: number;
}

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface QuatTuple {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface RacerNetState {
  id: string;
  name: string;
  isBot: boolean;
  carModel: CarModelId;
  paintColor: string;
  customization?: PlayerCustomization;
  gridSlot: number;
  pos: Vec3Tuple;
  quat: QuatTuple;
  vel: Vec3Tuple;
  speed: number;
  steerAngle: number;
  lap: number;
  checkpoint: number;
  totalProgress: number;
  activePowerUp: PowerUpType | null;
  shieldActive: boolean;
  nitroActive: boolean;
  phaseWarpActive?: boolean;
  spinning: boolean;
  empSlowed: boolean;
  eliminated?: boolean;
  finished: boolean;
  finishTimeMs: number | null;
  bestLapMs: number | null;
  vehicleMode?: 'car' | 'jet';
}

export interface LobbyPlayer {
  id: string;
  name: string;
  isBot: boolean;
  isHost: boolean;
  isAdmin?: boolean;
  gridSlot: number;
  carModel: CarModelId;
  paintColor: string;
  upgrades: UpgradeLevels;
  tuning?: TuningConfig;
  customization?: PlayerCustomization;
}

export interface CupStandingRow {
  id: string;
  name: string;
  color: string;
  points: number;
}

export interface CupStatePayload {
  active: boolean;
  round: number; // 1..3
  totalRounds: number;
  mapOrder: TrackMapId[];
  standings: CupStandingRow[];
}

export interface LobbyRoomState {
  roomId: string;
  status: 'waiting' | 'racing' | 'finished';
  hostId: string | null;
  mapId?: TrackMapId;
  mode?: GameMode;
  aiDifficulty?: AiDifficulty;
  cupState?: CupStatePayload | null;
  players: LobbyPlayer[];
}

export type ArenaPhase = 'idle' | 'racing' | 'joining';

export interface ArenaParticipant {
  socketId: string;
  playerName: string;
  carModel: CarModelId;
  paintColor: string;
  upgrades: UpgradeLevels;
  tuning?: TuningConfig;
  customization?: PlayerCustomization;
  isAdmin?: boolean;
}

export interface ArenaStatePayload {
  phase: ArenaPhase;
  activeRoomId: string | null;
  mapId: TrackMapId;
  mode?: GameMode;
  aiDifficulty?: AiDifficulty;
  cupState?: CupStatePayload | null;
  activeRacersCount: number;
  activeHumanIds: string[];
  raceStartedAt: number | null;
  joinWindowEndsAt: number | null;
  joinWindowDurationMs: number;
  serverNow: number;
  nextRaceRoster: ArenaParticipant[];
  mapVotes: Record<TrackMapId, number>;
  playerMapVotes: Record<string, TrackMapId>;
  totalMapVotes: number;
}

export type OnlineScreenState = 'auth' | 'title' | 'garage' | 'track_wait' | 'playing' | 'paused' | 'podium';

export interface OnlinePlayerInfo {
  socketId: string;
  uid: string | null;
  email: string | null;
  playerName: string;
  roomId: string | null;
  roomStatus: 'waiting' | 'racing' | 'finished' | null;
  screen: OnlineScreenState;
  carModel: CarModelId;
  paintColor: string;
  coins: number;
  wins: number;
  isHost: boolean;
  isAdmin: boolean;
  isMuted: boolean;
  connectedAt: number;
}

export interface PublicOnlinePlayer {
  socketId: string;
  playerName: string;
  roomId: string | null;
  roomStatus: 'waiting' | 'racing' | 'finished' | null;
  screen: OnlineScreenState;
  carModel: CarModelId;
  paintColor: string;
  wins: number;
  isHost: boolean;
  isAdmin: boolean;
  connectedAt: number;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderColor: string;
  text: string;
  timestamp: number;
  isSystem?: boolean;
}

export type TrollActionType =
  | 'yeet'
  | 'reverse'
  | 'freeze'
  | 'oil_rain'
  | 'rocket_barrage'
  | 'tiny'
  | 'giant'
  | 'hyper_chaos'
  | 'emp_storm'
  | 'moon_gravity';

export interface TrollEventPayload {
  action: TrollActionType;
  senderId: string;
  senderName: string;
  targetId: string | 'opponents' | 'all';
  enabled?: boolean;
}

export interface PodiumEntry {
  id: string;
  name: string;
  isBot: boolean;
  place: number; // 1..4
  paintColor: string;
  carModel: CarModelId;
  finishTimeMs: number | null;
  bestLapMs: number | null;
  rewardCoins: number;
}

export interface HudSnapshot {
  speedKmh: number;
  rpmRatio: number;
  gear: number;
  position: number;
  totalRacers: number;
  lap: number;
  totalLaps: number;
  raceTimeMs: number;
  currentLapMs: number;
  bestLapMs: number | null;
  activePowerUp: PowerUpType | null;
  shieldTimer: number;
  maxShieldTimer: number;
  nitroTimer: number;
  driftCharge: number; // 0..1
  driftTier: 0 | 1 | 2 | 3;
  driftChain?: number;
  driftChainWindow?: number;
  slipstreamRatio?: number;
  incomingThreat?: 'missile' | 'ion_strike' | null;
  gameMode?: GameMode;
  knockoutNextElimSec?: number | null;
  isEliminated?: boolean;
  ghostDeltaMs?: number | null;
  cupRound?: number;
  cupTotalRounds?: number;
  isDrifting: boolean;
  countdownText: string | null;
  wrongWay: boolean;
  raceCoinsEarned: number;
  streakMultiplier?: number;
  combatHits: number;
  bannerText: string | null;
  bannerTone: 'info' | 'boost' | 'warning' | 'combat';
  militaryMode: 'none' | 'base' | 'jet';
  altitudeM: number;
  rocketReady: boolean;
  lockedTargetName: string | null;
  nearParkedJet: boolean;
  reversedTimer: number;
  frozenTimer: number;
  moonGravity: boolean;
  isSpectating: boolean;
  /** True while the optional race-only free camera is flying. */
  freeCam?: boolean;
  freeCamSpeed?: number;
  isTrackWait?: boolean;
  spectatorOnly: boolean;
  spectateTargetId: string | null;
  spectateTargetName: string | null;
  spectateCamMode: 'chase' | 'heli';
  countdownActive: boolean;
  trollRacers: Array<{
    id: string;
    name: string;
    color: string;
    isPlayer: boolean;
    isBot: boolean;
  }>;
  minimapRacers: Array<{
    id: string;
    name: string;
    x: number;
    z: number;
    headingDeg: number;
    position: number;
    lap: number;
    isPlayer: boolean;
    isBot: boolean;
    color: string;
    isJet?: boolean;
    finished: boolean;
  }>;
  minimapMissiles: Array<{ x: number; z: number }>;
  floatingPopups: Array<{
    id: number;
    text: string;
    color: string;
    x: number;
    y: number;
    opacity: number;
  }>;
}

export type ReplayCameraAngle = 'chase' | 'hood' | 'side' | 'heli' | 'cinematic' | 'orbit';

export interface ReplayRacerMeta {
  id: string;
  name: string;
  isBot: boolean;
  isPlayer: boolean;
  carModel: CarModelId;
  paintColor: string;
  upgrades: UpgradeLevels;
  gridSlot: number;
}

export interface ReplayRacerSample {
  p: [number, number, number];
  q: [number, number, number, number];
  s: number;
  st: number;
  lap: number;
  prog: number;
  fl: number; // 1=nitro, 2=shield, 4=drifting, 8=spinning, 16=jet
  sc?: number;
}

export interface ReplayKeyframe {
  t: number;
  r: Record<string, ReplayRacerSample>;
}

export interface RaceReplayData {
  version: 1;
  mapId?: TrackMapId;
  trackName: string;
  recordedAt: string;
  playerName: string;
  focusRacerId: string;
  durationMs: number;
  bestLapMs: number | null;
  standings: PodiumEntry[];
  racers: ReplayRacerMeta[];
  frames: ReplayKeyframe[];
}

export interface ReplayHudState {
  active: boolean;
  playing: boolean;
  currentTimeMs: number;
  durationMs: number;
  speedMultiplier: 0.5 | 1 | 2 | 4;
  cameraAngle: ReplayCameraAngle;
  focusRacerId: string;
  focusRacerName: string;
  speedKmh: number;
  lap: number;
  position: number;
  totalRacers: number;
  racers: Array<{
    id: string;
    name: string;
    paintColor: string;
  }>;
}
