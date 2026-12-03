import { applyCreditEarnRate } from './catalog';
import type { DailyMission, DailyMissionState, MissionMetric, RaceMissionStats } from '../shared/types';

interface MissionTemplate {
  metric: MissionMetric;
  title: string;
  description: string;
  target: number;
  rewardCoins: number;
}

const MISSION_POOL: MissionTemplate[] = [
  {
    metric: 'top3',
    title: 'Podium Finish',
    description: 'Finish in the Top 3 in any race',
    target: 1,
    rewardCoins: applyCreditEarnRate(220),
  },
  {
    metric: 'win1',
    title: 'Circuit Champion',
    description: 'Win 1st Place in a race',
    target: 1,
    rewardCoins: applyCreditEarnRate(380),
  },
  {
    metric: 'coins',
    title: 'Risky Line Hunter',
    description: 'Collect 100 coins during races',
    target: 100,
    rewardCoins: applyCreditEarnRate(240),
  },
  {
    metric: 'powerups',
    title: 'Arsenal Operator',
    description: 'Use 5 power-ups in races',
    target: 5,
    rewardCoins: applyCreditEarnRate(250),
  },
  {
    metric: 'hits',
    title: 'Combat Enforcer',
    description: 'Land 3 Missile or EMP hits',
    target: 3,
    rewardCoins: applyCreditEarnRate(300),
  },
  {
    metric: 'drifts',
    title: 'Drift Specialist',
    description: 'Trigger 4 Drift Boosts',
    target: 4,
    rewardCoins: applyCreditEarnRate(230),
  },
  {
    metric: 'boostpads',
    title: 'Velocity Surge',
    description: 'Hit 6 Speed Boost Strips',
    target: 6,
    rewardCoins: applyCreditEarnRate(210),
  },
  {
    metric: 'laps',
    title: 'Endurance Runner',
    description: 'Complete 6 total laps',
    target: 6,
    rewardCoins: applyCreditEarnRate(260),
  },
];

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function seededRandom(seedStr: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateDailyMissions(dateKey = getTodayDateKey(), salt = ''): DailyMissionState {
  const rng = seededRandom(`${dateKey}:${salt}`);
  const pool = [...MISSION_POOL];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const picked = pool.slice(0, 3);
  return {
    dateKey,
    missions: picked.map((tpl, idx) => ({
      id: `${dateKey}-${tpl.metric}-${idx}`,
      metric: tpl.metric,
      title: tpl.title,
      description: tpl.description,
      target: tpl.target,
      progress: 0,
      rewardCoins: tpl.rewardCoins,
      claimed: false,
    })),
  };
}

export function ensureTodayMissions(existing?: DailyMissionState): DailyMissionState {
  const today = getTodayDateKey();
  if (existing && existing.dateKey === today && Array.isArray(existing.missions) && existing.missions.length === 3) {
    return existing;
  }
  return generateDailyMissions(today);
}

export function applyRaceStatsToMissions(
  state: DailyMissionState,
  stats: RaceMissionStats,
): {
  nextState: DailyMissionState;
  newlyCompleted: DailyMission[];
  bonusCoins: number;
} {
  const newlyCompleted: DailyMission[] = [];
  let bonusCoins = 0;

  const updatedMissions = state.missions.map((m) => {
    if (m.claimed) return m;

    let delta = 0;
    if (m.metric === 'top3') delta = stats.place <= 3 ? 1 : 0;
    else if (m.metric === 'win1') delta = stats.place === 1 ? 1 : 0;
    else if (m.metric === 'coins') delta = stats.coinsCollected;
    else if (m.metric === 'powerups') delta = stats.powerUpsUsed;
    else if (m.metric === 'hits') delta = stats.combatHits;
    else if (m.metric === 'drifts') delta = stats.driftBoosts;
    else if (m.metric === 'boostpads') delta = stats.boostPadsHit;
    else if (m.metric === 'laps') delta = stats.lapsCompleted;

    const nextProgress = Math.min(m.target, m.progress + delta);
    const completedNow = nextProgress >= m.target;
    const updated: DailyMission = {
      ...m,
      progress: nextProgress,
      claimed: completedNow,
    };

    if (completedNow) {
      newlyCompleted.push(updated);
      bonusCoins += m.rewardCoins;
    }
    return updated;
  });

  return {
    nextState: {
      ...state,
      missions: updatedMissions,
    },
    newlyCompleted,
    bonusCoins,
  };
}
