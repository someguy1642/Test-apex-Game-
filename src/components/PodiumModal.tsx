import React, { useState } from 'react';
import {
  Trophy,
  Coins,
  RotateCcw,
  Wrench,
  Play,
  Home,
  CheckCircle2,
  Download,
  Film,
  Flame,
  Clock,
  Lock,
  MapPin,
  Car,
} from 'lucide-react';
import type { ArenaStatePayload, DailyMission, PodiumEntry, TrackMapId } from '../shared/types';
import { TRACK_MAPS, getTrackMapConfig } from '../game/maps';
import { isChristmasReleased, isTrackMapUnlocked } from '../game/christmasEvent';
import { formatStreakMultiplier } from '../game/streak';

function formatTime(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms <= 0) return '--:--.--';
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const centis = Math.floor((ms % 1000) / 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

interface PauseModalProps {
  trackName?: string;
  isTrackWait?: boolean;
  onResume: () => void;
  onRestart: () => void;
  onQuitToTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  trackName = 'Helios Gorge GP',
  isTrackWait = false,
  onResume,
  onRestart,
  onQuitToTitle,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#05070b]/82 p-4">
      <div className="w-full max-w-sm rounded-lg bg-[#0b0e15] border border-white/12 p-6 shadow-2xl space-y-5">
        <div>
          <div className="text-[11px] font-semibold text-slate-400">{trackName}</div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-white mt-0.5">
            {isTrackWait ? 'Track Warmup Paused' : 'Race Paused'}
          </h2>
        </div>

        <div className="space-y-2">
          <button
            onClick={onResume}
            className="w-full rounded-md bg-[#ff3b1f] hover:bg-[#ff5138] text-white py-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Play className="w-4 h-4 fill-current" />
            {isTrackWait ? 'Resume Driving' : 'Resume Race'}
          </button>
          <button
            onClick={onRestart}
            className="w-full rounded-md bg-white/[0.08] hover:bg-white/[0.14] border border-white/12 text-white py-2.5 text-xs font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            {isTrackWait ? 'Reset to Grid' : 'Restart'}
          </button>
          <button
            onClick={onQuitToTitle}
            className="w-full rounded-md bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 text-slate-300 py-2.5 text-xs font-medium flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Home className="w-4 h-4" />
            Back to Title
          </button>
        </div>
      </div>
    </div>
  );
};

interface PodiumModalProps {
  standings: PodiumEntry[];
  localPlayerId: string;
  trackName?: string;
  socketConnected?: boolean;
  localSocketId?: string | null;
  arenaState?: ArenaStatePayload | null;
  arenaCountdownSec?: number;
  onJoinNextRace?: () => void;
  onLeaveNextRace?: () => void;
  onVoteMap?: (mapId: TrackMapId) => void;
  onEnterTrackWait?: () => void;
  coinsEarned: number;
  streakDays: number;
  streakMultiplier: number;
  streakBonusCoins: number;
  missionBonusCoins: number;
  completedMissions: DailyMission[];
  bestLapMs: number | null;
  hasReplay: boolean;
  onDownloadReplay: () => void;
  onWatchReplay: () => void;
  onRaceAgain: () => void;
  onOpenGarage: () => void;
  onReturnTitle: () => void;
}

export const PodiumModal: React.FC<PodiumModalProps> = ({
  standings,
  localPlayerId,
  trackName = 'Helios Gorge GP',
  socketConnected = false,
  localSocketId = null,
  arenaState = null,
  arenaCountdownSec = 0,
  onJoinNextRace,
  onLeaveNextRace,
  onVoteMap,
  onEnterTrackWait,
  coinsEarned,
  streakDays,
  streakMultiplier,
  streakBonusCoins,
  missionBonusCoins,
  completedMissions,
  bestLapMs,
  hasReplay,
  onDownloadReplay,
  onWatchReplay,
  onRaceAgain,
  onOpenGarage,
  onReturnTitle,
}) => {
  const [replaySaved, setReplaySaved] = useState(false);
  const playerEntry = standings.find((s) => s.id === localPlayerId);
  const isSpectator = !playerEntry;
  const winner = standings[0];
  const arenaPhase = socketConnected && arenaState ? arenaState.phase : 'idle';
  const arenaIsJoining = arenaPhase === 'joining';
  const arenaIsRacing = arenaPhase === 'racing';
  const inNextQueue = Boolean(
    localSocketId && arenaState?.nextRaceRoster.some((p) => p.socketId === localSocketId),
  );
  const nextRosterFull = Boolean(arenaState && arenaState.nextRaceRoster.length >= 7 && !inNextQueue);
  const totalMapVotes = socketConnected && arenaState ? arenaState.totalMapVotes : 0;
  const myVotedMapId =
    socketConnected && localSocketId && arenaState ? (arenaState.playerMapVotes[localSocketId] ?? null) : null;

  const handleSaveReplay = () => {
    onDownloadReplay();
    setReplaySaved(true);
    window.setTimeout(() => setReplaySaved(false), 2400);
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#05070b]/84 p-4">
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-lg bg-[#0b0e15] border border-white/12 p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <Trophy className="w-6 h-6 text-amber-400 shrink-0" />
            <div>
              <div className="text-[11px] font-semibold text-slate-400">Official Classification · {trackName}</div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-white">
                {isSpectator
                  ? winner
                    ? `Winner: ${winner.name}`
                    : 'Race Ended'
                  : playerEntry.place === 1
                    ? 'Victory — 1st Place'
                    : `Finished #${playerEntry.place}`}
              </h2>
            </div>
          </div>

          <div className="text-right shrink-0">
            {isSpectator ? (
              <div className="font-mono text-xs font-semibold text-sky-300">Spectator Mode</div>
            ) : (
              <div className="flex items-center justify-end gap-1.5 font-display text-lg font-bold text-amber-300 tabular-nums">
                <Coins className="w-4 h-4 text-amber-400" />
                +{coinsEarned + streakBonusCoins + missionBonusCoins} CR
              </div>
            )}
            <div className="text-[11px] text-slate-400 tabular-nums">
              Best Lap <span className="font-mono text-slate-200">{formatTime(bestLapMs)}</span>
            </div>
          </div>
        </div>

        {!isSpectator && streakBonusCoins > 0 && (
          <div className="border-y border-amber-400/25 bg-amber-500/[0.06] px-3 py-2 flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-medium text-amber-100">
              <Flame className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              Day {streakDays} Login Streak ({formatStreakMultiplier(streakMultiplier)} Race Coins)
            </span>
            <span className="font-display font-bold text-amber-300 tabular-nums">+{streakBonusCoins} CR</span>
          </div>
        )}

        {completedMissions.length > 0 && (
          <div className="border-y border-emerald-400/25 bg-emerald-500/[0.06] px-3 py-2.5 space-y-1.5">
            <div className="text-[11px] font-semibold text-emerald-300">
              Daily Missions Completed (+{missionBonusCoins} Bonus CR)
            </div>
            {completedMissions.map((m) => (
              <div key={m.id} className="flex items-center justify-between text-xs text-white">
                <span className="flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  {m.title}
                </span>
                <span className="font-display font-bold text-amber-300 tabular-nums">+{m.rewardCoins} CR</span>
              </div>
            ))}
          </div>
        )}

        {/* Motorsport Classification Table */}
        <div className="divide-y divide-white/8 border-y border-white/10">
          {standings.map((entry) => {
            const isYou = entry.id === localPlayerId;
            return (
              <div
                key={entry.id}
                className={`flex items-center justify-between px-2 py-2.5 ${
                  isYou ? 'bg-white/[0.04]' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-6 text-center font-display text-sm font-extrabold tabular-nums shrink-0 ${
                      entry.place === 1
                        ? 'text-amber-300'
                        : entry.place === 2
                          ? 'text-slate-200'
                          : entry.place === 3
                            ? 'text-amber-600'
                            : 'text-slate-500'
                    }`}
                  >
                    {entry.place}
                  </span>
                  <span
                    className="w-2.5 h-2.5 rounded-xs border border-white/20 shrink-0"
                    style={{ backgroundColor: entry.paintColor }}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">
                      {entry.name}
                      {isYou && <span className="text-sky-300 font-normal"> · You</span>}
                    </div>
                    <div className="text-[11px] text-slate-400 capitalize">{entry.carModel}</div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="font-mono text-xs font-medium text-slate-200 tabular-nums">
                    {entry.finishTimeMs ? formatTime(entry.finishTimeMs) : 'Running'}
                  </div>
                  <div className="font-display text-[11px] font-bold text-amber-400 tabular-nums">
                    +{entry.rewardCoins} CR
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {hasReplay && (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleSaveReplay}
              className={`rounded-md py-2.5 px-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors border whitespace-nowrap ${
                replaySaved
                  ? 'bg-emerald-500/18 border-emerald-400/45 text-emerald-200'
                  : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/12 text-slate-100'
              }`}
            >
              {replaySaved ? <CheckCircle2 className="w-4 h-4 text-emerald-300" /> : <Download className="w-4 h-4 text-sky-300" />}
              {replaySaved ? 'Replay Saved' : 'Save Replay JSON'}
            </button>
            <button
              type="button"
              onClick={onWatchReplay}
              className="rounded-md bg-sky-500/18 hover:bg-sky-500/28 border border-sky-400/45 text-sky-100 py-2.5 px-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Film className="w-4 h-4 text-sky-300" />
              Watch Replay
            </button>
          </div>
        )}

        {socketConnected && arenaIsJoining && arenaState && (
          <div className="rounded-lg border border-sky-400/45 bg-sky-500/[0.09] px-3.5 py-2.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-1.5 font-bold text-sky-100">
                <Clock className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                Next Race Join Window
              </span>
              <span className="font-mono text-sm font-extrabold text-amber-300 tabular-nums">
                {arenaCountdownSec}s
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(0, (arenaCountdownSec / 45) * 100))}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-300">
              <span>
                {arenaState.nextRaceRoster.length}/7 joined ·{' '}
                {totalMapVotes > 0
                  ? `Leading: ${getTrackMapConfig(arenaState.mapId).shortName}`
                  : 'Vote for next map'}
              </span>
              {inNextQueue && <span className="text-emerald-300 font-semibold">You are in the queue</span>}
            </div>
            {onVoteMap && (
              <div className="space-y-1.5 border-t border-white/10 pt-2">
                <div className="flex items-center justify-between text-[10px] text-slate-300">
                  <span className="flex items-center gap-1 font-semibold">
                    <MapPin className="w-3 h-3 text-[#ff3b1f]" />
                    Vote Next Map
                  </span>
                  <span className="text-slate-400">
                    {totalMapVotes} {totalMapVotes === 1 ? 'vote' : 'votes'}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {TRACK_MAPS.map((map) => {
                    const mapUnlocked = isTrackMapUnlocked(map.id) || isChristmasReleased();
                    const votes = arenaState.mapVotes[map.id] ?? 0;
                    const isMyVote = myVotedMapId === map.id;
                    const isLeading = totalMapVotes > 0 && arenaState.mapId === map.id;
                    return (
                      <button
                        key={map.id}
                        type="button"
                        disabled={!mapUnlocked}
                        onClick={() => onVoteMap(map.id)}
                        title={!mapUnlocked ? 'Unlocks when the Christmas countdown ends' : map.name}
                        className={`rounded border px-2 py-1.5 text-left transition-colors ${
                          !mapUnlocked
                            ? 'bg-white/[0.02] border-white/10 text-slate-500 opacity-60 cursor-not-allowed'
                            : isMyVote
                              ? 'bg-sky-500/20 border-sky-400/75 text-white cursor-pointer'
                              : isLeading
                                ? 'bg-white/[0.1] border-white/45 text-white cursor-pointer'
                                : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/10 text-slate-300 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 text-[10px] font-semibold">
                          <span className="flex items-center gap-1 truncate">
                            {!mapUnlocked ? (
                              <Lock className="w-2.5 h-2.5 text-amber-300 shrink-0" />
                            ) : (
                              <span
                                className="w-1.5 h-1.5 rounded-xs shrink-0"
                                style={{ backgroundColor: map.accentHex }}
                              />
                            )}
                            <span className="truncate">{map.shortName}</span>
                          </span>
                          <span className="font-mono text-[10px] text-slate-200 tabular-nums shrink-0">
                            {!mapUnlocked ? 'Soon' : `${votes}v`}
                          </span>
                        </div>
                        {mapUnlocked && isMyVote && (
                          <div className="text-[9px] font-semibold text-sky-300 mt-0.5">Your Vote</div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {socketConnected && arenaIsRacing && (
          <div className="rounded-lg border border-amber-400/40 bg-amber-500/[0.08] px-3.5 py-2.5 flex items-center gap-2 text-xs text-amber-100">
            <Lock className="w-4 h-4 text-amber-300 shrink-0" />
            <span>Another racer is finishing. Wait for the 45-second join window to open.</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row flex-wrap gap-2.5 pt-1">
          {socketConnected && arenaIsRacing ? (
            onEnterTrackWait ? (
              <button
                type="button"
                onClick={onEnterTrackWait}
                className="flex-1 rounded-md bg-sky-500/20 hover:bg-sky-500/32 border border-sky-400/55 text-sky-100 py-3 px-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Car className="w-4 h-4 text-sky-300" />
                Wait in Track
              </button>
            ) : (
              <button
                type="button"
                disabled
                className="flex-1 rounded-md bg-white/6 border border-amber-400/25 text-amber-200/80 py-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-not-allowed whitespace-nowrap"
              >
                <Lock className="w-4 h-4 text-amber-300" />
                Wait for Active Race...
              </button>
            )
          ) : socketConnected && arenaIsJoining ? (
            <>
              {inNextQueue ? (
                <button
                  type="button"
                  onClick={onLeaveNextRace}
                  className="flex-1 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200 py-3 px-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Clock className="w-4 h-4 text-emerald-300" />
                  Joined Next ({arenaCountdownSec}s) · Leave
                </button>
              ) : (
                <button
                  type="button"
                  disabled={nextRosterFull}
                  onClick={onJoinNextRace}
                  className="flex-1 rounded-md bg-emerald-500 hover:bg-emerald-400 disabled:bg-white/6 disabled:text-slate-400 text-slate-950 py-3 px-3 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  {nextRosterFull ? 'Grid Full (7/7)' : `Join Next Race (${arenaCountdownSec}s)`}
                </button>
              )}
              {onEnterTrackWait && (
                <button
                  type="button"
                  onClick={onEnterTrackWait}
                  className="rounded-md bg-sky-500/18 hover:bg-sky-500/30 border border-sky-400/50 text-sky-100 py-3 px-3.5 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Car className="w-4 h-4 text-sky-300" />
                  Wait in Track
                </button>
              )}
            </>
          ) : (
            <button
              onClick={onRaceAgain}
              className="flex-1 rounded-md bg-[#ff3b1f] hover:bg-[#ff5138] text-white py-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              {isSpectator ? 'Spectate Again' : 'Race Again'}
            </button>
          )}
          <button
            onClick={onOpenGarage}
            className="flex-1 rounded-md bg-white/10 hover:bg-white/18 border border-white/12 text-white py-3 px-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Wrench className="w-4 h-4 text-amber-400" />
            Open Garage
          </button>
          <button
            onClick={onReturnTitle}
            className="rounded-md bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-slate-200 px-4 py-3 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap"
          >
            Title
          </button>
        </div>
      </div>
    </div>
  );
};

