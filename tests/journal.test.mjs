import assert from 'node:assert/strict';
import { test } from 'node:test';
import { monthCells, moveMonth, utcDay } from '../js/journal-calendar.js';
import { journalStats, noteFirstSolve } from '../js/journal-stats.js';
import { defaultDoc, mergeDocs, normalizeDoc } from '../js/save.js';

test('the archive uses UTC dates and disables future days', () => {
  assert.equal(utcDay(Date.UTC(2028, 1, 29, 23, 59, 59)), '2028-02-29');
  assert.equal(moveMonth('2028-01', -1), '2027-12');
  const days = monthCells('2028-02', '2028-02-24');
  assert.equal(days[0], null);
  assert.deepEqual(days[1], { date: '2028-02-01', day: 1, available: true });
  assert.deepEqual(days.find(d => d?.day === 29), { date: '2028-02-29', day: 29, available: false });
  assert.equal(days.filter(Boolean).length, 29);
});

test('daily streak counts consecutive UTC dates across months without duplicate pages', () => {
  const stats = defaultDoc().stats;
  stats.dailyDays = ['2028-03-02', '2028-02-29', '2028-03-01', '2028-02-29', '2028-02-30', '2028-03-08'];
  stats.wins = 7;
  assert.deepEqual(journalStats(stats), { solved: 7, longest: 3, average: null });
});

test('first solves survive save normalization and concurrent device merges', () => {
  const local = defaultDoc(), remote = defaultDoc();
  noteFirstSolve(local.stats, 'daily-mini-2028-02-04-pine', 60_000);
  noteFirstSolve(local.stats, 'daily-mini-2028-02-04-pine', 25_000);
  assert.equal(journalStats(local.stats).average, 60_000);
  noteFirstSolve(remote.stats, 'daily-mini-2028-02-04-pine', 50_000);
  noteFirstSolve(remote.stats, 'easy-pine-01', 120_000);
  remote.stats.firstSolves['invalid/id'] = 2;
  const merged = normalizeDoc(mergeDocs(local, remote));
  assert.deepEqual(merged.stats.firstSolves, { 'daily-mini-2028-02-04-pine': 50_000, 'easy-pine-01': 120_000 });
  assert.equal(journalStats(merged.stats).average, 85_000);
  assert.deepEqual(normalizeDoc(defaultDoc()), defaultDoc());
});
