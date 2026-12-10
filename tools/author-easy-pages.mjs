// Rebuild a candidate corpus explicitly. Keep old published fill order and
// definitions when adding more pages: its position is part of each page id.
// Usage: node tools/author-easy-pages.mjs [output-file] [partial-output-file]
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { PATTERNS, maskCoverage, slotsForMask } from '../js/content.js';
import { EASY_PAGE_MASKS, WEEKDAY_LEVELS, orientations } from '../js/easy-page-layouts.js';
import { authoredGrid, EASY_PLACES, easyBank, weekdayBank } from '../js/easy-pages.js';
import { PLACE_ANSWERS } from '../js/easy-word-bank.js';
import { createStream } from '../js/rules.js';

const TARGET = { mini: 100, middle: 30, journal: 6 };
const CONNECTED_BACKUP = {
  7: PATTERNS.trail7.mask,
  8: ['...#####', '...#####', '......##', '#####.##', '####...#', '####...#', '####....', '####....'],
  9: ['...######', '...######', '......###', '#####.###', '####...##', '####...##', '####.....', '####.....', '######...'],
};

function crossingQuality(mask) {
  const { slots, uncovered } = maskCoverage(mask);
  if (uncovered.length || slots.some(slot => slot.len > 8)) return 0;
  const byCell = new Map();
  for (const [i, slot] of slots.entries()) {
    for (const cell of slot.cells) {
      if (!byCell.has(cell)) byCell.set(cell, []);
      byCell.get(cell).push(i);
    }
  }
  const connected = new Set();
  const pending = [0];
  while (pending.length) {
    const i = pending.pop();
    if (connected.has(i)) continue;
    connected.add(i);
    for (const cell of slots[i].cells) pending.push(...byCell.get(cell));
  }
  if (connected.size !== slots.length) return 0;
  return [...byCell.values()].filter(entries => entries.length === 2).length / byCell.size;
}

function joinedMasks(mask) {
  if (crossingQuality(mask) >= 0.3) return orientations(mask);
  const size = mask.length;
  const blanks = [...mask.join('')].flatMap((ch, i) => ch === '#' ? [i] : []);
  const options = [];
  function connect(changes, begin, count) {
    if (count === 0) {
      const candidate = mask.map((row, y) => [...row].map((ch, x) => changes.has(y * size + x) ? '.' : ch).join(''));
      const quality = crossingQuality(candidate);
      if (quality >= 0.3) options.push({ candidate, quality });
      return;
    }
    for (let i = begin; i <= blanks.length - count; i++) {
      changes.add(blanks[i]);
      connect(changes, i + 1, count - 1);
      changes.delete(blanks[i]);
    }
  }
  for (let edits = 1; !options.length && edits <= 4; edits++) connect(new Set(), 0, edits);
  if (!options.length) throw new Error(`cannot join crossword mask: ${mask.join('/')}`);
  options.sort((a, b) => b.quality - a.quality);
  const backup = CONNECTED_BACKUP[mask.length];
  return options.slice(0, 4).flatMap(({ candidate }) => orientations(candidate))
    .concat(backup ? orientations(backup) : []);
}

function fill(mask, bank, difficulty, themeWords, minThemes, rng, anchorHint, repeated, recorded) {
  const { rows, cols, slots } = slotsForMask(mask);
  const layout = new Array(rows * cols).fill(null);
  const assigned = new Array(slots.length).fill(null);
  const picked = new Set();
  const numberOfSlots = new Set(slots.map(slot => slot.len));
  const domains = new Map();
  for (const n of numberOfSlots) {
    const words = rng.shuffle([...bank.keys()].filter(word => word.length === n));
    words.sort((a, b) => Number(themeWords.has(b)) - Number(themeWords.has(a)) ||
      (repeated.get(a) ?? 0) - (repeated.get(b) ?? 0));
    domains.set(n, {
      words,
      byIndex: Array.from({ length: n }, (_, i) => {
        const index = new Map();
        for (const word of words) {
          const key = word[i];
          if (!index.has(key)) index.set(key, []);
          index.get(key).push(word);
        }
        return index;
      }),
    });
  }
  const allAnchors = slots.map((slot, i) => ({ slot, i })).filter(({ slot }) => domains.get(slot.len).words.some(word => themeWords.has(word)));
  const long = allAnchors.filter(({ slot }) => slot.len >= 5);
  const anchorsForPage = long.length ? long : allAnchors;
  const anchor = anchorsForPage[anchorHint % anchorsForPage.length];
  if (!anchor) return null;
  const anchors = domains.get(anchor.slot.len).words.filter(word => themeWords.has(word));
  const anchorWord = anchors[Math.floor(anchorHint / anchorsForPage.length) % anchors.length];
  if (!anchorWord) return null;
  const neighbors = slots.map(slot => slot.cells.map(cell => slots.findIndex(other => other.dir !== slot.dir && other.cells.includes(cell))));
  let explored = 0;

  function options(index) {
    const slot = slots[index];
    const { words, byIndex } = domains.get(slot.len);
    let pool = words;
    for (let position = 0; position < slot.len; position++) {
      const letter = layout[slot.cells[position]];
      if (!letter) continue;
      const hits = byIndex[position].get(letter);
      if (!hits) return [];
      if (hits.length < pool.length) pool = hits;
    }
    return pool.filter(word => !picked.has(word) && slot.cells.every((cell, i) => !layout[cell] || layout[cell] === word[i]));
  }

  function place(index, word) {
    assigned[index] = word;
    picked.add(word);
    slots[index].cells.forEach((cell, i) => { layout[cell] = word[i]; });
  }

  function unplace(index, word) {
    assigned[index] = null;
    picked.delete(word);
    slots[index].cells.forEach((cell, i) => { if (!assigned[neighbors[index][i]]) layout[cell] = null; });
  }

  function solve(itsPlace, hasStretch) {
    if (++explored > 40000) return false;
    let next = -1;
    let available;
    let possibleThemes = itsPlace;
    let possibleStretch = hasStretch;
    const needsTheme = itsPlace < minThemes;
    for (let i = 0; i < assigned.length; i++) {
      if (assigned[i]) continue;
      const choices = options(i);
      if (!choices.length) return false;
      if (needsTheme && choices.some(word => themeWords.has(word))) possibleThemes++;
      if (!possibleStretch && choices.some(word => bank.get(word).d === difficulty)) possibleStretch = true;
      if (!available || choices.length < available.length) {
        next = i;
        available = choices;
        if (choices.length === 1 && !needsTheme && possibleStretch) break;
      }
    }
    if (!possibleStretch || possibleThemes < minThemes) return false;
    if (next < 0) return itsPlace >= minThemes && hasStretch && !recorded.has([...picked].sort().join(','));
    if (!hasStretch) available.sort((a, b) => Number(bank.get(b).d === difficulty) - Number(bank.get(a).d === difficulty));
    for (const word of available) {
      place(next, word);
      if (solve(itsPlace + Number(themeWords.has(word)), hasStretch || bank.get(word).d === difficulty)) return true;
      unplace(next, word);
    }
    return false;
  }

  place(anchor.i, anchorWord);
  if (!solve(1, difficulty === 1 || bank.get(anchorWord).d === difficulty)) return null;
  const letters = layout.map(ch => ch || '#');
  return {
    fill: Array.from({ length: rows }, (_, r) => letters.slice(r * cols, (r + 1) * cols).join('')).join('/'),
    signature: [...picked].sort().join(','),
    words: [...picked],
  };
}

function author(kind, masks, target, recorded, difficulty = 1, weekday = false) {
  const bank = weekday ? weekdayBank(difficulty) : easyBank();
  const minThemes = weekday && masks[0].length >= 7 ? 3 : 2;
  const byPlace = {};
  for (const place of EASY_PLACES) {
    const themes = new Set(PLACE_ANSWERS[place]);
    const used = new Map();
    const pages = [];
    for (let attempt = 0; pages.length < target && attempt < 10000; attempt++) {
      const rng = createStream(`easy-bank-v1:${kind}:${place}:${attempt}`);
      const page = fill(masks[attempt % masks.length], bank, difficulty, themes, minThemes, rng, attempt, used, recorded);
      if (!page) continue;
      pages.push(page.fill);
      recorded.add(page.signature);
      for (const word of page.words) used.set(word, (used.get(word) ?? 0) + 1);
    }
    if (pages.length < target) throw new Error(`only ${pages.length} ${place} ${kind} pages`);
    byPlace[place] = pages;
    process.stdout.write(`${place} ${kind}: ${pages.length} pages, ${used.size} distinct answers\n`);
  }
  return byPlace;
}

const output = process.argv[3]
  ? (await import(pathToFileURL(process.argv[3]).href)).PAGE_FILLS
  : { weekday: {} };
function save() {
  writeFileSync(process.argv[2] ?? new URL('../js/easy-page-fills.js', import.meta.url),
    '// Frozen, prefilled English crossword pages. See tools/author-easy-pages.mjs.\n' +
    'export const PAGE_FILLS = ' + JSON.stringify(output, null, 2) + ';\n');
}
for (const [kind, masks] of Object.entries(EASY_PAGE_MASKS)) {
  if (output[kind]) continue;
  output[kind] = author(kind, masks, TARGET[kind], new Set());
  save();
}
const weekdayFills = new Set();
for (const { pattern, difficulty } of WEEKDAY_LEVELS) {
  if (output.weekday[pattern]) {
    for (const fills of Object.values(output.weekday[pattern])) for (const fill of fills) {
      weekdayFills.add(authoredGrid(fill, weekdayBank(difficulty)).entries.map(entry => entry.word).sort().join(','));
    }
    continue;
  }
  const masks = joinedMasks(PATTERNS[pattern].mask);
  output.weekday[pattern] = author(`weekday-${pattern}`, masks, pattern === 'vista8' ? 6 : 14, weekdayFills, difficulty, true);
  save();
}
