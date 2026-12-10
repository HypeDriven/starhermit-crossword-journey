import { BANK_INDEX, CONTENT_VERSION, DAILY_EXCLUDED, slotsForMask } from './content.js';
import { PAGE_FILLS } from './easy-page-fills.js';
import { WEEKDAY_LEVELS } from './easy-page-layouts.js';
import { EASY_WORDS, PLACE_ANSWERS, WEEKDAY_WORDS } from './easy-word-bank.js';
import { hashSeed } from './rules.js';

const DAY_MS = 86400000;
export const EASY_SHELF_PER_PLACE = 24;

// This bank is separate from the generator for old puzzle ids. A few shared
// answers have clues written specifically for the learner shelf.
const TRICKIER_FILL = new Set(['GNU', 'HOB', 'ION', 'IRE', 'MAW', 'NAY', 'SUP', 'YAW', 'YEA']);
let bank;
export function easyBank() {
  if (!bank) {
    bank = new Map([...BANK_INDEX].filter(([word, entry]) => entry.d === 1 && !TRICKIER_FILL.has(word)));
    for (const [w, c] of EASY_WORDS) if (!TRICKIER_FILL.has(w)) bank.set(w, { w, c, d: 1 });
    bank.set('FIG', { w: 'FIG', c: 'Soft fruit often eaten dried', d: 1 });
  }
  return bank;
}
const weekdayBanks = new Map();
export function weekdayBank(difficulty) {
  if (!weekdayBanks.has(difficulty)) {
    weekdayBanks.set(difficulty, new Map([
      ...[...BANK_INDEX].filter(([, entry]) => entry.d <= difficulty),
      ...easyBank(),
      ...WEEKDAY_WORDS.filter(([, , d]) => d <= difficulty).map(([w, c, d]) => [w, { w, c, d }]),
    ]));
  }
  return weekdayBanks.get(difficulty);
}

export const EASY_PLACES = Object.keys(PLACE_ANSWERS);
const KNOWN_PLACE = new Set(EASY_PLACES);
const names = { mini: 'Daily Mini', middle: 'Daily Middle', weekday: 'Weekday challenge', 'easy-shelf': 'Easy Shelf', journal: 'Journal Page' };
const sizes = { mini: 5, middle: 7, 'easy-shelf': 5, journal: 11 };
const parSecs = { mini: 180, middle: 270, 'easy-shelf': 240, journal: 360 };
const reasons = {
  mini: 'A short easy crossword for every day.',
  middle: 'A short page with a few extra crossings.',
  weekday: 'A themed page that stretches your solving through the week.',
  'easy-shelf': 'Everyday words and straightforward clues.',
  journal: 'An 11 by 11 journal page with short, intersecting words.',
};

export function authoredGrid(fill, wordBank = easyBank()) {
  const source = fill.split('/');
  const mask = source.map(row => row.replace(/[A-Z]/g, '.'));
  const { rows, cols, slots } = slotsForMask(mask);
  const cells = Array.from(source.join(''), ch => ch === '#' ? null : ch);
  const starts = [...new Set(slots.map(slot => slot.cells[0]))].sort((a, b) => a - b);
  const numbers = new Map(starts.map((cell, i) => [cell, i + 1]));
  const entries = slots.map((slot, id) => {
    const word = slot.cells.map(i => cells[i]).join('');
    const answer = wordBank.get(word);
    if (!answer) throw new Error(`Missing easy clue: ${word}`);
    const number = numbers.get(slot.cells[0]);
    if (number === undefined) throw new Error(`Missing clue number: ${word}`);
    return { ...slot, id, number, word, clue: answer.c };
  });
  return { rows, cols, cells, entries };
}

function pageDef(kind, theme, fill, id, extra = {}, level = null) {
  const difficulty = level?.difficulty ?? 1;
  const { rows, cols, cells, entries } = authoredGrid(fill, level ? weekdayBank(difficulty) : easyBank());
  const size = level?.size ?? sizes[kind];
  if (rows !== size || cols !== size) throw new Error(`Bad ${kind} page dimensions: ${id}`);
  const daily = kind === 'mini' || kind === 'middle' || kind === 'weekday';
  return {
    v: CONTENT_VERSION, rulesV: 1, id, seed: id, name: names[kind], mode: daily ? 'daily' : kind,
    theme, pattern: level ? `themed-${level.pattern}` : `easy-${rows}`, maxDifficulty: difficulty, rows, cols, cells, entries,
    limits: { timeMs: null, checks: null, mistakes: null },
    par: { timeMs: (level?.parSeconds ?? parSecs[kind]) * 1000 }, mult: 1,
    mechanics: ['letters', 'crossings', 'checks'],
    assists: { undo: !daily, hints: true, checks: true }, ranked: false, tutorial: null, blurb: reasons[kind],
    ...extra,
  };
}

function dateKey(date) {
  return (date instanceof Date ? date : new Date(date)).toISOString().slice(0, 10);
}

function placeFor(iso, wanted) {
  return KNOWN_PLACE.has(wanted) ? wanted : EASY_PLACES[hashSeed(`daily-theme:${iso}`) % EASY_PLACES.length];
}

function offsetFor(iso, place, count) {
  const day = Math.floor(Date.parse(iso + 'T00:00:00Z') / DAY_MS);
  const value = day + hashSeed(`easy-pages:${place}`);
  return ((value % count) + count) % count;
}

function datedPage(kind, date, theme) {
  const iso = dateKey(date);
  const place = placeFor(iso, theme);
  const list = PAGE_FILLS[kind][place];
  const reserved = kind === 'mini' ? EASY_SHELF_PER_PLACE : 0;
  const fill = list[reserved + offsetFor(iso, place, list.length - reserved)];
  const prefix = kind === 'journal' ? 'journal-date' : `daily-${kind}`;
  return pageDef(kind, place, fill, `${prefix}-${iso}-${place}`, { dailyDate: iso, dailyPage: kind });
}

export function dailyMiniForDate(date, theme) { return datedPage('mini', date, theme); }
export function dailyMiddleForDate(date, theme) { return datedPage('middle', date, theme); }
export function journalPageForDate(date, theme) { return datedPage('journal', date, theme); }
export function dailyWeekdayForDate(date, theme) {
  const iso = dateKey(date);
  const place = placeFor(iso, theme);
  const utc = new Date(iso + 'T00:00:00Z');
  const level = WEEKDAY_LEVELS[utc.getUTCDay()];
  const fills = PAGE_FILLS.weekday[level.pattern][place];
  const week = Math.floor(utc.getTime() / (DAY_MS * 7));
  const index = ((week + hashSeed(`weekday:${place}`)) % fills.length + fills.length) % fills.length;
  return pageDef('weekday', place, fills[index], `daily-weekday-${iso}-${place}`,
    { dailyDate: iso, dailyPage: 'weekday', ranked: place === placeFor(iso) && !DAILY_EXCLUDED.has(iso) }, level);
}

function catalog(kind, theme) {
  const places = KNOWN_PLACE.has(theme) ? [theme] : EASY_PLACES;
  const isEasy = kind === 'easy-shelf';
  const fills = PAGE_FILLS[isEasy ? 'mini' : 'journal'];
  return places.flatMap(place => {
    const count = isEasy ? EASY_SHELF_PER_PLACE : fills[place].length;
    return Array.from({ length: count }, (_, i) => ({
      id: `${isEasy ? 'easy' : 'journal'}-${place}-${String(i + 1).padStart(2, '0')}`,
      name: names[kind], theme: place, page: i + 1,
    }));
  });
}

export function easyShelfEntries(theme) { return catalog('easy-shelf', theme); }
export function journalShelfEntries(theme) { return catalog('journal', theme); }

function catalogDef(id) {
  const match = /^(easy|journal)-(harbor|pine|desert|frost|orchard)-(0[1-9]|[1-9][0-9])$/.exec(id);
  if (!match) return null;
  const [, prefix, place, number] = match;
  const isEasy = prefix === 'easy';
  const page = Number(number);
  const fills = PAGE_FILLS[isEasy ? 'mini' : 'journal'][place];
  if (page > (isEasy ? EASY_SHELF_PER_PLACE : fills.length)) return null;
  return pageDef(isEasy ? 'easy-shelf' : 'journal', place, fills[page - 1], id, { shelfPage: page });
}

export function easyShelfDef(id) { return id.startsWith('easy-') ? catalogDef(id) : null; }
export function journalShelfDef(id) { return id.startsWith('journal-') ? catalogDef(id) : null; }
export function easyShelfDefs(theme) { return easyShelfEntries(theme).map(entry => catalogDef(entry.id)); }
export function journalShelfDefs(theme) { return journalShelfEntries(theme).map(entry => catalogDef(entry.id)); }
export function placeAnswerCount(def) {
  const words = new Set(PLACE_ANSWERS[def.theme] || []);
  return def.entries.filter(entry => words.has(entry.word)).length;
}
