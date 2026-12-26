import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceLapProgress,
  compareRaceOrder,
  computeRaceProgress,
  markRacerFinished,
  shouldSeparateRacers,
} from '../src/game/raceLogic.ts';

test('start grid progress is slightly negative behind the line', () => {
  const p = computeRaceProgress({ lap: 1, checkpoint: 0, sampleIdx: 474 });
  assert.ok(p < 0 && p > -0.05, `expected small negative progress, got ${p}`);
});

test('progress is clamped to the checkpoint sector when the track is cut', () => {
  const cut = computeRaceProgress({ lap: 1, checkpoint: 0, sampleIdx: 400 });
  assert.ok(cut <= 1 / 16 + 1e-9, `cut progress must stay in current sector, got ${cut}`);
  const raw = 400 / 480;
  assert.ok(cut < raw / 10);
});

test('progress advances across a valid checkpoint sector', () => {
  const p = computeRaceProgress({ lap: 1, checkpoint: 8, sampleIdx: 255 });
  assert.ok(p > 0.5 && p < 0.6, `unexpected sector progress ${p}`);
});

test('cutting the track cannot advance checkpoint or lap in one tick', () => {
  const res = advanceLapProgress({
    lap: 1,
    checkpoint: 0,
    finished: false,
    totalProgress: 0,
    sampleIdx: 400,
    nowMs: 50_000,
    lapStartTimeMs: 10_000,
    raceStartTimeMs: 0,
  });
  assert.equal(res.checkpoint, 0);
  assert.equal(res.lap, 1);
  assert.equal(res.finished, false);
  assert.ok(res.totalProgress <= 0.0625 + 1e-9);
});

test('crossing the finish line on the last lap sets finished once', () => {
  const res = advanceLapProgress({
    lap: 3,
    checkpoint: 14,
    finished: false,
    totalProgress: 2.9,
    sampleIdx: 3, // sector 0
    nowMs: 90_000,
    lapStartTimeMs: 50_000,
    raceStartTimeMs: 10_000,
    totalLaps: 3,
  });
  assert.equal(res.finished, true);
  assert.equal(res.finishedNow, true);
  assert.equal(res.finishTimeMs, 80_000);
  assert.equal(res.lap, 3);
  assert.equal(res.checkpoint, 0);
});

test('finished racers never change lap, checkpoint, progress or finish time again', () => {
  const first = advanceLapProgress({
    lap: 3,
    checkpoint: 14,
    finished: false,
    totalProgress: 2.9,
    sampleIdx: 3,
    nowMs: 90_000,
    lapStartTimeMs: 50_000,
    raceStartTimeMs: 10_000,
    totalLaps: 3,
  });
  const again = advanceLapProgress({
    lap: first.lap,
    checkpoint: first.checkpoint,
    finished: true,
    totalProgress: first.totalProgress,
    sampleIdx: 3,
    nowMs: 95_000,
    lapStartTimeMs: 50_000,
    raceStartTimeMs: 10_000,
    totalLaps: 3,
  });
  assert.equal(again.lap, first.lap);
  assert.equal(again.checkpoint, first.checkpoint);
  assert.equal(again.totalProgress, first.totalProgress);
  assert.equal(again.finished, true);
  assert.equal(again.finishedNow, false);
  assert.equal(again.finishTimeMs, null);
});

test('markRacerFinished keeps the first finish time (knockout survivor guard)', () => {
  const r = { finished: false, finishTimeMs: null as number | null };
  assert.equal(markRacerFinished(r, 42_000), true);
  assert.equal(r.finishTimeMs, 42_000);
  assert.equal(markRacerFinished(r, 99_000), false);
  assert.equal(r.finishTimeMs, 42_000);
  r.finished = true;
  r.finishTimeMs = 15_000;
  markRacerFinished(r, 1);
  assert.equal(r.finishTimeMs, 15_000);
});

test('podium order sorts finished racers by finish time, then active by progress', () => {
  const rows = [
    { id: 'active2', eliminated: false, finished: false, finishTimeMs: null, totalProgress: 2.1 },
    { id: 'finishedSlow', eliminated: false, finished: true, finishTimeMs: 80_000, totalProgress: 2.0 },
    { id: 'finishedFast', eliminated: false, finished: true, finishTimeMs: 70_000, totalProgress: 2.0 },
    { id: 'active1', eliminated: false, finished: false, finishTimeMs: null, totalProgress: 2.5 },
  ];
  const sorted = [...rows].sort(compareRaceOrder).map((r) => r.id);
  assert.deepEqual(sorted, ['finishedFast', 'finishedSlow', 'active1', 'active2']);
});

test('finished racers never take part in car separation', () => {
  assert.equal(shouldSeparateRacers({ eliminated: false, finished: false }, { eliminated: false, finished: false }), true);
  assert.equal(shouldSeparateRacers({ eliminated: false, finished: true }, { eliminated: false, finished: false }), false);
  assert.equal(shouldSeparateRacers({ eliminated: false, finished: false }, { eliminated: false, finished: true }), false);
  assert.equal(shouldSeparateRacers({ eliminated: true, finished: false }, { eliminated: false, finished: false }), false);
});
