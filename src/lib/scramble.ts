import type { EventId } from './types';

export interface EventInfo {
  id: EventId;
  name: string;
  short: string;
}

export const EVENTS: EventInfo[] = [
  { id: '222', name: '2x2x2', short: '2x2' },
  { id: '333', name: '3x3x3', short: '3x3' },
  { id: '444', name: '4x4x4', short: '4x4' },
  { id: '555', name: '5x5x5', short: '5x5' },
  { id: '666', name: '6x6x6', short: '6x6' },
  { id: '777', name: '7x7x7', short: '7x7' },
  { id: '333oh', name: '3x3 One-Handed', short: 'OH' },
  { id: '333bld', name: '3x3 Blindfolded', short: 'BLD' },
  { id: 'pyram', name: 'Pyraminx', short: 'Pyra' },
  { id: 'skewb', name: 'Skewb', short: 'Skewb' },
  { id: 'minx', name: 'Megaminx', short: 'Mega' },
  { id: 'sq1', name: 'Square-1', short: 'SQ1' },
  { id: 'clock', name: 'Clock', short: 'Clock' },
];

export function eventLabel(id: EventId): string {
  return EVENTS.find((e) => e.id === id)?.name ?? '3x3x3';
}

const randInt = (n: number): number => Math.floor(Math.random() * n);
const pick = <T>(list: T[]): T => list[randInt(list.length)];
const maybe = (probability: number): boolean => Math.random() < probability;
const turnSuffix = (): string => pick(['', "'", '2']);

const AXIS: Record<string, number> = { U: 0, D: 0, L: 1, R: 1, F: 2, B: 2 };

/** Random-move scramble for 2x2x2 – 7x7x7, with wide moves on the bigger cubes. */
function cubeScramble(size: number): string {
  const length = size <= 2 ? 11 : size === 3 ? 21 : size === 4 ? 45 : size === 5 ? 60 : size === 6 ? 80 : 100;
  const faces = size <= 2 ? ['U', 'R', 'F'] : ['U', 'D', 'L', 'R', 'F', 'B'];
  const moves: string[] = [];
  let lastFace = '';
  let lastAxis = -1;
  let secondLastAxis = -1;

  for (let i = 0; i < length; i += 1) {
    const options = faces.filter((face) => {
      if (face === lastFace) return false;
      const axis = AXIS[face];
      return !(axis === lastAxis && axis === secondLastAxis);
    });
    const face = pick(options);
    const suffix = turnSuffix();

    let token = face + suffix;
    if (size >= 4) {
      const roll = Math.random();
      if (size >= 6 && roll < 0.18) token = `3${face}w${suffix}`;
      else if (roll < (size >= 6 ? 0.55 : 0.6)) token = `${face}w${suffix}`;
    }

    moves.push(token);
    secondLastAxis = lastAxis;
    lastAxis = AXIS[face];
    lastFace = face;
  }

  return moves.join(' ');
}

function pyraminxScramble(): string {
  const faces = ['U', 'L', 'R', 'B'];
  const moves: string[] = [];
  let last = -1;

  for (let i = 0; i < 11; i += 1) {
    let index = randInt(faces.length);
    if (index === last) index = (index + 1 + randInt(faces.length - 1)) % faces.length;
    moves.push(faces[index] + (maybe(0.5) ? "'" : ''));
    last = index;
  }

  for (const tip of ['u', 'l', 'r', 'b']) {
    if (maybe(0.5)) moves.push(tip + (maybe(0.5) ? "'" : ''));
  }

  return moves.join(' ');
}

function skewbScramble(): string {
  const faces = ['R', 'U', 'L', 'B'];
  const moves: string[] = [];
  let last = '';

  for (let i = 0; i < 11; i += 1) {
    const options = faces.filter((f) => f !== last);
    const face = pick(options);
    moves.push(face + (maybe(0.5) ? "'" : ''));
    last = face;
  }

  return moves.join(' ');
}

function megaminxScramble(): string {
  const lines: string[] = [];

  for (let line = 0; line < 7; line += 1) {
    const moves: string[] = [];
    for (let i = 0; i < 5; i += 1) {
      moves.push('R' + (maybe(0.5) ? '++' : '--'));
      moves.push('D' + (maybe(0.5) ? '++' : '--'));
    }
    moves.push('U' + (maybe(0.5) ? "'" : ''));
    lines.push(moves.join(' '));
  }

  return lines.join('\n');
}

function squareOneScramble(): string {
  const moves: string[] = [];

  for (let i = 0; i < 12; i += 1) {
    let top = 0;
    let bottom = 0;
    while (top === 0 && bottom === 0) {
      top = randInt(12) - 5;
      bottom = randInt(12) - 5;
    }
    moves.push(`(${top},${bottom})`);
  }

  return moves.join(' / ') + ' /';
}

function clockScramble(): string {
  const pins = ['UR', 'DR', 'DL', 'UL', 'U', 'R', 'D', 'L', 'ALL'];
  return pins.map((pin) => `${pin}${1 + randInt(6)}${maybe(0.5) ? '+' : '-'}`).join(' ');
}

/** WCA event ids under the names cubing.js uses (blindfolded is `333bf` there). */
const CUBING_EVENT: Record<EventId, string> = {
  '222': '222',
  '333': '333',
  '444': '444',
  '555': '555',
  '666': '666',
  '777': '777',
  '333oh': '333oh',
  '333bld': '333bf',
  pyram: 'pyram',
  skewb: 'skewb',
  minx: 'minx',
  sq1: 'sq1',
  clock: 'clock',
};

interface CubingScramble {
  randomScrambleForEvent: (eventId: string) => Promise<{ toString(): string }>;
}

/**
 * Where `scripts/copy-cubing.mjs` puts cubing.js, so the generator runs from our own origin. Built at
 * runtime on purpose: given a plain string literal, Vite rewrites the import to a path it wants to
 * transform, and it refuses to transform anything in `public/`.
 */
const cubingScrambleUrl = (): string => new URL('/cubing/scramble/index.js', location.href).href;

let cubing: Promise<CubingScramble> | null = null;

/**
 * A WCA random-state scramble: the position is drawn uniformly and written in TNoodle's notation,
 * by the TNoodle-derived generator cubing.js ships (the same wording the WCA uses, e.g. `Rw2`).
 *
 * Returns null when the generator cannot run (not downloaded yet, offline with no cache, an
 * unsupported browser), so the caller can fall back to `generateScramble` and say so.
 */
export async function randomStateScramble(event: EventId): Promise<string | null> {
  try {
    cubing ??= import(/* @vite-ignore */ cubingScrambleUrl()) as Promise<CubingScramble>;
    const { randomScrambleForEvent } = await cubing;
    const alg = await randomScrambleForEvent(CUBING_EVENT[event]);
    const text = alg.toString().trim();
    return text.length > 0 ? text : null;
  } catch (error) {
    // A failed download must not poison the module cache for the next attempt.
    cubing = null;
    console.warn('Random-state scramble unavailable; using a random-move scramble instead.', error);
    return null;
  }
}

export function generateScramble(event: EventId): string {
  switch (event) {
    case '222':
      return cubeScramble(2);
    case '444':
      return cubeScramble(4);
    case '555':
      return cubeScramble(5);
    case '666':
      return cubeScramble(6);
    case '777':
      return cubeScramble(7);
    case 'pyram':
      return pyraminxScramble();
    case 'skewb':
      return skewbScramble();
    case 'minx':
      return megaminxScramble();
    case 'sq1':
      return squareOneScramble();
    case 'clock':
      return clockScramble();
    case '333':
    case '333oh':
    case '333bld':
    default:
      return cubeScramble(3);
  }
}
