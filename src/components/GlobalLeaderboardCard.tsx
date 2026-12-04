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
    <div className="pointer-events-auto w-full rounded-lg bg-[#0b0d14]/88 border border-[#eef0f5]/10 px-4 py-3">
      <div className="flex items-center justify-between pb-2 border-b border-[#eef0f5]/8">
        <div className="flex items-center gap-2">
          <Trophy className="w-4 h-4 text-amber-400" strokeWidth={1.75} />
          <span className="font-display text-xs font-semibold text-[#eef0f5]">
            Global Top 10
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] text-[#646b78]">
            Best lap
          </span>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Refresh Global Top 10 leaderboard"
            title="Refresh Global Top 10"
            className="text-[#a1a7b3] hover:text-[#eef0f5] disabled:text-[#646b78] cursor-pointer disabled:cursor-wait transition-colors duration-150"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-sky-300' : ''}`} strokeWidth={1.75} />
          </button>
        </div>
      </div>

      {loading && entries.length === 0 ? (
        <div className="py-3 space-y-2" aria-label="Loading leaderboard">
          {[1, 2, 3, 4, 5].map((row) => (
            <div key={row} className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-4 h-2.5 rounded bg-[#eef0f5]/10" />
                <div className="w-24 h-2.5 rounded bg-[#eef0f5]/10" />
              </div>
              <div className="w-14 h-2.5 rounded bg-[#eef0f5]/10" />
            </div>
          ))}
        </div>
      ) : error && entries.length === 0 ? (
        <div className="py-3 space-y-2 text-xs">
          <p className="text-rose-300 leading-snug">{error}</p>
          <button
            type="button"
            onClick={onRefresh}
            className="text-[11px] font-medium text-sky-300 hover:text-sky-200 cursor-pointer transition-colors duration-150"
          >
            Try again
          </button>
        </div>
      ) : entries.length === 0 ? (
        <div className="py-4 text-center space-y-1.5">
          <Timer className="w-4 h-4 text-[#646b78] mx-auto" strokeWidth={1.75} />
          <p className="text-xs text-[#eef0f5] font-medium">
            {isGuest ? 'Playing as guest' : 'No lap records yet'}
          </p>
          <p className="text-[11px] text-[#a1a7b3]">
            {isGuest
              ? 'Sign in to sync and view Global Top 10'
              : 'Finish a race to set the first lap'}
          </p>
          {isGuest && onSignInClick && (
            <button
              type="button"
              onClick={onSignInClick}
              className="mt-1 inline-flex items-center justify-center rounded-md bg-[#11141c] hover:bg-[#191d28] border border-[#eef0f5]/12 px-3 py-1.5 text-[11px] font-medium text-[#eef0f5] cursor-pointer transition-colors duration-150"
            >
              Sign in / Sync cloud
            </button>
          )}
        </div>
      ) : (
        <div className="max-h-[188px] overflow-y-auto divide-y divide-[#eef0f5]/8 pr-0.5">
          {entries.map((entry, idx) => {
            const rank = idx + 1;
            const isYou = Boolean(currentUserUid && entry.uid === currentUserUid);
            const carName = CAR_NAME_BY_ID.get(entry.carModel) ?? entry.carModel;
            const rankColor =
              rank === 1
                ? 'text-amber-300'
                : rank === 2
                  ? 'text-[#eef0f5]'
                  : rank === 3
                    ? 'text-amber-500'
                    : 'text-[#646b78]';

            return (
              <div
                key={entry.uid}
                className={`flex items-center justify-between gap-2 py-1.5 px-1.5 rounded ${
                  isYou ? 'bg-[#11141c]' : ''
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-4 text-right font-mono text-[11px] font-semibold tabular-nums shrink-0 ${rankColor}`}
                  >
                    {rank}
                  </span>
                  <span
                    className="w-2 h-2 rounded-[2px] border border-[#eef0f5]/20 shrink-0"
                    style={{ backgroundColor: entry.paintColor }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 leading-tight">
                    <div className="text-xs font-medium text-[#eef0f5] truncate flex items-center gap-1.5">
                      <span className="truncate">{entry.playerName}</span>
                      {isYou && (
                        <span className="text-[10px] font-medium text-sky-300 shrink-0">
                          You
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#646b78] truncate">{carName}</div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div
                    className={`font-mono text-[11px] font-medium tabular-nums ${
                      rank === 1 ? 'text-emerald-300' : 'text-[#eef0f5]'
                    }`}
                  >
                    {formatLapTime(entry.bestLapMs)}
                  </div>
                  <div className="font-mono text-[10px] text-[#646b78] tabular-nums">
                    {entry.wins}W
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-2 pt-2 border-t border-[#eef0f5]/8 flex items-center justify-between text-[11px] text-[#a1a7b3]">
        <span>
          {playerRankIndex >= 0
            ? `Your rank: #${playerRankIndex + 1}`
            : 'Your best lap'}
        </span>
        <span className="font-mono text-[#eef0f5] tabular-nums">
          {playerBestLapMs !== null && playerBestLapMs > 0
            ? formatLapTime(playerBestLapMs)
            : 'No lap yet'}
        </span>
      </div>
    </div>
  );
};
