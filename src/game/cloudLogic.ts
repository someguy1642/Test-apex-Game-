import type { LeaderboardEntry, TrackMapId } from '../shared/types';
import { VALID_TRACK_MAP_IDS } from './maps';

export interface LeaderboardHighs {
  bestLapMs: number;
  bestLapsByMap: Partial<Record<TrackMapId, number>>;
  wins: number;
  cupsWon: number;
  racesPlayed: number;
}

export function sanitizeBestLapsByMap(raw: unknown): Partial<Record<TrackMapId, number>> {
  const clean: Partial<Record<TrackMapId, number>> = {};
  if (!raw || typeof raw !== 'object') return clean;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (VALID_TRACK_MAP_IDS.has(k) && typeof v === 'number' && Number.isFinite(v) && v >= 4000 && v <= 3600000) {
      clean[k as TrackMapId] = Math.round(v);
    }
  }
  return clean;
}

export function mergeBestLapsByMap(
  a: Partial<Record<TrackMapId, number>> | undefined,
  b: Partial<Record<TrackMapId, number>> | undefined,
): Partial<Record<TrackMapId, number>> {
  const merged: Partial<Record<TrackMapId, number>> = { ...sanitizeBestLapsByMap(a) };
  const cleanB = sanitizeBestLapsByMap(b);
  for (const [k, v] of Object.entries(cleanB) as Array<[TrackMapId, number]>) {
    const cur = merged[k];
    if (cur === undefined || v < cur) {
      merged[k] = v;
    }
  }
  return merged;
}

export function mergeLeaderboardHighs(payload: LeaderboardEntry, prev?: LeaderboardHighs): LeaderboardEntry {
  if (!prev) return payload;
  return {
    ...payload,
    bestLapMs: Math.min(payload.bestLapMs, prev.bestLapMs),
    bestLapsByMap: mergeBestLapsByMap(prev.bestLapsByMap, payload.bestLapsByMap),
    wins: Math.max(payload.wins, prev.wins),
    cupsWon: Math.max(payload.cupsWon ?? 0, prev.cupsWon),
    racesPlayed: Math.max(payload.racesPlayed, prev.racesPlayed),
  };
}

export function parseCloudLeaderboardHighs(data: Record<string, unknown>): LeaderboardHighs {
  const existingBest = typeof data.bestLapMs === 'number' && data.bestLapMs >= 4000 ? Math.round(data.bestLapMs) : Infinity;
  return {
    bestLapMs: existingBest,
    bestLapsByMap: sanitizeBestLapsByMap(data.bestLapsByMap),
    wins: typeof data.wins === 'number' && data.wins >= 0 ? Math.floor(data.wins) : 0,
    cupsWon: typeof data.cupsWon === 'number' && data.cupsWon >= 0 ? Math.floor(data.cupsWon) : 0,
    racesPlayed: typeof data.racesPlayed === 'number' && data.racesPlayed >= 0 ? Math.floor(data.racesPlayed) : 0,
  };
}

export interface CloudProfileIdentity {
  playerName?: unknown;
  carModel?: unknown;
  paintColor?: unknown;
  wins?: unknown;
  racesPlayed?: unknown;
  cupsWon?: unknown;
  bestLapMs?: unknown;
}

/**
 * The server rules enforce the same constraints. This helper returns a reason
 * when the leaderboard entry would be rejected because it does not match the
 * backing user profile document.
 */
export function findLeaderboardProfileMismatch(entry: LeaderboardEntry, profile: CloudProfileIdentity): string | null {
  if (entry.playerName !== profile.playerName) return 'playerName';
  if (entry.carModel !== profile.carModel) return 'carModel';
  if (entry.paintColor !== profile.paintColor) return 'paintColor';
  const profileWins = typeof profile.wins === 'number' ? profile.wins : 0;
  const profileRaces = typeof profile.racesPlayed === 'number' ? profile.racesPlayed : 0;
  const profileCups = typeof profile.cupsWon === 'number' ? profile.cupsWon : 0;
  if (entry.wins > profileWins) return 'wins';
  if (entry.racesPlayed > profileRaces) return 'racesPlayed';
  if ((entry.cupsWon ?? 0) > profileCups) return 'cupsWon';
  const profileBest = typeof profile.bestLapMs === 'number' && Number.isFinite(profile.bestLapMs) ? profile.bestLapMs : null;
  if (profileBest === null) {
    if (entry.bestLapMs < 4000) return 'bestLapMs';
  } else if (entry.bestLapMs < Math.round(profileBest)) {
    return 'bestLapMs';
  }
  return null;
}
