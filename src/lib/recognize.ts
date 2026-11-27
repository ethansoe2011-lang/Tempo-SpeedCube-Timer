import { ALG_CASES, type AlgFamily } from './algs';
import { FACE_ORDER, cubeNet, type CubeNet } from './cube';

export interface AlgMatch {
  name: string;
  family: AlgFamily;
  /** Other algorithms for the same case, not including the one the solver wrote. */
  alternates: string[];
  /** The algorithm itself, once setup moves and AUFs are taken off. */
  core: string;
  /** Whole-cube rotations made before the algorithm, e.g. "y'". */
  rotations: string;
  /** U turns before the algorithm. */
  aufBefore: string;
  /** U turns after the algorithm. */
  aufAfter: string;
}

const isAUF = (token: string): boolean => /^U['2]?$/.test(token);
const isRotation = (token: string): boolean => /^[xyz]['2]?$/.test(token);

const AUF = ['', 'U', 'U2', "U'"];

/** F2L is untouched: D solved and the lower two rows of every side face intact. */
function keepsF2L(net: CubeNet): boolean {
  if (!net.D.every((row) => row.every((value) => value === 'D'))) return false;
  return (['F', 'R', 'B', 'L'] as const).every((face) =>
    net[face].slice(1).every((row) => row.every((value) => value === face)),
  );
}

function stringify(net: CubeNet): string {
  return FACE_ORDER.map((face) => net[face].map((row) => row.join('')).join('')).join('');
}

/**
 * What an OLL case looks like: the U face plus the top row of each side face.
 * Colours matter here, not just which stickers are U-coloured, because cases such as
 * T and headlights share a U-face shape and differ only in the side colours.
 */
function orientationString(net: CubeNet): string {
  const uFace = net.U.map((row) => row.join('')).join('');
  const sides = (['F', 'R', 'B', 'L'] as const).map((face) => net[face][0].join('')).join('');
  return uFace + sides;
}

const canonical = (value: string, options: string[]): string =>
  options.reduce((best, option) => (option < best ? option : best), value);

function signatureFor(alg: string, family: AlgFamily): string | null {
  const base = cubeNet(alg, 3);
  if (!keepsF2L(base)) return null;
  if (family === 'PLL' && !base.U.every((row) => row.every((value) => value === 'U'))) return null;

  const variants = AUF.map((auf) => cubeNet(`${alg} ${auf}`, 3));
  const keys = variants.map((net) => (family === 'OLL' ? orientationString(net) : stringify(net)));
  return canonical(keys[0], keys);
}

function signatureOfInput(alg: string, family: AlgFamily): string | null {
  const base = cubeNet(alg, 3);
  if (!keepsF2L(base)) return null;
  if (family === 'PLL' && !base.U.every((row) => row.every((value) => value === 'U'))) return null;

  const keys = AUF.map((auf) => {
    const net = cubeNet(`${alg} ${auf}`, 3);
    return family === 'OLL' ? orientationString(net) : stringify(net);
  });
  return canonical(keys[0], keys);
}

interface LibraryEntry {
  name: string;
  family: AlgFamily;
  algs: string[];
  signature: string;
}

let library: Map<string, LibraryEntry> | null = null;

function buildLibrary(): Map<string, LibraryEntry> {
  const map = new Map<string, LibraryEntry>();

  for (const algCase of ALG_CASES) {
    const scored = algCase.algs
      .map((alg) => ({ alg, signature: signatureFor(alg, algCase.family) }))
      .filter((entry): entry is { alg: string; signature: string } => entry.signature !== null);

    if (scored.length === 0) continue;

    // The first algorithm is authoritative: an alternate that does not reproduce the
    // same case is dropped instead of inventing a second entry under the same name.
    const { signature } = scored[0];
    const algs = Array.from(new Set(scored.filter((entry) => entry.signature === signature).map((entry) => entry.alg)));
    const key = `${algCase.family}:${signature}`;
    const existing = map.get(key);

    if (existing) {
      existing.algs = Array.from(new Set([...existing.algs, ...algs]));
    } else {
      map.set(key, { name: algCase.name, family: algCase.family, signature, algs });
    }
  }

  return map;
}

function normalize(alg: string): string {
  return alg
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[()]/g, '');
}

function lookup(alg: string, family: AlgFamily): LibraryEntry | null {
  const signature = signatureOfInput(alg, family);
  return signature ? (library?.get(`${family}:${signature}`) ?? null) : null;
}

/**
 * Recognises an algorithm even when the solver wrote setup moves or AUFs around it.
 * Whole-cube rotations (setup) are taken off the front, then leading and trailing U
 * turns are peeled off while the remainder still names the same case. Everything
 * removed is reported so the reconstruction can show it.
 */
/** Peels leading and trailing U turns off one body of moves, if the case survives. */
function decompose(
  body: string[],
  family: AlgFamily,
): Omit<AlgMatch, 'rotations'> | null {
  const baseline = lookup(body.join(' '), family);

  for (let start = Math.min(2, body.length - 1); start >= 0; start -= 1) {
    if (!body.slice(0, start).every(isAUF)) continue;

    const rest = body.slice(start);
    const entry = lookup(rest.join(' '), family);
    if (!entry) continue;
    if (baseline && baseline.name !== entry.name) continue;

    let end = 0;
    let matched = entry;
    for (let extra = 1; extra <= Math.min(2, rest.length - 1); extra += 1) {
      if (!isAUF(rest[rest.length - extra])) break;
      const candidate = lookup(rest.slice(0, rest.length - extra).join(' '), family);
      if (!candidate || candidate.name !== entry.name) break;
      end = extra;
      matched = candidate;
    }

    const core = rest.slice(0, rest.length - end).join(' ');

    return {
      name: matched.name,
      family: matched.family,
      alternates: matched.algs.filter((alg) => normalize(alg) !== core),
      core,
      aufBefore: body.slice(0, start).join(' '),
      aufAfter: rest.slice(rest.length - end).join(' '),
    };
  }

  return null;
}

/**
 * Recognises an algorithm even when the solver wrote setup moves or AUFs around it.
 * Leading rotations are treated as setup and leading/trailing U turns as AUF, but only
 * peeled off while the rest still names the same case - so a rotation that is part of
 * the algorithm ("x ... x'") is left alone.
 */
export function recognizeAlg(moves: string, family: AlgFamily): AlgMatch | null {
  const tokens = normalize(moves).split(' ').filter(Boolean);
  if (tokens.length === 0) return null;

  if (!library) library = buildLibrary();

  let leadingRotations = 0;
  while (leadingRotations < Math.min(2, tokens.length - 1) && isRotation(tokens[leadingRotations])) {
    leadingRotations += 1;
  }

  for (let rotations = leadingRotations; rotations >= 0; rotations -= 1) {
    const found = decompose(tokens.slice(rotations), family);
    if (found) return { ...found, rotations: tokens.slice(0, rotations).join(' ') };
  }

  return null;
}
