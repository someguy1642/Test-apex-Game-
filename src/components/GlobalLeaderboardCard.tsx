import React from 'react';
import { RefreshCw, Timer, Trophy } from 'lucide-react';
import type { LeaderboardEntry } from '../shared/types';
import { CAR_MODELS } from '../game/catalog';

function formatLapTime(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms <= 0) return '--:--.--';
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const centis = Math.floor((ms % 1000) / 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

const CAR_NAME_BY_ID = new Map(CAR_MODELS.map((car) => [car.id, car.name]));

interface GlobalLeaderboardCardProps {
  entries: LeaderboardEntry[];
  loading: boolean;
  error: string | null;
  currentUserUid: string | null;
  playerBestLapMs: number | null;
  isGuest?: boolean;
  onSignInClick?: () => void;
  onRefresh: () => void;
}

export const GlobalLeaderboardCard: React.FC<GlobalLeaderboardCardProps> = ({
  entries,
  loading,
  error,
  currentUserUid,
  playerBestLapMs,
  isGuest = false,
  onSignInClick,
  onRefresh,
}) => {
  const playerRankIndex = currentUserUid
    ? entries.findIndex((entry) => entry.uid === currentUserUid)
    : -1;

  return (
    <div className="pointer-events-auto w-full rounded-lg bg-[#090b10]/78 border border-white/12 px-4 py-3">
      <div className="flex items-center justify-between pb-2 border-b border-white/10">
        <div className="flex items-center gap-1.5">
          <Trophy className="w-3.5 h-3.5 text-amber-400" />
          <span className="font-display text-xs font-bold tracking-wide text-white">
            Global Top 10
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] text-slate-400 uppercase tracking-wider">
            Best Lap
          </span>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Refresh Global Top 10 leaderboard"
            title="Refresh Global Top 10"
            className="text-slate-400 hover:text-white disabled:text-slate-500 cursor-pointer disabled:cursor-wait transition-colors"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin text-sky-300' : ''}`} />
          </button>
        </div>
      </div>

      {loading && entries.length === 0 ? (
        <div className="py-3 space-y-2" aria-label="Loading leaderboard">
          {[1, 2, 3, 4, 5].map((row) => (
            <div key={row} className="flex items-center justify-between gap-2 animate-pulse">
              <div className="flex items-center gap-2">
                <div className="w-4 h-2.5 rounded bg-white/10" />
                <div className="w-20 h-2.5 rounded bg-white/10" />
              </div>
              <div className="w-14 h-2.5 rounded bg-white/10" />
            </div>
          ))}
        </div>
      ) : error && entries.length === 0 ? (
        <div className="py-3 space-y-2 text-xs">
          <p className="text-rose-300 leading-snug">{error}</p>
          <button
            type="button"
            onClick={onRefresh}
            className="text-[11px] font-semibold text-sky-300 hover:text-sky-200 cursor-pointer transition-colors"
          >
            Try Again
          </button>
        </div>
      ) : entries.length === 0 ? (
        <div className="py-4 text-center space-y-1.5">
          <Timer className="w-4 h-4 text-slate-500 mx-auto" />
          <p className="text-xs text-slate-300 font-medium">
            {isGuest ? 'Playing as Guest' : 'No lap records yet'}
          </p>
          <p className="text-[11px] text-slate-400">
            {isGuest
              ? 'Sign in to sync & view Global Top 10.'
              : 'Finish a race to claim #1.'}
          </p>
          {isGuest && onSignInClick && (
            <button
              type="button"
              onClick={onSignInClick}
              className="mt-1 inline-flex items-center justify-center rounded bg-white/8 hover:bg-white/15 border border-white/15 px-3 py-1 text-[11px] font-semibold text-sky-300 hover:text-sky-200 cursor-pointer transition-colors"
            >
              Sign In / Sync Cloud
            </button>
          )}
        </div>
      ) : (
        <div className="max-h-[252px] overflow-y-auto divide-y divide-white/8 pr-0.5">
          {entries.map((entry, idx) => {
            const rank = idx + 1;
            const isYou = Boolean(currentUserUid && entry.uid === currentUserUid);
            const carName = CAR_NAME_BY_ID.get(entry.carModel) ?? entry.carModel;
            const rankColor =
              rank === 1
                ? 'text-amber-300'
                : rank === 2
                  ? 'text-slate-200'
                  : rank === 3
                    ? 'text-amber-600'
                    : 'text-slate-500';

            return (
              <div
                key={entry.uid}
                className={`flex items-center justify-between gap-2 py-1.5 px-1 rounded-xs ${
                  isYou ? 'bg-sky-400/[0.09]' : ''
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-4 text-right font-display text-[11px] font-extrabold tabular-nums shrink-0 ${rankColor}`}
                  >
                    {rank}
                  </span>
                  <span
                    className="w-2 h-2 rounded-[2px] border border-white/25 shrink-0"
                    style={{ backgroundColor: entry.paintColor }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 leading-tight">
                    <div className="text-xs font-semibold text-white truncate flex items-center gap-1">
                      <span className="truncate">{entry.playerName}</span>
                      {isYou && (
                        <span className="text-[9px] font-bold uppercase tracking-wider text-sky-300 shrink-0">
                          You
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">{carName}</div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div
                    className={`font-mono text-[11px] font-semibold tabular-nums ${
                      rank === 1 ? 'text-emerald-300' : 'text-slate-100'
                    }`}
                  >
                    {formatLapTime(entry.bestLapMs)}
                  </div>
                  <div className="font-mono text-[9px] text-slate-500 tabular-nums">
                    {entry.wins}W
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-2 pt-2 border-t border-white/10 flex items-center justify-between text-[10px] text-slate-400">
        <span>
          {playerRankIndex >= 0
            ? `Your Rank: #${playerRankIndex + 1}`
            : 'Your Best Lap'}
        </span>
        <span className="font-mono text-slate-200 tabular-nums">
          {playerBestLapMs !== null && playerBestLapMs > 0
            ? formatLapTime(playerBestLapMs)
            : 'No lap yet'}
        </span>
      </div>
    </div>
  );
};
