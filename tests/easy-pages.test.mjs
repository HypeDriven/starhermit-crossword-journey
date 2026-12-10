import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as C from '../js/content.js';
import * as R from '../js/rules.js';
import { PAGE_FILLS } from '../js/easy-page-fills.js';
import {
  authoredGrid, dailyMiddleForDate, dailyMiniForDate, dailyWeekdayForDate, easyBank, easyShelfDef,
  easyShelfEntries, EASY_PLACES, journalShelfDef, journalShelfEntries, placeAnswerCount, weekdayBank,
} from '../js/easy-pages.js';
import { WEEKDAY_LEVELS } from '../js/easy-page-layouts.js';
import { plan } from '../tools/plan.mjs';

function structuralChecks(fill, theme, bank, expectedMin) {
  const grid = authoredGrid(fill, bank);
  assert.equal(grid.cells.length, grid.rows * grid.cols, fill);
  assert.ok(grid.cells.every(ch => ch === null || /^[A-Z]$/.test(ch)), fill);
  assert.equal(new Set(grid.entries.map(e => e.word)).size, grid.entries.length, fill);
  assert.ok(placeAnswerCount({ ...grid, theme }) >= expectedMin, `too few ${theme} answers: ${fill}`);
  const crossings = new Map();
  grid.entries.forEach(entry => {
    assert.strictEqual(entry.clue, bank.get(entry.word).c);
    assert.strictEqual(entry.cells.map(i => grid.cells[i]).join(''), entry.word);
    entry.cells.forEach(cell => {
      if (!crossings.has(cell)) crossings.set(cell, []);
      crossings.get(cell).push(entry.id);
    });
  });
  const allLetters = grid.cells.filter(Boolean).length;
  assert.equal(crossings.size, allLetters, `unclued squares: ${fill}`);
  assert.ok([...crossings.values()].filter(entries => entries.length === 2).length / allLetters >= 0.3, fill);
  const seen = new Set();
  const pending = [0];
  while (pending.length) {
    const id = pending.pop();
    if (seen.has(id)) continue;
    seen.add(id);
    for (const cell of grid.entries[id].cells) pending.push(...crossings.get(cell));
  }
  assert.equal(seen.size, grid.entries.length, `disconnected word groups: ${fill}`);
}

test('every frozen easy grid has connected crossings, one clue per answer, and a place thread', () => {
  const seen = new Set();
  for (const kind of ['mini', 'middle', 'journal']) {
    for (const theme of EASY_PLACES) {
      for (const fill of PAGE_FILLS[kind][theme]) {
        assert.ok(!seen.has(fill));
        seen.add(fill);
        structuralChecks(fill, theme, easyBank(), 2);
      }
    }
  }
  assert.equal(seen.size, 680);
});

test('the 120-page 5×5 shelf and compact 11×11 Journal have stable original IDs and can be solved', () => {
  const shelf = easyShelfEntries();
  const journal = journalShelfEntries();
  assert.equal(shelf.length, 120);
  assert.equal(new Set(shelf.map(entry => entry.id)).size, shelf.length);
  assert.equal(journal.length, 30);
  for (const { id, theme, page } of shelf) {
    const def = easyShelfDef(id);
    assert.deepEqual([def.rows, def.cols, def.shelfPage, def.theme, def.maxDifficulty], [5, 5, page, theme, 1]);
  }
  for (const { id, theme } of journal) {
    const def = journalShelfDef(id);
    assert.deepEqual([def.rows, def.cols, def.theme], [11, 11, theme]);
    assert.ok(def.cells.filter(Boolean).length <= 40);
    assert.equal(plan(def).state.status, 'won');
  }
  assert.equal(easyShelfDef('easy-harbor-25'), null);
  assert.equal(journalShelfDef('journal-frost-07'), null);
});

test('mini and middle stay short across the weekends and agree on the daily place', () => {
  const seen = new Set();
  for (let i = 1; i <= 14; i++) {
    const date = new Date(Date.UTC(2026, 10, i));
    const classic = C.dailyForDate(date);
    const mini = dailyMiniForDate(date);
    const middle = dailyMiddleForDate(date);
    assert.deepEqual([mini.theme, middle.theme], [classic.theme, classic.theme]);
    assert.deepEqual([mini.rows, mini.maxDifficulty, middle.rows, middle.maxDifficulty], [5, 1, 7, 1]);
    assert.deepEqual(mini, dailyMiniForDate(date.toISOString().slice(0, 10)));
    assert.notEqual(mini.id, classic.id);
    assert.ok(!seen.has(mini.cells.join('')));
    seen.add(mini.cells.join(''));
    assert.equal(plan(mini).state.status, 'won');
    assert.equal(plan(middle).state.status, 'won');
  }
});

test('weekday pages use the original size curve with a real theme thread and higher clue tier', () => {
  for (let i = 0; i < 7; i++) {
    const date = new Date(Date.UTC(2026, 10, 29 + i));
    const level = WEEKDAY_LEVELS[date.getUTCDay()];
    const classic = C.dailyForDate(date);
    const themed = dailyWeekdayForDate(date);
    assert.equal(themed.theme, classic.theme);
    assert.equal(themed.rows, classic.rows);
    assert.equal(themed.maxDifficulty, classic.maxDifficulty);
    assert.notEqual(themed.id, classic.id);
    assert.equal(themed.ranked, true);
    const bank = weekdayBank(level.difficulty);
    const themedWords = Object.values(PAGE_FILLS.weekday[level.pattern]);
    themedWords.forEach((fills, place) => fills.forEach(fill => {
      structuralChecks(fill, EASY_PLACES[place], bank, level.size >= 7 ? 3 : 2);
      assert.ok(authoredGrid(fill, bank).entries.some(entry => bank.get(entry.word).d === level.difficulty));
    }));
    assert.equal(plan(themed).state.status, 'won');
  }
});

test('only the canonical themed weekday page is eligible for its daily board', () => {
  const date = '2026-12-03';
  const canonical = dailyWeekdayForDate(date);
  const alternate = EASY_PLACES.find(place => place !== canonical.theme);
  assert.equal(canonical.ranked, true);
  assert.equal(dailyWeekdayForDate(date, alternate).ranked, false);
  assert.equal(dailyMiniForDate(date).ranked, false);
  assert.equal(dailyMiddleForDate(date).ranked, false);
  C.DAILY_EXCLUDED.add(date);
  try { assert.equal(dailyWeekdayForDate(date).ranked, false); }
  finally { C.DAILY_EXCLUDED.delete(date); }
});

test('the 11×11 journal records an ordinary compatible replay', () => {
  const def = journalShelfDef('journal-harbor-01');
  let state = R.createGame(def);
  const commands = [];
  for (let i = 0; i < def.cells.length; i++) {
    if (!def.cells[i]) continue;
    const command = { type: 'letter', id: commands.length + 1, at: 0, ch: def.cells[i], cell: i };
    state = R.applyCommand(state, command).state;
    commands.push(command);
  }
  const replay = R.replay({ schema: 1, build: R.RULES_VERSION, contentV: def.v, seed: def.seed, init: def, commands });
  assert.equal(replay.ok, true);
  assert.equal(replay.finalHash, R.hashState(state));
});
