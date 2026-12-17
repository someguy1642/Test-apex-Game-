import test from 'node:test';
import assert from 'node:assert/strict';
import { applyCupStandingsSubmission } from '../src/game/cupLogic.ts';

test('cup standings are keyed by racer id, not display name', () => {
  const res = applyCupStandingsSubmission(
    [],
    [
      { id: 'a', name: 'SameName', place: 1, paintColor: '#ff0000' },
      { id: 'b', name: 'SameName', place: 2, paintColor: '#00ff00' },
    ],
    null,
    1,
  );
  assert.equal(res.changed, true);
  assert.equal(res.standings.length, 2);
  assert.deepEqual(
    res.standings.map((s) => [s.id, s.points]),
    [
      ['a', 10],
      ['b', 7],
    ],
  );
});

test('duplicate racer ids and places inside one submission are ignored', () => {
  const res = applyCupStandingsSubmission(
    [],
    [
      { id: 'a', name: 'Host', place: 1 },
      { id: 'a', name: 'Host', place: 2 },
      { id: 'b', name: 'Bot', place: 2 },
      { id: 'c', name: 'Other', place: 2 },
    ],
    null,
    1,
  );
  assert.deepEqual(
    res.standings.map((s) => [s.id, s.points]),
    [
      ['a', 10],
      ['b', 7],
    ],
  );
});

test('a second submission for the same round does not add points again', () => {
  const first = applyCupStandingsSubmission([], [{ id: 'a', name: 'Host', place: 1 }], null, 1);
  const second = applyCupStandingsSubmission(first.standings, [{ id: 'a', name: 'Host', place: 1 }], 1, 1);
  assert.equal(second.changed, false);
  assert.equal(second.standings[0].points, 10);
});

test('invalid entries are ignored and next round can add points', () => {
  const first = applyCupStandingsSubmission(
    [],
    [
      { id: '', name: 'NoId', place: 1 },
      { id: 'a', name: '', place: 1 },
      { id: 'a', name: 'Host', place: 99 },
      { id: 'a', name: 'Host', place: 1 },
    ],
    null,
    1,
  );
  assert.equal(first.standings.length, 1);
  const second = applyCupStandingsSubmission(first.standings, [{ id: 'a', name: 'Host', place: 3 }], 1, 2);
  assert.equal(second.changed, true);
  assert.equal(second.standings[0].points, 15);
});
