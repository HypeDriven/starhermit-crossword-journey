// Each larger page joins compact word squares with two- or three-letter
// bridges. There are no isolated words or decorative playable squares.
const MINI = [
  '##...',
  '##...',
  '.....',
  '...##',
  '...##',
];
const SWITCHBACK = [
  '...#.',
  '.#.#.',
  '.....',
  '.#.#.',
  '.#...',
];
const OPEN_CORNER = [
  '...##',
  '...##',
  '.....',
  '.#.##',
  '...##',
];
const MIDDLE = [
  '...####',
  '...####',
  '......#',
  '#####.#',
  '####...',
  '####...',
  '####...',
];
const JOURNAL = [
  '...########',
  '...########',
  '......#####',
  '#####.#####',
  '####...####',
  '####...####',
  '####......#',
  '#########.#',
  '########...',
  '########...',
  '########...',
];

const acrossMirror = mask => mask.map(row => Array.from(row).reverse().join(''));
const transpose = mask => mask[0].split('').map((_, index) => mask.map(row => row[index]).join(''));
export const orientations = mask => [mask, acrossMirror(mask), transpose(mask), transpose(acrossMirror(mask))]
  .filter((item, index, all) => all.findIndex(other => other.join('') === item.join('')) === index);

export const EASY_PAGE_MASKS = {
  mini: [...orientations(MINI), ...orientations(SWITCHBACK), ...orientations(OPEN_CORNER)],
  middle: orientations(MIDDLE),
  journal: orientations(JOURNAL),
};

export const WEEKDAY_LEVELS = [
  { pattern: 'summit9', size: 9, difficulty: 3, parSeconds: 780 },
  { pattern: 'quay5', size: 5, difficulty: 1, parSeconds: 240 },
  { pattern: 'harbor6', size: 6, difficulty: 1, parSeconds: 360 },
  { pattern: 'trail7', size: 7, difficulty: 2, parSeconds: 480 },
  { pattern: 'vale6', size: 6, difficulty: 2, parSeconds: 420 },
  { pattern: 'meadow7', size: 7, difficulty: 2, parSeconds: 540 },
  { pattern: 'vista8', size: 8, difficulty: 3, parSeconds: 660 },
];
