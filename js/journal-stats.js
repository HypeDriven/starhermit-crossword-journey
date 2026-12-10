// First successful solves are keyed by puzzle so cloud retries never add twice.
const DAY_MS = 86_400_000;
const PUZZLE_ID = /^[a-z0-9][-a-z0-9:_]{0,159}$/i;

export function cleanFirstSolves(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([id, ms]) =>
    PUZZLE_ID.test(id) && Number.isFinite(ms) && ms > 0 && Number.isSafeInteger(ms)));
}

export function mergeFirstSolves(local, remote) {
  const result = cleanFirstSolves(local);
  for (const [id, time] of Object.entries(cleanFirstSolves(remote))) {
    // Concurrent first finishes have no shared chronology. Keep the faster time.
    result[id] = Object.hasOwn(result, id) ? Math.min(result[id], time) : time;
  }
  return result;
}

export function noteFirstSolve(stats, puzzleId, elapsedMs) {
  if (typeof puzzleId !== 'string' || !PUZZLE_ID.test(puzzleId) || !Number.isSafeInteger(elapsedMs) || elapsedMs <= 0) return;
  const solves = stats.firstSolves ?? (stats.firstSolves = {});
  if (!Object.hasOwn(solves, puzzleId)) solves[puzzleId] = elapsedMs;
}

function calendarDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const timestamp = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value
    ? timestamp / DAY_MS : null;
}

export function journalStats(stats) {
  const times = Object.values(cleanFirstSolves(stats.firstSolves));
  const days = [...new Set((stats.dailyDays ?? []).map(calendarDay).filter(day => day !== null))].sort((a, b) => a - b);
  let longest = 0;
  let streak = 0;
  let previous = -Infinity;
  for (const day of days) {
    streak = day === previous + 1 ? streak + 1 : 1;
    if (streak > longest) longest = streak;
    previous = day;
  }
  return {
    solved: Number.isFinite(stats.wins) ? Math.max(0, Math.floor(stats.wins)) : 0,
    longest,
    average: times.length ? Math.round(times.reduce((sum, n) => sum + n, 0) / times.length) : null,
  };
}
