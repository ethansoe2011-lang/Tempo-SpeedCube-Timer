import type { EventId } from './types';

export type FaceName = 'U' | 'R' | 'F' | 'D' | 'L' | 'B';

export const FACE_ORDER: FaceName[] = ['U', 'R', 'F', 'D', 'L', 'B'];

export const FACE_COLORS: Record<FaceName, string> = {
  U: '#f1f4f8',
  R: '#f04a41',
  F: '#23b45c',
  D: '#ffd233',
  L: '#ff8a1f',
  B: '#2f6bf2',
};

/** Color (by face) of every sticker: net[face][row][col]. */
export type CubeNet = Record<FaceName, FaceName[][]>;

export function cubeSizeForEvent(event: EventId): number | null {
  switch (event) {
    case '222':
      return 2;
    case '333':
    case '333oh':
    case '333bld':
      return 3;
    case '444':
      return 4;
    case '555':
      return 5;
    case '666':
      return 6;
    case '777':
      return 7;
    default:
      return null;
  }
}

interface Sticker {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  color: FaceName;
}

type Move =
  | { type: 'face'; face: FaceName; depth: number; turns: number }
  | { type: 'slice'; slice: 'M' | 'E' | 'S'; turns: number }
  | { type: 'rotation'; axis: 'x' | 'y' | 'z'; turns: number };

const MOVE_PATTERN = /^(\d*)([URFDLBMESxyzurfdlb])(w?)(['2]{1,2})?$/;

/** Slice turns follow the face they are written like: M follows L, E follows D, S follows F. */
const SLICE_FACE: Record<'M' | 'E' | 'S', FaceName> = { M: 'L', E: 'D', S: 'F' };
const AXIS_FACE: Record<'x' | 'y' | 'z', FaceName> = { x: 'R', y: 'U', z: 'F' };

function parseMoves(scramble: string): Move[] {
  const moves: Move[] = [];

  for (const token of scramble.split(/\s+/)) {
    const match = MOVE_PATTERN.exec(token.trim());
    if (!match) continue;

    const [, width, letter, wide, suffix = ''] = match;
    const turns = suffix.includes('2') ? 2 : suffix.includes("'") ? 3 : 1;

    if (letter === 'x' || letter === 'y' || letter === 'z') {
      moves.push({ type: 'rotation', axis: letter, turns });
    } else if (letter === 'M' || letter === 'E' || letter === 'S') {
      moves.push({ type: 'slice', slice: letter, turns });
    } else if (letter === letter.toLowerCase()) {
      // r, u, f, d, l, b are wide turns written in short form.
      moves.push({ type: 'face', face: letter.toUpperCase() as FaceName, depth: 2, turns });
    } else {
      moves.push({
        type: 'face',
        face: letter as FaceName,
        depth: wide ? Math.min(3, Math.max(2, Number(width) || 2)) : 1,
        turns,
      });
    }
  }

  return moves;
}

function applyMove(sticker: Sticker, move: Move, plane: number): void {
  if (move.type === 'face') {
    if (!inLayer(sticker, move.face, move.depth, plane)) return;
    for (let i = 0; i < move.turns; i += 1) rotate(sticker, move.face);
    return;
  }

  if (move.type === 'slice') {
    const coordinate = move.slice === 'M' ? sticker.x : move.slice === 'E' ? sticker.y : sticker.z;
    if (coordinate !== 0) return;
    const face = SLICE_FACE[move.slice];
    for (let i = 0; i < move.turns; i += 1) rotate(sticker, face);
    return;
  }

  const face = AXIS_FACE[move.axis];
  for (let i = 0; i < move.turns; i += 1) rotate(sticker, face);
}

/** Rotate a sticker 90° clockwise about the given face's axis. */
function rotate(sticker: Sticker, face: FaceName): void {
  const { x, y, z, nx, ny, nz } = sticker;

  switch (face) {
    case 'R':
      sticker.y = z;
      sticker.z = -y;
      sticker.ny = nz;
      sticker.nz = -ny;
      break;
    case 'L':
      sticker.y = -z;
      sticker.z = y;
      sticker.ny = -nz;
      sticker.nz = ny;
      break;
    case 'U':
      sticker.x = -z;
      sticker.z = x;
      sticker.nx = -nz;
      sticker.nz = nx;
      break;
    case 'D':
      sticker.x = z;
      sticker.z = -x;
      sticker.nx = nz;
      sticker.nz = -nx;
      break;
    case 'F':
      sticker.x = y;
      sticker.y = -x;
      sticker.nx = ny;
      sticker.ny = -nx;
      break;
    case 'B':
    default:
      sticker.x = -y;
      sticker.y = x;
      sticker.nx = -ny;
      sticker.ny = nx;
      break;
  }
}

function inLayer(sticker: Sticker, face: FaceName, depth: number, plane: number): boolean {
  const edge = plane - 2 * (depth - 1);

  switch (face) {
    case 'R':
      return sticker.x >= edge;
    case 'L':
      return sticker.x <= -edge;
    case 'U':
      return sticker.y >= edge;
    case 'D':
      return sticker.y <= -edge;
    case 'F':
      return sticker.z >= edge;
    case 'B':
      return sticker.z <= -edge;
  }
}

function faceFromNormal(nx: number, ny: number, nz: number): FaceName {
  if (ny === 1) return 'U';
  if (ny === -1) return 'D';
  if (nx === 1) return 'R';
  if (nx === -1) return 'L';
  return nz === 1 ? 'F' : 'B';
}

/** Net position of a sticker, matching the layout used when building the cube. */
function locate(face: FaceName, x: number, y: number, z: number, plane: number): [number, number] {
  switch (face) {
    case 'U':
      return [(z + plane) / 2, (x + plane) / 2];
    case 'D':
      return [(plane - z) / 2, (x + plane) / 2];
    case 'F':
      return [(plane - y) / 2, (x + plane) / 2];
    case 'B':
      return [(plane - y) / 2, (plane - x) / 2];
    case 'R':
      return [(plane - y) / 2, (plane - z) / 2];
    case 'L':
    default:
      return [(plane - y) / 2, (z + plane) / 2];
  }
}

/**
 * The moves that produce an algorithm's case from a solved cube: the algorithm rewritten
 * backwards with every turn inverted. Applying it to a solved cube gives the exact state
 * the algorithm solves, which is what the algorithm reference draws.
 */
export function inverseAlg(alg: string): string {
  return alg
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .reverse()
    .map((token) => {
      const match = /^(\d*)([A-Za-z])(w?)(['2]{1,2})?$/.exec(token);
      if (!match) return '';

      const [, width, letter, wide, suffix = ''] = match;
      const turns = suffix.includes('2') ? 2 : suffix.includes("'") ? 3 : 1;
      const inverted = (4 - turns) % 4;
      const base = `${width}${letter}${wide}`;

      if (inverted === 0) return '';
      return inverted === 2 ? `${base}2` : inverted === 3 ? `${base}'` : base;
    })
    .filter(Boolean)
    .join(' ');
}

/**
 * The last layer seen from above, the way OLL and PLL charts draw it: the 3x3 top face
 * with the top row of each side face around it (back up, front down). Only those 21
 * stickers differ between cases; the four corners of the 5x5 grid are not stickers.
 */
export function lastLayerView(net: CubeNet): (FaceName | null)[][] {
  const grid: (FaceName | null)[][] = Array.from({ length: 5 }, () => Array<FaceName | null>(5).fill(null));

  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 3; col += 1) grid[row + 1][col + 1] = net.U[row][col];
  }

  // Each side face's top row runs along its edge of the top face; B and R are read
  // right-to-left because of how their stickers are addressed in the net.
  for (let col = 0; col < 3; col += 1) grid[0][col + 1] = net.B[0][2 - col];
  for (let row = 0; row < 3; row += 1) grid[row + 1][0] = net.L[0][row];
  for (let row = 0; row < 3; row += 1) grid[row + 1][4] = net.R[0][2 - row];
  for (let col = 0; col < 3; col += 1) grid[4][col + 1] = net.F[0][col];

  return grid;
}

export function isSolvedNet(net: CubeNet): boolean {
  return FACE_ORDER.every((face) => net[face].every((row) => row.every((value) => value === face)));
}

export function cubeNet(scramble: string, size: number): CubeNet {
  const plane = size - 1;
  const stickers: Sticker[] = [];

  for (let row = 0; row < size; row += 1) {
    const up = plane - 2 * row;
    const down = -plane + 2 * row;

    for (let col = 0; col < size; col += 1) {
      const left = -plane + 2 * col;
      const right = plane - 2 * col;

      stickers.push(
        { x: left, y: plane, z: down, nx: 0, ny: 1, nz: 0, color: 'U' },
        { x: left, y: -plane, z: up, nx: 0, ny: -1, nz: 0, color: 'D' },
        { x: left, y: up, z: plane, nx: 0, ny: 0, nz: 1, color: 'F' },
        { x: right, y: up, z: -plane, nx: 0, ny: 0, nz: -1, color: 'B' },
        { x: plane, y: up, z: right, nx: 1, ny: 0, nz: 0, color: 'R' },
        { x: -plane, y: up, z: left, nx: -1, ny: 0, nz: 0, color: 'L' },
      );
    }
  }

  for (const move of parseMoves(scramble)) {
    for (const sticker of stickers) applyMove(sticker, move, plane);
  }

  const net = {
    U: Array.from({ length: size }, () => Array<FaceName>(size).fill('U')),
    R: Array.from({ length: size }, () => Array<FaceName>(size).fill('R')),
    F: Array.from({ length: size }, () => Array<FaceName>(size).fill('F')),
    D: Array.from({ length: size }, () => Array<FaceName>(size).fill('D')),
    L: Array.from({ length: size }, () => Array<FaceName>(size).fill('L')),
    B: Array.from({ length: size }, () => Array<FaceName>(size).fill('B')),
  } as CubeNet;

  for (const sticker of stickers) {
    const face = faceFromNormal(sticker.nx, sticker.ny, sticker.nz);
    const [row, col] = locate(face, sticker.x, sticker.y, sticker.z, plane);
    const r = Math.min(size - 1, Math.max(0, row));
    const c = Math.min(size - 1, Math.max(0, col));
    net[face][r][c] = sticker.color;
  }

  return net;
}
