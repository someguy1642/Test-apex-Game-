export interface CupStandingSeed {
  id: string;
  name: string;
  color: string;
  points: number;
}

export interface CupStandingContribution {
  id?: unknown;
  name?: unknown;
  color?: unknown;
  paintColor?: unknown;
  place?: unknown;
}

export interface CupStandingRowLike extends CupStandingSeed {
  id: string;
  name: string;
  color: string;
  points: number;
}

export const CUP_POINTS_BY_PLACE = [10, 7, 5, 3, 2, 1, 1] as const;

/**
 * Merge one race's standings into the cup table. Rows are keyed by racer id
 * (never by display name), duplicate ids/places in one submission are ignored,
 * and the per-round guard prevents double submission.
 */
export function applyCupStandingsSubmission(
  current: CupStandingRowLike[],
  entries: CupStandingContribution[],
  alreadySubmittedRound: number | null,
  round: number,
): { changed: boolean; standings: CupStandingRowLike[] } {
  if (alreadySubmittedRound === round) {
    return { changed: false, standings: current.map((s) => ({ ...s })) };
  }
  const byId = new Map<string, CupStandingRowLike>();
  for (const row of current) {
    if (!row || typeof row.id !== 'string' || !row.id) continue;
    byId.set(row.id, { ...row });
  }
  const seenIds = new Set<string>();
  const seenPlaces = new Set<number>();
  const list = Array.isArray(entries) ? entries.slice(0, 16) : [];
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const id = typeof raw.id === 'string' ? raw.id.slice(0, 64) : '';
    const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 14) : '';
    const placeRaw = typeof raw.place === 'number' ? raw.place : Number(raw.place);
    const place = Number.isFinite(placeRaw) ? Math.trunc(placeRaw) : 0;
    if (!id || !name || place < 1 || place > CUP_POINTS_BY_PLACE.length) continue;
    if (seenIds.has(id) || seenPlaces.has(place)) continue;
    seenIds.add(id);
    seenPlaces.add(place);
    const colorRaw = typeof raw.color === 'string' ? raw.color : typeof raw.paintColor === 'string' ? raw.paintColor : '';
    const color = /^#[0-9a-fA-F]{6}$/.test(colorRaw.trim()) ? colorRaw.trim() : '#ff3e5c';
    const prev = byId.get(id);
    const row: CupStandingRowLike = prev
      ? { ...prev, name: prev.name || name, color: prev.color || color }
      : { id, name, color, points: 0 };
    row.points += CUP_POINTS_BY_PLACE[place - 1] ?? 1;
    byId.set(id, row);
  }
  const standings = Array.from(byId.values()).sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
  return { changed: true, standings };
}
