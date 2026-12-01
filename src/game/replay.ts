import type {
  CarModelId,
  PodiumEntry,
  RaceReplayData,
  ReplayKeyframe,
  ReplayRacerMeta,
  ReplayRacerSample,
  TrackMapId,
} from '../shared/types';
import { VALID_TRACK_MAP_IDS } from './maps';

const VALID_CAR_MODELS = new Set<CarModelId>([
  'viper',
  'interceptor',
  'titan',
  'phantom',
  'volt',
  'valkyrie',
]);

function isFiniteTuple(arr: unknown, len: number): arr is number[] {
  if (!Array.isArray(arr) || arr.length !== len) return false;
  for (let i = 0; i < len; i++) {
    if (typeof arr[i] !== 'number' || !Number.isFinite(arr[i])) return false;
  }
  return true;
}

function clampUpgrade(val: unknown): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : 1;
  return Math.max(1, Math.min(5, n));
}

export function downloadReplayJson(replay: RaceReplayData): void {
  const json = JSON.stringify(replay);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
  const cleanName = (replay.playerName || 'driver')
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '')
    .slice(0, 14) || 'driver';

  const a = document.createElement('a');
  a.href = url;
  a.download = `apex-replay-${cleanName}-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

export function parseReplayJson(rawText: string): RaceReplayData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Selected file is not valid JSON.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Replay file format is invalid.');
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.version !== 1) {
    throw new Error('Unsupported replay file version.');
  }

  if (!Array.isArray(obj.racers) || obj.racers.length === 0 || obj.racers.length > 12) {
    throw new Error('Replay contains no valid racers.');
  }

  if (!Array.isArray(obj.frames) || obj.frames.length < 2) {
    throw new Error('Replay has too few recorded frames to play.');
  }

  const racers: ReplayRacerMeta[] = [];
  for (let i = 0; i < obj.racers.length; i++) {
    const rawR = obj.racers[i] as Record<string, unknown>;
    if (!rawR || typeof rawR !== 'object' || typeof rawR.id !== 'string' || !rawR.id.trim()) {
      throw new Error('Invalid racer entry inside replay file.');
    }
    const carModel: CarModelId =
      typeof rawR.carModel === 'string' && VALID_CAR_MODELS.has(rawR.carModel as CarModelId)
        ? (rawR.carModel as CarModelId)
        : 'viper';
    const upgradesRaw = (rawR.upgrades as Record<string, unknown>) || {};
    racers.push({
      id: rawR.id.slice(0, 48),
      name: typeof rawR.name === 'string' && rawR.name.trim() ? rawR.name.trim().slice(0, 16) : `RACER-${i + 1}`,
      isBot: Boolean(rawR.isBot),
      isPlayer: Boolean(rawR.isPlayer),
      carModel,
      paintColor:
        typeof rawR.paintColor === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(rawR.paintColor)
          ? rawR.paintColor
          : '#ff3b5c',
      upgrades: {
        engine: clampUpgrade(upgradesRaw.engine),
        turbo: clampUpgrade(upgradesRaw.turbo),
        handling: clampUpgrade(upgradesRaw.handling),
        armor: clampUpgrade(upgradesRaw.armor),
      },
      gridSlot: typeof rawR.gridSlot === 'number' && Number.isFinite(rawR.gridSlot) ? rawR.gridSlot : i,
    });
  }

  const maxFrames = 15000;
  const rawFrames = obj.frames.slice(0, maxFrames);
  const frames: ReplayKeyframe[] = [];

  for (const rawF of rawFrames) {
    if (!rawF || typeof rawF !== 'object') continue;
    const fObj = rawF as Record<string, unknown>;
    if (typeof fObj.t !== 'number' || !Number.isFinite(fObj.t) || fObj.t < 0) continue;
    if (!fObj.r || typeof fObj.r !== 'object') continue;

    const rMap: Record<string, ReplayRacerSample> = {};
    const rawSamples = fObj.r as Record<string, unknown>;
    for (const meta of racers) {
      const rawS = rawSamples[meta.id] as Record<string, unknown> | undefined;
      if (!rawS || typeof rawS !== 'object') continue;
      if (!isFiniteTuple(rawS.p, 3) || !isFiniteTuple(rawS.q, 4)) continue;

      rMap[meta.id] = {
        p: [rawS.p[0], rawS.p[1], rawS.p[2]],
        q: [rawS.q[0], rawS.q[1], rawS.q[2], rawS.q[3]],
        s: typeof rawS.s === 'number' && Number.isFinite(rawS.s) ? rawS.s : 0,
        st: typeof rawS.st === 'number' && Number.isFinite(rawS.st) ? rawS.st : 0,
        lap: typeof rawS.lap === 'number' && Number.isFinite(rawS.lap) ? Math.max(1, Math.round(rawS.lap)) : 1,
        prog: typeof rawS.prog === 'number' && Number.isFinite(rawS.prog) ? rawS.prog : 0,
        fl: typeof rawS.fl === 'number' && Number.isFinite(rawS.fl) ? Math.max(0, Math.round(rawS.fl)) : 0,
        sc:
          typeof rawS.sc === 'number' && Number.isFinite(rawS.sc)
            ? Math.max(0.25, Math.min(3.5, rawS.sc))
            : undefined,
      };
    }

    if (Object.keys(rMap).length > 0) {
      frames.push({ t: fObj.t, r: rMap });
    }
  }

  if (frames.length < 2) {
    throw new Error('Replay file does not contain enough valid frame data.');
  }

  frames.sort((a, b) => a.t - b.t);
  const lastTime = frames[frames.length - 1].t;
  const durationMs =
    typeof obj.durationMs === 'number' && Number.isFinite(obj.durationMs) && obj.durationMs > 0
      ? Math.max(lastTime, obj.durationMs)
      : lastTime;

  const focusRacerId =
    typeof obj.focusRacerId === 'string' && racers.some((r) => r.id === obj.focusRacerId)
      ? obj.focusRacerId
      : (racers.find((r) => r.isPlayer)?.id ?? racers[0].id);

  const standings: PodiumEntry[] = Array.isArray(obj.standings)
    ? (obj.standings as PodiumEntry[]).slice(0, 12)
    : [];

  return {
    version: 1,
    mapId:
      typeof obj.mapId === 'string' && VALID_TRACK_MAP_IDS.has(obj.mapId)
        ? (obj.mapId as TrackMapId)
        : 'canyon',
    trackName:
      typeof obj.trackName === 'string' && obj.trackName.trim()
        ? obj.trackName.trim().slice(0, 40)
        : 'Helios Gorge GP',
    recordedAt: typeof obj.recordedAt === 'string' ? obj.recordedAt : new Date().toISOString(),
    playerName:
      typeof obj.playerName === 'string' && obj.playerName.trim()
        ? obj.playerName.trim().slice(0, 16)
        : racers[0].name,
    focusRacerId,
    durationMs,
    bestLapMs:
      typeof obj.bestLapMs === 'number' && Number.isFinite(obj.bestLapMs) ? obj.bestLapMs : null,
    standings,
    racers,
    frames,
  };
}
