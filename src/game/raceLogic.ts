import { TOTAL_CHECKPOINTS, TRACK_SAMPLES } from './track';

export const TOTAL_LAPS = 3;

export interface RaceProgressState {
  lap: number;
  checkpoint: number;
  finished: boolean;
  totalProgress: number;
}

export interface RaceOrderState {
  eliminated: boolean;
  finished: boolean;
  finishTimeMs: number | null;
  totalProgress: number;
}

export interface FinishState {
  finished: boolean;
  finishTimeMs: number | null;
}

/**
 * Convert a sample index on the closed track to a 0..1 fraction of a lap.
 * The grid sits just behind sample 0 (sample ~474..479), so a fraction above
 * 1 is allowed for the start-grid negative progress special case.
 */
export function trackFractionForSample(sampleIdx: number, sampleCount = TRACK_SAMPLES): number {
  if (!Number.isFinite(sampleCount) || sampleCount <= 0) return 0;
  const safeSample = Number.isFinite(sampleIdx) ? Math.trunc(sampleIdx) : 0;
  const wrapped = ((safeSample % sampleCount) + sampleCount) % sampleCount;
  return wrapped / sampleCount;
}

export function checkpointForSample(sampleIdx: number, sampleCount = TRACK_SAMPLES): number {
  const total = Math.max(1, Math.trunc(TOTAL_CHECKPOINTS));
  const cp = Math.floor(trackFractionForSample(sampleIdx, sampleCount) * total);
  return Math.max(0, Math.min(total - 1, cp));
}

/**
 * Progress is derived from the last valid checkpoint sector, never from raw
 * track position alone. Cutting the course or teleporting ahead can gain at
 * most the current sector's in-sector fraction until the checkpoints catch up.
 */
export function computeRaceProgress(params: {
  lap: number;
  checkpoint: number;
  sampleIdx: number;
  finished?: boolean;
}): number {
  const { lap, checkpoint, sampleIdx, finished = false } = params;
  const safeLap = Math.max(1, Math.trunc(Number.isFinite(lap) ? lap : 1));
  const totalCp = Math.max(1, Math.trunc(TOTAL_CHECKPOINTS));
  const safeCp = Math.max(0, Math.min(totalCp - 1, Math.trunc(Number.isFinite(checkpoint) ? checkpoint : 0)));
  const t = trackFractionForSample(sampleIdx);

  // If already finished, keep progress anchored to the final checkpoint sector.
  if (finished) {
    return safeLap - 1 + safeCp / totalCp;
  }

  // Start grid sits just behind the line: lap 1, checkpoint 0, t > 0.75.
  if (safeLap === 1 && safeCp === 0 && t > 0.75) {
    return t - 1;
  }

  const sectorFloat = t * totalCp;
  const withinSector = Math.max(0, Math.min(1, sectorFloat - safeCp));
  return safeLap - 1 + (safeCp + withinSector) / totalCp;
}

/**
 * Apply lap/checkpoint transition rules for a racer. Returns the next progress
 * state plus whether a lap was completed and whether the race was finished on
 * this transition. Finished racers are immutable.
 */
export function advanceLapProgress(params: {
  lap: number;
  checkpoint: number;
  finished: boolean;
  totalProgress: number;
  sampleIdx: number;
  nowMs: number;
  lapStartTimeMs: number;
  raceStartTimeMs: number;
  totalLaps?: number;
  sampleCount?: number;
}): {
  lap: number;
  checkpoint: number;
  finished: boolean;
  finishTimeMs: number | null;
  totalProgress: number;
  lapCompleted: boolean;
  lapDurationMs: number | null;
  finishedNow: boolean;
  newLapStarted: boolean;
} {
  const totalLaps = params.totalLaps ?? TOTAL_LAPS;
  const sampleCount = params.sampleCount ?? TRACK_SAMPLES;

  if (params.finished) {
    return {
      lap: params.lap,
      checkpoint: params.checkpoint,
      finished: true,
      finishTimeMs: null,
      totalProgress: params.totalProgress,
      lapCompleted: false,
      lapDurationMs: null,
      finishedNow: false,
      newLapStarted: false,
    };
  }

  const cp = checkpointForSample(params.sampleIdx, sampleCount);
  const diff = (cp - params.checkpoint + TOTAL_CHECKPOINTS) % TOTAL_CHECKPOINTS;
  let nextLap = params.lap;
  let nextCheckpoint = params.checkpoint;
  let finished = false;
  let finishTimeMs: number | null = null;
  let lapCompleted = false;
  let lapDurationMs: number | null = null;
  let finishedNow = false;
  let newLapStarted = false;

  // Allow forward checkpoint advancement (1..4 checkpoints per tick).
  if (diff >= 1 && diff <= 4) {
    const prevCp = params.checkpoint;
    if (prevCp >= TOTAL_CHECKPOINTS - 4 && cp < 3) {
      const lapDuration = params.nowMs - params.lapStartTimeMs;
      if (lapDuration > 8000) {
        nextCheckpoint = cp;
        lapCompleted = true;
        lapDurationMs = lapDuration;
        if (nextLap >= totalLaps) {
          finished = true;
          finishedNow = true;
          finishTimeMs = Math.max(0, params.nowMs - params.raceStartTimeMs);
        } else {
          nextLap += 1;
          newLapStarted = true;
        }
      }
    } else {
      nextCheckpoint = cp;
    }
  }

  return {
    lap: nextLap,
    checkpoint: nextCheckpoint,
    finished,
    finishTimeMs,
    totalProgress: computeRaceProgress({
      lap: nextLap,
      checkpoint: nextCheckpoint,
      sampleIdx: params.sampleIdx,
      finished,
    }),
    lapCompleted,
    lapDurationMs,
    finishedNow,
    newLapStarted,
  };
}

/**
 * Set the finished flag and finish time once. A second call never overwrites
 * an existing finish time.
 */
export function markRacerFinished(r: FinishState, elapsedMs: number): boolean {
  if (r.finished) {
    if (r.finishTimeMs === null) {
      r.finishTimeMs = Math.max(0, Number.isFinite(elapsedMs) ? elapsedMs : 0);
    }
    return false;
  }
  r.finished = true;
  if (r.finishTimeMs === null) {
    r.finishTimeMs = Math.max(0, Number.isFinite(elapsedMs) ? elapsedMs : 0);
  }
  return true;
}

/**
 * Podium / HUD ordering: non-eliminated first, finished racers by finish time,
 * then by checkpoint-safe total progress.
 */
export function compareRaceOrder(a: RaceOrderState, b: RaceOrderState): number {
  if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
  if (a.finished && b.finished) {
    const at = a.finishTimeMs ?? Number.POSITIVE_INFINITY;
    const bt = b.finishTimeMs ?? Number.POSITIVE_INFINITY;
    return at - bt;
  }
  if (a.finished) return -1;
  if (b.finished) return 1;
  return b.totalProgress - a.totalProgress;
}

/**
 * A finished racer is a non-colliding ghost: it must not push a live racer.
 */
export function shouldSeparateRacers(a: { eliminated: boolean; finished?: boolean }, b: { eliminated: boolean; finished?: boolean }): boolean {
  if (a.eliminated || b.eliminated) return false;
  if (a.finished || b.finished) return false;
  return true;
}

