import React, { useEffect, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  Pause,
  Zap,
  Flame,
  Crosshair,
  Gamepad2,
  MessageSquare,
  Plane,
  RotateCcw,
  ChevronUp,
  ChevronDown,
  Skull,
  Map as MapIcon,
  Maximize2,
  Crown,
  Eye,
  Flag,
  FastForward,
  Car,
  ChevronLeft,
  ChevronRight,
  Video,
  Clock,
  Lock,
  MapPin,
  Users,
  Home,
  Play,
  Snowflake,
  Ghost,
} from 'lucide-react';
import type {
  ArenaStatePayload,
  ChatMessage,
  HudSnapshot,
  PowerUpType,
  TrackMapId,
  TrollActionType,
} from '../shared/types';
import { RecentChatFeed, RoomChatDrawer } from './ChatPanel';
import { TrollMenu } from './TrollMenu';
import { NitroSpeedOverlay } from './NitroSpeedOverlay';
import { TrackOverviewMap } from './TrackOverviewMap';
import { TRACK_MAPS, getTrackMapConfig } from '../game/maps';
import { isChristmasReleased, isTrackMapUnlocked } from '../game/christmasEvent';
import { formatStreakMultiplier } from '../game/streak';

export type TouchActionKey = 'drift' | 'item' | 'jetClimb' | 'jetDive';

interface RaceHudProps {
  hud: HudSnapshot;
  minimapPath: Array<{ x: number; z: number }>;
  muted: boolean;
  joystickEnabled: boolean;
  isPaused: boolean;
  isAdmin?: boolean;
  socketConnected?: boolean;
  chatMessages: ChatMessage[];
  chatConnected: boolean;
  chatRoomId: string;
  chatOpen: boolean;
  unreadChatCount: number;
  trollOpen: boolean;
  trollUnlocked: boolean;
  trackMapOpen: boolean;
  onToggleMute: () => void;
  onToggleJoystick: () => void;
  onToggleChat: () => void;
  onCloseChat: () => void;
  onSendChat: (text: string) => void;
  onToggleTroll: () => void;
  onCloseTroll: () => void;
  onToggleTrackMap: () => void;
  onCloseTrackMap: () => void;
  onUnlockTroll: () => void;
  onLockTroll: () => void;
  onTriggerTroll: (action: TrollActionType, targetId: string | 'opponents' | 'all') => void;
  onGrantGodShield: () => void;
  onToggleMilitaryJet: () => void;
  onReturnToTrack: () => void;
  onPause: () => void;
  onJoystickChange: (steer: number, throttle: number, active: boolean) => void;
  onTouchAction: (key: TouchActionKey, down: boolean) => void;
  onToggleSpectate?: () => void;
  onSpectateTarget?: (targetId: string) => void;
  onCycleSpectateTarget?: (dir: 1 | -1) => void;
  onToggleSpectateCam?: () => void;
  onSkipCountdown?: () => void;
  onAdminEndRace?: () => void;
  onAdminResetRoom?: () => void;
  onAdminBoost?: () => void;
  onOpenAdminPanel?: () => void;
  arenaState?: ArenaStatePayload | null;
  arenaCountdownSec?: number;
  localSocketId?: string | null;
  canLaunchRace?: boolean;
  onJoinNextRace?: () => void;
  onLeaveNextRace?: () => void;
  onVoteMap?: (mapId: TrackMapId) => void;
  onStartMultiplayerRace?: () => void;
  onOpenLobbyFromTrack?: () => void;
  onExitTrackWait?: () => void;
  isTrackWait?: boolean;
  streakMultiplier?: number;
}

function formatTimeMs(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms < 0) return '--:--.--';
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const centis = Math.floor((ms % 1000) / 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

function ordinalSuffix(n: number): string {
  if (n === 1) return 'ST';
  if (n === 2) return 'ND';
  if (n === 3) return 'RD';
  return 'TH';
}

const POWERUP_COLORS: Record<PowerUpType, { color: string; bg: string }> = {
  nitro: { color: '#00f0ff', bg: 'rgba(0, 240, 255, 0.18)' },
  missile: { color: '#ff3b5c', bg: 'rgba(255, 59, 92, 0.2)' },
  shield: { color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.18)' },
  emp: { color: '#c084fc', bg: 'rgba(192, 132, 252, 0.2)' },
  cryo_mine: { color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.2)' },
  phase_warp: { color: '#a855f7', bg: 'rgba(168, 85, 247, 0.2)' },
  ion_strike: { color: '#eab308', bg: 'rgba(234, 179, 8, 0.2)' },
};

function PowerUpIcon({ type }: { type: PowerUpType }) {
  if (type === 'nitro') return <Flame className="w-6 h-6 text-cyan-300" />;
  if (type === 'missile') return <Crosshair className="w-6 h-6 text-rose-400" />;
  if (type === 'shield') {
    return (
      <img
        src="./assets/shield-emblem.png"
        alt="Shield"
        className="w-7 h-7 object-contain drop-shadow-[0_0_6px_rgba(56,189,248,0.65)]"
      />
    );
  }
  if (type === 'cryo_mine') return <Snowflake className="w-6 h-6 text-sky-300" />;
  if (type === 'phase_warp') return <Ghost className="w-6 h-6 text-purple-400" />;
  if (type === 'ion_strike') return <Zap className="w-6 h-6 text-yellow-300" />;
  return <Zap className="w-6 h-6 text-purple-300" />;
}

interface VirtualJoystickProps {
  disabled: boolean;
  onChange: (steer: number, throttle: number, active: boolean) => void;
}

const JOYSTICK_MAX_RADIUS = 40;

const VirtualJoystick: React.FC<VirtualJoystickProps> = ({ disabled, onChange }) => {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [knob, setKnob] = useState<{ x: number; y: number; active: boolean; reversing: boolean }>({
    x: 0,
    y: 0,
    active: false,
    reversing: false,
  });

  const resetStick = React.useCallback(() => {
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0, active: false, reversing: false });
    onChangeRef.current(0, 0, false);
  }, []);

  const updateFromClientPoint = React.useCallback((clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > JOYSTICK_MAX_RADIUS) {
      const scale = JOYSTICK_MAX_RADIUS / dist;
      dx *= scale;
      dy *= scale;
    }

    const nx = dx / JOYSTICK_MAX_RADIUS;
    const ny = dy / JOYSTICK_MAX_RADIUS;
    const mag = Math.min(1, Math.hypot(nx, ny));

    let steer = 0;
    let throttle = 0;
    let reversing = false;

    if (mag >= 0.06) {
      if (Math.abs(nx) >= 0.06) {
        const linear = (Math.abs(nx) - 0.06) / 0.94;
        steer = -Math.sign(nx) * Math.pow(linear, 1.15);
      }
      if (ny <= 0.30) {
        throttle = Math.min(1, Math.max(0.28, mag * 1.35));
      } else {
        throttle = -Math.min(1, (ny - 0.30) / 0.70);
        reversing = true;
      }
    }

    setKnob({ x: dx, y: dy, active: true, reversing });
    onChangeRef.current(steer, throttle, true);
  }, []);

  useEffect(() => {
    if (disabled) {
      resetStick();
    }
  }, [disabled, resetStick]);

  useEffect(() => {
    const onWinMove = (e: PointerEvent) => {
      if (pointerIdRef.current === null || pointerIdRef.current !== e.pointerId) return;
      updateFromClientPoint(e.clientX, e.clientY);
    };
    const onWinEnd = (e: PointerEvent) => {
      if (pointerIdRef.current === null || pointerIdRef.current !== e.pointerId) return;
      resetStick();
    };
    const onWinBlur = () => {
      if (pointerIdRef.current !== null) {
        resetStick();
      }
    };

    window.addEventListener('pointermove', onWinMove);
    window.addEventListener('pointerup', onWinEnd);
    window.addEventListener('pointercancel', onWinEnd);
    window.addEventListener('blur', onWinBlur);
    return () => {
      window.removeEventListener('pointermove', onWinMove);
      window.removeEventListener('pointerup', onWinEnd);
      window.removeEventListener('pointercancel', onWinEnd);
      window.removeEventListener('blur', onWinBlur);
    };
  }, [resetStick, updateFromClientPoint]);

  return (
    <div
      ref={baseRef}
      role="slider"
      aria-label="Steering and throttle joystick"
      aria-valuemin={-1}
      aria-valuemax={1}
      aria-valuenow={Math.round((knob.x / JOYSTICK_MAX_RADIUS) * 100) / 100}
      onPointerDown={(e) => {
        if (disabled) return;
        e.preventDefault();
        // Always adopt a fresh touch/pointer instead of getting permanently stuck on a dropped pointerId
        pointerIdRef.current = e.pointerId;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        updateFromClientPoint(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.preventDefault();
        updateFromClientPoint(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.preventDefault();
        resetStick();
      }}
      onPointerCancel={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.preventDefault();
        resetStick();
      }}
      onLostPointerCapture={(e) => {
        if (pointerIdRef.current === e.pointerId) {
          resetStick();
        }
      }}
      className="relative w-[124px] h-[124px] rounded-full bg-[#090b10]/65 border border-white/15 flex items-center justify-center touch-none select-none cursor-grab active:cursor-grabbing"
    >
      <span className="pointer-events-none absolute top-2 text-[8px] text-white/35 leading-none">▲</span>
      <span className="pointer-events-none absolute bottom-2 text-[8px] text-white/25 leading-none">▼</span>
      <span className="pointer-events-none absolute left-2.5 text-[8px] text-white/30 leading-none">◄</span>
      <span className="pointer-events-none absolute right-2.5 text-[8px] text-white/30 leading-none">►</span>

      <div className="pointer-events-none w-12 h-12 rounded-full border border-white/10" />

      <div
        style={{
          transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
        }}
        className={`pointer-events-none absolute w-12 h-12 rounded-full border-2 transition-colors duration-100 ${
          knob.active
            ? knob.reversing
              ? 'bg-[#ff3b1f]/40 border-[#ff3b1f]'
              : 'bg-sky-400/35 border-sky-300'
            : 'bg-white/12 border-white/35'
        }`}
      />
    </div>
  );
};

const RPM_SEGMENTS = 12;
const RPM_SLOTS = Array.from({ length: RPM_SEGMENTS }, (_, i) => i);

const RaceHudInner: React.FC<RaceHudProps> = ({
  hud,
  minimapPath,
  muted,
  joystickEnabled,
  isPaused,
  isAdmin = false,
  socketConnected = false,
  chatMessages,
  chatConnected,
  chatRoomId,
  chatOpen,
  unreadChatCount,
  trollOpen,
  trollUnlocked,
  trackMapOpen,
  onToggleMute,
  onToggleJoystick,
  onToggleChat,
  onCloseChat,
  onSendChat,
  onToggleTroll,
  onCloseTroll,
  onToggleTrackMap,
  onCloseTrackMap,
  onUnlockTroll,
  onLockTroll,
  onTriggerTroll,
  onGrantGodShield,
  onToggleMilitaryJet,
  onReturnToTrack,
  onPause,
  onJoystickChange,
  onTouchAction,
  onToggleSpectate,
  onSpectateTarget,
  onCycleSpectateTarget,
  onToggleSpectateCam,
  onSkipCountdown,
  onAdminEndRace,
  onAdminResetRoom,
  onAdminBoost,
  onOpenAdminPanel,
  arenaState = null,
  arenaCountdownSec = 0,
  localSocketId = null,
  canLaunchRace = false,
  onJoinNextRace,
  onLeaveNextRace,
  onVoteMap,
  onStartMultiplayerRace,
  onOpenLobbyFromTrack,
  onExitTrackWait,
  isTrackWait: isTrackWaitProp,
  streakMultiplier = 1,
}) => {
  const effectiveTrackWait = Boolean(hud.isTrackWait ?? isTrackWaitProp);
  const [driftPressed, setDriftPressed] = useState(false);
  const [climbPressed, setClimbPressed] = useState(false);
  const [divePressed, setDivePressed] = useState(false);
  const [adminQuickOpen, setAdminQuickOpen] = useState(false);
  const [trackWaitBarCollapsed, setTrackWaitBarCollapsed] = useState(false);
  const [christmasReleased, setChristmasReleased] = useState(() => isChristmasReleased());

  useEffect(() => {
    const sync = () => setChristmasReleased(isChristmasReleased());
    sync();
    const timer = window.setInterval(sync, 1000);
    window.addEventListener('apex:christmas_state', sync);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('apex:christmas_state', sync);
    };
  }, []);

  useEffect(() => {
    if (isPaused || !joystickEnabled) {
      setDriftPressed(false);
      setClimbPressed(false);
      setDivePressed(false);
    }
  }, [isPaused, joystickEnabled]);

  useEffect(() => {
    if (!isAdmin || isPaused) {
      setAdminQuickOpen(false);
    }
  }, [isAdmin, isPaused]);

  const inMilitary = hud.militaryMode !== 'none';
  const inJet = hud.militaryMode === 'jet';

  const trollRacersKey = hud.trollRacers.map((r) => `${r.id}:${r.name}:${r.color}`).join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stableTrollRacers = React.useMemo(() => hud.trollRacers, [trollRacersKey]);

  const bounds = React.useMemo(() => {
    if (minimapPath.length === 0) return { minX: -150, maxX: 300, minZ: -200, maxZ: 340 };
    let minX = Infinity,
      maxX = -Infinity,
      minZ = Infinity,
      maxZ = -Infinity;
    for (const p of minimapPath) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    if (inMilitary) {
      minX = Math.min(minX, -345);
    }
    return { minX: minX - 25, maxX: maxX + 25, minZ: minZ - 25, maxZ: maxZ + 25 };
  }, [minimapPath, inMilitary]);

  const toMapCoord = React.useCallback(
    (x: number, z: number) => {
      const w = bounds.maxX - bounds.minX || 1;
      const h = bounds.maxZ - bounds.minZ || 1;
      const scale = 76 / Math.max(w, h);
      const ox = (88 - w * scale) / 2;
      const oz = (88 - h * scale) / 2;
      return {
        cx: ox + (x - bounds.minX) * scale,
        cy: oz + (z - bounds.minZ) * scale,
      };
    },
    [bounds],
  );

  const pathD = React.useMemo(() => {
    if (minimapPath.length === 0) return '';
    return (
      minimapPath
        .map((p, i) => {
          const { cx, cy } = toMapCoord(p.x, p.z);
          return `${i === 0 ? 'M' : 'L'}${cx.toFixed(1)},${cy.toFixed(1)}`;
        })
        .join(' ') + ' Z'
    );
  }, [minimapPath, toMapCoord]);

  const baseBox = React.useMemo(() => {
    if (!inMilitary) return null;
    const tl = toMapCoord(-330, -20);
    const br = toMapCoord(-170, 140);
    return { x: tl.cx, y: tl.cy, w: Math.max(4, br.cx - tl.cx), h: Math.max(4, br.cy - tl.cy) };
  }, [inMilitary, toMapCoord]);

  const driftColor =
    hud.driftTier === 3
      ? '#ff3b1f'
      : hud.driftTier === 2
        ? '#f59e0b'
        : hud.driftTier === 1
          ? '#38bdf8'
          : '#94a3b8';

  const activeRpmSegments = Math.round(Math.min(1, Math.max(0, hud.rpmRatio)) * RPM_SEGMENTS);

  return (
    <>
      <NitroSpeedOverlay
        nitroTimer={hud.nitroTimer}
        speedKmh={hud.speedKmh}
        isPaused={isPaused}
        isJet={inJet}
      />
      <div className="pointer-events-none fixed inset-0 z-20 select-none">
      {/* Floating 3D-Projected Popups */}
      {hud.floatingPopups.map((p) => (
        <div
          key={p.id}
          style={{
            left: `${p.x}px`,
            top: `${p.y}px`,
            color: p.color,
            opacity: p.opacity,
            transform: 'translate(-50%, -50%)',
          }}
          className="fixed font-display font-bold text-xs tracking-wide drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]"
        >
          {p.text}
        </div>
      ))}

      {/* Unified Non-Overlapping Top HUD Stack */}
      <div className="pointer-events-none fixed inset-x-3 sm:inset-x-4 top-3 sm:top-4 z-20 flex flex-col gap-2">
        {/* Top Row: Telemetry Strip (Left) + Action Controls & Minimap (Right) */}
        <div className="flex items-start justify-between gap-2">
          {/* Top-Left: Slim Telemetry Strip */}
          <div
            className={`min-w-0 max-w-full flex flex-wrap items-center gap-x-2 sm:gap-x-3 gap-y-1 rounded-lg border px-2.5 sm:px-3.5 py-1.5 sm:py-2 ${
              christmasReleased
                ? 'bg-[#071118]/84 border-amber-400/25'
                : 'bg-[#090b10]/76 border-white/12'
            }`}
          >
            {hud.isSpectating ? (
              <>
                <div className="flex items-center gap-1.5 font-display text-xs font-bold text-sky-300 whitespace-nowrap">
                  <Eye className="w-3.5 h-3.5" />
                  <span className="truncate max-w-[110px] sm:max-w-[160px]">{hud.spectateTargetName ?? 'Spectating'}</span>
                </div>
                <span className="h-4 w-px bg-white/12" aria-hidden="true" />
                <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-semibold tabular-nums text-slate-200">
                  <span>#{hud.position}/{hud.totalRacers}</span>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span>Lap {hud.lap}/{hud.totalLaps}</span>
                  <span className="text-slate-600 hidden sm:inline" aria-hidden="true">·</span>
                  <span className="font-mono text-sky-300 hidden sm:inline">{formatTimeMs(hud.raceTimeMs)}</span>
                </div>
              </>
            ) : inMilitary ? (
              <>
                <div className="flex items-center gap-1.5 font-display text-[11px] sm:text-xs font-bold text-sky-300 whitespace-nowrap">
                  <Plane className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden md:inline">{inJet ? 'F-22 Fighter Jet' : 'Fort Helios Base'}</span>
                  <span className="md:hidden">{inJet ? 'F-22 Jet' : 'Fort Helios'}</span>
                </div>
                <span className="h-3.5 w-px bg-white/12" aria-hidden="true" />
                <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-semibold tabular-nums text-slate-200">
                  {inJet ? (
                    <span className="font-mono">ALT {hud.altitudeM}m</span>
                  ) : (
                    <span className="text-amber-300 whitespace-nowrap">
                      <span className="hidden sm:inline">Rockets </span>Armed
                    </span>
                  )}
                  {hud.raceCoinsEarned > 0 && (
                    <>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="font-display text-amber-300 whitespace-nowrap">+{hud.raceCoinsEarned} CR</span>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onReturnToTrack();
                  }}
                  title="Return to Race Track (R)"
                  className="pointer-events-auto rounded bg-white/12 hover:bg-white/22 px-2 py-0.5 text-[11px] font-medium text-white flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3 h-3" />
                  Track
                </button>
              </>
            ) : effectiveTrackWait ? (
              <>
                <div className="flex items-center gap-1.5 font-display text-[11px] sm:text-xs font-bold text-sky-300 whitespace-nowrap">
                  <Car className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Track Warmup</span>
                  <span className="sm:hidden">Warmup</span>
                </div>
                <span className="h-3.5 w-px bg-white/12" aria-hidden="true" />
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-semibold text-slate-200">
                  {socketConnected && arenaState?.phase === 'racing' ? (
                    <span className="flex items-center gap-1 text-amber-200 whitespace-nowrap">
                      <Lock className="w-3 h-3 text-amber-300" />
                      Race Live
                    </span>
                  ) : socketConnected && arenaState?.phase === 'joining' ? (
                    <span className="flex items-center gap-1 text-emerald-300 tabular-nums whitespace-nowrap">
                      <Clock className="w-3 h-3" />
                      Join: {arenaCountdownSec}s
                    </span>
                  ) : (
                    <span className="text-slate-300 whitespace-nowrap">Free Drive</span>
                  )}
                  {onOpenLobbyFromTrack && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onOpenLobbyFromTrack();
                      }}
                      className="pointer-events-auto rounded bg-white/10 hover:bg-white/20 px-2 py-0.5 text-[11px] font-semibold text-white flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Users className="w-3 h-3 text-sky-300" />
                      Lobby
                    </button>
                  )}
                  {onExitTrackWait && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onExitTrackWait();
                      }}
                      className="pointer-events-auto rounded bg-white/8 hover:bg-white/18 px-2 py-0.5 text-[11px] font-medium text-slate-200 flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Home className="w-3 h-3" />
                      Exit
                    </button>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="flex items-baseline gap-0.5 leading-none">
                  <span className="font-display text-xl sm:text-2xl font-extrabold italic text-white tabular-nums">{hud.position}</span>
                  <span className="font-display text-[10px] font-bold text-amber-300">{ordinalSuffix(hud.position)}</span>
                  <span className="font-mono text-[10px] text-slate-400 ml-0.5 tabular-nums">/{hud.totalRacers}</span>
                </div>

                <span className="h-5 w-px bg-white/12" aria-hidden="true" />

                <div className="flex items-center gap-2 sm:gap-2.5 text-[11px] sm:text-xs font-semibold tabular-nums">
                  <span className="text-slate-300 whitespace-nowrap">
                    Lap <span className="font-display text-white">{hud.lap}/{hud.totalLaps}</span>
                  </span>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span className="text-sky-300 font-mono">{formatTimeMs(hud.currentLapMs)}</span>
                  {hud.raceCoinsEarned > 0 && (
                    <>
                      <span className="text-slate-600 hidden sm:inline" aria-hidden="true">·</span>
                      <span className="font-display text-amber-300 whitespace-nowrap">
                        +{hud.raceCoinsEarned}
                        {(hud.streakMultiplier ?? streakMultiplier) > 1 && (
                          <span className="ml-1 text-[10px] font-mono text-emerald-300 hidden sm:inline">
                            {formatStreakMultiplier(hud.streakMultiplier ?? streakMultiplier)}
                          </span>
                        )}
                      </span>
                    </>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Top-Right: Compact Controls + Slim Radar */}
          <div className="shrink-0 flex items-start gap-1.5 sm:gap-2">
            <div className="pointer-events-auto flex flex-wrap justify-end items-center gap-1 sm:gap-1.5 max-w-[144px] sm:max-w-none">
              {isAdmin && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setAdminQuickOpen((v) => {
                      const next = !v;
                      if (next) {
                        onCloseTroll();
                        onCloseTrackMap();
                      }
                      return next;
                    });
                  }}
                  title="Admin Race Controls"
                  className={`w-8 h-8 sm:w-9 sm:h-9 rounded-md bg-[#090b10]/76 border flex items-center justify-center transition-colors cursor-pointer ${
                    adminQuickOpen
                      ? 'border-amber-400 text-amber-300 bg-amber-500/20'
                      : 'border-amber-400/45 text-amber-300 hover:border-amber-300 hover:bg-amber-500/15'
                  }`}
                >
                  <Crown className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setAdminQuickOpen(false);
                  onToggleTrackMap();
                }}
                title="Track Overview Map (M)"
                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-md bg-[#090b10]/76 border flex items-center justify-center transition-colors cursor-pointer ${
                  trackMapOpen
                    ? 'border-sky-400/55 text-sky-300'
                    : 'border-white/12 text-slate-200 hover:border-white/30 hover:text-white'
                }`}
              >
                <MapIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleJoystick();
                }}
                title={joystickEnabled ? 'Hide Joystick' : 'Show Joystick'}
                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-md bg-[#090b10]/76 border flex items-center justify-center transition-colors cursor-pointer ${
                  joystickEnabled
                    ? 'border-sky-400/55 text-sky-300'
                    : 'border-white/12 text-slate-400 hover:text-white'
                }`}
              >
                <Gamepad2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleTroll();
                }}
                title="Troll Menu (G)"
                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-md bg-[#090b10]/76 border flex items-center justify-center transition-colors cursor-pointer ${
                  trollOpen
                    ? 'border-[#ff3b1f]/70 text-[#ff3b1f]'
                    : 'border-white/12 text-slate-200 hover:border-white/30 hover:text-white'
                }`}
              >
                <Skull className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleChat();
                }}
                title="Room Chat (T)"
                className={`relative w-8 h-8 sm:w-9 sm:h-9 rounded-md bg-[#090b10]/76 border flex items-center justify-center transition-colors cursor-pointer ${
                  chatOpen
                    ? 'border-sky-400/55 text-sky-300'
                    : 'border-white/12 text-slate-200 hover:border-white/30'
                }`}
              >
                <MessageSquare className="w-4 h-4" />
                {unreadChatCount > 0 && !chatOpen && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#ff3b1f] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                    {unreadChatCount > 9 ? '9+' : unreadChatCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                title={muted ? 'Unmute Audio' : 'Mute Audio'}
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-md bg-[#090b10]/76 border border-white/12 hover:border-white/30 flex items-center justify-center text-slate-200 transition-colors cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-slate-200" />}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onPause();
                }}
                title="Pause (Esc)"
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-md bg-[#090b10]/76 border border-white/12 hover:border-white/30 flex items-center justify-center text-slate-200 transition-colors cursor-pointer"
              >
                <Pause className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleTrackMap();
              }}
              title={trackMapOpen ? 'Close Track Overview (M)' : 'Expand Track Overview (M)'}
              aria-label="Toggle Track Overview Map"
              className={`pointer-events-auto relative rounded-lg border p-1 cursor-pointer transition-colors shrink-0 ${
                christmasReleased ? 'bg-[#071118]/80' : 'bg-[#090b10]/76'
              } ${
                trackMapOpen
                  ? 'border-sky-400/65'
                  : christmasReleased
                    ? 'border-amber-400/25 hover:border-amber-300/55'
                    : 'border-white/12 hover:border-white/30'
              }`}
            >
              <svg viewBox="0 0 88 88" className="block w-[68px] h-[68px] sm:w-[88px] sm:h-[88px]">
                {baseBox && (
                  <rect
                    x={baseBox.x}
                    y={baseBox.y}
                    width={baseBox.w}
                    height={baseBox.h}
                    rx="2"
                    fill="rgba(245,158,11,0.16)"
                    stroke="rgba(245,158,11,0.6)"
                    strokeWidth="1"
                  />
                )}
                <path d={pathD} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="4.5" strokeLinejoin="round" />
                <path d={pathD} fill="none" stroke="rgba(56,189,248,0.75)" strokeWidth="1.5" strokeLinejoin="round" />
                {hud.minimapMissiles.map((m, idx) => {
                  const c = toMapCoord(m.x, m.z);
                  return <circle key={idx} cx={c.cx} cy={c.cy} r="2.5" fill="#ff3b1f" />;
                })}
                {hud.minimapRacers.map((r) => {
                  const c = toMapCoord(r.x, r.z);
                  if (r.isJet) {
                    return (
                      <polygon
                        key={r.id}
                        points={`${c.cx},${c.cy - 4.5} ${c.cx + 3.5},${c.cy + 3.5} ${c.cx - 3.5},${c.cy + 3.5}`}
                        fill={r.isPlayer ? '#38bdf8' : r.color}
                        stroke="#ffffff"
                        strokeWidth="0.9"
                      />
                    );
                  }
                  return (
                    <circle
                      key={r.id}
                      cx={c.cx}
                      cy={c.cy}
                      r={r.isPlayer ? 4 : 2.8}
                      fill={r.isPlayer ? '#ffffff' : r.color}
                      stroke={r.isPlayer ? '#ff3b1f' : '#090b10'}
                      strokeWidth={r.isPlayer ? 1.5 : 1}
                    />
                  );
                })}
              </svg>
              <span
                className="absolute bottom-1 right-1 w-4 h-4 rounded bg-[#090b10]/85 border border-white/15 text-slate-300 flex items-center justify-center"
                aria-hidden="true"
              >
                <Maximize2 className="w-2.5 h-2.5" />
              </span>
            </button>
          </div>
        </div>

        {/* Row 2: Track Wait Interactive Arena / Map Voting Bar (flows cleanly below Row 1, zero overlap) */}
        {effectiveTrackWait && !isPaused && socketConnected && arenaState && (() => {
          const totalVotes = arenaState.totalMapVotes;
          const myVote = localSocketId ? (arenaState.playerMapVotes[localSocketId] ?? null) : null;
          const inQueue = Boolean(
            localSocketId && arenaState.nextRaceRoster.some((r) => r.socketId === localSocketId),
          );
          const rosterFull = arenaState.nextRaceRoster.length >= 7 && !inQueue;
          const canVote = arenaState.phase !== 'racing' && Boolean(onVoteMap);
          return (
            <div
              className={`pointer-events-auto self-center w-full max-w-md rounded-lg border px-3 py-2 shadow-xl space-y-1.5 ${
                christmasReleased
                  ? 'bg-[#071118]/90 border-amber-400/30'
                  : 'bg-[#090b10]/86 border-white/15'
              }`}
              onPointerDown={(e) => e.stopPropagation()}
            >
              {arenaState.phase === 'racing' ? (
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="flex items-center gap-1.5 font-semibold text-amber-200 truncate">
                    <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    Race running in {arenaState.activeRoomId ?? 'ARENA'} ({getTrackMapConfig(arenaState.mapId).shortName})
                  </span>
                  <span className="text-[10px] text-slate-300 shrink-0">45s join next</span>
                </div>
              ) : arenaState.phase === 'joining' ? (
                <>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="flex items-center gap-1.5 font-bold text-sky-100">
                      <Clock className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                      Next Race in <span className="font-mono text-amber-300 tabular-nums">{arenaCountdownSec}s</span> ·{' '}
                      {arenaState.nextRaceRoster.length}/7
                    </span>
                    <div className="flex items-center gap-1.5">
                      {inQueue ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.currentTarget.blur();
                            onLeaveNextRace?.();
                          }}
                          className="rounded bg-emerald-500/20 hover:bg-emerald-500/32 border border-emerald-400/50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-200 cursor-pointer"
                        >
                          Joined ✓
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={rosterFull}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            onJoinNextRace?.();
                          }}
                          className="rounded bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 px-2.5 py-0.5 text-[10px] font-extrabold text-slate-950 cursor-pointer"
                        >
                          {rosterFull ? 'Full (7/7)' : 'Join Race'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          setTrackWaitBarCollapsed((v) => !v);
                        }}
                        className="rounded bg-white/8 hover:bg-white/16 px-1.5 py-0.5 text-[10px] text-slate-300 cursor-pointer"
                        title={trackWaitBarCollapsed ? 'Show Map Vote' : 'Minimize'}
                      >
                        {trackWaitBarCollapsed ? 'Maps' : 'Hide'}
                      </button>
                    </div>
                  </div>
                  <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.max(0, (arenaCountdownSec / 45) * 100))}%` }}
                    />
                  </div>
                </>
              ) : (
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="flex items-center gap-1.5 font-semibold text-slate-200 truncate">
                    <MapPin className="w-3.5 h-3.5 text-[#ff3b1f] shrink-0" />
                    {totalVotes === 0
                      ? 'Vote map to start race'
                      : `Leading: ${getTrackMapConfig(arenaState.mapId).shortName} (${totalVotes}v)`}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {canLaunchRace && totalVotes > 0 && onStartMultiplayerRace && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onStartMultiplayerRace();
                        }}
                        className="rounded bg-[#ff3b1f] hover:bg-[#ff5138] px-2.5 py-0.5 text-[10px] font-bold text-white flex items-center gap-1 cursor-pointer"
                      >
                        <Play className="w-2.5 h-2.5 fill-current" />
                        Launch
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        setTrackWaitBarCollapsed((v) => !v);
                      }}
                      className="rounded bg-white/8 hover:bg-white/16 px-1.5 py-0.5 text-[10px] text-slate-300 cursor-pointer"
                      title={trackWaitBarCollapsed ? 'Show Map Vote' : 'Minimize'}
                    >
                      {trackWaitBarCollapsed ? 'Maps' : 'Hide'}
                    </button>
                  </div>
                </div>
              )}

              {canVote && !trackWaitBarCollapsed && (
                <div className="grid grid-cols-4 gap-1">
                  {TRACK_MAPS.map((map) => {
                    const mapUnlocked = isTrackMapUnlocked(map.id) || christmasReleased;
                    const votes = arenaState.mapVotes[map.id] ?? 0;
                    const isMyVote = myVote === map.id;
                    const isLead = totalVotes > 0 && arenaState.mapId === map.id;
                    return (
                      <button
                        key={map.id}
                        type="button"
                        disabled={!mapUnlocked}
                        title={!mapUnlocked ? 'Unlocks at Christmas countdown' : map.name}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          if (!mapUnlocked) return;
                          onVoteMap?.(map.id);
                        }}
                        className={`rounded border px-1.5 py-1 text-[10px] font-semibold flex items-center justify-between gap-1 transition-colors ${
                          !mapUnlocked
                            ? 'bg-white/[0.02] border-white/10 text-slate-500 opacity-60 cursor-not-allowed'
                            : isMyVote
                              ? 'bg-sky-500/25 border-sky-400/75 text-white cursor-pointer'
                              : isLead
                                ? 'bg-white/12 border-white/45 text-white cursor-pointer'
                                : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/10 text-slate-300 cursor-pointer'
                        }`}
                      >
                        <span className="flex items-center gap-1 truncate">
                          {!mapUnlocked && <Lock className="w-2.5 h-2.5 text-amber-300 shrink-0" />}
                          <span className="truncate">{map.shortName}</span>
                        </span>
                        <span className="font-mono text-[9px] text-slate-200 tabular-nums shrink-0">
                          {!mapUnlocked ? 'Soon' : `${votes}v`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {/* Row 3: Wrong Way / Banner (centered below top HUD) & Collapsible Chat Feed (left) */}
        {hud.wrongWay && !hud.countdownText && (
          <div className="self-center rounded-md bg-[#ff3b1f] px-4 py-1 font-display text-xs font-bold tracking-widest text-white">
            Wrong Way
          </div>
        )}

        {hud.bannerText && !hud.wrongWay && (
          <div
            className={`self-center rounded-md px-4 py-1 font-display text-xs font-bold tracking-wider border ${
              hud.bannerTone === 'boost'
                ? 'bg-[#090b10]/85 border-sky-400/50 text-sky-200'
                : hud.bannerTone === 'warning'
                  ? 'bg-[#090b10]/85 border-[#ff3b1f]/60 text-rose-200'
                  : hud.bannerTone === 'combat'
                    ? 'bg-[#090b10]/85 border-amber-400/50 text-amber-200'
                    : 'bg-[#090b10]/85 border-white/18 text-white'
            }`}
          >
            {hud.bannerText}
          </div>
        )}

        <div className="self-start">
          {chatOpen ? (
            <RoomChatDrawer
              messages={chatMessages}
              connected={chatConnected}
              roomId={chatRoomId}
              showQuickPhrases
              onSend={onSendChat}
              onClose={onCloseChat}
            />
          ) : (
            <RecentChatFeed messages={chatMessages} />
          )}
        </div>
      </div>

      {/* Top-Right: High-Level Track Overview Map Overlay */}
      {trackMapOpen && (
        <TrackOverviewMap
          minimapPath={minimapPath}
          racers={hud.minimapRacers}
          missiles={hud.minimapMissiles}
          totalLaps={hud.totalLaps}
          militaryMode={hud.militaryMode}
          spectateTargetId={hud.spectateTargetId}
          onSpectateRacer={isAdmin ? onSpectateTarget : undefined}
          onClose={onCloseTrackMap}
        />
      )}

      {/* Top-Right: Admin Quick Actions Drawer */}
      {isAdmin && adminQuickOpen && (
        <div
          className="pointer-events-auto fixed top-[104px] sm:top-[116px] right-3 sm:right-4 z-40 w-60 rounded-lg bg-[#0b0e15]/95 border border-amber-400/35 p-3 shadow-2xl space-y-2"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
            <span className="flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
              <Crown className="w-3.5 h-3.5" />
              Admin Quick Controls
            </span>
            <span className="font-mono text-[9px] text-slate-400 uppercase">king347</span>
          </div>

          <div className="space-y-1.5">
            {!hud.spectatorOnly && onToggleSpectate && (
              <button
                type="button"
                onClick={() => {
                  onToggleSpectate();
                  setAdminQuickOpen(false);
                }}
                className="w-full rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 px-2.5 py-2 text-xs font-semibold text-white flex items-center gap-2 cursor-pointer transition-colors"
              >
                {hud.isSpectating ? <Car className="w-3.5 h-3.5 text-emerald-300" /> : <Eye className="w-3.5 h-3.5 text-sky-300" />}
                {hud.isSpectating ? 'Back to Driver Seat' : 'Spectate Mode (Autopilot)'}
              </button>
            )}

            {hud.countdownActive && onSkipCountdown && (
              <button
                type="button"
                onClick={() => {
                  onSkipCountdown();
                  setAdminQuickOpen(false);
                }}
                className="w-full rounded-md bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 px-2.5 py-2 text-xs font-semibold text-amber-100 flex items-center gap-2 cursor-pointer transition-colors"
              >
                <FastForward className="w-3.5 h-3.5 text-amber-300" />
                Skip Countdown
              </button>
            )}

            {onAdminEndRace && (
              <button
                type="button"
                onClick={() => {
                  onAdminEndRace();
                  setAdminQuickOpen(false);
                }}
                className="w-full rounded-md bg-rose-500/18 hover:bg-rose-500/28 border border-rose-400/45 px-2.5 py-2 text-xs font-semibold text-rose-100 flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Flag className="w-3.5 h-3.5 text-rose-300" />
                End Race Immediately
              </button>
            )}

            {!hud.spectatorOnly && onAdminBoost && (
              <button
                type="button"
                onClick={() => {
                  onAdminBoost();
                  setAdminQuickOpen(false);
                }}
                className="w-full rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 px-2.5 py-2 text-xs font-semibold text-sky-200 flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Zap className="w-3.5 h-3.5 text-sky-300" />
                Admin Boost + Shield
              </button>
            )}

            {socketConnected && onAdminResetRoom && (
              <button
                type="button"
                onClick={() => {
                  onAdminResetRoom();
                  setAdminQuickOpen(false);
                }}
                className="w-full rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 px-2.5 py-2 text-xs font-semibold text-slate-200 flex items-center gap-2 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-300" />
                Return Room to Lobby
              </button>
            )}

            {onOpenAdminPanel && (
              <button
                type="button"
                onClick={() => {
                  setAdminQuickOpen(false);
                  onOpenAdminPanel();
                }}
                className="w-full rounded-md bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 px-2.5 py-1.5 text-[11px] font-semibold text-amber-200 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Crown className="w-3.5 h-3.5" />
                Full Admin Center
              </button>
            )}
          </div>
        </div>
      )}

      {/* Top-Right: Collapsible Troll Menu */}
      {trollOpen && (
        <div
          className="pointer-events-auto fixed top-[104px] sm:top-[116px] right-3 sm:right-4 z-40 max-h-[calc(100vh-14.5rem)] overflow-y-auto rounded-lg"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <TrollMenu
            racers={stableTrollRacers}
            moonGravity={hud.moonGravity}
            unlocked={trollUnlocked}
            onUnlock={onUnlockTroll}
            onLock={onLockTroll}
            onTriggerTroll={onTriggerTroll}
            onGrantGodShield={onGrantGodShield}
            onClose={onCloseTroll}
          />
        </div>
      )}

      {/* Center Countdown */}
      {hud.countdownText && (
        <div className="fixed inset-x-0 top-1/4 flex justify-center">
          <div className="font-display text-7xl font-extrabold italic tracking-tight text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.85)]">
            {hud.countdownText}
          </div>
        </div>
      )}

      {/* Bottom-Center: Spectator Camera Director Bar */}
      {hud.isSpectating && (
        <div
          className="pointer-events-auto fixed bottom-5 left-1/2 -translate-x-1/2 z-30 w-[calc(100vw-2rem)] max-w-md rounded-lg bg-[#090b10]/85 border border-sky-400/35 px-3 py-2.5 shadow-2xl space-y-2"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onCycleSpectateTarget?.(-1)}
                title="Previous Racer"
                className="w-7 h-7 rounded bg-white/[0.06] hover:bg-white/[0.14] border border-white/12 flex items-center justify-center text-slate-200 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="px-2 text-center min-w-[120px]">
                <div className="font-mono text-[9px] uppercase tracking-wider text-sky-300">Spectating</div>
                <div className="font-display text-xs font-bold text-white truncate">
                  {hud.spectateTargetName ?? 'Racer'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onCycleSpectateTarget?.(1)}
                title="Next Racer"
                className="w-7 h-7 rounded bg-white/[0.06] hover:bg-white/[0.14] border border-white/12 flex items-center justify-center text-slate-200 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onToggleSpectateCam?.()}
                title="Switch Chase / Heli Camera"
                className="rounded bg-white/[0.06] hover:bg-white/[0.14] border border-white/12 px-2 py-1 text-[11px] font-semibold text-slate-100 flex items-center gap-1 cursor-pointer"
              >
                <Video className="w-3 h-3 text-sky-300" />
                {hud.spectateCamMode === 'heli' ? 'Heli' : 'Chase'}
              </button>

              {!hud.spectatorOnly && onToggleSpectate && (
                <button
                  type="button"
                  onClick={onToggleSpectate}
                  className="rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 flex items-center gap-1 cursor-pointer"
                >
                  <Car className="w-3 h-3" />
                  Drive
                </button>
              )}

              {isAdmin && onAdminEndRace && (
                <button
                  type="button"
                  onClick={onAdminEndRace}
                  title="End Race Now"
                  className="rounded bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/45 px-2 py-1 text-[11px] font-semibold text-rose-200 flex items-center gap-1 cursor-pointer"
                >
                  <Flag className="w-3 h-3" />
                  End
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {hud.minimapRacers.map((r) => {
              const active = r.id === hud.spectateTargetId;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onSpectateTarget?.(r.id)}
                  className={`shrink-0 rounded px-2 py-1 text-[10px] font-semibold flex items-center gap-1.5 border cursor-pointer transition-colors ${
                    active
                      ? 'bg-sky-400/22 border-sky-400/70 text-white'
                      : 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/[0.1]'
                  }`}
                >
                  <span className="font-mono text-slate-400">#{r.position}</span>
                  <span className="w-2 h-2 rounded-xs shrink-0" style={{ backgroundColor: r.color }} />
                  <span>{r.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Bottom-Center: Contextual Target Lock, Troll Debuffs, Shield, or Drift Bar */}
      {!hud.isSpectating &&
        (inMilitary || hud.reversedTimer > 0 || hud.frozenTimer > 0 || hud.shieldTimer > 0 || hud.driftCharge > 0.02) && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 w-48">
          {hud.frozenTimer > 0 && (
            <div className="rounded bg-[#090b10]/88 border border-sky-400/55 px-2.5 py-0.5 font-mono text-[10px] font-bold text-sky-200 tabular-nums">
              Frozen · {hud.frozenTimer.toFixed(1)}s
            </div>
          )}

          {hud.reversedTimer > 0 && (
            <div className="rounded bg-[#090b10]/88 border border-[#ff3b1f]/60 px-2.5 py-0.5 font-mono text-[10px] font-bold text-rose-200 tabular-nums">
              Steering Inverted · {hud.reversedTimer.toFixed(1)}s
            </div>
          )}

          {inMilitary && hud.lockedTargetName && (
            <div className="flex items-center gap-1.5 font-display text-[11px] font-bold tracking-wide text-rose-300 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
              <Crosshair className="w-3.5 h-3.5 text-[#ff3b1f]" />
              Lock · {hud.lockedTargetName}
            </div>
          )}

          {inMilitary && (
            <div className="text-[10px] font-medium text-slate-300/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] whitespace-nowrap">
              {inJet
                ? 'Shift Climb · C Dive · Space Rocket · F Exit'
                : 'F Fly Fighter Jet · Space Fire Rocket · R Track'}
            </div>
          )}

          {hud.shieldTimer > 0 && (
            <div className="w-36 space-y-0.5">
              <div className="flex items-center justify-between text-[10px] font-semibold text-sky-300 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
                <span className="inline-flex items-center gap-1">
                  <img
                    src="./assets/shield-emblem.png"
                    alt=""
                    className="w-3.5 h-3.5 object-contain"
                  />
                  Shield
                </span>
                <span className="font-mono tabular-nums">{hud.shieldTimer.toFixed(1)}s</span>
              </div>
              <div className="h-1 rounded-full bg-black/60 overflow-hidden">
                <div
                  className="h-full bg-sky-400"
                  style={{
                    width: `${Math.min(100, (hud.shieldTimer / hud.maxShieldTimer) * 100)}%`,
                  }}
                />
              </div>
            </div>
          )}

          {!inJet && hud.driftCharge > 0.02 && (
            <div className="w-36 space-y-0.5">
              <div
                style={{ color: driftColor }}
                className="text-center font-display text-[10px] font-bold tracking-wider drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]"
              >
                {hud.driftTier > 0 ? `Drift Tier ${hud.driftTier}` : 'Drift'}
              </div>
              <div className="h-1 rounded-full bg-black/60 overflow-hidden">
                <div
                  className="h-full"
                  style={{
                    width: `${Math.min(100, hud.driftCharge * 100)}%`,
                    backgroundColor: driftColor,
                  }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bottom-Left: Virtual Analog Joystick */}
      {joystickEnabled && !hud.isSpectating && (
        <div className="pointer-events-auto fixed bottom-5 left-5 touch-none">
          <VirtualJoystick disabled={isPaused || !joystickEnabled} onChange={onJoystickChange} />
        </div>
      )}

      {/* Bottom-Right: Motorsport Speedometer + Segmented RPM Bar + Action Controls */}
      <div className="fixed bottom-5 right-5 flex flex-col items-end gap-2.5">
        <div className="flex flex-col items-end drop-shadow-[0_2px_8px_rgba(0,0,0,0.92)]">
          <div className="flex items-baseline gap-1.5 leading-none">
            <span className="font-display text-4xl font-extrabold italic text-white tabular-nums">
              {hud.speedKmh}
            </span>
            <span className="font-display text-[10px] font-bold text-slate-300">KM/H</span>
            <span className="font-mono text-xs font-bold text-sky-300 tabular-nums ml-1">
              {inJet ? `${hud.altitudeM}M` : `G${hud.gear}`}
            </span>
          </div>
          <div className="mt-1.5 w-32 flex items-center gap-[2px]" aria-hidden="true">
            {RPM_SLOTS.map((idx) => {
              const lit = idx < activeRpmSegments;
              const segColor = !lit
                ? 'bg-white/14'
                : hud.nitroTimer > 0 || inJet
                  ? 'bg-sky-300'
                  : idx >= 10
                    ? 'bg-[#ff3b1f]'
                    : idx >= 7
                      ? 'bg-amber-400'
                      : 'bg-white';
              return <span key={idx} className={`h-1 flex-1 rounded-[1px] ${segColor}`} />;
            })}
          </div>
        </div>

        {/* Right-thumb Action Cluster (hidden while spectating) */}
        {!hud.isSpectating && (
        <div className="pointer-events-auto flex items-center gap-2 touch-none">
          {inJet ? (
            <>
              {joystickEnabled && (
                <div className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    aria-label="Climb higher"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {
                        // ignore
                      }
                      setClimbPressed(true);
                      onTouchAction('jetClimb', true);
                    }}
                    onPointerUp={(e) => {
                      e.preventDefault();
                      setClimbPressed(false);
                      onTouchAction('jetClimb', false);
                    }}
                    onPointerCancel={() => {
                      setClimbPressed(false);
                      onTouchAction('jetClimb', false);
                    }}
                    onLostPointerCapture={() => {
                      setClimbPressed(false);
                      onTouchAction('jetClimb', false);
                    }}
                    className={`w-11 h-9 rounded-md border flex items-center justify-center touch-none select-none cursor-pointer transition-colors ${
                      climbPressed
                        ? 'bg-sky-400/40 border-sky-300 text-white'
                        : 'bg-[#090b10]/74 border-white/18 text-sky-300'
                    }`}
                  >
                    <ChevronUp className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Dive lower"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {
                        // ignore
                      }
                      setDivePressed(true);
                      onTouchAction('jetDive', true);
                    }}
                    onPointerUp={(e) => {
                      e.preventDefault();
                      setDivePressed(false);
                      onTouchAction('jetDive', false);
                    }}
                    onPointerCancel={() => {
                      setDivePressed(false);
                      onTouchAction('jetDive', false);
                    }}
                    onLostPointerCapture={() => {
                      setDivePressed(false);
                      onTouchAction('jetDive', false);
                    }}
                    className={`w-11 h-9 rounded-md border flex items-center justify-center touch-none select-none cursor-pointer transition-colors ${
                      divePressed
                        ? 'bg-amber-400/40 border-amber-300 text-white'
                        : 'bg-[#090b10]/74 border-white/18 text-amber-300'
                    }`}
                  >
                    <ChevronDown className="w-5 h-5" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={onToggleMilitaryJet}
                title="Exit Jet to Base (F)"
                className="w-14 h-14 rounded-full bg-[#090b10]/74 hover:bg-[#131823] border-2 border-sky-400/45 flex flex-col items-center justify-center font-display text-[10px] font-bold text-sky-200 cursor-pointer"
              >
                <Plane className="w-4 h-4 mb-0.5" />
                Exit
              </button>

              <button
                type="button"
                aria-label="Fire Homing Rocket"
                onPointerDown={(e) => {
                  e.preventDefault();
                  onTouchAction('item', true);
                }}
                className={`w-16 h-16 rounded-full border-2 flex flex-col items-center justify-center touch-none select-none cursor-pointer active:scale-95 transition-transform ${
                  hud.rocketReady
                    ? 'bg-[#ff3b1f]/35 border-[#ff3b1f] text-white'
                    : 'bg-[#090b10]/74 border-[#ff3b1f]/35 text-rose-300/60'
                }`}
              >
                <Crosshair className="w-6 h-6 text-rose-200" />
                <span className="font-display text-[9px] font-bold mt-0.5">Rocket</span>
              </button>
            </>
          ) : inMilitary ? (
            <>
              <button
                type="button"
                onClick={onToggleMilitaryJet}
                title="Fly Military Fighter Jet (F)"
                className={`w-14 h-14 rounded-full border-2 flex flex-col items-center justify-center font-display text-[10px] font-bold cursor-pointer transition-colors ${
                  hud.nearParkedJet
                    ? 'bg-sky-400/35 border-sky-300 text-white'
                    : 'bg-[#090b10]/74 border-sky-400/45 text-sky-200 hover:bg-sky-500/20'
                }`}
              >
                <Plane className="w-4 h-4 mb-0.5" />
                Jet
              </button>

              <button
                type="button"
                aria-label="Fire Homing Rocket"
                onPointerDown={(e) => {
                  e.preventDefault();
                  onTouchAction('item', true);
                }}
                className={`w-16 h-16 rounded-full border-2 flex flex-col items-center justify-center touch-none select-none cursor-pointer active:scale-95 transition-transform ${
                  hud.rocketReady
                    ? 'bg-[#ff3b1f]/35 border-[#ff3b1f] text-white'
                    : 'bg-[#090b10]/74 border-[#ff3b1f]/35 text-rose-300/60'
                }`}
              >
                <Crosshair className="w-6 h-6 text-rose-200" />
                <span className="font-display text-[9px] font-bold mt-0.5">Rocket</span>
              </button>
            </>
          ) : (
            <>
              {joystickEnabled && (
                <button
                  type="button"
                  aria-label="Hold to drift"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    try {
                      e.currentTarget.setPointerCapture(e.pointerId);
                    } catch {
                      // ignore
                    }
                    setDriftPressed(true);
                    onTouchAction('drift', true);
                  }}
                  onPointerUp={(e) => {
                    e.preventDefault();
                    setDriftPressed(false);
                    onTouchAction('drift', false);
                  }}
                  onPointerCancel={(e) => {
                    e.preventDefault();
                    setDriftPressed(false);
                    onTouchAction('drift', false);
                  }}
                  onLostPointerCapture={() => {
                    setDriftPressed(false);
                    onTouchAction('drift', false);
                  }}
                  className={`w-14 h-14 rounded-full border-2 flex items-center justify-center font-display text-[11px] font-bold touch-none select-none cursor-pointer transition-colors ${
                    driftPressed
                      ? 'bg-amber-400/40 border-amber-300 text-white'
                      : 'bg-[#090b10]/74 border-amber-400/45 text-amber-300'
                  }`}
                >
                  Drift
                </button>
              )}

              <button
                type="button"
                aria-label={hud.activePowerUp ? `Use ${hud.activePowerUp}` : 'Empty item slot'}
                onPointerDown={(e) => {
                  if (!hud.activePowerUp) return;
                  e.preventDefault();
                  onTouchAction('item', true);
                }}
                style={{
                  backgroundColor: hud.activePowerUp ? POWERUP_COLORS[hud.activePowerUp].bg : 'rgba(9,11,16,0.74)',
                  borderColor: hud.activePowerUp ? POWERUP_COLORS[hud.activePowerUp].color : 'rgba(255,255,255,0.16)',
                }}
                className={`w-16 h-16 rounded-full border-2 flex flex-col items-center justify-center touch-none select-none transition-transform ${
                  hud.activePowerUp ? 'cursor-pointer active:scale-95' : 'opacity-70'
                }`}
              >
                {hud.activePowerUp ? (
                  <>
                    <PowerUpIcon type={hud.activePowerUp} />
                    <span className="font-display text-[9px] font-bold text-white/90 mt-0.5">
                      {joystickEnabled ? 'Use' : 'Space'}
                    </span>
                  </>
                ) : (
                  <span className="font-display text-[10px] font-semibold text-slate-500">Item</span>
                )}
              </button>
            </>
          )}
        </div>
        )}
      </div>
      </div>
    </>
  );
};

export const RaceHud = React.memo(RaceHudInner);
