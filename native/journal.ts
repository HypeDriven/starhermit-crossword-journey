import * as ui from "starhermit:ui";
import { monthCells, moveMonth } from "../js/journal-calendar.js";
import { journalStats } from "../js/journal-stats.js";
import { fmtTime } from "./main.ts";
import { N, tr } from "./i18n.ts";
import { localizedStyle } from "./l10n/font.ts";
import type { Doc } from "./platform.ts";

function text(id: string, value: string, width: number, style = "mode-desc"): void {
  ui.style(localizedStyle(style)).id(id).paragraph(value, width);
}
const WEEKDAYS = [N("Mon"), N("Tue"), N("Wed"), N("Thu"), N("Fri"), N("Sat"), N("Sun")];

export function drawJournalStats(width: number, stats: Doc["stats"]): void {
  const values = journalStats(stats);
  const inner = width - 30;
  ui.style(localizedStyle("rail-block")).column("journal-stats-card", () => {
    text("stats-solved", tr("Pages completed: {n}", { n: values.solved }), inner, "ink-b");
    text("stats-streak", tr("Longest daily streak: {n} days", { n: values.longest }), inner, "ink-b");
    text("stats-average", values.average === null ? tr("Finish a page to begin tracking solve time.")
      : tr("Average first solve: {time}", { time: fmtTime(values.average) }), inner, "ink-b");
  }, { width, spacing: 8 });
}

export function drawDailyArchive(
  width: number, month: string, today: string, completed: string[],
  setMonth: (month: string) => void, selectDay: (day: string) => void,
): void {
  const previous = moveMonth(month, -1), next = moveMonth(month, 1);
  ui.row("archive-month-controls", () => {
    if (ui.style(localizedStyle("chip")).id("archive-month-prev").button(tr("Previous month"), { disabled: previous < "0001-01" })) setMonth(previous);
    ui.spacer();
    if (ui.style(localizedStyle("chip")).id("archive-month-next").button(tr("Next month"), { disabled: next > today.slice(0, 7) })) setMonth(next);
  }, { width, align: "center", spacing: 4 });
  text("archive-month-name", month, width, "ink-b");
  const gap = 3;
  const cell = (width - gap * 6) / 7;
  const days = monthCells(month, today);
  ui.grid("archive-calendar", () => {
    WEEKDAYS.forEach((name, i) => {
      ui.style(localizedStyle("mode-desc"), localizedStyle({ text: { align: "center" } }))
        .id(`archive-weekday-${i}`).paragraph(tr(name), cell);
    });
    days.forEach((day, index) => {
      if (!day) {
        ui.id(`archive-empty-${index}`).widget("", { role: "none", size: { width: cell, height: 44 } });
        return;
      }
      const solved = completed.includes(day.date);
      const aria = solved ? tr("{date}, completed", { date: day.date }) : day.date;
      if (ui.style(localizedStyle("chip"), localizedStyle({ width: cell, minHeight: 44, padding: 2 })).id(`archive-${day.date}`).button(aria, {
        selected: solved, disabled: !day.available, content: () => ui.label(String(day.day)),
      })) selectDay(day.date);
    });
  }, { columns: Array(7).fill(cell), width, gap });
}
