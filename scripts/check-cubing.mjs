/**
 * Fails the build when the trimmed cubing.js copy is incomplete or no longer scrambles.
 *
 * `scripts/copy-cubing.mjs` copies only the import closure of `cubing/scramble`, which is what keeps
 * the precached folder small. The risk of that trimming is a cubing.js upgrade moving a file, adding
 * a lazily imported solver chunk, or renaming a chunk the worker script is spawned from — the copy
 * would then silently lack a file and scrambles for one or more events would die at runtime.
 *
 * So this check is deliberately end to end:
 *   1. the closure of the installed package (from `scripts/cubing-closure.mjs`, the same definition
 *      the copy uses) must exist in `public/cubing/`,
 *   2. every import inside the copy must resolve inside the copy, with no bare specifiers left,
 *   3. and every event must actually produce a scramble from the copied files.
 *
 * Step 3 is what catches files that no import statement mentions. A generator that stalls must fail
 * the build rather than hang it, so each event is raced against a timeout and the process exits with
 * a status either way — cubing.js keeps worker threads alive, which would otherwise hold Node open.
 *
 * CUBING_CHECK_TIMEOUT_MS overrides the per-event timeout (default 30s); the tests use it to prove
 * the stall path exits.
 */
import { readFile, readdir } from 'node:fs/promises';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { cubingClosure, cubingDist, fileExists, importSpecifiers } from './cubing-closure.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = cubingDist(root);
const copy = join(root, 'public', 'cubing');
const TIMEOUT_MS = Number(process.env.CUBING_CHECK_TIMEOUT_MS ?? 30000);

/** Every WCA event Tempo offers, under cubing.js's names. */
const EVENTS = ['222', '333', '444', '555', '666', '777', '333oh', '333bf', 'pyram', 'skewb', 'minx', 'sq1', 'clock'];

const failures = [];
const fail = (message) => {
  failures.push(message);
  console.error(`FAIL ${message}`);
};

/** Prints through the real stream and then ends the process, so nothing can keep it alive. */
const report = async (code, message) => {
  const stream = code === 0 ? process.stdout : process.stderr;
  await new Promise((resolve) => stream.write(`${message}\n`, resolve));
  process.exit(code);
};

class StallError extends Error {}

const withTimeout = (promise, label) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new StallError(`${label} did not finish within ${TIMEOUT_MS}ms`)), TIMEOUT_MS);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });

const jsFiles = async (dir) => {
  const found = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await jsFiles(full)));
    else if (entry.name.endsWith('.js')) found.push(full);
  }
  return found;
};

// 1. Everything the generator needs, as the copy defines it, must be present.
if (!(await fileExists(join(source, 'scramble/index.js')))) {
  fail(`${source} is missing — run \`npm install\` before this check`);
} else {
  const needed = await cubingClosure(source);
  for (const file of needed) {
    if (!(await fileExists(join(copy, file)))) fail(`public/cubing/${file} is missing (the generator imports it)`);
  }
}

// 2. Nothing inside the copy may point outside it.
if (!(await fileExists(copy))) {
  fail('public/cubing/ does not exist — run `npm run copy:cubing` first');
} else {
  for (const file of await jsFiles(copy)) {
    const relativeTo = file.slice(copy.length + 1);
    for (const specifier of importSpecifiers(await readFile(file, 'utf8'))) {
      if (!specifier.startsWith('.')) {
        fail(`public/cubing/${relativeTo} still imports the bare specifier "${specifier}"`);
        continue;
      }
      if (!(await fileExists(normalize(join(dirname(file), specifier))))) {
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
    try {
      const alg = await withTimeout(module.randomScrambleForEvent(event), `scrambling ${event}`);
      const text = alg.toString().trim();
      if (text.length === 0) fail(`${event} produced an empty scramble`);
      else generated += 1;
    } catch (error) {
      fail(`could not scramble ${event}: ${error?.message ?? error}`);
      // A stall will not fix itself for the next event, so stop here rather than waiting out each one.
      if (error instanceof StallError) break;
    }
  }
} catch (error) {
  fail(`the copied generator could not be loaded: ${error?.message ?? error}`);
}

if (failures.length > 0) {
  await report(1, `\ncheck-cubing: ${failures.length} problem(s). Run \`npm run copy:cubing\` after upgrading cubing.`);
}

const files = (await readdir(copy, { recursive: true })).filter((file) => String(file).endsWith('.js')).length;
await report(0, `check-cubing: ${files} copied files, ${generated}/${EVENTS.length} events scrambled — ok`);
