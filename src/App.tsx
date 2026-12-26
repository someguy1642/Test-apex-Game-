import { type ChangeEvent, Suspense, lazy, useEffect, useRef, useState, useCallback } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  Play,
  Wrench,
  Users,
  Coins,
  Volume2,
  VolumeX,
  Target,
  CheckCircle2,
  MessageSquare,
  Pencil,
  AlertTriangle,
  RefreshCw,
  Crown,
  Infinity as InfinityIcon,
  LogIn,
  LogOut,
  Film,
  Upload,
  Package,
  CalendarDays,
  MapPin,
  Clock,
  Lock,
  Car,
  Gift,
  Snowflake,
  Sparkles,
} from 'lucide-react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import type {
  ArenaStatePayload,
  CarModelId,
  ChatMessage,
  DailyMission,
  HudSnapshot,
  LeaderboardEntry,
  LiveryPattern,
  LobbyPlayer,
  LobbyRoomState,
  MoneyGiftRecord,
  OnlinePlayerInfo,
  OnlineScreenState,
  PlayerProfile,
  PodiumEntry,
  PublicOnlinePlayer,
  RaceMissionStats,
  RaceReplayData,
  RacerNetState,
  ReplayHudState,
  RimFinish,
  TrackMapId,
  TrailEffectId,
  TrollActionType,
  TrollEventPayload,
  UpgradeKey,
} from './shared/types';
import {
  addAdminCoins,
  createFreshDefaultProfile,
  equipAdminSleigh,
  grantAllUnlocks,
  hasAnnouncedStreakForDate,
  hasClaimedDailyLoginReward,
  hasInfiniteCoins,
  hasSeenWelcomeGuide,
  isKingAdmin,
  loadProfile,
  loadSelectedMapId,
  markDailyLoginRewardClaimed,
  markStreakAnnouncedForDate,
  markWelcomeGuideSeen,
  purchaseOrSelectCar,
  purchaseUpgrade,
  saveProfile,
  saveSelectedMapId,
  setActiveStorageScope,
  setInfiniteCoins,
  loadUnlockedShopPaints,
  unlockShopPaint,
} from './game/storage';
import { PAINT_OPTIONS } from './game/catalog';
import {
  canAccessSleigh,
  getChristmasCountdown,
  isChristmasEarlyAccess,
  isTrackMapUnlocked,
  sanitizePlayableCarModel,
  sanitizePlayableMapId,
  type ChristmasCountdownSnapshot,
} from './game/christmasEvent';
import { auth, googleProvider } from './firebase';
import {
  clearCloudSyncCache,
  createCloudProfile,
  fetchGlobalTop10,
  loadCloudProfile,
  saveCloudProfile,
  subscribeIncomingGifts,
  syncLeaderboardEntry,
  syncRacerDirectoryEntry,
} from './game/accountSync';
import { applyRaceStatsToMissions, ensureTodayMissions } from './game/missions';
import {
  calculateRaceCoinStreakBonus,
  formatStreakMultiplier,
  getDailyLoginBonusCoins,
  getStreakMultiplier,
  syncLoginStreak,
} from './game/streak';
import { DEFAULT_TRACK_MAP_ID, TRACK_MAPS, getTrackMapConfig } from './game/maps';
import { downloadReplayJson, parseReplayJson } from './game/replay';
import { RaceSimulationEngine } from './game/raceSimulation';
import { GarageTurntableEngine } from './game/garageScene';
import { soundFX } from './game/audio';
import {
  getCrazyGamesUsername,
  getInitialPlatformMuteFromUrl,
  initCrazyGamesSdk,
  setCrazyGamesGameplayActive,
  signalCrazyGamesLoadingStart,
  signalCrazyGamesLoadingStop,
} from './game/crazygames';
import {
  DEFAULT_PRODUCTION_MULTIPLAYER_URL,
  getEnvMultiplayerUrl,
  normalizeMultiplayerUrl,
  resolveInitialMultiplayerUrl,
  saveStoredMultiplayerUrl,
} from './game/multiplayerConfig';
import { RaceHud, type TouchActionKey } from './components/RaceHud';
import { GlobalLeaderboardCard } from './components/GlobalLeaderboardCard';
// Click-only modals: loaded on demand so the menu bundle stays small.
const GarageOverlay = lazy(() =>
  import('./components/GarageOverlay').then((m) => ({ default: m.GarageOverlay })),
);
const LobbyModal = lazy(() =>
  import('./components/LobbyModal').then((m) => ({ default: m.LobbyModal })),
);
const PauseModal = lazy(() =>
  import('./components/PodiumModal').then((m) => ({ default: m.PauseModal })),
);
const PodiumModal = lazy(() =>
  import('./components/PodiumModal').then((m) => ({ default: m.PodiumModal })),
);
const RoomChatDrawer = lazy(() =>
  import('./components/ChatPanel').then((m) => ({ default: m.RoomChatDrawer })),
);
const NamePickerModal = lazy(() =>
  import('./components/NamePickerModal').then((m) => ({ default: m.NamePickerModal })),
);
const AdminPanelModal = lazy(() =>
  import('./components/AdminPanelModal').then((m) => ({ default: m.AdminPanelModal })),
);
const ReplayOverlay = lazy(() =>
  import('./components/ReplayOverlay').then((m) => ({ default: m.ReplayOverlay })),
);
const LoginStreakHistoryModal = lazy(() =>
  import('./components/LoginStreakHistoryModal').then((m) => ({ default: m.LoginStreakHistoryModal })),
);
const SendMoneyModal = lazy(() =>
  import('./components/SendMoneyModal').then((m) => ({ default: m.SendMoneyModal })),
);
const CaseOpeningModal = lazy(() =>
  import('./components/CaseOpeningModal').then((m) => ({ default: m.CaseOpeningModal })),
);
import { WelcomeModal } from './components/WelcomeModal';
import { LoginStreakCard } from './components/LoginStreakCard';
import { ChristmasCountdownBanner } from './components/ChristmasCountdownBanner';
const ChristmasWheelModal = lazy(() =>
  import('./components/ChristmasWheelModal').then((m) => ({ default: m.ChristmasWheelModal })),
);
const AdventCalendarModal = lazy(() =>
  import('./components/AdventCalendarModal').then((m) => ({ default: m.AdventCalendarModal })),
);
const PresentOpeningModal = lazy(() =>
  import('./components/PresentOpeningModal').then((m) => ({ default: m.PresentOpeningModal })),
);
import { SnowfallOverlay } from './components/SnowfallOverlay';
import {
  AuthGateModal,
  type AuthErrorField,
  type AuthErrorInfo,
  type AuthLoadingStates,
} from './components/AuthGateModal';

type ScreenState = 'title' | 'garage' | 'playing' | 'paused' | 'podium';

const INITIAL_HUD: HudSnapshot = {
  speedKmh: 0,
  rpmRatio: 0,
  gear: 1,
  position: 1,
  totalRacers: 7,
  lap: 1,
  totalLaps: 3,
  raceTimeMs: 0,
  currentLapMs: 0,
  bestLapMs: null,
  activePowerUp: null,
  shieldTimer: 0,
  maxShieldTimer: 8,
  nitroTimer: 0,
  driftCharge: 0,
  driftTier: 0,
  isDrifting: false,
  countdownText: null,
  wrongWay: false,
  raceCoinsEarned: 0,
  combatHits: 0,
  bannerText: null,
  bannerTone: 'info',
  militaryMode: 'none',
  altitudeM: 0,
  rocketReady: true,
  lockedTargetName: null,
  nearParkedJet: false,
  reversedTimer: 0,
  frozenTimer: 0,
  moonGravity: false,
  isSpectating: false,
  spectatorOnly: false,
  spectateTargetId: null,
  spectateTargetName: null,
  spectateCamMode: 'chase',
  countdownActive: false,
  trollRacers: [],
  minimapRacers: [],
  minimapMissiles: [],
  floatingPopups: [],
};

const INITIAL_REPLAY_HUD: ReplayHudState = {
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
};

const BOT_FALLBACK_ROSTER: Array<{ name: string; model: CarModelId; color: string }> = [
  { name: 'KAIRO-X', model: 'phantom', color: '#00d2ff' },
  { name: 'NOVA-7', model: 'volt', color: '#ff8a00' },
  { name: 'VALKYRIE', model: 'valkyrie', color: '#9333ea' },
  { name: 'PHANTOM-Z', model: 'interceptor', color: '#10b981' },
  { name: 'VOLT-9', model: 'viper', color: '#facc15' },
  { name: 'TITAN-V', model: 'titan', color: '#f43f5e' },
];

function getInitialRoomFromUrl(): string | null {
  try {
    const raw = new URLSearchParams(window.location.search).get('room');
    if (!raw) return null;
    const clean = raw
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, 16);
    return clean || null;
  } catch {
    return null;
  }
}

function resolveCircuitMapId(
  socketConnected: boolean,
  arenaState: ArenaStatePayload | null,
  selectedMapId: TrackMapId,
): TrackMapId {
  return socketConnected && arenaState?.mapId ? arenaState.mapId : selectedMapId;
}

export default function App() {
  const initialInviteRoomRef = useRef<string | null>(getInitialRoomFromUrl());
  const pendingInviteLobbyRef = useRef<boolean>(Boolean(initialInviteRoomRef.current));
  const [screen, setScreen] = useState<ScreenState>('title');
  const [profile, setProfile] = useState<PlayerProfile>(() => {
    setActiveStorageScope('guest');
    return loadProfile();
  });
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [needsProfileSetup, setNeedsProfileSetup] = useState<boolean>(false);
  const [showAuthModal, setShowAuthModal] = useState<boolean>(false);
  const [authLoading, setAuthLoading] = useState<AuthLoadingStates>({
    emailSignIn: false,
    emailSignUp: false,
    passwordReset: false,
    googleSignIn: false,
    createProfile: false,
    switchAccount: false,
  });
  const [authError, setAuthError] = useState<AuthErrorInfo | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [showNamePicker, setShowNamePicker] = useState<boolean>(false);
  const [muted, setMuted] = useState(() => soundFX.isMuted());
  const [showLobby, setShowLobby] = useState<boolean>(false);
  const [joystickEnabled, setJoystickEnabled] = useState<boolean>(true);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatOpen, setChatOpen] = useState(false);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [trollOpen, setTrollOpen] = useState(false);
  const [trollUnlocked, setTrollUnlocked] = useState(false);
  const [trackMapOpen, setTrackMapOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [showCases, setShowCases] = useState(false);
  const [showChristmasWheel, setShowChristmasWheel] = useState(false);
  const [showAdventCalendar, setShowAdventCalendar] = useState(false);
  const [showSendMoney, setShowSendMoney] = useState(false);
  const [sendMoneyRecipientName, setSendMoneyRecipientName] = useState<string | null>(null);
  const [incomingGifts, setIncomingGifts] = useState<MoneyGiftRecord[]>([]);
  const [activePresentModalOpen, setActivePresentModalOpen] = useState(false);
  const seenGiftIdsRef = useRef<Set<string>>(new Set());
  const pendingPresentAutoOpenRef = useRef<boolean>(false);
  const [showWelcomeModal, setShowWelcomeModal] = useState(false);
  const [showStreakHistory, setShowStreakHistory] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [webglRetryNonce, setWebglRetryNonce] = useState(0);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState<boolean>(false);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);
  const [onlinePlayers, setOnlinePlayers] = useState<OnlinePlayerInfo[]>([]);
  const [publicOnlinePlayers, setPublicOnlinePlayers] = useState<PublicOnlinePlayer[]>([]);
  const [bannedCount, setBannedCount] = useState<number>(0);
  const [adminToast, setAdminToast] = useState<{ text: string; tone: 'warning' | 'info' | 'gift' } | null>(null);
  const [christmasCountdown, setChristmasCountdown] = useState<ChristmasCountdownSnapshot>(() => getChristmasCountdown());
  const christmasReleased = christmasCountdown.released;

  const authModalVisible = showAuthModal || Boolean(authUser && needsProfileSetup);
  const accountLocked = authModalVisible;
  const isAdmin = isKingAdmin(profile.playerName, authUser?.email, authUser?.emailVerified === true);
  const infiniteTokens = hasInfiniteCoins(profile, authUser?.email, authUser?.emailVerified === true);
  const streakMultiplier = getStreakMultiplier(profile.loginStreak?.currentStreak ?? 1);

  // Multiplayer Socket.io state
  const socketRef = useRef<Socket | null>(null);
  const [multiplayerConfig, setMultiplayerConfig] = useState(() => resolveInitialMultiplayerUrl());
  const [multiplayerRetryNonce, setMultiplayerRetryNonce] = useState(0);
  const [socketConnected, setSocketConnected] = useState(false);
  const [socketError, setSocketError] = useState<string | null>(null);
  const [multiplayerAvailable, setMultiplayerAvailable] = useState(true);
  const [localSocketId, setLocalSocketId] = useState<string | null>(null);
  const [roomState, setRoomState] = useState<LobbyRoomState | null>(null);
  const [arenaState, setArenaState] = useState<ArenaStatePayload | null>(null);
  const [arenaCountdownSec, setArenaCountdownSec] = useState<number>(0);
  const [selectedMapId, setSelectedMapId] = useState<TrackMapId>(() => loadSelectedMapId());
  const [activeRaceMapId, setActiveRaceMapId] = useState<TrackMapId>(() => loadSelectedMapId());
  const [dailyRewardClaimed, setDailyRewardClaimed] = useState<boolean>(() => {
    const sync = syncLoginStreak(loadProfile().loginStreak);
    return hasClaimedDailyLoginReward(sync.streak.lastLoginDateKey);
  });

  // Simulation refs & HUD snapshot
  const raceMountRef = useRef<HTMLDivElement | null>(null);
  const garageMountRef = useRef<HTMLDivElement | null>(null);
  const raceEngineRef = useRef<RaceSimulationEngine | null>(null);
  const garageEngineRef = useRef<GarageTurntableEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [minimapPath, setMinimapPath] = useState<Array<{ x: number; z: number }>>([]);
  const [podiumStandings, setPodiumStandings] = useState<PodiumEntry[]>([]);
  const [lastEarnedCoins, setLastEarnedCoins] = useState(0);
  const [lastStreakBonus, setLastStreakBonus] = useState(0);
  const [lastStreakMultiplier, setLastStreakMultiplier] = useState(1);
  const [lastStreakDays, setLastStreakDays] = useState(1);
  const [lastMissionBonus, setLastMissionBonus] = useState(0);
  const [lastCompletedMissions, setLastCompletedMissions] = useState<DailyMission[]>([]);
  const [lastBestLapMs, setLastBestLapMs] = useState<number | null>(null);
  const [racePlayerId, setRacePlayerId] = useState('local-player');
  const [lastReplay, setLastReplay] = useState<RaceReplayData | null>(null);
  const [activeReplayData, setActiveReplayData] = useState<RaceReplayData | null>(null);
  const [replayHud, setReplayHud] = useState<ReplayHudState>(INITIAL_REPLAY_HUD);
  const [replayError, setReplayError] = useState<string | null>(null);
  const replayFileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingReplayRef = useRef<RaceReplayData | null>(null);

  const replayActiveRef = useRef(false);
  replayActiveRef.current = replayHud.active;

  const replayPlayingRef = useRef(false);
  replayPlayingRef.current = replayHud.playing;

  const profileRef = useRef(profile);
  profileRef.current = profile;

  const screenRef = useRef(screen);
  screenRef.current = screen;

  const roomStateRef = useRef(roomState);
  roomStateRef.current = roomState;

  const arenaStateRef = useRef(arenaState);
  arenaStateRef.current = arenaState;

  const selectedMapIdRef = useRef(selectedMapId);
  selectedMapIdRef.current = selectedMapId;
  const activeRaceMapIdRef = useRef(activeRaceMapId);
  activeRaceMapIdRef.current = activeRaceMapId;

  const serverClockOffsetRef = useRef(0);

  const racePlayerIdRef = useRef(racePlayerId);
  racePlayerIdRef.current = racePlayerId;

  const chatOpenRef = useRef(chatOpen);
  chatOpenRef.current = chatOpen;

  const showLobbyRef = useRef(showLobby);
  showLobbyRef.current = showLobby;

  const showNamePickerRef = useRef(showNamePicker);
  showNamePickerRef.current = showNamePicker;

  const trollOpenRef = useRef(trollOpen);
  trollOpenRef.current = trollOpen;

  const trackMapOpenRef = useRef(trackMapOpen);
  trackMapOpenRef.current = trackMapOpen;

  const adminOpenRef = useRef(adminOpen);
  adminOpenRef.current = adminOpen;

  const showCasesRef = useRef(showCases);
  showCasesRef.current = showCases;

  const showChristmasWheelRef = useRef(showChristmasWheel);
  showChristmasWheelRef.current = showChristmasWheel;

  const showAdventCalendarRef = useRef(showAdventCalendar);
  showAdventCalendarRef.current = showAdventCalendar;

  const showAuthModalRef = useRef(showAuthModal);
  showAuthModalRef.current = showAuthModal;

  const showWelcomeModalRef = useRef(showWelcomeModal);
  showWelcomeModalRef.current = showWelcomeModal;

  const showStreakHistoryRef = useRef(showStreakHistory);
  showStreakHistoryRef.current = showStreakHistory;

  const showSendMoneyRef = useRef(showSendMoney);
  showSendMoneyRef.current = showSendMoney;

  const activePresentModalOpenRef = useRef(activePresentModalOpen);
  activePresentModalOpenRef.current = activePresentModalOpen;

  const authUserRef = useRef(authUser);
  authUserRef.current = authUser;

  const needsProfileSetupRef = useRef(needsProfileSetup);
  needsProfileSetupRef.current = needsProfileSetup;

  const hudRef = useRef(hud);
  hudRef.current = hud;

  const isSpectatorRaceRef = useRef(false);
  const isMultiRaceActiveRef = useRef(false);
  const pendingRaceFinishedRef = useRef(false);
  const cloudSaveWarningShownRef = useRef(false);
  const [isTrackWait, setIsTrackWait] = useState(false);
  const isTrackWaitRef = useRef(false);
  isTrackWaitRef.current = isTrackWait;
  const pendingTrackWaitRef = useRef(false);
  const pendingWaitersRef = useRef<RacerNetState[]>([]);

  const accountLockedRef = useRef(accountLocked);
  accountLockedRef.current = accountLocked;


  const hadSignedInUserRef = useRef(false);
  const cloudSyncTimerRef = useRef<number | null>(null);
  const pendingCloudSyncRef = useRef<{ uid: string; profile: PlayerProfile } | null>(null);
  const inFlightCloudSyncRef = useRef<Promise<void> | null>(null);
  const lastLeaderboardFetchAtRef = useRef<number>(0);
  const pendingForcedAuthErrorRef = useRef<AuthErrorInfo | null>(null);
  const adminToastTimerRef = useRef<number | null>(null);
  const wasChristmasReleasedRef = useRef<boolean>(christmasReleased);

  const showAdminNoticeToast = useCallback((text: string, tone: 'warning' | 'info' | 'gift' = 'info') => {
    setAdminToast({ text, tone });
    if (adminToastTimerRef.current !== null) {
      window.clearTimeout(adminToastTimerRef.current);
    }
    adminToastTimerRef.current = window.setTimeout(() => {
      setAdminToast(null);
      adminToastTimerRef.current = null;
    }, 5500);
    raceEngineRef.current?.showAdminBanner(text);
  }, []);

  const flushPendingRaceFinished = useCallback(() => {
    const s = socketRef.current;
    if (!pendingRaceFinishedRef.current || !s?.connected) return;
    const payload = {
      racerId: racePlayerIdRef.current,
      roomId: roomStateRef.current?.roomId ?? null,
    };
    pendingRaceFinishedRef.current = false;
    s.emit('race:finished', payload);
  }, []);

  useEffect(() => {
    const syncChristmas = () => {
      const snap = getChristmasCountdown();
      setChristmasCountdown(snap);
      document.title = snap.released
        ? 'Apex Overdrive — North Pole Winter Grand Prix'
        : 'Apex Overdrive — 3D Arcade Combat Racing';

      const earlyAccess = isChristmasEarlyAccess(
        authUserRef.current?.email,
        profileRef.current.playerName,
        isKingAdmin(profileRef.current.playerName, authUserRef.current?.email, authUserRef.current?.emailVerified === true),
      );
      if (!snap.released && !earlyAccess) {
        if (profileRef.current.carModel === 'sleigh') {
          const safeProfile: PlayerProfile = {
            ...profileRef.current,
            carModel: 'viper',
          };
          profileRef.current = safeProfile;
          saveProfile(safeProfile);
          setProfile(safeProfile);
        }
        if (selectedMapIdRef.current === 'christmas') {
          saveSelectedMapId('canyon');
          setSelectedMapId('canyon');
          setActiveRaceMapId('canyon');
          if (raceEngineRef.current && !raceEngineRef.current.isReplayActive()) {
            setMinimapPath(raceEngineRef.current.setTrackMap('canyon'));
          }
        }
      } else if (snap.released && !wasChristmasReleasedRef.current) {
        wasChristmasReleasedRef.current = true;
        showAdminNoticeToast(
          'Christmas Update is LIVE! North Pole Express GP, 3D Holiday Wheel, Sleigh & New Power-Ups unlocked!',
          'gift',
        );
      }
    };

    syncChristmas();
    const timer = window.setInterval(syncChristmas, 1000);
    window.addEventListener('apex:christmas_state', syncChristmas);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('apex:christmas_state', syncChristmas);
    };
  }, [showAdminNoticeToast]);

  const maybeAnnounceDailyStreak = useCallback(
    (streak: NonNullable<PlayerProfile['loginStreak']>, streakBroken: boolean) => {
      if (hasAnnouncedStreakForDate(streak.lastLoginDateKey)) return;
      markStreakAnnouncedForDate(streak.lastLoginDateKey);
      if (streak.currentStreak >= 2) {
        const multLabel = formatStreakMultiplier(getStreakMultiplier(streak.currentStreak));
        showAdminNoticeToast(
          `Day ${streak.currentStreak} Login Streak! ${multLabel} Race Coin Multiplier Active.`,
          'gift',
        );
      } else if (streakBroken) {
        showAdminNoticeToast(
          'Login streak reset to Day 1 — play consecutive days to boost race coins!',
          'info',
        );
      }
    },
    [showAdminNoticeToast],
  );

  const loadLeaderboard = useCallback(async (force = false) => {
    const user = authUserRef.current;
    if (!user || needsProfileSetupRef.current) return;
    const now = Date.now();
    if (!force && now - lastLeaderboardFetchAtRef.current < 8000) {
      return;
    }
    lastLeaderboardFetchAtRef.current = now;
    setLeaderboardLoading(true);
    setLeaderboardError(null);
    try {
      const top10 = await fetchGlobalTop10();
      setLeaderboard(top10);
    } catch (err) {
      lastLeaderboardFetchAtRef.current = 0;
      console.warn('Failed to load Global Top 10:', err);
      setLeaderboardError('Unable to load Global Top 10 right now.');
    } finally {
      setLeaderboardLoading(false);
    }
  }, []);

  const flushCloudSync = useCallback((): Promise<void> => {
    if (cloudSyncTimerRef.current !== null) {
      window.clearTimeout(cloudSyncTimerRef.current);
      cloudSyncTimerRef.current = null;
    }
    const pending = pendingCloudSyncRef.current;
    if (!pending) {
      return inFlightCloudSyncRef.current ?? Promise.resolve();
    }
    pendingCloudSyncRef.current = null;

    const runSync = async () => {
      if (inFlightCloudSyncRef.current) {
        await inFlightCloudSyncRef.current.catch(() => {});
      }
      await saveCloudProfile(pending.uid, pending.profile).then(
        () => {
          cloudSaveWarningShownRef.current = false;
        },
        (err) => {
          console.warn('Cloud profile sync failed (saved locally):', err);
          if (!cloudSaveWarningShownRef.current) {
            cloudSaveWarningShownRef.current = true;
            showAdminNoticeToast(
              'Cloud save failed. Progress is kept on this device. Check your connection and try again.',
              'warning',
            );
          }
        },
      );
      void syncRacerDirectoryEntry(pending.uid, pending.profile).catch(() => {});
      if (pending.profile.bestLapMs !== null && pending.profile.bestLapMs > 0) {
        await syncLeaderboardEntry(pending.uid, pending.profile)
          .then((didSync) => {
            if (didSync && screenRef.current === 'title') {
              void loadLeaderboard(true);
            }
          })
          .catch(() => {
            // Non-fatal leaderboard sync error; already logged by handleFirestoreError
          });
      }
    };

    const syncPromise = runSync().finally(() => {
      if (inFlightCloudSyncRef.current === syncPromise) {
        inFlightCloudSyncRef.current = null;
      }
    });
    inFlightCloudSyncRef.current = syncPromise;
    return syncPromise;
  }, [loadLeaderboard, showAdminNoticeToast]);

  // Debounce rapid cosmetic/garage updates to minimize Firestore write operations (zero runaway write costs)
  const syncProfileToCloud = useCallback(
    (next: PlayerProfile, immediate = false) => {
      const u = authUserRef.current;
      if (!u || needsProfileSetupRef.current) {
        return;
      }
      pendingCloudSyncRef.current = { uid: u.uid, profile: next };
      if (immediate) {
        void flushCloudSync();
        return;
      }
      if (cloudSyncTimerRef.current !== null) {
        window.clearTimeout(cloudSyncTimerRef.current);
      }
      cloudSyncTimerRef.current = window.setTimeout(() => {
        void flushCloudSync();
      }, 650);
    },
    [flushCloudSync],
  );

  const pendingRaceStartRef = useRef<Parameters<RaceSimulationEngine['startRace']>[0] | null>(null);
  const pendingMilitaryWarpRef = useRef<'base' | 'jet' | null>(null);

  const launchSimulation = useCallback(
    (
      roster: LobbyPlayer[],
      localId: string,
      isHost: boolean,
      startTimeMs: number,
      useSocket: boolean,
      spectator = false,
      mapIdOverride?: TrackMapId,
    ) => {
      const email = authUserRef.current?.email;
      const adminFlag = isKingAdmin(profileRef.current.playerName, email, authUserRef.current?.emailVerified === true);
      const chosenMap = sanitizePlayableMapId(
        mapIdOverride ?? selectedMapIdRef.current ?? DEFAULT_TRACK_MAP_ID,
        Date.now(),
        email,
        profileRef.current.playerName,
        adminFlag,
      );
      const safeProfile: PlayerProfile = {
        ...profileRef.current,
        carModel: sanitizePlayableCarModel(
          profileRef.current.carModel,
          Date.now(),
          email,
          profileRef.current.playerName,
          adminFlag,
        ),
      };
      if (isTrackWaitRef.current && !useSocket && socketRef.current?.connected) {
        socketRef.current.emit('wait:leave');
      }
      isTrackWaitRef.current = false;
      setIsTrackWait(false);
      pendingTrackWaitRef.current = false;
      pendingWaitersRef.current = [];
      setActiveRaceMapId(chosenMap);
      setShowLobby(false);
      setChatOpen(false);
      setTrollOpen(false);
      setTrackMapOpen(false);
      setReplayError(null);
      setActiveReplayData(null);
      setReplayHud(INITIAL_REPLAY_HUD);
      isSpectatorRaceRef.current = spectator;
      isMultiRaceActiveRef.current = useSocket;
      pendingRaceFinishedRef.current = false;
      setRacePlayerId(localId);
      racePlayerIdRef.current = localId;
      setScreen('playing');
      const startOpts: Parameters<RaceSimulationEngine['startRace']>[0] = {
        roster,
        localPlayerId: localId,
        isHost,
        socket: useSocket ? socketRef.current : null,
        startTimeMs,
        profile: safeProfile,
        spectator,
        mapId: chosenMap,
      };
      if (raceEngineRef.current) {
        pendingRaceStartRef.current = null;
        raceEngineRef.current.startRace(startOpts);
        setMinimapPath(raceEngineRef.current.getMinimapPath());
        if (pendingMilitaryWarpRef.current && !spectator) {
          const mode = pendingMilitaryWarpRef.current;
          pendingMilitaryWarpRef.current = null;
          raceEngineRef.current.teleportToMilitaryBase(mode === 'jet');
        }
      } else {
        pendingRaceStartRef.current = startOpts;
      }
    },
    [],
  );

  const enterTrackWait = useCallback(() => {
    soundFX.ensureUnlocked();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    const email = authUserRef.current?.email;
    const adminFlag = isKingAdmin(profileRef.current.playerName, email, authUserRef.current?.emailVerified === true);
    const targetMap = sanitizePlayableMapId(
      socketRef.current?.connected && arenaStateRef.current?.mapId
        ? arenaStateRef.current.mapId
        : (selectedMapIdRef.current ?? DEFAULT_TRACK_MAP_ID),
      Date.now(),
      email,
      profileRef.current.playerName,
      adminFlag,
    );
    const localId =
      socketRef.current?.connected && socketRef.current.id ? socketRef.current.id : 'local-player';

    isSpectatorRaceRef.current = false;
    isMultiRaceActiveRef.current = false;
    pendingRaceFinishedRef.current = false;
    isTrackWaitRef.current = true;
    setIsTrackWait(true);
    pendingRaceStartRef.current = null;
    setActiveRaceMapId(targetMap);
    setShowLobby(false);
    setChatOpen(false);
    setTrollOpen(false);
    setTrackMapOpen(false);
    setReplayError(null);
    setActiveReplayData(null);
    setReplayHud(INITIAL_REPLAY_HUD);
    setRacePlayerId(localId);
    racePlayerIdRef.current = localId;
    setScreen('playing');

    if (socketRef.current?.connected) {
      socketRef.current.emit('wait:enter');
    }

    if (raceEngineRef.current) {
      pendingTrackWaitRef.current = false;
      raceEngineRef.current.startTrackWait({
        localPlayerId: localId,
        socket: socketRef.current?.connected ? socketRef.current : null,
        profile: profileRef.current,
        mapId: targetMap,
        remoteWaiters: pendingWaitersRef.current,
      });
      setMinimapPath(raceEngineRef.current.getMinimapPath());
    } else {
      pendingTrackWaitRef.current = true;
      if (screenRef.current !== 'garage') {
        setWebglRetryNonce((n) => n + 1);
      }
    }
  }, []);

  const hydrateAuthenticatedUser = useCallback(async (user: User, cancelledCheck?: () => boolean) => {
    setAuthError(null);
    setAuthNotice(null);
    setAuthChecking(true);
    setActiveStorageScope(user.uid);
    try {
      const cloud = await loadCloudProfile(user.uid);
      if (cancelledCheck?.()) return;
      if (cloud) {
        const streakSync = syncLoginStreak(cloud.loginStreak);
        const hydrated: PlayerProfile = {
          ...cloud,
          carModel: sanitizePlayableCarModel(
            cloud.carModel,
            Date.now(),
            user.email,
            cloud.playerName,
            isKingAdmin(cloud.playerName, user.email, user.emailVerified === true),
          ),
          dailyMissions: ensureTodayMissions(cloud.dailyMissions),
          loginStreak: streakSync.streak,
        };
        saveProfile(hydrated);
        setProfile(hydrated);
        setDailyRewardClaimed(hasClaimedDailyLoginReward(streakSync.streak.lastLoginDateKey));
        setNeedsProfileSetup(false);
        setShowAuthModal(false);
        if (streakSync.changed) {
          void saveCloudProfile(user.uid, hydrated).catch((err) => {
            console.warn('Cloud streak sync failed (saved locally):', err);
            if (!cloudSaveWarningShownRef.current) {
              cloudSaveWarningShownRef.current = true;
              showAdminNoticeToast(
                'Cloud save failed. Progress is kept on this device. Check your connection and try again.',
                'warning',
              );
            }
          });
        }
        void syncRacerDirectoryEntry(user.uid, hydrated).catch(() => {});
        maybeAnnounceDailyStreak(streakSync.streak, streakSync.streakBroken);
        if (hydrated.bestLapMs !== null && hydrated.bestLapMs > 0) {
          void syncLeaderboardEntry(user.uid, hydrated)
            .then((didSync) => {
              if (didSync && !cancelledCheck?.()) {
                void loadLeaderboard(true);
              }
            })
            .catch(() => {});
        }
        if (pendingInviteLobbyRef.current) {
          pendingInviteLobbyRef.current = false;
          setShowLobby(true);
        }
      } else {
        setProfile(createFreshDefaultProfile());
        setDailyRewardClaimed(false);
        setNeedsProfileSetup(true);
        setShowAuthModal(true);
      }
    } catch (err) {
      if (cancelledCheck?.()) return;
      console.warn('Cloud profile load failed; signing out cleanly so player can retry or play as Guest:', err);
      clearCloudSyncCache(user.uid);
      pendingForcedAuthErrorRef.current = {
        code: 'firestore/load-failed',
        field: 'general',
        message: 'Could not load your cloud save right now. Try signing in again or continue as Guest.',
      };
      setNeedsProfileSetup(false);
      if (auth.currentUser?.uid === user.uid) {
        void signOut(auth).catch(() => {});
      }
    } finally {
      if (!cancelledCheck?.()) setAuthChecking(false);
    }
  }, [loadLeaderboard, maybeAnnounceDailyStreak]);

  // Keep daily login streak synced across initial guest load and midnight rollovers
  useEffect(() => {
    if (authChecking || accountLocked) return;

    const checkDailyRollover = () => {
      const current = profileRef.current;
      const streakSync = syncLoginStreak(current.loginStreak);
      setDailyRewardClaimed(hasClaimedDailyLoginReward(streakSync.streak.lastLoginDateKey));
      if (streakSync.changed) {
        const updated: PlayerProfile = {
          ...current,
          dailyMissions: ensureTodayMissions(current.dailyMissions),
          loginStreak: streakSync.streak,
        };
        saveProfile(updated);
        syncProfileToCloud(updated, true);
        setProfile(updated);
      }
      maybeAnnounceDailyStreak(streakSync.streak, streakSync.streakBroken);
    };

    checkDailyRollover();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkDailyRollover();
      }
    };
    window.addEventListener('focus', checkDailyRollover);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', checkDailyRollover);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [authChecking, accountLocked, authUser?.uid, maybeAnnounceDailyStreak, syncProfileToCloud]);

  // Real-time Firestore listener for incoming player-to-player coin presents
  useEffect(() => {
    if (!authUser || needsProfileSetup) {
      setIncomingGifts([]);
      seenGiftIdsRef.current.clear();
      pendingPresentAutoOpenRef.current = false;
      return;
    }

    const unsubscribe = subscribeIncomingGifts(authUser.uid, (gifts) => {
      setIncomingGifts(gifts);
      const pending = gifts.filter((g) => g.status === 'pending');
      let hasNewPending = false;
      for (const g of pending) {
        if (!seenGiftIdsRef.current.has(g.id)) {
          seenGiftIdsRef.current.add(g.id);
          hasNewPending = true;
        }
      }
      if (hasNewPending) {
        soundFX.playChatPing();
        if (screenRef.current === 'playing' || screenRef.current === 'paused') {
          pendingPresentAutoOpenRef.current = true;
        } else {
          setActivePresentModalOpen(true);
        }
      }
    });

    return () => unsubscribe();
  }, [authUser, needsProfileSetup]);

  // Trigger queued 3D present unboxing once a race ends
  useEffect(() => {
    if (!pendingPresentAutoOpenRef.current) return;
    if (screen === 'playing' || screen === 'paused') return;
    const hasPending = incomingGifts.some((g) => g.status === 'pending');
    pendingPresentAutoOpenRef.current = false;
    if (hasPending) {
      setActivePresentModalOpen(true);
    }
  }, [screen, incomingGifts]);

  // Live 45-second post-race join window countdown ticker
  useEffect(() => {
    if (!socketConnected || arenaState?.phase !== 'joining' || !arenaState.joinWindowEndsAt) {
      setArenaCountdownSec(0);
      return;
    }
    const endsAt = arenaState.joinWindowEndsAt;
    const updateTick = () => {
      const serverNow = Date.now() + serverClockOffsetRef.current;
      const remainingMs = Math.max(0, endsAt - serverNow);
      setArenaCountdownSec(Math.ceil(remainingMs / 1000));
    };
    updateTick();
    const timer = window.setInterval(updateTick, 250);
    return () => window.clearInterval(timer);
  }, [socketConnected, arenaState?.phase, arenaState?.joinWindowEndsAt]);

  // Initialize CrazyGames SDK v3 + platform mute + Web Audio user-gesture unlock
  useEffect(() => {
    let active = true;
    signalCrazyGamesLoadingStart();
    if (getInitialPlatformMuteFromUrl()) {
      soundFX.setPlatformMuted(true);
      setMuted(true);
    }

    let sdkCleanup: (() => void) | undefined;
    void initCrazyGamesSdk((settings) => {
      if (!active) return;
      soundFX.setPlatformMuted(settings.muteAudio);
      setMuted(soundFX.isMuted());
    }).then((res) => {
      if (!active) {
        res.cleanup();
        return;
      }
      sdkCleanup = res.cleanup;
      if (res.muteAudio) {
        soundFX.setPlatformMuted(true);
        setMuted(soundFX.isMuted());
      }
      if (res.active) {
        void getCrazyGamesUsername().then((cgName) => {
          if (!active || !cgName || hadSignedInUserRef.current || authUserRef.current) return;
          const clean = cgName.trim().slice(0, 14);
          if (!clean) return;
          setProfile((prev) => {
            if (prev.nameChosen) return prev;
            const next: PlayerProfile = { ...prev, playerName: clean, nameChosen: true };
            saveProfile(next);
            return next;
          });
        });
      }
    });

    const handleFirstGesture = () => {
      soundFX.ensureUnlocked();
    };
    window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
    window.addEventListener('keydown', handleFirstGesture, { passive: true });

    return () => {
      active = false;
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
      sdkCleanup?.();
    };
  }, []);

  // Track active gameplay state for CrazyGames SDK v3 (strict 1:1 gameplayStart/gameplayStop pairing)
  useEffect(() => {
    setCrazyGamesGameplayActive(screen === 'playing');
  }, [screen]);

  useEffect(() => {
    return () => {
      setCrazyGamesGameplayActive(false);
    };
  }, []);

  // Load Global Top 10 leaderboard when authenticated user visits the Title Screen
  useEffect(() => {
    if (screen === 'title' && !accountLocked && authUser) {
      void loadLeaderboard();
    }
  }, [screen, accountLocked, authUser, loadLeaderboard]);

  // Show one-time Welcome to Apex briefing on the title screen for first-time players
  useEffect(() => {
    if (
      !accountLocked &&
      screen === 'title' &&
      (profile.racesPlayed ?? 0) === 0 &&
      !hasSeenWelcomeGuide()
    ) {
      setShowWelcomeModal(true);
    }
  }, [accountLocked, screen, authUser?.uid, profile.racesPlayed]);

  // Listen to Firebase Auth state and load player's cloud account profile (preserving Guest local saves)
  useEffect(() => {
    let cancelled = false;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (cancelled) return;
      if (!user) {
        const wasSignedIn = hadSignedInUserRef.current;
        hadSignedInUserRef.current = false;
        clearCloudSyncCache();
        setActiveStorageScope('guest');
        lastLeaderboardFetchAtRef.current = 0;
        if (cloudSyncTimerRef.current !== null) {
          window.clearTimeout(cloudSyncTimerRef.current);
          cloudSyncTimerRef.current = null;
        }
        pendingCloudSyncRef.current = null;
        const forcedErr = pendingForcedAuthErrorRef.current;
        pendingForcedAuthErrorRef.current = null;
        setAuthError(forcedErr ?? null);
        setAuthNotice(null);
        setAuthUser(null);
        setNeedsProfileSetup(false);
        if (forcedErr) {
          setShowAuthModal(true);
        }
        if (wasSignedIn || forcedErr) {
          setShowLobby(false);
          setShowNamePicker(false);
          setShowWelcomeModal(false);
          setShowStreakHistory(false);
          setAdminOpen(false);
          setLastReplay(null);
          setActiveReplayData(null);
          setReplayHud(INITIAL_REPLAY_HUD);
          setReplayError(null);
          setLeaderboard([]);
          setLeaderboardError(null);
          setScreen('title');
        } else if (pendingInviteLobbyRef.current) {
          pendingInviteLobbyRef.current = false;
          setShowLobby(true);
        }
        const loadedLocal = loadProfile();
        setProfile(loadedLocal);
        setDailyRewardClaimed(
          hasClaimedDailyLoginReward(syncLoginStreak(loadedLocal.loginStreak).streak.lastLoginDateKey),
        );
        setAuthChecking(false);
        return;
      }

      hadSignedInUserRef.current = true;
      setAuthUser(user);
      await hydrateAuthenticatedUser(user, () => cancelled);
    });

    const handleBeforeUnload = () => {
      void flushCloudSync();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      cancelled = true;
      window.removeEventListener('beforeunload', handleBeforeUnload);
      void flushCloudSync();
      unsubscribe();
    };
  }, [flushCloudSync, hydrateAuthenticatedUser]);

  // Initialize Socket.io connection (probes /api/health first when no external URL is configured to avoid 404 spam on static hosts)
  useEffect(() => {
    const socketUrl = multiplayerConfig.url;

    let cancelled = false;
    let fallbackReconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let socket: Socket | null = null;
    const probeController = new AbortController();

    const clearReconnectTimer = () => {
      if (fallbackReconnectTimer !== null) {
        clearTimeout(fallbackReconnectTimer);
        fallbackReconnectTimer = null;
      }
    };

    const connectSocket = async () => {
      let targetUrl = socketUrl;

      if (!targetUrl) {
        const timeoutId = window.setTimeout(() => probeController.abort(), 2500);
        let serverReachable = false;
        try {
          const res = await fetch('/api/health', {
            method: 'GET',
            signal: probeController.signal,
            cache: 'no-store',
          });
          const ct = res.headers.get('content-type') || '';
          if (res.ok && ct.includes('application/json')) {
            const payload = (await res.json()) as { ok?: boolean };
            serverReachable = payload?.ok === true;
          }
        } catch {
          serverReachable = false;
        } finally {
          window.clearTimeout(timeoutId);
        }

        if (cancelled) return;
        if (!serverReachable) {
          targetUrl = DEFAULT_PRODUCTION_MULTIPLAYER_URL;
        }
      }

      if (cancelled) return;
      setMultiplayerAvailable(true);
      setSocketError(null);

      const s = io(targetUrl || undefined, {
        autoConnect: true,
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1500,
        reconnectionDelayMax: 15000,
        transports: ['websocket', 'polling'],
      });
      socket = s;
      socketRef.current = s;

      s.on('connect', () => {
        clearReconnectTimer();
        setSocketConnected(true);
        setSocketError(null);
        setLocalSocketId(s.id ?? null);
        const p = profileRef.current;
        const u = authUserRef.current;
        const currentScreen: OnlineScreenState = accountLockedRef.current
          ? 'auth'
          : isTrackWaitRef.current && (screenRef.current === 'playing' || screenRef.current === 'paused')
            ? 'track_wait'
            : screenRef.current;
        // The server derives uid/email/admin solely from this verified
        // Firebase ID token; client-sent identity fields are not trusted.
        void (async () => {
          const idToken = u ? await u.getIdToken().catch(() => null) : null;
          if (!s.connected) return;
          s.emit('presence:sync', {
            idToken,
            playerName: p.playerName,
            screen: currentScreen,
            carModel: p.carModel,
            paintColor: p.paintColor,
            coins: p.coins,
            wins: p.wins,
          });
        })();
        s.emit('lobby:join', {
          roomId: roomStateRef.current?.roomId || initialInviteRoomRef.current || 'APEX-1',
          playerName: p.playerName,
          carModel: p.carModel,
          paintColor: p.paintColor,
          upgrades: p.upgrades,
        });
        if (isTrackWaitRef.current) {
          s.emit('wait:enter');
        }
        flushPendingRaceFinished();
        if (isKingAdmin(p.playerName, u?.email, u?.emailVerified === true)) {
          s.emit('admin:request_players');
        }
        s.emit('presence:request_directory');
      });

      s.on('connect_error', (err) => {
        setSocketConnected(false);
        setSocketError(err?.message || 'Unable to connect to multiplayer server.');
      });

      s.on('disconnect', (reason) => {
        setSocketConnected(false);
        clearReconnectTimer();
        if (reason === 'io server disconnect') {
          fallbackReconnectTimer = setTimeout(() => {
            if (!s.connected) {
              s.connect();
            }
          }, 1200);
        }
      });

      s.on('lobby:state', (state: LobbyRoomState) => {
        setRoomState(state);
      });

      s.on('arena:state', (state: ArenaStatePayload) => {
        serverClockOffsetRef.current = state.serverNow - Date.now();
        setArenaState(state);
        if (state.mapId) {
          const email = authUserRef.current?.email;
          const pName = profileRef.current.playerName;
          const safeMapId = sanitizePlayableMapId(
            state.mapId,
            Date.now(),
            email,
            pName,
            isKingAdmin(pName, email, authUserRef.current?.emailVerified === true),
          );
          saveSelectedMapId(safeMapId);
          setSelectedMapId(safeMapId);
          const onTitleOrWait =
            screenRef.current === 'title' ||
            (isTrackWaitRef.current && (screenRef.current === 'playing' || screenRef.current === 'paused'));
          if (onTitleOrWait && raceEngineRef.current && !raceEngineRef.current.isReplayActive()) {
            setActiveRaceMapId(safeMapId);
            setMinimapPath(raceEngineRef.current.setTrackMap(safeMapId));
          }
        }
      });

      s.on('wait:roster', (payload: { waiters?: RacerNetState[] }) => {
        const list = payload.waiters ?? [];
        pendingWaitersRef.current = list;
        if (isTrackWaitRef.current && raceEngineRef.current) {
          for (const w of list) {
            raceEngineRef.current.upsertRemoteWaiter(w);
          }
        }
      });

      s.on('wait:racer_update', (state: RacerNetState) => {
        if (isTrackWaitRef.current) {
          raceEngineRef.current?.upsertRemoteWaiter(state);
        }
      });

      s.on('wait:player_left', (payload: { id: string }) => {
        raceEngineRef.current?.removeRemoteWaiter(payload.id);
      });

      s.on('arena:notice', (payload: { text: string; tone?: 'warning' | 'info' }) => {
        showAdminNoticeToast(payload.text, payload.tone ?? 'info');
      });

      s.on('chat:history', (payload: { roomId: string; messages: ChatMessage[] }) => {
        const seen = new Set<string>();
        const deduped = (payload.messages ?? []).filter((m) => {
          if (seen.has(m.id)) return false;
          seen.add(m.id);
          return true;
        });
        setChatMessages(deduped.slice(-50));
      });

      s.on('chat:message', (msg: ChatMessage) => {
        setChatMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [...prev, msg].slice(-50);
        });
        if (!msg.isSystem && msg.senderId !== s.id) {
          soundFX.playChatPing();
          if (!chatOpenRef.current && !showLobbyRef.current) {
            setUnreadChatCount((c) => c + 1);
          }
        }
      });

      s.on(
        'race:started',
        (payload: {
          roomId: string;
          hostId: string | null;
          mapId?: TrackMapId;
          startTime: number;
          countdownMs?: number;
          racers: LobbyPlayer[];
          spectatorIds?: string[];
        }) => {
          const myId = s.id ?? 'local-player';
          const isHost = payload.hostId === myId;
          const spectator = Boolean(payload.spectatorIds?.includes(myId));
          const localStartTime =
            typeof payload.countdownMs === 'number' ? Date.now() + payload.countdownMs : payload.startTime;
          const email = authUserRef.current?.email;
          const pName = profileRef.current.playerName;
          const mapId = sanitizePlayableMapId(
            payload.mapId ?? selectedMapIdRef.current,
            Date.now(),
            email,
            pName,
            isKingAdmin(pName, email, authUserRef.current?.emailVerified === true),
          );
          launchSimulation(payload.racers, myId, isHost, localStartTime, true, spectator, mapId);
        },
      );

      s.on('race:racer_update', (state: RacerNetState) => {
        raceEngineRef.current?.applyRemoteRacerState(state);
      });

      s.on('race:missile_spawned', (payload) => {
        raceEngineRef.current?.spawnRemoteMissile(payload);
      });

      s.on('race:emp_triggered', (payload) => {
        raceEngineRef.current?.handleRemoteEmp(payload);
      });

      s.on('race:item_consumed', (payload: { boxId: string; respawnAt: number; respawnInMs?: number }) => {
        const localRespawnAt =
          typeof payload.respawnInMs === 'number' ? Date.now() + payload.respawnInMs : payload.respawnAt;
        raceEngineRef.current?.handleRemoteItemConsumed(payload.boxId, localRespawnAt);
      });

      s.on(
        'race:player_hit',
        (payload: { targetId: string; attackerId: string; sourceType: 'missile' | 'emp' }) => {
          raceEngineRef.current?.handleRemotePlayerHit(payload.targetId, payload.attackerId, payload.sourceType);
        },
      );

      s.on('race:troll_effect', (payload: TrollEventPayload) => {
        raceEngineRef.current?.handleRemoteTrollEffect(payload);
      });

      s.on('race:player_left', (payload: { id: string }) => {
        raceEngineRef.current?.removeRemotePlayer(payload.id);
      });

      s.on('race:host_changed', (payload: { hostId: string }) => {
        if (s.id && payload.hostId === s.id) {
          raceEngineRef.current?.promoteToHost();
        }
      });

      s.on('race:force_ended', () => {
        if (screenRef.current === 'playing' || screenRef.current === 'paused') {
          raceEngineRef.current?.forceFinishRace();
        }
      });

      s.on('race:returned_to_lobby', () => {
        isMultiRaceActiveRef.current = false;
        isSpectatorRaceRef.current = false;
        isTrackWaitRef.current = false;
        setIsTrackWait(false);
        pendingTrackWaitRef.current = false;
        pendingWaitersRef.current = [];
        setActiveReplayData(null);
        setReplayHud(INITIAL_REPLAY_HUD);
        setScreen('title');
        raceEngineRef.current?.setTitleShowcase(profileRef.current);
        setShowLobby(true);
      });

      s.on('room:kicked', (payload: { byName: string; roomId: string }) => {
        isMultiRaceActiveRef.current = false;
        isSpectatorRaceRef.current = false;
        isTrackWaitRef.current = false;
        setIsTrackWait(false);
        pendingTrackWaitRef.current = false;
        pendingWaitersRef.current = [];
        setRoomState(null);
        setShowLobby(false);
        setActiveReplayData(null);
        setReplayHud(INITIAL_REPLAY_HUD);
        setScreen('title');
        raceEngineRef.current?.setTitleShowcase(profileRef.current);
        const text = `Removed from room ${payload.roomId} by ${payload.byName}.`;
        showAdminNoticeToast(text, 'warning');
        const sysMsg: ChatMessage = {
          id: `kick-${Date.now()}`,
          roomId: payload.roomId,
          senderId: 'system',
          senderName: 'System',
          senderColor: '#f59e0b',
          text,
          timestamp: Date.now(),
          isSystem: true,
        };
        setChatMessages((prev) => [...prev, sysMsg].slice(-50));
      });

      s.on('presence:directory', (payload: { players?: PublicOnlinePlayer[] }) => {
        setPublicOnlinePlayers(payload.players ?? []);
      });

      s.on('admin:players_list', (payload: { players?: OnlinePlayerInfo[]; bannedCount?: number }) => {
        setOnlinePlayers(payload.players ?? []);
        setBannedCount(payload.bannedCount ?? 0);
      });

      s.on('admin:announcement', (payload: { text: string; byName: string }) => {
        showAdminNoticeToast(`ADMIN ${payload.byName}: ${payload.text}`, 'info');
      });

      s.on('admin:direct_notice', (payload: { byName: string; text: string; tone?: 'warning' | 'info' }) => {
        const formatted = `ADMIN ${payload.byName}: ${payload.text}`;
        showAdminNoticeToast(formatted, payload.tone ?? 'warning');
        const sysMsg: ChatMessage = {
          id: `notice-${Date.now()}`,
          roomId: roomStateRef.current?.roomId ?? 'APEX-1',
          senderId: 'system',
          senderName: `ADMIN ${payload.byName}`,
          senderColor: '#f59e0b',
          text: payload.text,
          timestamp: Date.now(),
          isSystem: true,
        };
        setChatMessages((prev) => [...prev, sysMsg].slice(-50));
      });

      s.on('admin:grant_coins', (payload: { amount: number; byName: string }) => {
        soundFX.playPowerUpChime();
        const prev = profileRef.current;
        const safeGrant = Math.max(0, Math.floor(Number(payload.amount) || 0));
        const next: PlayerProfile = {
          ...prev,
          coins: prev.coins + safeGrant,
        };
        profileRef.current = next;
        saveProfile(next);
        syncProfileToCloud(next, true);
        setProfile(next);
        showAdminNoticeToast(`+${safeGrant.toLocaleString()} CR gifted by ADMIN ${payload.byName}`, 'gift');
      });

      s.on('admin:disconnected', () => {
        if (!s.connected) {
          s.connect();
        }
      });

      s.on('admin:forced_logout', (payload: { byName: string; reason?: string }) => {
        const err: AuthErrorInfo = {
          code: 'admin/forced-logout',
          field: 'general',
          message: payload.reason || `You were signed out by admin (${payload.byName}).`,
        };
        pendingForcedAuthErrorRef.current = err;
        isMultiRaceActiveRef.current = false;
        isSpectatorRaceRef.current = false;
        isTrackWaitRef.current = false;
        setIsTrackWait(false);
        pendingTrackWaitRef.current = false;
        pendingWaitersRef.current = [];
          setRoomState(null);
        setShowLobby(false);
        setChatOpen(false);
        setTrollOpen(false);
        setTrackMapOpen(false);
        setAdminOpen(false);
        setActiveReplayData(null);
        setReplayHud(INITIAL_REPLAY_HUD);
        setScreen('title');
        raceEngineRef.current?.setTitleShowcase(profileRef.current);
        if (auth.currentUser) {
          void signOut(auth).catch(() => {
            setAuthError(err);
            setShowAuthModal(true);
            pendingForcedAuthErrorRef.current = null;
          });
        } else {
          setAuthError(err);
          setShowAuthModal(true);
          pendingForcedAuthErrorRef.current = null;
        }
      });

      s.on('admin:banned', (payload: { byName: string }) => {
        const err: AuthErrorInfo = {
          code: 'admin/banned',
          field: 'general',
          message: `Access suspended for this session by admin (${payload.byName}).`,
        };
        pendingForcedAuthErrorRef.current = err;
        isMultiRaceActiveRef.current = false;
        isSpectatorRaceRef.current = false;
        isTrackWaitRef.current = false;
        setIsTrackWait(false);
        pendingTrackWaitRef.current = false;
        pendingWaitersRef.current = [];
          setRoomState(null);
        setShowLobby(false);
        setChatOpen(false);
        setTrollOpen(false);
        setTrackMapOpen(false);
        setAdminOpen(false);
        setActiveReplayData(null);
        setReplayHud(INITIAL_REPLAY_HUD);
        setScreen('title');
        raceEngineRef.current?.setTitleShowcase(profileRef.current);
        if (auth.currentUser) {
          void signOut(auth).catch(() => {
            setAuthError(err);
            setShowAuthModal(true);
            pendingForcedAuthErrorRef.current = null;
          });
        } else {
          setAuthError(err);
          setShowAuthModal(true);
          pendingForcedAuthErrorRef.current = null;
        }
      });
    };

    void connectSocket();

    return () => {
      cancelled = true;
      probeController.abort();
      clearReconnectTimer();
      socket?.disconnect();
      socketRef.current = null;
    };
  }, [multiplayerConfig.url, multiplayerRetryNonce, launchSimulation, showAdminNoticeToast, syncProfileToCloud]);

  // Continuously keep global server presence directory synced with screen, auth user, and profile
  useEffect(() => {
    const s = socketRef.current;
    if (!socketConnected || !s?.connected) return;
    const currentScreen: OnlineScreenState = accountLocked
      ? 'auth'
      : isTrackWait && (screen === 'playing' || screen === 'paused')
        ? 'track_wait'
        : screen;
    const socket = s;
    let cancelled = false;
    const emitPresence = async () => {
      const idToken = authUser ? await authUser.getIdToken().catch(() => null) : null;
      if (cancelled || !socket.connected) return;
      socket.emit('presence:sync', {
        idToken,
        playerName: profile.playerName,
        screen: currentScreen,
        carModel: profile.carModel,
        paintColor: profile.paintColor,
        coins: profile.coins,
        wins: profile.wins,
      });
      if (isAdmin) {
        socket.emit('admin:request_players');
      }
    };
    void emitPresence();
    // Firebase ID tokens expire after an hour; re-verify periodically so a
    // long-lived socket does not keep stale admin rights.
    const refreshTimer = window.setInterval(() => void emitPresence(), 30 * 60 * 1000);
    return () => {
      cancelled = true;
      window.clearInterval(refreshTimer);
    };
  }, [
    socketConnected,
    accountLocked,
    screen,
    isTrackWait,
    authUser,
    profile.playerName,
    profile.carModel,
    profile.paintColor,
    profile.coins,
    profile.wins,
    isAdmin,
  ]);

  // Mount isolated Race/Title Three.js canvas when not in Garage
  useEffect(() => {
    if (screen === 'garage') {
      if (raceEngineRef.current) {
        raceEngineRef.current.dispose();
        raceEngineRef.current = null;
      }
      return;
    }

    if (!raceMountRef.current || raceEngineRef.current) return;

    let engine: RaceSimulationEngine;
    try {
      engine = new RaceSimulationEngine(raceMountRef.current, {
        onHudUpdate: (snapshot) => setHud(snapshot),
        onReplayUpdate: (snapshot) => setReplayHud(snapshot),
        onContextLost: () => {
          setWebglError('WebGL graphics context was lost. Click Retry 3D Engine to recover.');
        },
        onRaceFinished: (standings, coinsEarned, bestLapMs, missionStats: RaceMissionStats) => {
          raceEngineRef.current?.clearInputs();
          setLastReplay(raceEngineRef.current?.getLastReplay() ?? null);
          setScreen('podium');

          if (isMultiRaceActiveRef.current) {
            // Queue the finish report and send it now or as soon as the socket reconnects.
            pendingRaceFinishedRef.current = true;
            flushPendingRaceFinished();
          }

          if (isSpectatorRaceRef.current) {
            setPodiumStandings(standings);
            setLastEarnedCoins(0);
            setLastStreakBonus(0);
            setLastStreakMultiplier(1);
            setLastStreakDays(profileRef.current.loginStreak?.currentStreak ?? 1);
            setLastMissionBonus(0);
            setLastCompletedMissions([]);
            setLastBestLapMs(bestLapMs);
            return;
          }

          const currentMissions = ensureTodayMissions(profileRef.current.dailyMissions);
          const { nextState, newlyCompleted, bonusCoins } = applyRaceStatsToMissions(
            currentMissions,
            missionStats,
          );
          const streakSync = syncLoginStreak(profileRef.current.loginStreak);
          const { multiplier: streakMult, bonusCoins: streakBonus } = calculateRaceCoinStreakBonus(
            coinsEarned,
            streakSync.streak.currentStreak,
          );

          setPodiumStandings(standings);
          setLastEarnedCoins(coinsEarned);
          setLastStreakBonus(streakBonus);
          setLastStreakMultiplier(streakMult);
          setLastStreakDays(streakSync.streak.currentStreak);
          setLastMissionBonus(bonusCoins);
          setLastCompletedMissions(newlyCompleted);
          setLastBestLapMs(bestLapMs);
          maybeAnnounceDailyStreak(streakSync.streak, streakSync.streakBroken);

          const prev = profileRef.current;
          const won = standings[0]?.id === racePlayerIdRef.current;
          const nextBest =
            bestLapMs !== null && (prev.bestLapMs === null || bestLapMs < prev.bestLapMs)
              ? bestLapMs
              : prev.bestLapMs;
          const racedMapId = activeRaceMapIdRef.current;
          const prevMapBest = prev.bestLapsByMap?.[racedMapId];
          const nextBestLapsByMap =
            bestLapMs !== null && (prevMapBest === undefined || bestLapMs < prevMapBest)
              ? { ...(prev.bestLapsByMap ?? {}), [racedMapId]: Math.round(bestLapMs) }
              : prev.bestLapsByMap;
          const updated: PlayerProfile = {
            ...prev,
            coins: prev.coins + coinsEarned + streakBonus + bonusCoins,
            wins: prev.wins + (won ? 1 : 0),
            racesPlayed: (prev.racesPlayed ?? 0) + 1,
            bestLapMs: nextBest,
            bestLapsByMap: nextBestLapsByMap,
            dailyMissions: nextState,
            loginStreak: streakSync.streak,
          };
          profileRef.current = updated;
          saveProfile(updated);
          syncProfileToCloud(updated, true);
          setProfile(updated);
        },
      });
      setWebglError(null);
      signalCrazyGamesLoadingStop();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : '3D graphics (WebGL) could not initialize in this browser.';
      setWebglError(msg);
      signalCrazyGamesLoadingStop();
      return;
    }

    const initEmail = authUserRef.current?.email;
    const initName = profileRef.current.playerName;
    const initAdmin = isKingAdmin(initName, initEmail, authUserRef.current?.emailVerified === true);
    const safeInitialMap = sanitizePlayableMapId(selectedMapIdRef.current, Date.now(), initEmail, initName, initAdmin);
    engine.setTrackMap(safeInitialMap);
    setMinimapPath(engine.getMinimapPath());
    raceEngineRef.current = engine;

    if (pendingRaceStartRef.current) {
      const pending = pendingRaceStartRef.current;
      pendingRaceStartRef.current = null;
      engine.startRace(pending);
      setMinimapPath(engine.getMinimapPath());
      if (pendingMilitaryWarpRef.current) {
        const mode = pendingMilitaryWarpRef.current;
        pendingMilitaryWarpRef.current = null;
        engine.teleportToMilitaryBase(mode === 'jet');
      }
    } else if (pendingTrackWaitRef.current) {
      pendingTrackWaitRef.current = false;
      const targetMap = sanitizePlayableMapId(
        socketRef.current?.connected && arenaStateRef.current?.mapId
          ? arenaStateRef.current.mapId
          : (selectedMapIdRef.current ?? DEFAULT_TRACK_MAP_ID),
        Date.now(),
        initEmail,
        initName,
        initAdmin,
      );
      const localId =
        socketRef.current?.connected && socketRef.current.id ? socketRef.current.id : 'local-player';
      engine.startTrackWait({
        localPlayerId: localId,
        socket: socketRef.current?.connected ? socketRef.current : null,
        profile: profileRef.current,
        mapId: targetMap,
        remoteWaiters: pendingWaitersRef.current,
      });
      setMinimapPath(engine.getMinimapPath());
    } else if (pendingReplayRef.current) {
      const rep = pendingReplayRef.current;
      pendingReplayRef.current = null;
      engine.startReplay(rep);
      setMinimapPath(engine.getMinimapPath());
    } else {
      engine.setTitleShowcase(profileRef.current);
    }

    return () => {
      engine.dispose();
      raceEngineRef.current = null;
    };
  }, [screen === 'garage', webglRetryNonce]);

  // Mount isolated 3D Garage Turntable canvas when in Garage
  useEffect(() => {
    if (screen !== 'garage') {
      if (garageEngineRef.current) {
        garageEngineRef.current.dispose();
        garageEngineRef.current = null;
      }
      return;
    }
    if (!garageMountRef.current || garageEngineRef.current) return;
    const p = profileRef.current;
    let garage: GarageTurntableEngine;
    try {
      garage = new GarageTurntableEngine(
        garageMountRef.current,
        p.carModel,
        p.paintColor,
        p.upgrades,
        () => {
          setWebglError('WebGL graphics context was lost. Click Retry 3D Engine to recover.');
        },
        p.customization,
      );
      setWebglError(null);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : '3D graphics (WebGL) could not initialize in this browser.';
      setWebglError(msg);
      return;
    }
    garageEngineRef.current = garage;

    return () => {
      garage.dispose();
      garageEngineRef.current = null;
    };
  }, [screen === 'garage', webglRetryNonce]);

  // Sync Garage 3D car & Lobby server state whenever profile changes
  useEffect(() => {
    if (garageEngineRef.current) {
      garageEngineRef.current.updateCar(profile.carModel, profile.paintColor, profile.upgrades, profile.customization);
    }
    if (screen === 'title' && raceEngineRef.current && !raceEngineRef.current.isReplayActive()) {
      raceEngineRef.current.setTitleShowcase(profile);
    }
    if (socketRef.current?.connected) {
      socketRef.current.emit('lobby:update_car', {
        carModel: profile.carModel,
        paintColor: profile.paintColor,
        upgrades: profile.upgrades,
        customization: profile.customization,
        playerName: profile.playerName,
      });
    }
  }, [profile, screen]);

  useEffect(() => {
    if (!isAdmin && adminOpen) {
      setAdminOpen(false);
    }
  }, [isAdmin, adminOpen]);

  const handleJoinNextRace = useCallback(() => {
    if (!socketRef.current?.connected) return;
    const p = profileRef.current;
    socketRef.current.emit('arena:join_next', {
      playerName: p.playerName,
      carModel: p.carModel,
      paintColor: p.paintColor,
      upgrades: p.upgrades,
      customization: p.customization,
    });
  }, []);

  const handleLeaveNextRace = useCallback(() => {
    socketRef.current?.emit('arena:leave_next');
  }, []);

  const handleSelectMap = useCallback(
    (mapId: TrackMapId) => {
      const email = authUserRef.current?.email;
      const pName = profileRef.current.playerName;
      if (!isTrackMapUnlocked(mapId, Date.now(), email, pName, isKingAdmin(pName, email, authUserRef.current?.emailVerified === true))) {
        showAdminNoticeToast(
          'North Pole Express GP unlocks when the Christmas countdown hits 00:00:00!',
          'warning',
        );
        return;
      }
      if (socketRef.current?.connected) {
        if (arenaStateRef.current?.phase === 'racing') {
          showAdminNoticeToast('Wait until the current race finishes before voting for the next map.', 'warning');
          return;
        }
        soundFX.playUpgradeClick();
        socketRef.current.emit('arena:vote_map', { mapId });
        return;
      }
      soundFX.playUpgradeClick();
      saveSelectedMapId(mapId);
      setSelectedMapId(mapId);
      const canSwitchMap =
        screenRef.current === 'title' ||
        (isTrackWaitRef.current && (screenRef.current === 'playing' || screenRef.current === 'paused'));
      if (raceEngineRef.current && canSwitchMap && !raceEngineRef.current.isReplayActive()) {
        setActiveRaceMapId(mapId);
        setMinimapPath(raceEngineRef.current.setTrackMap(mapId));
      }
    },
    [showAdminNoticeToast],
  );

  const handleClaimDailyLoginReward = useCallback(() => {
    const current = profileRef.current;
    const streakSync = syncLoginStreak(current.loginStreak);
    const dateKey = streakSync.streak.lastLoginDateKey;
    if (hasClaimedDailyLoginReward(dateKey)) {
      setDailyRewardClaimed(true);
      return;
    }
    const bonusCoins = getDailyLoginBonusCoins(streakSync.streak.currentStreak);
    markDailyLoginRewardClaimed(dateKey);
    setDailyRewardClaimed(true);
    soundFX.playPowerUpChime();

    const updated: PlayerProfile = {
      ...current,
      coins: current.coins + bonusCoins,
      loginStreak: streakSync.streak,
    };
    profileRef.current = updated;
    saveProfile(updated);
    syncProfileToCloud(updated, true);
    setProfile(updated);
    showAdminNoticeToast(
      `Day ${streakSync.streak.currentStreak} Daily Bonus claimed: +${bonusCoins.toLocaleString()} CR!`,
      'gift',
    );
  }, [showAdminNoticeToast, syncProfileToCloud]);

  const startSoloOrLobbyRace = useCallback(
    (spectatorOnly = false) => {
      if (screenRef.current !== 'garage' && !raceEngineRef.current) {
        setWebglRetryNonce((n) => n + 1);
        return;
      }
      const p = profileRef.current;
      const activeArena = arenaStateRef.current;

      // Enforce single global race & 45-second post-race join window whenever connected to server
      if (!spectatorOnly && socketRef.current?.connected) {
        if (activeArena?.phase === 'racing') {
          showAdminNoticeToast(
            'Only 1 race can run at a time. Wait for it to finish, then join during the 45s window!',
            'warning',
          );
          raceEngineRef.current?.clearInputs();
          setShowLobby(true);
          return;
        }
        if (activeArena?.phase === 'joining') {
          const alreadyInQueue = activeArena.nextRaceRoster.some(
            (r) => r.socketId === socketRef.current?.id,
          );
          if (!alreadyInQueue) {
            handleJoinNextRace();
          }
          raceEngineRef.current?.clearInputs();
          setShowLobby(true);
          return;
        }
        const room = roomStateRef.current;
        const localSocketId = socketRef.current.id;
        const localIsAdmin = isKingAdmin(p.playerName, authUserRef.current?.email);
        if (room && room.players.length > 1 && room.hostId !== localSocketId && !localIsAdmin) {
          showAdminNoticeToast(
            'Only the room host can start the race. Wait for the host, or open Multiplayer to vote.',
            'warning',
          );
          raceEngineRef.current?.clearInputs();
          setShowLobby(true);
          return;
        }
        if ((activeArena?.totalMapVotes ?? 0) === 0) {
          showAdminNoticeToast('Vote for a map first before starting the race!', 'warning');
          return;
        }
        socketRef.current.emit('race:start', { mapId: selectedMapIdRef.current });
        return;
      }

      if (spectatorOnly) {
        const spectatorBots: Array<{ name: string; model: CarModelId; color: string }> = [
          { name: 'APEX-BOT', model: 'interceptor', color: '#ff3b5c' },
          ...BOT_FALLBACK_ROSTER,
        ];
        const botRoster: LobbyPlayer[] = spectatorBots.map((b, i) => ({
          id: `bot-${i + 1}`,
          name: b.name,
          isBot: true,
          isHost: false,
          gridSlot: i,
          carModel: b.model,
          paintColor: b.color,
          upgrades: {
            engine: 2 + (i % 3),
            turbo: 2 + ((i + 1) % 3),
            handling: 3,
            armor: 2 + (i % 2),
          },
        }));
        launchSimulation(
          botRoster,
          'spectator',
          true,
          Date.now() + 1600,
          false,
          true,
          selectedMapIdRef.current,
        );
        return;
      }

      const roster: LobbyPlayer[] = [
        {
          id: 'local-player',
          name: p.playerName,
          isBot: false,
          isHost: true,
          gridSlot: 0,
          carModel: p.carModel,
          paintColor: p.paintColor,
          upgrades: p.upgrades,
          customization: p.customization,
        },
        ...BOT_FALLBACK_ROSTER.map((b, i) => ({
          id: `bot-${i + 1}`,
          name: b.name,
          isBot: true,
          isHost: false,
          gridSlot: i + 1,
          carModel: b.model,
          paintColor: b.color,
          upgrades: {
            engine: 1 + (i % 3),
            turbo: 1 + ((i + 1) % 3),
            handling: 2,
            armor: 1 + (i % 2),
          },
        })),
      ];
      launchSimulation(
        roster,
        'local-player',
        true,
        Date.now() + 3400,
        false,
        false,
        selectedMapIdRef.current,
      );
    },
    [handleJoinNextRace, launchSimulation, showAdminNoticeToast],
  );

  // Keyboard bindings (held vs edge-triggered + blur/visibility cleanup + scroll lock)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      // Cmd+F (or Ctrl+F) belongs to the free camera. Stop the browser find bar
      // every time, and toggle the camera only during a live race.
      if (e.code === 'KeyF' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        if (!e.repeat && screenRef.current === 'playing') {
          raceEngineRef.current?.toggleFreeCamera();
        }
        return;
      }

      if (
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'Space'
      ) {
        e.preventDefault();
      }

      if (screenRef.current === 'title' && replayActiveRef.current) {
        if (e.code === 'Escape') {
          e.preventDefault();
          raceEngineRef.current?.stopReplay(profileRef.current);
          setReplayHud(INITIAL_REPLAY_HUD);
          setActiveReplayData(null);
          return;
        }
        if (e.code === 'Space' && !e.repeat) {
          e.preventDefault();
          raceEngineRef.current?.setReplayPlaying(!replayPlayingRef.current);
          return;
        }
      }

      if (e.code === 'Escape') {
        if (activePresentModalOpenRef.current) {
          setActivePresentModalOpen(false);
          return;
        }
        if (showSendMoneyRef.current) {
          setShowSendMoney(false);
          return;
        }
        if (showStreakHistoryRef.current) {
          setShowStreakHistory(false);
          return;
        }
        if (showWelcomeModalRef.current) {
          markWelcomeGuideSeen();
          setShowWelcomeModal(false);
          return;
        }
        if (showAdventCalendarRef.current) {
          setShowAdventCalendar(false);
          return;
        }
        if (showChristmasWheelRef.current) {
          setShowChristmasWheel(false);
          return;
        }
        if (showCasesRef.current) {
          setShowCases(false);
          return;
        }
        if (showLobbyRef.current) {
          setShowLobby(false);
          return;
        }
        if (showNamePickerRef.current) {
          setShowNamePicker(false);
          return;
        }
        if (adminOpenRef.current) {
          setAdminOpen(false);
          return;
        }
        if (chatOpenRef.current) {
          setChatOpen(false);
          return;
        }
        if (trollOpenRef.current) {
          setTrollOpen(false);
          return;
        }
        if (trackMapOpenRef.current) {
          setTrackMapOpen(false);
          return;
        }
        if (screenRef.current === 'playing') {
          raceEngineRef.current?.setPaused(true);
          raceEngineRef.current?.clearInputs();
          // The pause overlay keeps the last HUD snapshot; drop the free-camera hint now.
          setHud((prev) => (prev.freeCam ? { ...prev, freeCam: false, freeCamSpeed: 0 } : prev));
          setScreen('paused');
        } else if (screenRef.current === 'paused') {
          raceEngineRef.current?.setPaused(false);
          setScreen('playing');
        }
        return;
      }

      if (
        e.code === 'KeyT' &&
        !e.repeat &&
        !replayActiveRef.current &&
        !accountLockedRef.current &&
        (screenRef.current === 'playing' || screenRef.current === 'title') &&
        !showLobbyRef.current &&
        !showCasesRef.current &&
        !showChristmasWheelRef.current &&
        !showAdventCalendarRef.current &&
        !showNamePickerRef.current &&
        !showStreakHistoryRef.current
      ) {
        e.preventDefault();
        raceEngineRef.current?.clearInputs();
        setTrollOpen(false);
        setChatOpen(true);
        setUnreadChatCount(0);
        return;
      }

      if (e.code === 'KeyG' && !e.repeat && screenRef.current === 'playing') {
        e.preventDefault();
        setChatOpen(false);
        setTrackMapOpen(false);
        setTrollOpen((prev) => {
          const next = !prev;
          if (next) raceEngineRef.current?.clearInputs();
          return next;
        });
        return;
      }

      if (e.code === 'KeyM' && !e.repeat && screenRef.current === 'playing') {
        e.preventDefault();
        setTrollOpen(false);
        setTrackMapOpen((prev) => {
          const next = !prev;
          if (next) raceEngineRef.current?.clearInputs();
          return next;
        });
        return;
      }

      // Any open modal or panel owns the keyboard. Enter or Space on one of its
      // buttons must not start a race behind it.
      if (
        showLobbyRef.current ||
        chatOpenRef.current ||
        showNamePickerRef.current ||
        adminOpenRef.current ||
        showCasesRef.current ||
        showChristmasWheelRef.current ||
        showAdventCalendarRef.current ||
        showAuthModalRef.current ||
        showWelcomeModalRef.current ||
        showStreakHistoryRef.current ||
        trollOpenRef.current ||
        trackMapOpenRef.current ||
        showSendMoneyRef.current ||
        activePresentModalOpenRef.current
      ) {
        return;
      }

      if (
        screenRef.current === 'title' &&
        !replayActiveRef.current &&
        !accountLockedRef.current &&
        (e.code === 'Enter' || e.code === 'Space')
      ) {
        e.preventDefault();
        startSoloOrLobbyRace();
        return;
      }

      if (screenRef.current !== 'playing') return;

      const eng = raceEngineRef.current;
      if (!eng) return;

      if (e.code === 'KeyW' || e.code === 'ArrowUp') eng.setInput({ forward: true });
      if (e.code === 'KeyS' || e.code === 'ArrowDown') eng.setInput({ backward: true });
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') eng.setInput({ left: true });
      if (e.code === 'KeyD' || e.code === 'ArrowRight') eng.setInput({ right: true });
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') eng.setInput({ drift: true });
      if (e.code === 'KeyC' || e.code === 'ControlLeft' || e.code === 'ControlRight') {
        eng.setInput({ jetDive: true });
      }
      if (e.code === 'KeyF' && !e.repeat && !eng.isFreeCameraActive()) {
        eng.toggleMilitaryJet();
      }
      if (e.code === 'KeyR' && !e.repeat && eng.getMilitaryMode() !== 'none') {
        eng.returnToRaceTrack();
      }
      if ((e.code === 'Space' || e.code === 'KeyE') && !e.repeat) {
        e.preventDefault();
        // Space flies the free camera up; it must not queue a power-up.
        if (!eng.isFreeCameraActive()) eng.setInput({ useItemPressed: true });
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const eng = raceEngineRef.current;
      if (!eng) return;
      if (e.code === 'KeyW' || e.code === 'ArrowUp') eng.setInput({ forward: false });
      if (e.code === 'KeyS' || e.code === 'ArrowDown') eng.setInput({ backward: false });
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') eng.setInput({ left: false });
      if (e.code === 'KeyD' || e.code === 'ArrowRight') eng.setInput({ right: false });
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') eng.setInput({ drift: false });
      if (e.code === 'KeyC' || e.code === 'ControlLeft' || e.code === 'ControlRight') {
        eng.setInput({ jetDive: false });
      }
    };

    const onBlur = () => {
      raceEngineRef.current?.clearInputs();
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        raceEngineRef.current?.clearInputs();
        if (screenRef.current === 'playing' && !isMultiRaceActiveRef.current && !isTrackWaitRef.current) {
          raceEngineRef.current?.setPaused(true);
          setHud((prev) => (prev.freeCam ? { ...prev, freeCam: false, freeCamSpeed: 0 } : prev));
          setScreen('paused');
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [startSoloOrLobbyRace]);

  const handleToggleMute = useCallback(() => {
    soundFX.ensureUnlocked();
    setMuted(soundFX.toggleMute());
  }, []);

  const handleToggleJoystick = useCallback(() => {
    setJoystickEnabled((v) => {
      if (v) raceEngineRef.current?.clearInputs();
      return !v;
    });
  }, []);

  const handleCloseChat = useCallback(() => setChatOpen(false), []);
  const handleCloseTroll = useCallback(() => setTrollOpen(false), []);
  const handleCloseTrackMap = useCallback(() => setTrackMapOpen(false), []);
  const handleToggleMilitaryJet = useCallback(() => {
    raceEngineRef.current?.toggleMilitaryJet();
  }, []);
  const handleReturnToTrack = useCallback(() => {
    raceEngineRef.current?.returnToRaceTrack();
  }, []);
  const handleSpectateTarget = useCallback((id: string) => {
    raceEngineRef.current?.setSpectateTarget(id);
  }, []);
  const handleCycleSpectateTarget = useCallback((dir: 1 | -1) => {
    raceEngineRef.current?.cycleSpectateTarget(dir);
  }, []);
  const handleToggleSpectateCam = useCallback(() => {
    raceEngineRef.current?.toggleSpectateCamMode();
  }, []);
  const handleSkipCountdown = useCallback(() => {
    raceEngineRef.current?.skipCountdown();
  }, []);
  const handleAdminBoost = useCallback(() => {
    raceEngineRef.current?.grantAdminBoost();
  }, []);
  const handleOpenAdminPanel = useCallback(() => {
    raceEngineRef.current?.clearInputs();
    setChatOpen(false);
    setTrollOpen(false);
    setTrackMapOpen(false);
    setAdminOpen(true);
  }, []);
  const handleStartMultiplayerRace = useCallback(() => {
    const room = roomStateRef.current;
    const localSocketId = socketRef.current?.id;
    const localIsAdmin = isKingAdmin(profileRef.current.playerName, authUserRef.current?.email);
    if (room && room.players.length > 1 && room.hostId !== localSocketId && !localIsAdmin) {
      showAdminNoticeToast(
        'Only the room host can start the race. Wait for the host to launch it.',
        'warning',
      );
      raceEngineRef.current?.clearInputs();
      setShowLobby(true);
      return;
    }
    if ((arenaStateRef.current?.totalMapVotes ?? 0) === 0) {
      showAdminNoticeToast('Vote for a map first before launching the race!', 'warning');
      return;
    }
    socketRef.current?.emit('race:start', { mapId: selectedMapIdRef.current });
  }, [showAdminNoticeToast]);
  const handleOpenLobbyFromTrack = useCallback(() => {
    raceEngineRef.current?.clearInputs();
    setChatOpen(false);
    setTrollOpen(false);
    setTrackMapOpen(false);
    setUnreadChatCount(0);
    socketRef.current?.emit('presence:request_directory');
    setShowLobby(true);
  }, []);
  const handlePauseRace = useCallback(() => {
    setChatOpen(false);
    setTrollOpen(false);
    setTrackMapOpen(false);
    raceEngineRef.current?.setPaused(true);
    raceEngineRef.current?.clearInputs();
    setHud((prev) => (prev.freeCam ? { ...prev, freeCam: false, freeCamSpeed: 0 } : prev));
    setScreen('paused');
  }, []);
  const handleOpenChristmasWheel = useCallback(() => {
    raceEngineRef.current?.clearInputs();
    setChatOpen(false);
    setShowChristmasWheel(true);
  }, []);
  const handleCloseChristmasWheel = useCallback(() => setShowChristmasWheel(false), []);

  const handleToggleChat = useCallback(() => {
    setChatOpen((prev) => {
      const next = !prev;
      if (next) {
        setTrollOpen(false);
        setUnreadChatCount(0);
        raceEngineRef.current?.clearInputs();
      }
      return next;
    });
  }, []);

  const handleToggleTroll = useCallback(() => {
    setTrollOpen((prev) => {
      const next = !prev;
      if (next) {
        setChatOpen(false);
        setTrackMapOpen(false);
        raceEngineRef.current?.clearInputs();
      }
      return next;
    });
  }, []);

  const handleToggleTrackMap = useCallback(() => {
    setTrackMapOpen((prev) => {
      const next = !prev;
      if (next) {
        raceEngineRef.current?.clearInputs();
        setChatOpen(false);
        setTrollOpen(false);
      }
      return next;
    });
  }, []);

  const handleUnlockTroll = useCallback(() => {
    soundFX.playPowerUpChime();
    setTrollUnlocked(true);
  }, []);

  const handleLockTroll = useCallback(() => {
    soundFX.playUpgradeClick();
    setTrollUnlocked(false);
  }, []);

  const handleTriggerTroll = useCallback(
    (action: TrollActionType, targetId: string | 'opponents' | 'all') => {
      raceEngineRef.current?.triggerTrollAction(action, targetId, profileRef.current.playerName);
    },
    [],
  );

  const handleGrantGodShield = useCallback(() => {
    raceEngineRef.current?.grantGodShield();
  }, []);

  const appendLocalSystemMessage = useCallback((text: string) => {
    const msg: ChatMessage = {
      id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      roomId: roomStateRef.current?.roomId ?? 'APEX-1',
      senderId: 'system',
      senderName: 'System',
      senderColor: '#38bdf8',
      text,
      timestamp: Date.now(),
      isSystem: true,
    };
    setChatMessages((prev) => [...prev, msg].slice(-50));
  }, []);

  const handleSendChat = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean) return;

      if (clean.startsWith('/')) {
        const cmd = clean.split(/\s+/)[0].toLowerCase();
        // Exact command only, and it never reaches chat: "/freecam hello"
        // or "freecam" without the slash go out as normal messages below.
        if (clean.toLowerCase() === '/freecam') {
          const eng = raceEngineRef.current;
          const toggled = screenRef.current === 'playing' && eng ? eng.toggleFreeCamera() : false;
          if (toggled) {
            setChatOpen(false);
            appendLocalSystemMessage(
              eng && eng.isFreeCameraActive()
                ? 'Free camera on — type /freecam to exit'
                : 'Free camera off — back on the car',
            );
          }
          return;
        }
        if (cmd === '/military' || cmd === '/base' || cmd === '/army' || cmd === '/area51') {
          setChatOpen(false);
          setShowLobby(false);
          if (screenRef.current === 'playing' && raceEngineRef.current) {
            raceEngineRef.current.teleportToMilitaryBase(false);
          } else {
            pendingMilitaryWarpRef.current = 'base';
            startSoloOrLobbyRace();
          }
          return;
        }
        if (cmd === '/jet' || cmd === '/fly') {
          setChatOpen(false);
          setShowLobby(false);
          if (screenRef.current === 'playing' && raceEngineRef.current) {
            raceEngineRef.current.teleportToMilitaryBase(true);
          } else {
            pendingMilitaryWarpRef.current = 'jet';
            startSoloOrLobbyRace();
          }
          return;
        }
        if (cmd === '/track' || cmd === '/race') {
          setChatOpen(false);
          raceEngineRef.current?.returnToRaceTrack();
          return;
        }
        if (cmd === '/troll') {
          setChatOpen(false);
          if (screenRef.current === 'playing') {
            raceEngineRef.current?.clearInputs();
            setTrollOpen(true);
          }
          return;
        }
        if (isKingAdmin(profileRef.current.playerName, authUserRef.current?.email, authUserRef.current?.emailVerified === true)) {
          if (cmd === '/start') {
            setChatOpen(false);
            if (socketRef.current?.connected) {
              socketRef.current.emit('admin:start_race', { spectatorOnly: false });
            } else {
              startSoloOrLobbyRace(false);
            }
            return;
          }
          if (cmd === '/spectate') {
            setChatOpen(false);
            if (screenRef.current === 'playing' && raceEngineRef.current) {
              raceEngineRef.current.setSpectating(!hudRef.current.isSpectating);
            } else if (socketRef.current?.connected) {
              socketRef.current.emit('admin:spectate_live');
            } else {
              startSoloOrLobbyRace(true);
            }
            return;
          }
          if (cmd === '/end') {
            setChatOpen(false);
            if (isMultiRaceActiveRef.current && socketRef.current?.connected) {
              socketRef.current.emit('admin:end_race');
            } else if (screenRef.current === 'playing' || screenRef.current === 'paused') {
              raceEngineRef.current?.forceFinishRace();
            } else {
              socketRef.current?.emit('admin:end_race');
            }
            return;
          }
          if (cmd === '/skip') {
            setChatOpen(false);
            raceEngineRef.current?.skipCountdown();
            return;
          }
          if (cmd === '/lobby') {
            setChatOpen(false);
            if (socketRef.current?.connected) {
              socketRef.current.emit('admin:reset_room');
            } else {
              setScreen('title');
              raceEngineRef.current?.setTitleShowcase(profileRef.current);
              setShowLobby(true);
            }
            return;
          }
          if (cmd === '/announce') {
            const msg = clean.slice('/announce'.length).trim();
            if (msg) {
              if (socketRef.current?.connected) {
                socketRef.current.emit('admin:announce', { text: msg.slice(0, 120) });
              } else {
                raceEngineRef.current?.showAdminBanner(`ADMIN: ${msg}`);
              }
            }
            return;
          }
        }
        appendLocalSystemMessage(`Unknown command "${cmd}".`);
        return;
      }

      if (!socketRef.current?.connected) return;
      socketRef.current.emit('chat:send', { text: clean });
    },
    [appendLocalSystemMessage, startSoloOrLobbyRace],
  );

  const handleJoystickChange = useCallback((steer: number, throttle: number, active: boolean) => {
    const eng = raceEngineRef.current;
    if (!eng) return;
    if (!active || screenRef.current !== 'playing') {
      eng.setInput({ joystickActive: false, joystickSteer: 0, joystickThrottle: 0 });
      return;
    }
    eng.setInput({
      joystickActive: true,
      joystickSteer: steer,
      joystickThrottle: throttle,
    });
  }, []);

  const handleTouchAction = useCallback((key: TouchActionKey, down: boolean) => {
    const eng = raceEngineRef.current;
    if (!eng) return;
    if (key === 'item') {
      if (down && screenRef.current === 'playing') eng.setInput({ useItemPressed: true });
      return;
    }
    if (key === 'jetClimb') {
      eng.setInput({ jetClimb: screenRef.current === 'playing' ? down : false });
      return;
    }
    if (key === 'jetDive') {
      eng.setInput({ jetDive: screenRef.current === 'playing' ? down : false });
      return;
    }
    eng.setInput({ drift: screenRef.current === 'playing' ? down : false });
  }, []);

  const formatAuthError = (err: unknown, fallback: string): AuthErrorInfo => {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/invalid-email') {
      return {
        code,
        field: 'email',
        message: 'That email address does not look valid.',
        hint: 'Check for typos, missing "@" or domain (e.g. driver@example.com), and extra spaces.',
      };
    }
    if (code === 'auth/weak-password') {
      return {
        code,
        field: 'password',
        message: 'Your password is too weak to protect this account.',
        hint: 'Use at least 6 characters and mix letters, numbers, or symbols.',
      };
    }
    if (code === 'auth/missing-password') {
      return {
        code,
        field: 'password',
        message: 'Please enter your password to continue.',
      };
    }
    if (code === 'auth/missing-email') {
      return {
        code,
        field: 'email',
        message: 'Please enter your email address first.',
      };
    }
    if (code === 'auth/email-already-in-use') {
      return {
        code,
        field: 'email',
        message: 'An account with this email already exists.',
        hint: 'Switch to the Sign In tab or use Forgot password? if you need access.',
      };
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return {
        code,
        field: 'general',
        message: 'Google sign-in was cancelled. Try again or sign in with Email above.',
      };
    }
    if (code === 'auth/popup-blocked') {
      return {
        code,
        field: 'general',
        message: 'Pop-up was blocked by your browser. Allow pop-ups for this site and try again.',
      };
    }
    if (code === 'auth/operation-not-allowed') {
      return {
        code,
        field: 'general',
        message:
          'Email/Password sign-in is not enabled in the Firebase Console yet. Enable it under Authentication -> Sign-in method or use Continue with Google.',
      };
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return {
        code,
        field: 'general',
        message: 'Incorrect email or password. Double-check your details and try again.',
      };
    }
    if (code === 'auth/too-many-requests') {
      return {
        code,
        field: 'general',
        message: 'Too many attempts. Wait a moment and try again.',
      };
    }
    if (code === 'auth/network-request-failed') {
      return {
        code,
        field: 'general',
        message: 'Network error while contacting authentication service. Check your connection and try again.',
      };
    }
    return {
      code: code || 'auth/unknown',
      field: 'general',
      message: err instanceof Error ? err.message : fallback,
    };
  };

  const handleClearAuthFeedback = useCallback((field?: AuthErrorField) => {
    setAuthNotice(null);
    setAuthError((prev) => {
      if (!prev) return null;
      if (!field) return null;
      return prev.field === field || prev.field === 'general' ? null : prev;
    });
  }, []);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthNotice(null);
    setAuthLoading((prev) => ({ ...prev, googleSignIn: true }));
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(formatAuthError(err, 'Unable to sign in with Google.'));
    } finally {
      setAuthLoading((prev) => ({ ...prev, googleSignIn: false }));
    }
  };

  const handleEmailSignIn = async (email: string, password: string) => {
    setAuthError(null);
    setAuthNotice(null);
    setAuthLoading((prev) => ({ ...prev, emailSignIn: true }));
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      setAuthError(formatAuthError(err, 'Unable to sign in with email.'));
    } finally {
      setAuthLoading((prev) => ({ ...prev, emailSignIn: false }));
    }
  };

  const handleEmailSignUp = async (email: string, password: string) => {
    setAuthError(null);
    setAuthNotice(null);
    setAuthLoading((prev) => ({ ...prev, emailSignUp: true }));
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      void sendEmailVerification(cred.user).catch(() => {});
    } catch (err) {
      setAuthError(formatAuthError(err, 'Unable to create account with email.'));
    } finally {
      setAuthLoading((prev) => ({ ...prev, emailSignUp: false }));
    }
  };

  const handlePasswordReset = async (email: string) => {
    if (!email) return;
    setAuthError(null);
    setAuthNotice(null);
    setAuthLoading((prev) => ({ ...prev, passwordReset: true }));
    try {
      await sendPasswordResetEmail(auth, email);
      setAuthNotice(`Password reset link sent to ${email} (check Spam/Junk too).`);
    } catch (err) {
      setAuthError(formatAuthError(err, 'Unable to send password reset email.'));
    } finally {
      setAuthLoading((prev) => ({ ...prev, passwordReset: false }));
    }
  };

  const handleCompleteAccountSetup = async (playerName: string) => {
    const user = authUserRef.current;
    if (!user) {
      setAuthError({
        code: 'auth/no-current-user',
        field: 'general',
        message: 'Your sign-in session is no longer active. Sign in again to save your callsign.',
      });
      return;
    }
    setActiveStorageScope(user.uid);
    const clean =
      playerName
        .replace(/[\uD800-\uDFFF]/g, '')
        .trim()
        .slice(0, 14) || 'APEX-01';
    // Always start brand-new accounts cleanly at 500 CR (never inherit leftover browser/admin balances)
    const base: PlayerProfile = {
      ...createFreshDefaultProfile(clean),
      nameChosen: true,
      infiniteCoins: false,
    };

    setAuthLoading((prev) => ({ ...prev, createProfile: true }));
    setAuthError(null);
    try {
      const created = await createCloudProfile(user.uid, base);
      void syncRacerDirectoryEntry(user.uid, created).catch(() => {});
      if (created.bestLapMs !== null && created.bestLapMs > 0) {
        void syncLeaderboardEntry(user.uid, created)
          .then(() => loadLeaderboard(true))
          .catch(() => {});
      }
      soundFX.playPowerUpChime();
      profileRef.current = created;
      saveProfile(created);
      setProfile(created);
      setNeedsProfileSetup(false);
      setShowAuthModal(false);
      if (pendingInviteLobbyRef.current) {
        pendingInviteLobbyRef.current = false;
        setShowLobby(true);
      }
    } catch (err) {
      let friendly = 'Could not save your driver profile to the server.';
      if (err instanceof Error && err.message) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          if (parsed?.error) friendly = parsed.error;
        } catch {
          friendly = err.message;
        }
      }
      setAuthError({
        code: 'firestore/setup-failed',
        field: 'general',
        message: friendly,
        hint: 'Check your connection and click Create account & race again',
      });
    } finally {
      setAuthLoading((prev) => ({ ...prev, createProfile: false }));
    }
  };

  const handleSignOut = async () => {
    setAuthLoading((prev) => ({ ...prev, switchAccount: true }));
    try {
      // Flush pending cloud progress before returning to persistent Guest mode
      await flushCloudSync();
      setAdminOpen(false);
      setShowAuthModal(false);
      setActiveStorageScope('guest');
      if (!auth.currentUser) {
        setShowLobby(false);
        setShowNamePicker(false);
        setLastReplay(null);
        setActiveReplayData(null);
        setReplayHud(INITIAL_REPLAY_HUD);
        setReplayError(null);
        setAuthError(null);
        setAuthNotice(null);
        setNeedsProfileSetup(false);
        setScreen('title');
        setProfile(loadProfile());
        return;
      }
      await signOut(auth);
    } catch (err) {
      setAuthError(formatAuthError(err, 'Failed to sign out.'));
    } finally {
      setAuthLoading((prev) => ({ ...prev, switchAccount: false }));
    }
  };

  const handleConfirmDriverName = (newName: string) => {
    const clean =
      newName
        .replace(/[\uD800-\uDFFF]/g, '')
        .trim()
        .slice(0, 14) || 'APEX-01';
    const nextIsAdmin = isKingAdmin(clean, authUserRef.current?.email, authUserRef.current?.emailVerified === true);
    if (!nextIsAdmin) setAdminOpen(false);
    soundFX.playUpgradeClick();
    const prev = profileRef.current;
    const next: PlayerProfile = {
      ...prev,
      playerName: clean,
      nameChosen: true,
      infiniteCoins: nextIsAdmin ? prev.infiniteCoins : false,
    };
    profileRef.current = next;
    saveProfile(next);
    setProfile(next);
    syncProfileToCloud(next, true);
    setShowNamePicker(false);
    if (pendingInviteLobbyRef.current) {
      pendingInviteLobbyRef.current = false;
      setShowLobby(true);
    }
  };

  const handleSelectPaint = (hex: string) => {
    const hexLower = hex.toLowerCase();
    const spec = PAINT_OPTIONS.find((p) => p.hex.toLowerCase() === hexLower);
    const paintCost = spec?.cost ?? 0;
    const current = profileRef.current;
    const infinite = isAdmin && hasInfiniteCoins(current, authUser?.email ?? null, authUser?.emailVerified === true);
    const unlockedSet = new Set(loadUnlockedShopPaints(current.paintColor));
    const alreadyOwned = paintCost <= 0 || unlockedSet.has(hexLower) || infinite;

    if (!alreadyOwned && current.coins < paintCost) {
      showAdminNoticeToast(`Need ${paintCost} CR to unlock ${spec?.name ?? 'this paint'}!`, 'warning');
      return;
    }

    soundFX.playUpgradeClick();
    if (!alreadyOwned) {
      unlockShopPaint(hexLower);
    }
    const nextCoins = alreadyOwned || infinite ? current.coins : Math.max(0, current.coins - paintCost);
    const next: PlayerProfile = { ...current, coins: nextCoins, paintColor: hex };
    profileRef.current = next;
    saveProfile(next);
    syncProfileToCloud(next);
    setProfile(next);
  };

  const handleSelectTrail = useCallback(
    (trailId: TrailEffectId) => {
      const current = profileRef.current;
      if (
        trailId !== 'none' &&
        !current.unlockedTrails?.includes(trailId) &&
        !current.adventClaims?.[24]
      ) {
        showAdminNoticeToast('Unlock the Aurora Noel Trail by opening Door #24 in the Adventskalender!', 'warning');
        return;
      }
      soundFX.playUpgradeClick();
      const baseCustom = current.customization ?? {
        livery: 'none',
        rimFinish: 'titanium',
        underglowColor: '#00f0ff',
        trailEffect: 'none',
      };
      const next: PlayerProfile = {
        ...current,
        customization: {
          ...baseCustom,
          trailEffect: trailId,
        },
      };
      profileRef.current = next;
      saveProfile(next);
      syncProfileToCloud(next, true);
      setProfile(next);
    },
    [showAdminNoticeToast, syncProfileToCloud],
  );

  const handleSelectLivery = useCallback(
    (livery: LiveryPattern) => {
      soundFX.playUpgradeClick();
      const current = profileRef.current;
      const baseCustom = current.customization ?? {
        livery: 'none',
        rimFinish: 'titanium',
        underglowColor: '#00f0ff',
        trailEffect: 'none',
      };
      const next: PlayerProfile = {
        ...current,
        customization: {
          ...baseCustom,
          livery,
        },
      };
      profileRef.current = next;
      saveProfile(next);
      syncProfileToCloud(next, true);
      setProfile(next);
    },
    [syncProfileToCloud],
  );

  const handleSelectRimFinish = useCallback(
    (rimFinish: RimFinish) => {
      soundFX.playUpgradeClick();
      const current = profileRef.current;
      const baseCustom = current.customization ?? {
        livery: 'none',
        rimFinish: 'titanium',
        underglowColor: '#00f0ff',
        trailEffect: 'none',
      };
      const next: PlayerProfile = {
        ...current,
        customization: {
          ...baseCustom,
          rimFinish,
        },
      };
      profileRef.current = next;
      saveProfile(next);
      syncProfileToCloud(next, true);
      setProfile(next);
    },
    [syncProfileToCloud],
  );

  const handleSelectOrUnlockCar = (carId: CarModelId) => {
    soundFX.ensureUnlocked();
    const email = authUserRef.current?.email;
    const adminFlag = isKingAdmin(profileRef.current.playerName, email, authUserRef.current?.emailVerified === true);
    if (carId === 'sleigh' && !canAccessSleigh(email, profileRef.current.playerName, adminFlag)) {
      showAdminNoticeToast(
        'Crimson Noel Sleigh & Holiday Wheel unlock when the Christmas countdown hits 00:00:00!',
        'warning',
      );
      return;
    }
    const next = purchaseOrSelectCar(profileRef.current, carId, adminFlag, email);
    if (next) {
      soundFX.playPowerUpChime();
      setProfile(next);
      syncProfileToCloud(next);
    } else if (carId === 'sleigh' && !profileRef.current.unlockedCars.includes('sleigh')) {
      setShowChristmasWheel(true);
    }
  };

  const handleUpgrade = (key: UpgradeKey) => {
    const next = purchaseUpgrade(profileRef.current, key, authUserRef.current?.email);
    if (next) {
      soundFX.playUpgradeClick();
      setProfile(next);
      syncProfileToCloud(next);
    }
  };

  const handleReturnTitle = useCallback(() => {
    isSpectatorRaceRef.current = false;
    isMultiRaceActiveRef.current = false;
    if (isTrackWaitRef.current && socketRef.current?.connected) {
      socketRef.current.emit('wait:leave');
    }
    isTrackWaitRef.current = false;
    setIsTrackWait(false);
    pendingTrackWaitRef.current = false;
    pendingWaitersRef.current = [];
    if (socketRef.current?.connected) {
      socketRef.current.emit('race:return_lobby');
    }
    // The free camera belongs to the race. Never leave it on for the title menus.
    if (raceEngineRef.current?.isFreeCameraActive()) {
      raceEngineRef.current.toggleFreeCamera();
    }
    setActiveReplayData(null);
    setReplayHud(INITIAL_REPLAY_HUD);
    setScreen('title');
    if (raceEngineRef.current) {
      setMinimapPath(raceEngineRef.current.setTrackMap(selectedMapIdRef.current));
      raceEngineRef.current.setTitleShowcase(profileRef.current);
    }
  }, []);

  const exitTrackWait = useCallback(() => {
    handleReturnTitle();
  }, [handleReturnTitle]);

  const handleExitReplay = useCallback(() => {
    raceEngineRef.current?.stopReplay(profileRef.current);
    if (raceEngineRef.current) {
      setMinimapPath(raceEngineRef.current.setTrackMap(selectedMapIdRef.current));
    }
    setReplayHud(INITIAL_REPLAY_HUD);
    setActiveReplayData(null);
  }, []);

  const handleStartTitleReplay = useCallback((replay: RaceReplayData) => {
    isSpectatorRaceRef.current = false;
    isMultiRaceActiveRef.current = false;
    if (isTrackWaitRef.current && socketRef.current?.connected) {
      socketRef.current.emit('wait:leave');
    }
    isTrackWaitRef.current = false;
    setIsTrackWait(false);
    pendingTrackWaitRef.current = false;
    pendingWaitersRef.current = [];
    if (socketRef.current?.connected) {
      socketRef.current.emit('race:return_lobby');
    }
    setShowLobby(false);
    setChatOpen(false);
    setTrollOpen(false);
    setTrackMapOpen(false);
    setReplayError(null);
    setActiveReplayData(replay);
    setScreen('title');
    if (raceEngineRef.current) {
      pendingReplayRef.current = null;
      raceEngineRef.current.startReplay(replay);
      setMinimapPath(raceEngineRef.current.getMinimapPath());
    } else {
      pendingReplayRef.current = replay;
    }
  }, []);

  const handleDownloadReplay = useCallback(
    (replayOverride?: RaceReplayData | null) => {
      const target = replayOverride ?? activeReplayData ?? lastReplay;
      if (!target) return;
      downloadReplayJson(target);
    },
    [activeReplayData, lastReplay],
  );

  const handleUploadReplayFile = useCallback(
    async (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const rawText = await file.text();
        const parsed = parseReplayJson(rawText);
        handleStartTitleReplay(parsed);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not read replay file.';
        setReplayError(msg);
      }
    },
    [handleStartTitleReplay],
  );

  const handleToggleInfiniteCoins = () => {
    const email = authUserRef.current?.email;
    const next = setInfiniteCoins(profileRef.current, !hasInfiniteCoins(profileRef.current, email, authUserRef.current?.emailVerified === true), email, authUserRef.current?.emailVerified === true);
    if (next) {
      soundFX.playPowerUpChime();
      setProfile(next);
      syncProfileToCloud(next);
    }
  };

  const handleAddAdminCoins = (amount: number) => {
    const next = addAdminCoins(profileRef.current, amount, authUserRef.current?.email, authUserRef.current?.emailVerified === true);
    if (next) {
      soundFX.playUpgradeClick();
      setProfile(next);
      syncProfileToCloud(next);
    }
  };

  const handleUnlockAll = (alsoInfinite: boolean) => {
    const next = grantAllUnlocks(profileRef.current, alsoInfinite, authUserRef.current?.email, authUserRef.current?.emailVerified === true);
    if (next) {
      soundFX.playPowerUpChime();
      setProfile(next);
      syncProfileToCloud(next);
    }
  };

  const handleEquipAdminSleigh = useCallback(() => {
    const email = authUserRef.current?.email;
    if (!canAccessSleigh(email, profileRef.current.playerName, false, authUserRef.current?.emailVerified === true)) {
      showAdminNoticeToast('Crimson Noel Sleigh unlocks when the Christmas countdown hits 00:00:00!', 'warning');
      return;
    }
    const next = equipAdminSleigh(profileRef.current, authUserRef.current?.email, authUserRef.current?.emailVerified === true);
    if (!next) return;
    soundFX.playPowerUpChime();
    profileRef.current = next;
    saveProfile(next);
    syncProfileToCloud(next, true);
    setProfile(next);
    showAdminNoticeToast(
      `Crimson Noel Sleigh #${String(next.sleighSerial ?? 1).padStart(3, '0')}/359 equipped!`,
      'gift',
    );
  }, [showAdminNoticeToast, syncProfileToCloud]);

  const handleAdminStartRoomRace = useCallback(
    (spectatorOnly: boolean) => {
      if (!isKingAdmin(profileRef.current.playerName, authUserRef.current?.email, authUserRef.current?.emailVerified === true)) return;
      if (socketRef.current?.connected) {
        socketRef.current.emit('admin:start_race', {
          spectatorOnly,
          mapId: selectedMapIdRef.current,
        });
      } else {
        startSoloOrLobbyRace(spectatorOnly);
      }
    },
    [startSoloOrLobbyRace],
  );

  const handleAdminSpectateLive = useCallback(() => {
    if (!isKingAdmin(profileRef.current.playerName, authUserRef.current?.email, authUserRef.current?.emailVerified === true)) return;
    if (socketRef.current?.connected) {
      socketRef.current.emit('admin:spectate_live');
    } else {
      startSoloOrLobbyRace(true);
    }
  }, [startSoloOrLobbyRace]);

  const handleAdminEndRace = useCallback(() => {
    if (!isKingAdmin(profileRef.current.playerName, authUserRef.current?.email, authUserRef.current?.emailVerified === true)) return;
    if (isMultiRaceActiveRef.current && socketRef.current?.connected) {
      socketRef.current.emit('admin:end_race');
      return;
    }
    if (screenRef.current === 'playing' || screenRef.current === 'paused') {
      raceEngineRef.current?.forceFinishRace();
      return;
    }
    if (socketRef.current?.connected) {
      socketRef.current.emit('admin:end_race');
    }
  }, []);

  const handleAdminResetRoom = useCallback(() => {
    if (!isKingAdmin(profileRef.current.playerName, authUserRef.current?.email, authUserRef.current?.emailVerified === true)) return;
    if (socketRef.current?.connected) {
      socketRef.current.emit('admin:reset_room');
    } else {
      isSpectatorRaceRef.current = false;
      isMultiRaceActiveRef.current = false;
      setScreen('title');
      raceEngineRef.current?.setTitleShowcase(profileRef.current);
      setShowLobby(true);
    }
  }, []);

  const handleAdminKickPlayer = useCallback((targetId: string) => {
    if (!isKingAdmin(profileRef.current.playerName, authUserRef.current?.email, authUserRef.current?.emailVerified === true)) return;
    socketRef.current?.emit('admin:kick_player', { targetId });
  }, []);

  const handleAdminRefreshPlayers = useCallback(() => {
    if (!isKingAdmin(profileRef.current.playerName, authUserRef.current?.email, authUserRef.current?.emailVerified === true)) return;
    socketRef.current?.emit('admin:request_players');
  }, []);

  const handleAdminForceLogoutPlayer = useCallback((targetId: string) => {
    if (!isKingAdmin(profileRef.current.playerName, authUserRef.current?.email, authUserRef.current?.emailVerified === true)) return;
    socketRef.current?.emit('admin:force_logout', { targetId });
  }, []);

  const handleAdminToggleMutePlayer = useCallback((targetId: string) => {
    if (!isKingAdmin(profileRef.current.playerName, authUserRef.current?.email, authUserRef.current?.emailVerified === true)) return;
    socketRef.current?.emit('admin:toggle_mute', { targetId });
  }, []);

  const handleAdminWarnPlayer = useCallback((targetId: string, text: string) => {
    if (!isKingAdmin(profileRef.current.playerName, authUserRef.current?.email, authUserRef.current?.emailVerified === true)) return;
    const clean = text.trim().slice(0, 120);
    if (!clean) return;
    socketRef.current?.emit('admin:warn_player', { targetId, text: clean });
  }, []);

  const handleAdminGiftCoinsPlayer = useCallback((targetId: string, amount: number) => {
    if (!isKingAdmin(profileRef.current.playerName, authUserRef.current?.email, authUserRef.current?.emailVerified === true)) return;
    socketRef.current?.emit('admin:gift_coins', { targetId, amount });
  }, []);

  const handleAdminTrollPlayer = useCallback((targetId: string, action: TrollActionType) => {
    if (!isKingAdmin(profileRef.current.playerName, authUserRef.current?.email, authUserRef.current?.emailVerified === true)) return;
    socketRef.current?.emit('admin:troll_target', { targetId, action });
  }, []);

  const handleAdminSpectatePlayerRoom = useCallback((targetId: string) => {
    if (!isKingAdmin(profileRef.current.playerName, authUserRef.current?.email, authUserRef.current?.emailVerified === true)) return;
    socketRef.current?.emit('admin:spectate_player_room', { targetId });
  }, []);

  const handleAdminBanPlayer = useCallback((targetId: string) => {
    if (!isKingAdmin(profileRef.current.playerName, authUserRef.current?.email, authUserRef.current?.emailVerified === true)) return;
    socketRef.current?.emit('admin:ban_player', { targetId });
  }, []);

  const handleAdminUnbanAll = useCallback(() => {
    if (!isKingAdmin(profileRef.current.playerName, authUserRef.current?.email, authUserRef.current?.emailVerified === true)) return;
    socketRef.current?.emit('admin:unban_all');
  }, []);

  const handleAdminAnnounce = useCallback(
    (text: string) => {
      if (!isKingAdmin(profileRef.current.playerName, authUserRef.current?.email, authUserRef.current?.emailVerified === true)) return;
      const clean = text.trim().slice(0, 120);
      if (!clean) return;
      if (socketRef.current?.connected) {
        socketRef.current.emit('admin:announce', { text: clean });
      } else {
        showAdminNoticeToast(`ADMIN: ${clean}`, 'info');
        appendLocalSystemMessage(`ADMIN: ${clean}`);
      }
    },
    [appendLocalSystemMessage, showAdminNoticeToast],
  );

  const handleAdminToggleSpectate = useCallback(() => {
    if (!isKingAdmin(profileRef.current.playerName, authUserRef.current?.email, authUserRef.current?.emailVerified === true)) return;
    raceEngineRef.current?.setSpectating(!hudRef.current.isSpectating);
  }, []);

  const handleConfigureMultiplayerServer = useCallback((rawUrl: string) => {
    const trimmed = rawUrl.trim();
    setRoomState(null);
    setPublicOnlinePlayers([]);
    setSocketConnected(false);

    if (!trimmed) {
      saveStoredMultiplayerUrl('');
      setSocketError(null);
      setMultiplayerConfig({ url: getEnvMultiplayerUrl(), isCustomOverride: false });
      setMultiplayerRetryNonce((n) => n + 1);
      return;
    }

    const normalized = normalizeMultiplayerUrl(trimmed);
    if (!normalized) {
      setSocketError('Enter a valid http:// or https:// server URL (e.g. https://your-app.onrender.com).');
      return;
    }
    saveStoredMultiplayerUrl(normalized);
    setSocketError(null);
    setMultiplayerConfig({ url: normalized, isCustomOverride: true });
    setMultiplayerRetryNonce((n) => n + 1);
  }, []);

  const handleJoinRoom = (roomId: string, playerName: string) => {
    const cleanName = playerName.trim().slice(0, 14) || 'APEX-01';
    const nextIsAdmin = isKingAdmin(cleanName, authUserRef.current?.email, authUserRef.current?.emailVerified === true);
    if (!nextIsAdmin) setAdminOpen(false);
    const cleanRoom =
      roomId
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9-]/g, '')
        .slice(0, 16) || 'APEX-1';
    const prev = profileRef.current;
    const next: PlayerProfile = {
      ...prev,
      playerName: cleanName,
      infiniteCoins: nextIsAdmin ? prev.infiniteCoins : false,
    };
    profileRef.current = next;
    saveProfile(next);
    syncProfileToCloud(next);
    setProfile(next);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('room', cleanRoom);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore in restricted environments
    }
    socketRef.current?.emit('lobby:join', {
      roomId: cleanRoom,
      playerName: cleanName,
      carModel: profile.carModel,
      paintColor: profile.paintColor,
      upgrades: profile.upgrades,
    });
  };

  const suggestedAccountName = authUser?.displayName
    ? authUser.displayName.replace(/\s+/g, '-').slice(0, 14)
    : '';

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-[#090b10]"
      onContextMenu={(e) => {
        const t = e.target;
        if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement) return;
        e.preventDefault();
      }}
    >
      {/* Isolated Race/Title WebGL Canvas Mount */}
      {screen !== 'garage' && <div ref={raceMountRef} className="absolute inset-0 w-full h-full" />}

      {/* Isolated 3D Garage WebGL Canvas Mount */}
      {screen === 'garage' && <div ref={garageMountRef} className="absolute inset-0 w-full h-full" />}

      {/* Graceful WebGL Fallback Notice when browser GPU/WebGL driver is unavailable */}
      {webglError && (
        <div className="pointer-events-auto fixed inset-0 z-10 flex items-center justify-center p-6 bg-[#07080d]">
          <div className="max-w-md w-full rounded-lg bg-[#0b0d14] border border-[#eef0f5]/12 p-6 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" strokeWidth={1.75} />
              <div className="space-y-1">
                <h2 className="font-display text-lg font-semibold tracking-tight text-[#eef0f5]">
                  3D WebGL renderer unavailable
                </h2>
                <p className="text-xs leading-relaxed text-[#a1a7b3]">{webglError}</p>
              </div>
            </div>
            <div className="text-xs text-[#a1a7b3] border-y border-[#eef0f5]/10 py-3 space-y-1.5">
              <div>
                <span className="font-semibold text-[#eef0f5]">Firefox:</span> Settings → General → Performance → Enable Hardware Acceleration
              </div>
              <div>
                <span className="font-semibold text-[#eef0f5]">Chrome / Edge:</span> Settings → System → Enable Graphics Acceleration
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setWebglRetryNonce((n) => n + 1)}
                className="inline-flex items-center justify-center gap-2 rounded-md bg-[#ff3b1f] hover:bg-[#ff5138] text-[#eef0f5] px-4 py-2.5 text-xs font-semibold cursor-pointer transition-colors duration-150"
              >
                <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} />
                Retry 3D engine
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hidden JSON file input for loading saved race replays */}
      <input
        ref={replayFileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleUploadReplayFile}
        className="hidden"
      />

      {/* TITLE SCREEN REPLAY THEATER OVERLAY */}
      {screen === 'title' && replayHud.active && (
        <Suspense fallback={null}>
        <ReplayOverlay
          replayHud={replayHud}
          trackName={activeReplayData?.trackName ?? getTrackMapConfig(selectedMapId).name}
          onTogglePlay={() => raceEngineRef.current?.setReplayPlaying(!replayHud.playing)}
          onSeek={(ms) => raceEngineRef.current?.seekReplay(ms)}
          onSetSpeed={(spd) => raceEngineRef.current?.setReplaySpeed(spd)}
          onSetCameraAngle={(angle) => raceEngineRef.current?.setReplayCameraAngle(angle)}
          onSelectRacer={(racerId) => raceEngineRef.current?.setReplayFocusRacer(racerId)}
          onOrbitDrag={(delta) => raceEngineRef.current?.adjustReplayOrbitYaw(delta)}
          onDownloadJson={() => handleDownloadReplay(activeReplayData)}
          onTriggerUpload={() => replayFileInputRef.current?.click()}
          onExit={handleExitReplay}
        />
        </Suspense>
      )}

      {/* Subtle GPU Snowfall on Title & Garage Screens once Christmas update releases */}
      {christmasReleased && (screen === 'title' || screen === 'garage') && <SnowfallOverlay />}

      {/* TITLE SCREEN OVERLAY — perimeter motorsport layout keeping center 3D car open */}
      {screen === 'title' && !replayHud.active && (() => {
        const todayMissions = ensureTodayMissions(profile.dailyMissions);
        return (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5 sm:p-7 md:p-9 overflow-y-auto">
          {christmasReleased && (
            <div className="xmas-candy-bar fixed inset-x-0 top-0 h-[3px] z-30 opacity-90" aria-hidden="true" />
          )}
          {/* Minimal Unboxed Top Bar */}
          <div className="flex items-center justify-between shrink-0 gap-4">
            <div className="pointer-events-auto flex items-center gap-2.5 text-xs font-medium text-[#a1a7b3] drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
              <button
                type="button"
                onClick={() => setShowNamePicker(true)}
                title="Change driver callsign"
                className="flex items-center gap-1.5 text-[#eef0f5] hover:text-sky-300 transition-colors duration-150 cursor-pointer"
              >
                <span className="font-semibold">{profile.playerName}</span>
                <Pencil className="w-3 h-3 text-[#a1a7b3]" strokeWidth={1.75} />
              </button>
              <span className="text-[#646b78]" aria-hidden="true">·</span>
              <span className="font-mono text-[11px] text-[#a1a7b3] tabular-nums">
                {profile.wins}W · {profile.racesPlayed ?? 0}R
                {profile.bestLapMs !== null ? ` · ${(profile.bestLapMs / 1000).toFixed(2)}s` : ''}
              </span>
              <span className="hidden md:inline text-[#646b78]" aria-hidden="true">·</span>
              <span className="hidden md:inline text-[#a1a7b3]">{getTrackMapConfig(resolveCircuitMapId(socketConnected, arenaState, selectedMapId)).name}</span>
              {authUser ? (
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  title="Sign out or switch account"
                  className="ml-1 text-[#a1a7b3] hover:text-[#eef0f5] transition-colors duration-150 cursor-pointer flex items-center gap-1"
                >
                  <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setAuthError(null);
                    setAuthNotice(null);
                    setShowAuthModal(true);
                  }}
                  title="Sign in to sync cloud save"
                  className="ml-1 text-sky-300 hover:text-sky-200 transition-colors duration-150 cursor-pointer flex items-center gap-1 text-[11px] font-medium"
                >
                  <LogIn className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Sign in</span>
                </button>
              )}
            </div>
            <div className="pointer-events-auto flex items-center gap-2">
              {isAdmin && (
                <button
                  type="button"
                  onClick={handleOpenAdminPanel}
                  className="h-9 px-3 rounded-md bg-[#0b0d14]/88 border border-amber-400/35 hover:bg-[#191d28] text-amber-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors duration-150"
                  title="Admin panel"
                >
                  <Crown className="w-3.5 h-3.5 text-amber-300" strokeWidth={1.75} />
                  Admin
                </button>
              )}
              <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-amber-300 tabular-nums drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] mr-1">
                {infiniteTokens ? (
                  <>
                    <InfinityIcon className="w-4 h-4 text-amber-300" strokeWidth={1.75} />
                    CR
                  </>
                ) : (
                  <>
                    <Coins className="w-4 h-4 text-amber-300" strokeWidth={1.75} />
                    {profile.coins.toLocaleString()} CR
                  </>
                )}
              </div>
              {(christmasReleased || isChristmasEarlyAccess(authUser?.email, profile.playerName, isAdmin)) && (
                <button
                  type="button"
                  onClick={handleOpenChristmasWheel}
                  className="h-9 px-3 rounded-md bg-[#0b0d14]/88 border border-[#eef0f5]/12 hover:border-[#eef0f5]/25 hover:bg-[#191d28] text-[#eef0f5] text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors duration-150 whitespace-nowrap"
                  title="Holiday Wheel & Sleigh Countdown (359 copies)"
                >
                  <Gift className="w-3.5 h-3.5 text-[#a1a7b3]" strokeWidth={1.75} />
                  Holiday Wheel
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSendMoneyRecipientName(null);
                  setShowSendMoney(true);
                }}
                className="h-9 px-3 rounded-md bg-[#0b0d14]/88 border border-[#eef0f5]/12 hover:border-[#eef0f5]/25 hover:bg-[#191d28] text-[#eef0f5] text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors duration-150 whitespace-nowrap"
                title="Send CR credits and 3D presents"
              >
                <Gift className="w-3.5 h-3.5 text-[#a1a7b3]" strokeWidth={1.75} />
                Send CR
              </button>
              {incomingGifts.some((g) => g.status === 'pending') && (
                <button
                  type="button"
                  onClick={() => setActivePresentModalOpen(true)}
                  className="h-9 px-3 rounded-md bg-[#0b0d14]/88 border border-emerald-400/45 hover:bg-[#191d28] text-emerald-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors duration-150 whitespace-nowrap"
                  title="Open waiting 3D presents"
                >
                  <Sparkles className="w-3.5 h-3.5 text-emerald-300" strokeWidth={1.75} />
                  Presents ({incomingGifts.filter((g) => g.status === 'pending').length})
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setChatOpen(false);
                  setShowStreakHistory(true);
                }}
                className="h-9 px-3 rounded-md bg-[#0b0d14]/88 border border-[#eef0f5]/12 hover:border-[#eef0f5]/25 hover:bg-[#191d28] text-[#eef0f5] text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors duration-150 whitespace-nowrap shrink-0"
                title="View login streak calendar and milestones"
              >
                <CalendarDays className="w-3.5 h-3.5 text-[#a1a7b3]" strokeWidth={1.75} />
                <span>Calendar</span>
              </button>
              <button
                type="button"
                onClick={handleToggleChat}
                className={`relative w-9 h-9 rounded-md bg-[#0b0d14]/88 border flex items-center justify-center cursor-pointer transition-colors duration-150 ${
                  chatOpen
                    ? 'border-sky-400/60 text-sky-300'
                    : 'border-[#eef0f5]/12 hover:border-[#eef0f5]/25 text-[#a1a7b3] hover:text-[#eef0f5]'
                }`}
                title="Room chat (T)"
              >
                <MessageSquare className="w-4 h-4" strokeWidth={1.75} />
                {unreadChatCount > 0 && !chatOpen && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#ff3b1f] text-[#eef0f5] text-[9px] font-semibold flex items-center justify-center tabular-nums">
                    {unreadChatCount > 9 ? '9+' : unreadChatCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={handleToggleMute}
                className="w-9 h-9 rounded-md bg-[#0b0d14]/88 border border-[#eef0f5]/12 hover:border-[#eef0f5]/25 flex items-center justify-center text-[#a1a7b3] hover:text-[#eef0f5] cursor-pointer transition-colors duration-150"
                title="Toggle audio"
              >
                {muted ? <VolumeX className="w-4 h-4 text-rose-400" strokeWidth={1.75} /> : <Volume2 className="w-4 h-4" strokeWidth={1.75} />}
              </button>
            </div>
          </div>

          {chatOpen && (
            <div className="fixed top-16 right-5 sm:right-7 md:right-9 z-30">
              <Suspense fallback={null}>
              <RoomChatDrawer
                messages={chatMessages}
                connected={socketConnected}
                roomId={roomState?.roomId ?? 'APEX-1'}
                onSend={handleSendChat}
                onClose={() => setChatOpen(false)}
              />
              </Suspense>
            </div>
          )}

          {/* Bottom Row: Motorsport Wordmark & Actions (Left) + Hairline Daily Missions (Right) */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mt-auto pt-6">
            <div className="space-y-4 max-w-md">
              <div className="drop-shadow-[0_4px_16px_rgba(0,0,0,0.85)] select-none" aria-label="Apex Overdrive">
                {christmasReleased && (
                  <div className="flex items-center gap-2 mb-1">
                    <Snowflake className="w-3.5 h-3.5 text-sky-300" strokeWidth={1.75} aria-hidden="true" />
                    <span className="text-xs font-medium text-amber-200">
                      Winter holiday Grand Prix
                    </span>
                  </div>
                )}
                <div className="font-display font-semibold tracking-tight leading-[0.88] text-5xl sm:text-6xl text-[#eef0f5]">
                  APEX
                </div>
                <div className="font-display font-medium tracking-wide leading-none text-2xl sm:text-3xl mt-1 text-[#eef0f5]/90">
                  OVERDRIVE
                </div>
                <div className="mt-2.5 h-[2px] w-44 bg-[#ff3b1f]" />
              </div>

              {/* Compact 4-Map Voting / Selector Strip */}
              {(() => {
                const totalVotes = socketConnected && arenaState ? arenaState.totalMapVotes : 0;
                const myVote =
                  socketConnected && localSocketId && arenaState
                    ? (arenaState.playerMapVotes[localSocketId] ?? null)
                    : null;
                const leadingMapId = socketConnected && arenaState ? arenaState.mapId : selectedMapId;
                return (
                  <div className="pointer-events-auto space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#a1a7b3] drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                      <span className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#ff3b1f]" strokeWidth={1.75} />
                        {socketConnected ? (
                          arenaState?.phase === 'racing' ? (
                            <span>Circuit: {getTrackMapConfig(leadingMapId).name} · Voting locked</span>
                          ) : totalVotes === 0 ? (
                            <span className="text-amber-200">Vote for a map to select the circuit</span>
                          ) : (
                            <span>
                              Map vote · Leading: {getTrackMapConfig(leadingMapId).name} ({totalVotes}{' '}
                              {totalVotes === 1 ? 'vote' : 'votes'})
                            </span>
                          )
                        ) : (
                          <span>Circuit: {getTrackMapConfig(selectedMapId).name}</span>
                        )}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {TRACK_MAPS.map((map) => {
                        const mapUnlocked =
                          isTrackMapUnlocked(map.id, Date.now(), authUser?.email, profile.playerName, isAdmin) ||
                          christmasReleased;
                        const voteCount = socketConnected && arenaState ? (arenaState.mapVotes[map.id] ?? 0) : 0;
                        const votePct = totalVotes > 0 ? Math.round((voteCount / totalVotes) * 100) : 0;
                        const isMyVote = socketConnected ? myVote === map.id : false;
                        const isLeading = socketConnected
                          ? totalVotes > 0 && leadingMapId === map.id
                          : selectedMapId === map.id;
                        const locked = !mapUnlocked || (socketConnected && arenaState?.phase === 'racing');
                        return (
                          <button
                            key={map.id}
                            type="button"
                            disabled={locked}
                            onClick={() => handleSelectMap(map.id)}
                            title={
                              !mapUnlocked
                                ? `${map.name} · Unlocks in ${christmasCountdown.formatted}`
                                : `${map.name} · ${map.difficulty} (${map.lengthLabel})`
                            }
                            className={`rounded-md border px-2.5 py-2 text-left transition-colors duration-150 ${
                              locked ? 'opacity-55 cursor-not-allowed' : 'cursor-pointer'
                            } ${
                              !mapUnlocked
                                ? 'bg-[#0b0d14]/82 border-[#eef0f5]/10 text-[#646b78]'
                                : isMyVote
                                  ? 'bg-[#191d28]/95 border-sky-400/70 text-[#eef0f5]'
                                  : isLeading
                                    ? 'bg-[#11141c]/95 border-[#eef0f5]/40 text-[#eef0f5]'
                                    : 'bg-[#0b0d14]/85 hover:bg-[#191d28]/90 border-[#eef0f5]/10 text-[#a1a7b3] hover:text-[#eef0f5]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1 text-[11px] font-medium">
                              <span className="flex items-center gap-1.5 truncate">
                                {!mapUnlocked ? (
                                  <Lock className="w-3 h-3 text-amber-300 shrink-0" strokeWidth={1.75} />
                                ) : map.id === 'christmas' ? (
                                  <Snowflake className="w-3 h-3 text-sky-300 shrink-0" strokeWidth={1.75} />
                                ) : (
                                  <span
                                    className="w-2 h-2 rounded-xs shrink-0"
                                    style={{ backgroundColor: map.accentHex }}
                                  />
                                )}
                                <span className="truncate">{map.shortName}</span>
                              </span>
                              {!mapUnlocked ? (
                                <span className="font-mono text-[10px] text-amber-300 tabular-nums shrink-0">
                                  Soon
                                </span>
                              ) : (
                                socketConnected && (
                                  <span className="font-mono text-[10px] text-[#a1a7b3] tabular-nums shrink-0">
                                    {voteCount}v
                                  </span>
                                )
                              )}
                            </div>
                            {mapUnlocked && socketConnected && (
                              <>
                                <div className="mt-1.5 h-0.5 w-full rounded-full bg-[#eef0f5]/10 overflow-hidden">
                                  <div
                                    className="h-full transition-[width] duration-200"
                                    style={{ width: `${votePct}%`, backgroundColor: map.accentHex }}
                                  />
                                </div>
                                {(isMyVote || isLeading) && (
                                  <div
                                    className={`text-[10px] font-medium mt-0.5 ${
                                      isMyVote ? 'text-sky-300' : 'text-amber-300'
                                    }`}
                                  >
                                    {isMyVote && isLeading ? 'You · Lead' : isMyVote ? 'Your vote' : 'Leading'}
                                  </div>
                                )}
                              </>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Single-Race Lock / 45-Second Post-Race Join Status */}
              {socketConnected && arenaState?.phase === 'racing' && (
                <div className="pointer-events-auto rounded-md bg-[#0b0d14]/92 border border-amber-400/40 px-3 py-2 text-xs text-amber-100 flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" strokeWidth={1.75} />
                  <span>
                    Race live in <span className="font-mono font-semibold">{arenaState.activeRoomId ?? 'ARENA'}</span> — wait until finished to join next race
                  </span>
                </div>
              )}

              {socketConnected && arenaState?.phase === 'joining' && (() => {
                const inQueue = Boolean(
                  localSocketId && arenaState.nextRaceRoster.some((r) => r.socketId === localSocketId),
                );
                return (
                  <div className="pointer-events-auto rounded-md bg-[#0b0d14]/92 border border-sky-400/40 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-1.5 text-[#eef0f5] font-medium">
                      <Clock className="w-3.5 h-3.5 text-sky-300 shrink-0" strokeWidth={1.75} />
                      Next race in <span className="font-mono text-amber-300 font-semibold tabular-nums">{arenaCountdownSec}s</span> · {arenaState.nextRaceRoster.length}/7 joined
                    </span>
                    {inQueue ? (
                      <button
                        type="button"
                        onClick={handleLeaveNextRace}
                        className="rounded bg-[#191d28] hover:bg-[#191d28]/80 border border-[#eef0f5]/12 px-2 py-0.5 text-[11px] font-medium text-[#eef0f5] cursor-pointer transition-colors duration-150"
                      >
                        Leave
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleJoinNextRace}
                        className="rounded bg-[#eef0f5] hover:bg-[#eef0f5]/90 px-2.5 py-0.5 text-[11px] font-semibold text-[#07080d] cursor-pointer transition-colors duration-150"
                      >
                        Join
                      </button>
                    )}
                  </div>
                );
              })()}

              <div className="pointer-events-auto flex flex-wrap items-center gap-2">
                {(() => {
                  const racingLock = socketConnected && arenaState?.phase === 'racing';
                  const joiningOpen = socketConnected && arenaState?.phase === 'joining';
                  const needsMapVote =
                    socketConnected &&
                    (!arenaState || arenaState.phase === 'idle') &&
                    (arenaState?.totalMapVotes ?? 0) === 0;
                  const inQueue = Boolean(
                    localSocketId && arenaState?.nextRaceRoster.some((r) => r.socketId === localSocketId),
                  );
                  const waitingForHost = Boolean(
                    socketConnected &&
                      roomState &&
                      roomState.players.length > 1 &&
                      roomState.hostId !== localSocketId &&
                      !isAdmin,
                  );
                  return (
                    <button
                      onClick={() => startSoloOrLobbyRace(false)}
                      className={`rounded-md px-5 py-3 text-sm font-semibold flex items-center gap-2 cursor-pointer transition-colors duration-150 whitespace-nowrap ${
                        racingLock
                          ? 'bg-[#0b0d14]/90 border border-amber-400/40 text-amber-200 hover:bg-[#191d28]'
                          : joiningOpen
                            ? inQueue
                              ? 'bg-[#0b0d14]/90 border border-emerald-400/50 text-emerald-200 hover:bg-[#191d28]'
                              : 'bg-emerald-500 hover:bg-emerald-400 text-[#07080d]'
                            : needsMapVote
                              ? 'bg-[#0b0d14]/90 border border-amber-400/50 text-amber-200 hover:bg-[#191d28]'
                              : waitingForHost
                                ? 'bg-[#0b0d14]/90 border border-amber-400/40 text-amber-200 hover:bg-[#191d28]'
                                : 'bg-[#ff3b1f] hover:bg-[#ff5138] text-[#eef0f5]'
                      }`}
                    >
                      {racingLock ? (
                        <>
                          <Lock className="w-4 h-4 text-amber-300" strokeWidth={1.75} />
                          Race in progress
                        </>
                      ) : joiningOpen ? (
                        <>
                          <Clock className="w-4 h-4" strokeWidth={1.75} />
                          {inQueue ? `Joined (${arenaCountdownSec}s)` : `Join next race (${arenaCountdownSec}s)`}
                        </>
                      ) : needsMapVote ? (
                        <>
                          <MapPin className="w-4 h-4 text-amber-300" strokeWidth={1.75} />
                          Vote map to race
                        </>
                      ) : waitingForHost ? (
                        <>
                          <Users className="w-4 h-4 text-amber-300" strokeWidth={1.75} />
                          Waiting for host
                        </>
                      ) : (
                        <>
                          <Play className="w-4 h-4 fill-current" strokeWidth={1.75} />
                          Race now
                        </>
                      )}
                    </button>
                  );
                })()}

                <button
                  type="button"
                  onClick={enterTrackWait}
                  className="rounded-md bg-[#0b0d14]/88 hover:bg-[#191d28] border border-[#eef0f5]/14 text-[#eef0f5] px-4 py-3 text-sm font-medium flex items-center gap-2 cursor-pointer transition-colors duration-150 whitespace-nowrap"
                >
                  <Car className="w-4 h-4 text-[#a1a7b3]" strokeWidth={1.75} />
                  {socketConnected ? 'Wait in track' : 'Free drive'}
                </button>

                <button
                  onClick={() => setScreen('garage')}
                  className="rounded-md bg-[#0b0d14]/88 hover:bg-[#191d28] border border-[#eef0f5]/14 text-[#eef0f5] px-4 py-3 text-sm font-medium flex items-center gap-2 cursor-pointer transition-colors duration-150 whitespace-nowrap"
                >
                  <Wrench className="w-4 h-4 text-[#a1a7b3]" strokeWidth={1.75} />
                  Garage
                </button>

                <button
                  onClick={() => {
                    raceEngineRef.current?.clearInputs();
                    setChatOpen(false);
                    setTrollOpen(false);
                    setTrackMapOpen(false);
                    setUnreadChatCount(0);
                    socketRef.current?.emit('presence:request_directory');
                    setShowLobby(true);
                  }}
                  className="rounded-md bg-[#0b0d14]/88 hover:bg-[#191d28] border border-[#eef0f5]/14 text-[#eef0f5] px-4 py-3 text-sm font-medium flex items-center gap-2 cursor-pointer transition-colors duration-150 whitespace-nowrap"
                >
                  <Users className="w-4 h-4 text-[#a1a7b3]" strokeWidth={1.75} />
                  <span>Multiplayer</span>
                  {socketConnected && publicOnlinePlayers.length > 0 && (
                    <span className="font-mono text-[11px] font-semibold text-emerald-300 tabular-nums">
                      · {publicOnlinePlayers.length}
                    </span>
                  )}
                </button>

                <button
                  onClick={() => setShowCases(true)}
                  className="rounded-md bg-[#0b0d14]/88 hover:bg-[#191d28] border border-[#eef0f5]/14 text-[#eef0f5] px-4 py-3 text-sm font-medium flex items-center gap-2 cursor-pointer transition-colors duration-150 whitespace-nowrap"
                >
                  <Package className="w-4 h-4 text-[#a1a7b3]" strokeWidth={1.75} />
                  Cases
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setChatOpen(false);
                    setShowAdventCalendar(true);
                  }}
                  className="rounded-md bg-[#0b0d14]/88 hover:bg-[#191d28] border border-[#eef0f5]/14 text-[#eef0f5] px-4 py-3 text-sm font-medium flex items-center gap-2 cursor-pointer transition-colors duration-150 whitespace-nowrap"
                >
                  <Gift className="w-4 h-4 text-[#a1a7b3]" strokeWidth={1.75} />
                  Advent 24
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setReplayError(null);
                    replayFileInputRef.current?.click();
                  }}
                  className="rounded-md bg-[#0b0d14]/88 hover:bg-[#191d28] border border-[#eef0f5]/14 text-[#eef0f5] px-4 py-3 text-sm font-medium flex items-center gap-2 cursor-pointer transition-colors duration-150 whitespace-nowrap"
                >
                  <Upload className="w-4 h-4 text-[#a1a7b3]" strokeWidth={1.75} />
                  Load replay
                </button>

                {lastReplay && (
                  <button
                    type="button"
                    onClick={() => handleStartTitleReplay(lastReplay)}
                    className="rounded-md bg-[#0b0d14]/88 hover:bg-[#191d28] border border-[#eef0f5]/14 text-sky-200 px-4 py-3 text-sm font-medium flex items-center gap-2 cursor-pointer transition-colors duration-150 whitespace-nowrap"
                  >
                    <Film className="w-4 h-4 text-sky-300" strokeWidth={1.75} />
                    Last replay
                  </button>
                )}
              </div>

              {replayError && (
                <div className="pointer-events-auto rounded-md bg-[#0b0d14]/94 border border-rose-400/40 px-3 py-2 text-xs text-rose-200 flex items-center justify-between gap-2">
                  <span>{replayError}</span>
                  <button
                    type="button"
                    onClick={() => setReplayError(null)}
                    className="text-[11px] font-medium text-rose-200 hover:text-[#eef0f5] cursor-pointer shrink-0"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              <ChristmasCountdownBanner onOpenModal={handleOpenChristmasWheel} />

              <div className="text-xs text-[#a1a7b3] drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
                WASD or Joystick · Shift Drift · T Chat
              </div>
            </div>

            {/* Right Perimeter Column: Global Top 10 Leaderboard + Daily Missions */}
            <div className="flex flex-col gap-3 w-full md:w-[292px] shrink-0">
              <GlobalLeaderboardCard
                entries={leaderboard}
                loading={leaderboardLoading}
                error={leaderboardError}
                currentUserUid={authUser?.uid ?? null}
                playerBestLapMs={profile.bestLapMs}
                isGuest={!authUser}
                onSignInClick={() => {
                  setAuthError(null);
                  setAuthNotice(null);
                  setShowAuthModal(true);
                }}
                onRefresh={() => void loadLeaderboard(true)}
              />

              <LoginStreakCard
                loginStreak={profile.loginStreak}
                dailyRewardClaimed={dailyRewardClaimed}
                onClaimDailyReward={handleClaimDailyLoginReward}
                onOpenCalendar={() => {
                  setChatOpen(false);
                  setShowStreakHistory(true);
                }}
              />

              {/* Compact Single-Surface Daily Missions Ledger */}
              <div className="pointer-events-auto w-full rounded-lg border border-[#eef0f5]/10 bg-[#0b0d14]/88 px-4 py-3">
                <div className="flex items-center justify-between pb-2 border-b border-[#eef0f5]/10">
                  <div className="flex items-center gap-1.5">
                    <Target className="w-3.5 h-3.5 text-[#ff3b1f]" strokeWidth={1.75} />
                    <span className="font-display text-xs font-semibold text-[#eef0f5]">
                      {christmasReleased ? 'Holiday missions' : 'Daily missions'}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-[#646b78]">
                    {todayMissions.dateKey}
                  </span>
                </div>

                <div className="divide-y divide-[#eef0f5]/8">
                  {todayMissions.missions.map((m) => {
                    const pct = Math.min(100, (m.progress / m.target) * 100);
                    return (
                      <div key={m.id} className="py-2 first:pt-2.5 last:pb-0.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-[#eef0f5] flex items-center gap-1.5 truncate">
                            {m.claimed && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" strokeWidth={1.75} />}
                            <span className="truncate" title={m.description}>{m.title}</span>
                          </span>
                          <span className="font-mono text-[11px] font-semibold text-amber-300 tabular-nums shrink-0">
                            {m.claimed ? 'Done' : `+${m.rewardCoins} CR`}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1 rounded-full bg-[#eef0f5]/10 overflow-hidden">
                            <div
                              className={`h-full transition-[width] duration-200 ${m.claimed ? 'bg-emerald-400' : 'bg-sky-400'}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="font-mono text-[11px] text-[#646b78] tabular-nums">
                            {m.progress}/{m.target}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
        );
      })()}

      {/* 3D GARAGE OVERLAY */}
      {screen === 'garage' && (
        <Suspense fallback={null}>
        <GarageOverlay
          profile={profile}
          isAdmin={isAdmin}
          userEmail={authUser?.email ?? null}
          userEmailVerified={authUser?.emailVerified === true}
          onOpenAdmin={handleOpenAdminPanel}
          onOpenAdvent={() => setShowAdventCalendar(true)}
          onSelectPaint={handleSelectPaint}
          onSelectLivery={handleSelectLivery}
          onSelectRimFinish={handleSelectRimFinish}
          onSelectTrail={handleSelectTrail}
          onSelectOrUnlockCar={handleSelectOrUnlockCar}
          onUpgrade={handleUpgrade}
          onCameraPreset={(p) => garageEngineRef.current?.setCameraPreset(p)}
          onBack={() => setScreen('title')}
          onStartRace={() => startSoloOrLobbyRace(false)}
        />
        </Suspense>
      )}

      {/* IN-RACE HUD */}
      {(screen === 'playing' || screen === 'paused') && (
        <RaceHud
          hud={hud}
          isTrackWait={isTrackWait}
          streakMultiplier={streakMultiplier}
          minimapPath={minimapPath}
          muted={muted}
          joystickEnabled={joystickEnabled}
          isPaused={screen === 'paused'}
          isAdmin={isAdmin}
          socketConnected={socketConnected}
          chatMessages={chatMessages}
          chatConnected={socketConnected}
          chatRoomId={roomState?.roomId ?? 'APEX-1'}
          chatOpen={chatOpen}
          unreadChatCount={unreadChatCount}
          trollOpen={trollOpen}
          trollUnlocked={trollUnlocked}
          trackMapOpen={trackMapOpen}
          onToggleMute={handleToggleMute}
          onToggleJoystick={handleToggleJoystick}
          onToggleChat={handleToggleChat}
          onCloseChat={handleCloseChat}
          onSendChat={handleSendChat}
          onToggleTroll={handleToggleTroll}
          onCloseTroll={handleCloseTroll}
          onToggleTrackMap={handleToggleTrackMap}
          onCloseTrackMap={handleCloseTrackMap}
          onUnlockTroll={handleUnlockTroll}
          onLockTroll={handleLockTroll}
          onTriggerTroll={handleTriggerTroll}
          onGrantGodShield={handleGrantGodShield}
          onToggleMilitaryJet={handleToggleMilitaryJet}
          onReturnToTrack={handleReturnToTrack}
          onJoystickChange={handleJoystickChange}
          onTouchAction={handleTouchAction}
          onToggleSpectate={handleAdminToggleSpectate}
          onSpectateTarget={handleSpectateTarget}
          onCycleSpectateTarget={handleCycleSpectateTarget}
          onToggleSpectateCam={handleToggleSpectateCam}
          onSkipCountdown={handleSkipCountdown}
          onAdminEndRace={handleAdminEndRace}
          onAdminResetRoom={handleAdminResetRoom}
          onAdminBoost={handleAdminBoost}
          onOpenAdminPanel={handleOpenAdminPanel}
          arenaState={arenaState}
          arenaCountdownSec={arenaCountdownSec}
          localSocketId={localSocketId}
          canLaunchRace={!roomState || roomState.hostId === localSocketId || roomState.players.length <= 1 || isAdmin}
          onJoinNextRace={handleJoinNextRace}
          onLeaveNextRace={handleLeaveNextRace}
          onVoteMap={handleSelectMap}
          onStartMultiplayerRace={handleStartMultiplayerRace}
          onOpenLobbyFromTrack={handleOpenLobbyFromTrack}
          onExitTrackWait={exitTrackWait}
          onPause={handlePauseRace}
        />
      )}

      {/* PAUSE MODAL */}
      {screen === 'paused' && (
        <Suspense fallback={null}>
        <PauseModal
          trackName={getTrackMapConfig(activeRaceMapId).name}
          isTrackWait={isTrackWait}
          onResume={() => {
            if (document.activeElement instanceof HTMLElement) {
              document.activeElement.blur();
            }
            raceEngineRef.current?.setPaused(false);
            setScreen('playing');
          }}
          onRestart={() => (isTrackWait ? enterTrackWait() : startSoloOrLobbyRace(isSpectatorRaceRef.current))}
          onQuitToTitle={isTrackWait ? exitTrackWait : handleReturnTitle}
        />
        </Suspense>
      )}

      {/* PODIUM MODAL */}
      {screen === 'podium' && (
        <Suspense fallback={null}>
        <PodiumModal
          standings={podiumStandings}
          localPlayerId={racePlayerId}
          trackName={getTrackMapConfig(activeRaceMapId).name}
          socketConnected={socketConnected}
          localSocketId={localSocketId}
          arenaState={arenaState}
          arenaCountdownSec={arenaCountdownSec}
          onJoinNextRace={handleJoinNextRace}
          onLeaveNextRace={handleLeaveNextRace}
          onVoteMap={handleSelectMap}
          onEnterTrackWait={enterTrackWait}
          coinsEarned={lastEarnedCoins}
          streakDays={lastStreakDays}
          streakMultiplier={lastStreakMultiplier}
          streakBonusCoins={lastStreakBonus}
          missionBonusCoins={lastMissionBonus}
          completedMissions={lastCompletedMissions}
          bestLapMs={lastBestLapMs}
          hasReplay={Boolean(lastReplay)}
          onDownloadReplay={() => handleDownloadReplay(lastReplay)}
          onWatchReplay={() => {
            if (lastReplay) handleStartTitleReplay(lastReplay);
          }}
          onRaceAgain={() => startSoloOrLobbyRace(isSpectatorRaceRef.current)}
          onOpenGarage={() => setScreen('garage')}
          onReturnTitle={handleReturnTitle}
        />
        </Suspense>
      )}

      {/* MULTIPLAYER LOBBY MODAL */}
      {showLobby && (
        <Suspense fallback={null}>
        <LobbyModal
          connected={socketConnected}
          multiplayerAvailable={multiplayerAvailable}
          serverUrl={multiplayerConfig.url}
          isCustomServerUrl={multiplayerConfig.isCustomOverride}
          connectionError={socketError}
          roomState={roomState}
          arenaState={arenaState}
          arenaCountdownSec={arenaCountdownSec}
          selectedMapId={selectedMapId}
          onSelectMap={handleSelectMap}
          onJoinNextRace={handleJoinNextRace}
          onLeaveNextRace={handleLeaveNextRace}
          localSocketId={localSocketId}
          playerName={profile.playerName}
          isAdmin={isAdmin}
          onlinePlayers={publicOnlinePlayers}
          chatMessages={chatMessages}
          onSendChat={handleSendChat}
          onJoinRoom={handleJoinRoom}
          onConfigureServerUrl={handleConfigureMultiplayerServer}
          onRefreshOnline={() => socketRef.current?.emit('presence:request_directory')}
          onStartMultiplayerRace={() => {
            if ((arenaStateRef.current?.totalMapVotes ?? 0) === 0) {
              showAdminNoticeToast('Vote for a map before launching the race', 'warning');
              return;
            }
            socketRef.current?.emit('race:start', { mapId: selectedMapIdRef.current });
          }}
          onStartSoloBotRace={() => startSoloOrLobbyRace(false)}
          onEnterTrackWait={enterTrackWait}
          onStartSpectateSolo={() => startSoloOrLobbyRace(true)}
          onAdminStartSpectate={() => handleAdminStartRoomRace(true)}
          onAdminSpectateLive={handleAdminSpectateLive}
          onAdminEndRace={handleAdminEndRace}
          onAdminResetRoom={handleAdminResetRoom}
          onAdminKickPlayer={handleAdminKickPlayer}
          onAdminAnnounce={handleAdminAnnounce}
          onOpenChristmasWheel={handleOpenChristmasWheel}
          onOpenSendMoney={(recipientName) => {
            setShowLobby(false);
            setSendMoneyRecipientName(recipientName ?? null);
            setShowSendMoney(true);
          }}
          onClose={() => setShowLobby(false)}
        />
        </Suspense>
      )}

      {/* DRIVER NAME PICKER MODAL (When editing callsign) */}
      {!accountLocked && showNamePicker && screen === 'title' && (
        <Suspense fallback={null}>
        <NamePickerModal
          initialName={profile.playerName}
          isFirstVisit={false}
          onConfirm={handleConfirmDriverName}
          onCancel={() => setShowNamePicker(false)}
        />
        </Suspense>
      )}

      {/* LOOT CASES GAMBLING MODAL */}
      {!accountLocked && showCases && (
        <Suspense fallback={null}>
        <CaseOpeningModal
          profile={profile}
          userEmail={authUser?.email ?? null}
          userEmailVerified={authUser?.emailVerified === true}
          onUpdateProfile={(updater) => {
            const next = typeof updater === 'function' ? updater(profileRef.current) : updater;
            profileRef.current = next;
            saveProfile(next);
            syncProfileToCloud(next, true);
            setProfile(next);
          }}
          onClose={() => setShowCases(false)}
        />
        </Suspense>
      )}

      {/* CHRISTMAS HOLIDAY WHEEL MODAL (359 Limited Crimson Noel Sleigh Copies) */}
      {!accountLocked && showChristmasWheel && (
        <Suspense fallback={null}>
        <ChristmasWheelModal
          profile={profile}
          authUserUid={authUser?.uid ?? null}
          userEmail={authUser?.email ?? null}
          userEmailVerified={authUser?.emailVerified === true}
          isAdmin={isAdmin}
          coins={profile.coins}
          infiniteTokens={infiniteTokens}
          onUpdateProfile={(updater) => {
            const next = typeof updater === 'function' ? updater(profileRef.current) : updater;
            profileRef.current = next;
            saveProfile(next);
            syncProfileToCloud(next, true);
            setProfile(next);
          }}
          onOpenSignIn={() => {
            setShowChristmasWheel(false);
            setAuthError(null);
            setAuthNotice(null);
            setShowAuthModal(true);
          }}
          onClose={handleCloseChristmasWheel}
        />
        </Suspense>
      )}

      {/* CHRISTMAS ADVENT CALENDAR MODAL (24 Daily Holiday Doors) */}
      {!accountLocked && showAdventCalendar && (
        <Suspense fallback={null}>
        <AdventCalendarModal
          profile={profile}
          onUpdateProfile={(updater) => {
            const next = typeof updater === 'function' ? updater(profileRef.current) : updater;
            profileRef.current = next;
            saveProfile(next);
            syncProfileToCloud(next, true);
            setProfile(next);
          }}
          onClose={() => setShowAdventCalendar(false)}
        />
        </Suspense>
      )}

      {/* SEND MONEY & PRESENTS MODAL */}
      {!accountLocked && showSendMoney && (
        <Suspense fallback={null}>
        <SendMoneyModal
          authUid={authUser?.uid ?? null}
          profile={profile}
          infiniteCoins={infiniteTokens}
          onlinePlayers={publicOnlinePlayers}
          incomingGifts={incomingGifts}
          initialRecipientName={sendMoneyRecipientName}
          onUpdateProfile={(next) => {
            profileRef.current = next;
            saveProfile(next);
            setProfile(next);
          }}
          onOpenPresent={() => {
            setShowSendMoney(false);
            setActivePresentModalOpen(true);
          }}
          onOpenSignIn={() => {
            setShowSendMoney(false);
            setAuthError(null);
            setAuthNotice(null);
            setShowAuthModal(true);
          }}
          onClose={() => setShowSendMoney(false)}
        />
        </Suspense>
      )}

      {/* LIVE 3D PRESENT UNBOXING MODAL (When another racer sends you CR) */}
      {!accountLocked && activePresentModalOpen && authUser && (() => {
        const unopened = incomingGifts.filter((g) => g.status === 'pending');
        if (unopened.length === 0) return null;
        return (
          <Suspense fallback={null}>
          <PresentOpeningModal
            gifts={unopened}
            authUid={authUser.uid}
            profile={profile}
            onClaimedProfile={(nextProfile, _giftId, amount) => {
              profileRef.current = nextProfile;
              saveProfile(nextProfile);
              setProfile(nextProfile);
              showAdminNoticeToast(`Unwrapped +${amount.toLocaleString()} CR gift`, 'gift');
            }}
            onClose={() => setActivePresentModalOpen(false)}
          />
          </Suspense>
        );
      })()}

      {/* Floating Admin Notice / Reward Banner outside active racing */}
      {!accountLocked && adminToast && screen !== 'playing' && screen !== 'paused' && (
        <div className="pointer-events-none fixed top-5 left-1/2 -translate-x-1/2 z-[60] max-w-md w-[90%]">
          <div
            className={`rounded-md px-4 py-2.5 text-xs font-medium text-center border bg-[#0b0d14]/95 ${
              adminToast.tone === 'gift'
                ? 'border-emerald-400/45 text-emerald-200'
                : adminToast.tone === 'warning'
                  ? 'border-amber-400/45 text-amber-200'
                  : 'border-[#eef0f5]/16 text-[#eef0f5]'
            }`}
          >
            {adminToast.text}
          </div>
        </div>
      )}

      {/* ADMIN PANEL MODAL (verified creator account only; server re-verifies the Firebase ID token) */}
      {!accountLocked && isAdmin && adminOpen && (
        <Suspense fallback={null}>
        <AdminPanelModal
          profile={profile}
          userEmail={authUser?.email ?? null}
          userEmailVerified={authUser?.emailVerified === true}
          screen={screen}
          roomState={roomState}
          socketConnected={socketConnected}
          localSocketId={localSocketId}
          onlinePlayers={onlinePlayers}
          bannedCount={bannedCount}
          hud={hud}
          onToggleInfiniteCoins={handleToggleInfiniteCoins}
          onAddCoins={handleAddAdminCoins}
          onUnlockAll={handleUnlockAll}
          onEquipAdminSleigh={handleEquipAdminSleigh}
          onStartSoloRace={(spectatorOnly) => startSoloOrLobbyRace(spectatorOnly)}
          onAdminStartRoomRace={handleAdminStartRoomRace}
          onAdminSpectateLive={handleAdminSpectateLive}
          onAdminEndRace={handleAdminEndRace}
          onAdminResetRoom={handleAdminResetRoom}
          onAdminSkipCountdown={() => raceEngineRef.current?.skipCountdown()}
          onAdminToggleSpectate={handleAdminToggleSpectate}
          onAdminBoost={() => raceEngineRef.current?.grantAdminBoost()}
          onAdminAnnounce={handleAdminAnnounce}
          onRefreshPlayers={handleAdminRefreshPlayers}
          onKickPlayer={handleAdminKickPlayer}
          onForceLogoutPlayer={handleAdminForceLogoutPlayer}
          onToggleMutePlayer={handleAdminToggleMutePlayer}
          onWarnPlayer={handleAdminWarnPlayer}
          onGiftCoinsPlayer={handleAdminGiftCoinsPlayer}
          onTrollPlayer={handleAdminTrollPlayer}
          onSpectatePlayerRoom={handleAdminSpectatePlayerRoom}
          onBanPlayer={handleAdminBanPlayer}
          onUnbanAll={handleAdminUnbanAll}
          onClose={() => setAdminOpen(false)}
        />
        </Suspense>
      )}

      {/* OPTIONAL CLOUD ACCOUNT CREATION / SIGN-IN MODAL */}
      {authModalVisible && (
        <AuthGateModal
          authChecking={authChecking && Boolean(authUser)}
          user={authUser}
          needsProfileSetup={needsProfileSetup}
          loadingStates={authLoading}
          authError={authError}
          authNotice={authNotice}
          suggestedName={suggestedAccountName}
          onClearFeedback={handleClearAuthFeedback}
          onValidationError={(err) => {
            setAuthNotice(null);
            setAuthError(err);
          }}
          onGoogleSignIn={() => void handleGoogleSignIn()}
          onEmailSignIn={(email, password) => void handleEmailSignIn(email, password)}
          onEmailSignUp={(email, password) => void handleEmailSignUp(email, password)}
          onPasswordReset={(email) => void handlePasswordReset(email)}
          onCompleteAccountSetup={(name) => void handleCompleteAccountSetup(name)}
          onSwitchAccount={() => void handleSignOut()}
          onContinueAsGuest={!authUser ? () => setShowAuthModal(false) : undefined}
        />
      )}

      {/* ONE-TIME WELCOME TO APEX MODAL FOR NEW USERS */}
      {!accountLocked && screen === 'title' && showWelcomeModal && (
        <WelcomeModal
          playerName={profile.playerName}
          paintColor={profile.paintColor}
          onStartRace={() => {
            markWelcomeGuideSeen();
            setShowWelcomeModal(false);
            startSoloOrLobbyRace(false);
          }}
          onDismiss={() => {
            markWelcomeGuideSeen();
            setShowWelcomeModal(false);
          }}
        />
      )}

      {/* LOGIN STREAK HISTORY & MILESTONES MODAL */}
      {!accountLocked && screen === 'title' && showStreakHistory && (
        <Suspense fallback={null}>
        <LoginStreakHistoryModal
          playerName={profile.playerName}
          loginStreak={profile.loginStreak}
          dailyRewardClaimed={dailyRewardClaimed}
          onClaimDailyReward={handleClaimDailyLoginReward}
          onClose={() => setShowStreakHistory(false)}
        />
        </Suspense>
      )}
    </div>
  );
}
