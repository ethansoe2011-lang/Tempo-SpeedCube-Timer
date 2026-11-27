import type { Solve } from './types';

/** Milliseconds a +2 penalty adds. Penalties are stored as seconds (2), not milliseconds. */
export const PLUS_TWO_MS = 2000;

/** Time in milliseconds including penalty, or null for a DNF. */
export function effective(solve: Solve): number | null {
  if (solve.penalty === 'dnf') return null;
  return solve.time + (solve.penalty === 2 ? PLUS_TWO_MS : 0);
}

/** Formats milliseconds as 12.34 or 1:02.34. */
export function fmt(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return 'DNF';
  const centis = Math.max(0, Math.round(ms / 10));
  const seconds = Math.floor(centis / 100);
  const rest = centis % 100;
  const minutes = Math.floor(seconds / 60);
  const secs = seconds % 60;
  const tail = rest.toString().padStart(2, '0');
  if (minutes > 0) return `${minutes}:${secs.toString().padStart(2, '0')}.${tail}`;
  return `${secs}.${tail}`;
}

export interface AverageEntry {
  solve: Solve;
  /** 1-based position of the solve in the session. */
  position: number;
  /** Time including penalty, or null for a DNF. */
  time: number | null;
  /** False for the fastest/slowest solves the WCA average throws away. */
  counted: boolean;
}

export interface AverageWindow {
  average: number;
  /** The solves in the window, oldest first. */
  entries: AverageEntry[];
}

/**
 * WCA average of the last n solves: drop the fastest and slowest ceil(n / 20) solves,
 * then mean. Returns null when there are not enough solves, 'dnf' when too many are DNF.
 */
function averageDetail(solves: Solve[], n: number): AverageWindow | 'dnf' | null {
  if (solves.length < n) return null;

  const start = solves.length - n;
  const window = solves.slice(start);
  const trim = Math.max(1, Math.ceil(n / 20));
  const times = window.map((solve) => effective(solve));

  const dnfCount = times.filter((time) => time === null).length;
  if (dnfCount > trim) return 'dnf';

  // DNFs sort as infinitely slow, so they are thrown away as the worst solves.
  const order = times
    .map((time, index) => ({ time, index }))
    .sort((a, b) => (a.time ?? Infinity) - (b.time ?? Infinity));

  const counted = times.map(() => true);
  for (let k = 0; k < trim; k += 1) {
    counted[order[k].index] = false;
    counted[order[order.length - 1 - k].index] = false;
  }

  const kept = times.filter((time, index): time is number => counted[index] && time !== null);
  if (kept.length === 0) return 'dnf';

  return {
    average: kept.reduce((sum, time) => sum + time, 0) / kept.length,
    entries: window.map((solve, index) => ({
      solve,
      position: start + index + 1,
      time: times[index],
      counted: counted[index],
    })),
  };
}

export function averageOf(solves: Solve[], n: number): number | 'dnf' | null {
  const detail = averageDetail(solves, n);
  return detail === null || detail === 'dnf' ? detail : detail.average;
}

/** The best rolling average of n solves, with the solves that made it up. */
export function bestAverageWindow(solves: Solve[], n: number): AverageWindow | null {
  let best: AverageWindow | null = null;

  for (let i = n; i <= solves.length; i += 1) {
    const detail = averageDetail(solves.slice(0, i), n);
    if (detail === null || detail === 'dnf') continue;
    if (best === null || detail.average < best.average) best = detail;
  }

  return best;
}

export function bestAverage(solves: Solve[], n: number): number | 'dnf' | null {
  return bestAverageWindow(solves, n)?.average ?? null;
}

/** The single fastest solve in the session, with its 1-based position. */
export function bestSolve(
  solves: Solve[],
): { solve: Solve; position: number; time: number } | null {
  let best: { solve: Solve; position: number; time: number } | null = null;

  solves.forEach((solve, index) => {
    const time = effective(solve);
    if (time === null) return;
    if (best === null || time < best.time) best = { solve, position: index + 1, time };
  });

  return best;
}

/** Median time of the timed solves, or null when there are none. */
export function median(solves: Solve[]): number | null {
  const times = solves
    .map(effective)
    .filter((time): time is number => time !== null)
    .sort((a, b) => a - b);

  if (times.length === 0) return null;
  const middle = Math.floor(times.length / 2);
  return times.length % 2 === 0 ? (times[middle - 1] + times[middle]) / 2 : times[middle];
}

export interface HistogramBucket {
  from: number;
  to: number;
  count: number;
}

/** Evenly spaced buckets of solve times, fastest bucket first. */
export function histogram(
  solves: Solve[],
  bucketCount = 12,
): { min: number; max: number; buckets: HistogramBucket[] } {
  const times = solves.map(effective).filter((time): time is number => time !== null);
  if (times.length === 0) return { min: 0, max: 0, buckets: [] };

  const min = Math.min(...times);
  const max = Math.max(...times);
  if (max === min) return { min, max, buckets: [{ from: min, to: max, count: times.length }] };

  const size = (max - min) / bucketCount;
  const buckets: HistogramBucket[] = Array.from({ length: bucketCount }, (_, index) => ({
    from: min + index * size,
    to: min + (index + 1) * size,
    count: 0,
  }));

  for (const time of times) {
    const index = Math.min(bucketCount - 1, Math.floor((time - min) / size));
    buckets[index].count += 1;
  }

  return { min, max, buckets };
}

/** Mean of the first half of the solves against the second half. Positive = faster. */
export function improvement(
  solves: Solve[],
): { first: number; second: number; percent: number } | null {
  const times = solves.map(effective).filter((time): time is number => time !== null);
  if (times.length < 4) return null;

  const half = Math.floor(times.length / 2);
  const mean = (list: number[]) => list.reduce((sum, time) => sum + time, 0) / list.length;
  const first = mean(times.slice(0, half));
  const second = mean(times.slice(-half));

  return { first, second, percent: ((first - second) / first) * 100 };
}

export interface SessionStats {
  count: number;
  dnf: number;
  best: number | null;
  worst: number | null;
  mean: number | null;
  deviation: number | null;
}

export function sessionStats(solves: Solve[]): SessionStats {
  const times = solves.map(effective).filter((t): t is number => t !== null);
  const dnf = solves.length - times.length;

  if (times.length === 0) {
    return { count: solves.length, dnf, best: null, worst: null, mean: null, deviation: null };
  }

  const total = times.reduce((sum, t) => sum + t, 0);
  const mean = total / times.length;
  const variance = times.reduce((sum, t) => sum + (t - mean) ** 2, 0) / times.length;

  return {
    count: solves.length,
    dnf,
    best: Math.min(...times),
    worst: Math.max(...times),
    mean,
    deviation: Math.sqrt(variance),
  };
}
