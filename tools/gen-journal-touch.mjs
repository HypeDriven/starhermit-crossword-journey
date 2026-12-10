// Write a native touch tape for yesterday's Mini and the one before it.
// Generate on the test cluster after packaging so its UTC date matches the game.
import { writeFileSync } from 'node:fs';
import { dailyMiniForDate, dailyWeekdayForDate } from '../js/easy-pages.js';

const DAY = 86_400_000;
const today = new Date();
const yesterday = new Date(today.getTime() - DAY);
const earlier = new Date(today.getTime() - 2 * DAY);
const iso = date => date.toISOString().slice(0, 10);

const dailyMenu = ['until 300 =Daily Challenge', 'frames 18', 'touch =Daily Challenge', 'until 130 Daily pages', 'frames 10'];
const todayPage = (label, capture) => [
  `touch ${label}`, 'until 140 =ABC', 'frames 15', `save ${capture}`,
  'touch =Pause', 'until 100 Paused', 'frames 12', 'touch =Leave round', ...dailyMenu,
];
const archiveDay = (from, date) => [
  'touch =Daily archive', 'until 120 =Previous month', 'frames 14', 'expect Mon', 'expect Sun',
  ...(iso(from).slice(0, 7) === iso(date).slice(0, 7) ? [] : ['touch =Previous month', 'frames 20']),
  `save archive-calendar-${iso(date)}`, `touch =${date.getUTCDate()}`, 'until 140 Daily pages',
  `expect ${iso(date)}`, 'frames 12',
];
const backToPages = [
  'swipe 195 739 195 422 20', 'frames 30', 'touch =Daily pages', 'until 120 Daily pages', 'frames 10',
];

function solveMini(date, capture) {
  const key = iso(date);
  const grid = dailyMiniForDate(key, dailyWeekdayForDate(key).theme);
  if (grid.rows !== 5 || grid.cols !== 5) throw new Error('Expected a 5 by 5 Daily Mini');

  const x = [79, 137, 195, 253, 311];
  const y = [139, 197, 255, 313, 371];
  const letters = grid.cells.flatMap((letter, index) => letter ? [
    `touch ${x[index % grid.cols]} ${y[Math.floor(index / grid.cols)]}`, `touch =${letter}`, 'frames 4',
  ] : []);
  return [
    `save ${capture}-choice`, 'touch Daily Mini', 'until 120 =ABC', 'frames 16',
    `save ${capture}-grid`, ...letters, 'until 180 Page complete!', 'frames 16',
    'expect Unranked round', `save ${capture}-result`, ...backToPages,
  ];
}

const tape = [
  '# viewport 390x844', ...dailyMenu, 'expect Daily Mini', 'expect Daily Middle',
  'expect Weekday challenge', 'save daily-three',
  ...todayPage('Daily Middle', 'today-middle-grid'), ...todayPage('Weekday challenge', 'today-weekday-grid'),
  ...todayPage('Daily Mini', 'today-mini-grid'),
  ...archiveDay(today, yesterday), ...solveMini(yesterday, 'archived-recent'),
  ...archiveDay(yesterday, earlier), ...solveMini(earlier, 'archived-previous'),
  'touch =← All modes', 'until 120 Choose a mode', 'frames 24',
  'swipe 195 702 195 345 24', 'frames 30', 'touch =Journal stats',
  'until 120 Pages completed: 2', 'expect Longest daily streak: 2 days',
  'expect Average first solve:', 'frames 20', 'save journal-stats-two-days',
].join('\n') + '\n';

if (process.argv[2]) writeFileSync(process.argv[2], tape);
else process.stdout.write(tape);
