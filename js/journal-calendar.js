const DAY_MS = 86_400_000;

export function utcDay(nowMs) {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function moveMonth(month, delta) {
  const date = new Date(month + '-01T00:00:00Z');
  date.setUTCMonth(date.getUTCMonth() + delta);
  return date.toISOString().slice(0, 7);
}

export function monthCells(month, today) {
  const first = Date.parse(month + '-01T00:00:00Z');
  const offset = (new Date(first).getUTCDay() + 6) % 7;
  const result = [];
  for (let index = 0; index < 42; index++) {
    const date = utcDay(first + (index - offset) * DAY_MS);
    result.push(date.startsWith(month + '-') ? { date, day: Number(date.slice(8)), available: date <= today } : null);
  }
  return result;
}
