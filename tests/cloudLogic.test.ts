import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  findLeaderboardProfileMismatch,
  mergeLeaderboardHighs,
  parseCloudLeaderboardHighs,
} from '../src/game/cloudLogic.ts';
import { isKingAdmin, CREATOR_EMAIL } from '../src/game/storage.ts';
import type { LeaderboardEntry } from '../src/shared/types.ts';

const baseEntry: LeaderboardEntry = {
  uid: 'u1',
  playerName: 'Driver',
  carModel: 'viper',
  paintColor: '#ff2e55',
  bestLapMs: 42000,
  bestLapsByMap: { canyon: 42000 },
  wins: 3,
  cupsWon: 1,
  racesPlayed: 10,
};

const profile = {
  playerName: 'Driver',
  carModel: 'viper',
  paintColor: '#ff2e55',
  wins: 3,
  cupsWon: 1,
  racesPlayed: 10,
  bestLapMs: 40000,
};

test('leaderboard merge takes the best values from both sides', () => {
  const merged = mergeLeaderboardHighs(baseEntry, {
    bestLapMs: 41000,
    bestLapsByMap: { canyon: 43000, sakura: 50000 },
    wins: 2,
    cupsWon: 2,
    racesPlayed: 12,
  });
  assert.equal(merged.bestLapMs, 41000);
  assert.equal(merged.bestLapsByMap?.canyon, 42000);
  assert.equal(merged.bestLapsByMap?.sakura, 50000);
  assert.equal(merged.wins, 3);
  assert.equal(merged.cupsWon, 2);
  assert.equal(merged.racesPlayed, 12);
});

test('cloud leaderboard parsing ignores malformed or missing fields', () => {
  const highs = parseCloudLeaderboardHighs({ bestLapMs: 'fast', wins: -1, cupsWon: 'x', racesPlayed: 4.9 });
  assert.equal(highs.bestLapMs, Infinity);
  assert.equal(highs.wins, 0);
  assert.equal(highs.cupsWon, 0);
  assert.equal(highs.racesPlayed, 4);
});

test('leaderboard entry must be bound to the profile values', () => {
  assert.equal(findLeaderboardProfileMismatch(baseEntry, profile), null);
  assert.equal(findLeaderboardProfileMismatch({ ...baseEntry, playerName: 'Other' }, profile), 'playerName');
  assert.equal(findLeaderboardProfileMismatch({ ...baseEntry, carModel: 'titan' }, profile), 'carModel');
  assert.equal(findLeaderboardProfileMismatch({ ...baseEntry, paintColor: '#000000' }, profile), 'paintColor');
  assert.equal(findLeaderboardProfileMismatch({ ...baseEntry, wins: 99 }, profile), 'wins');
  assert.equal(findLeaderboardProfileMismatch({ ...baseEntry, racesPlayed: 99 }, profile), 'racesPlayed');
  assert.equal(findLeaderboardProfileMismatch({ ...baseEntry, cupsWon: 9 }, profile), 'cupsWon');
  assert.equal(findLeaderboardProfileMismatch({ ...baseEntry, bestLapMs: 35000 }, profile), 'bestLapMs');
});

test('admin is never granted by the king347 display name', () => {
  assert.equal(isKingAdmin('king347', null), false);
  assert.equal(isKingAdmin('king347', 'someone@example.com'), false);
  assert.equal(isKingAdmin('Anyone', CREATOR_EMAIL, true), true);
  assert.equal(isKingAdmin('Anyone', CREATOR_EMAIL.toUpperCase(), true), true);
});

test('firestore rules bind leaderboard create and update to the user profile', () => {
  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
  assert.match(rules, /function isLeaderboardProfileBound\(data, userId\)/);
  const createBlock = rules.slice(rules.indexOf('allow create:', rules.indexOf('match /leaderboard/')), rules.indexOf('allow update:', rules.indexOf('match /leaderboard/')));
  const updateBlock = rules.slice(rules.indexOf('allow update:', rules.indexOf('match /leaderboard/')), rules.indexOf('allow delete:', rules.indexOf('match /leaderboard/')));
  assert.match(createBlock, /isLeaderboardProfileBound\(incoming\(\), userId\)/);
  assert.match(updateBlock, /isLeaderboardProfileBound\(incoming\(\), userId\)/);
});
