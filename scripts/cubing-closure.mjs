/**
 * The single definition of which cubing.js files the scramble generator needs.
 *
 * `scripts/copy-cubing.mjs` copies exactly this set and `scripts/check-cubing.mjs` verifies exactly
 * this set, so the two can never drift apart: a change to what counts as "needed" is made once, here.
 *
 * The walk follows every relative path quoted in the package sources, which covers static imports,
 * `import(...)` calls for the per-puzzle solvers, and the worker script cubing.js spawns through
 * `new URL('./chunks/inside-*.js', import.meta.url)`. Non-import strings can match too; an extra
 * file in the copy is harmless, a missing one is not.
 */
import { readFile, stat } from 'node:fs/promises';
import { dirname, join, normalize } from 'node:path';

/** cubing.js's runtime directory, given the repository root. */
export const cubingDist = (root) => join(root, 'node_modules', 'cubing', 'dist', 'lib', 'cubing');

/** The scramble generator's entry point inside the package. */
export const SCRAMBLE_ENTRY = 'scramble/index.js';

/** cubing.js imports its own subpaths; those files have to be walked too. */
export const SELF_IMPORTS = { 'cubing/alg': 'alg/index.js', 'cubing/puzzles': 'puzzles/index.js' };

/** Bare specifiers the package leaves behind, and where each one is copied to, relative to the copy root. */
export const VENDORED = {
  'random-uint-below': { source: ['node_modules', 'random-uint-below', 'dist', 'esm', 'index.js'], target: 'vendor/random-uint-below.js' },
};

/** Every rewrite the copy needs: bare specifier → file inside `public/cubing/`. */
export const SPECIFIER_TARGETS = {
  ...Object.fromEntries(Object.entries(VENDORED).map(([specifier, { target }]) => [specifier, target])),
  ...Object.fromEntries(Object.entries(SELF_IMPORTS).map(([specifier, file]) => [specifier, file])),
};

export const fileExists = async (path) => {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
};

/** Relative paths (e.g. `./chunks/x.js`) quoted anywhere in a source file. */
const quotedRelativePaths = (text) =>
  [...text.matchAll(/["'](\.{1,2}\/[^"']+\.[a-z0-9]{2,5})["']/g)].map((match) => match[1]);

/**
 * Import and dynamic-import specifiers only — documentation strings that mention an import must not
 * be mistaken for one.
 */
export function importSpecifiers(text) {
  const found = [];
  for (const match of text.matchAll(/^\s*(?:import|export)\b[^;]*?from\s*["']([^"']+)["']/gm)) found.push(match[1]);
  for (const match of text.matchAll(/^\s*import\s*["']([^"']+)["']/gm)) found.push(match[1]);
  for (const match of text.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)) found.push(match[1]);
  return found;
}

/**
 * Relative paths, from `packageDir`, of every file the generator can load. Files missing from the
 * package are skipped, so callers can report them rather than crash.
 */
export async function cubingClosure(packageDir, entry = SCRAMBLE_ENTRY) {
  const scratch = [entry];
  const needed = new Set();

  while (scratch.length > 0) {
    const file = scratch.pop();
    if (needed.has(file)) continue;

    const absolute = join(packageDir, file);
    if (!(await fileExists(absolute))) continue;
    needed.add(file);

    const text = await readFile(absolute, 'utf8');
    for (const relativePath of quotedRelativePaths(text)) {
      scratch.push(normalize(join(dirname(file), relativePath)));
    }
    for (const match of text.matchAll(/["'](cubing\/[^"']+)["']/g)) {
      const mapped = SELF_IMPORTS[match[1]];
      if (mapped) scratch.push(mapped);
    }
  }

  return needed;
}
