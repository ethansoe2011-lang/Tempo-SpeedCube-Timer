import type { DB } from './types';
import { eventLabel } from './scramble';
import { effective, fmt } from './stats';

/** `2026-11-28`, in local time, for file names. */
const dayStamp = (date = new Date()): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/**
 * One CSV cell. Square-1 scrambles contain commas (`(-2, 0) / ...`) and sessions can be named
 * anything at all, so quoting is not optional.
 */
const cell = (value: string | number): string => {
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export interface ExportCounts {
  sessions: number;
  solves: number;
}

export function exportCounts(db: DB): ExportCounts {
  return {
    sessions: db.sessions.filter((session) => session.solves.length > 0).length,
    solves: db.sessions.reduce((total, session) => total + session.solves.length, 0),
  };
}

/**
 * A complete backup: the whole database exactly as the app stores it (sessions, solves including
 * their scrambles and reconstructions, settings and learned cases), plus where it came from.
 */
export function dbToJson(db: DB): string {
  return JSON.stringify({ app: 'tempo', exportedAt: new Date().toISOString(), ...db }, null, 2);
}

/**
 * One row per solve, oldest session first, for spreadsheets and other tools. Times are kept as raw
 * milliseconds next to the app's own formatting, so a spreadsheet can compute without re-parsing
 * `12.34`, and a DNF stays visible as `DNF` with its penalty.
 */
export function dbToCsv(db: DB): string {
  const header = ['session', 'event', 'date', 'time_ms', 'time', 'penalty', 'scramble'];
  const rows: (string | number)[][] = [];

  for (const session of db.sessions) {
    for (const solve of session.solves) {
      rows.push([
        session.name,
        eventLabel(session.event),
        new Date(solve.date).toISOString(),
        solve.time,
        fmt(effective(solve)),
        solve.penalty === 'dnf' ? 'DNF' : solve.penalty === 2 ? '+2' : '',
        solve.scramble,
      ]);
    }
  }

  return [header, ...rows].map((row) => row.map(cell).join(',')).join('\n') + '\n';
}

/** Hands a generated file to the browser's normal download flow. */
export function downloadFile(filename: string, contents: string, type: string): void {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  // The download has started by now; the object URL can go once the browser has read it.
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const jsonFilename = (date = new Date()): string => `tempo-solves-${dayStamp(date)}.json`;
export const csvFilename = (date = new Date()): string => `tempo-solves-${dayStamp(date)}.csv`;

/** JSON backup of everything, or the flat CSV of every solve. */
export function exportSolves(db: DB, format: 'json' | 'csv'): void {
  if (format === 'json') {
    downloadFile(jsonFilename(), dbToJson(db), 'application/json;charset=utf-8');
    return;
  }
  downloadFile(csvFilename(), dbToCsv(db), 'text/csv;charset=utf-8');
}
