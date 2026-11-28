/**
 * Fails the build when the trimmed cubing.js copy is incomplete.
 *
 * `scripts/copy-cubing.mjs` copies only the import closure of `cubing/scramble`, which is what keeps
 * the precached folder small. The risk of that trimming is a cubing.js upgrade moving a file, adding
 * a lazily imported solver chunk, or renaming a chunk the worker script is spawned from — the copy
 * would then silently lack a file and scrambles for one or more events would die at runtime.
 *
 * So this check is deliberately end to end:
 *   1. the closure recomputed from the freshly installed package must exist in `public/cubing/`,
 *   2. every import inside the copy must resolve inside the copy, with no bare specifiers left,
 *   3. and every event must actually produce a scramble from the copied files.
 *
 * Step 3 is what catches files that no import statement mentions.
 */
import { readFile, readdir, stat } from 'node:fs/promises';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'node_modules', 'cubing', 'dist', 'lib', 'cubing');
const copy = join(root, 'public', 'cubing');

/** Every WCA event Tempo offers, under cubing.js's names. */
const EVENTS = ['222', '333', '444', '555', '666', '777', '333oh', '333bf', 'pyram', 'skewb', 'minx', 'sq1', 'clock'];

const SELF_IMPORTS = { 'cubing/alg': 'alg/index.js', 'cubing/puzzles': 'puzzles/index.js' };

const failures = [];
const fail = (message) => {
  failures.push(message);
  console.error(`FAIL ${message}`);
};

const exists = async (path) => {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
};

const jsFiles = async (dir) => {
  const found = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await jsFiles(full)));
    else if (entry.name.endsWith('.js')) found.push(full);
  }
  return found;
};

/** Import and dynamic-import specifiers only, so documentation strings cannot confuse the check. */
const specifiers = (text) => {
  const found = [];
  for (const match of text.matchAll(/^\s*(?:import|export)\b[^;]*?from\s*["']([^"']+)["']/gm)) found.push(match[1]);
  for (const match of text.matchAll(/^\s*import\s*["']([^"']+)["']/gm)) found.push(match[1]);
  for (const match of text.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)) found.push(match[1]);
  return found;
};

// 1. The closure of the package as installed right now must have been copied.
if (!(await exists(join(source, 'scramble', 'index.js')))) {
  fail(`${source} is missing — run \`npm install\` before this check`);
} else {
  const scratch = ['scramble/index.js'];
  const needed = new Set();

  while (scratch.length > 0) {
    const file = scratch.pop();
    if (needed.has(file)) continue;
    const absolute = join(source, file);
    if (!(await exists(absolute))) continue;
    needed.add(file);

    const text = await readFile(absolute, 'utf8');
    for (const match of text.matchAll(/["'](\.{1,2}\/[^"']+\.[a-z0-9]{2,5})["']/g)) {
      scratch.push(normalize(join(dirname(file), match[1])));
    }
    for (const match of text.matchAll(/["'](cubing\/[^"']+)["']/g)) {
      const mapped = SELF_IMPORTS[match[1]];
      if (mapped) scratch.push(mapped);
    }
  }

  for (const file of needed) {
    if (!(await exists(join(copy, file)))) fail(`public/cubing/${file} is missing (the generator imports it)`);
  }
}

// 2. Nothing inside the copy may point outside it.
if (!(await exists(copy))) {
  fail('public/cubing/ does not exist — run `npm run copy:cubing` first');
} else {
  for (const file of await jsFiles(copy)) {
    for (const specifier of specifiers(await readFile(file, 'utf8'))) {
      const relativeTo = file.slice(copy.length + 1);
      if (!specifier.startsWith('.')) {
        fail(`public/cubing/${relativeTo} still imports the bare specifier "${specifier}"`);
        continue;
      }
      const resolved = normalize(join(dirname(file), specifier));
      if (!(await exists(resolved))) {
        fail(`public/cubing/${relativeTo} imports "${specifier}", which is not in the copy`);
      }
    }
  }
}

// 3. The copied files must still scramble every event.
let generated = 0;
try {
  const module = await import(pathToFileURL(join(copy, 'scramble', 'index.js')).href);

  for (const event of EVENTS) {
    const timer = setTimeout(() => {
      fail(`scrambling ${event} took longer than 60s`);
    }, 60000);

    try {
      const alg = await module.randomScrambleForEvent(event);
      const text = alg.toString().trim();
      if (text.length === 0) fail(`${event} produced an empty scramble`);
      else generated += 1;
    } catch (error) {
      fail(`${event} could not be scrambled: ${error?.message ?? error}`);
    } finally {
      clearTimeout(timer);
    }
  }
} catch (error) {
  fail(`the copied generator could not be loaded: ${error?.message ?? error}`);
}

if (failures.length > 0) {
  console.error(`\ncheck-cubing: ${failures.length} problem(s). Run \`npm run copy:cubing\` after upgrading cubing.`);
  process.exit(1);
}

const files = (await readdir(copy, { recursive: true })).filter((file) => String(file).endsWith('.js')).length;
console.log(`check-cubing: ${files} copied files, ${generated}/${EVENTS.length} events scrambled — ok`);
