/**
 * Copies cubing.js's runtime into `public/cubing/` so the browser loads it from Tempo's own origin.
 *
 * cubing.js builds its scramble worker from a URL relative to the chunk that spawns it, and carries
 * its wasm inline, so the files have to stay together with their original layout. Bundling them
 * through Vite would rewrite those relative paths, so they are served as static files instead:
 * `import('/cubing/scramble/index.js')` resolves the same in `vite dev`, `vite build` and on the
 * deployed Worker, and the service worker can precache the whole folder for offline use.
 *
 * `public/cubing/` is generated output and is gitignored.
 */
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'node_modules', 'cubing', 'dist', 'lib', 'cubing');
const target = join(root, 'public', 'cubing');

const exists = async (path) => {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
};

if (!(await exists(join(source, 'scramble', 'index.js')))) {
  console.error(`copy-cubing: ${source} is missing. Run \`npm install\` first.`);
  process.exit(1);
}

await rm(target, { recursive: true, force: true });
await mkdir(join(target, 'vendor'), { recursive: true });
await cp(source, target, { recursive: true });

/** The few packages cubing.js leaves as bare imports, mapped to files next to its own code. */
const VENDOR = {
  'random-uint-below': ['random-uint-below', 'dist', 'esm', 'index.js'],
};

const vendorPaths = { 'random-uint-below': join(target, 'vendor', 'random-uint-below.js') };

for (const [specifier, parts] of Object.entries(VENDOR)) {
  await cp(join(root, 'node_modules', ...parts), vendorPaths[specifier]);
}

/** `cubing/alg` and friends are self-references inside the package, not real packages. */
const SELF = { 'cubing/alg': join(target, 'alg', 'index.js'), 'cubing/puzzles': join(target, 'puzzles', 'index.js') };

const specifierTargets = { ...vendorPaths, ...SELF };

const jsFiles = async (dir) => {
  const entries = await readdir(dir, { withFileTypes: true });
  const found = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await jsFiles(full)));
    else if (entry.name.endsWith('.js')) found.push(full);
  }
  return found;
};

let rewritten = 0;
for (const file of await jsFiles(target)) {
  const text = await readFile(file, 'utf8');
  let next = text;
  for (const [specifier, destination] of Object.entries(specifierTargets)) {
    if (!next.includes(`"${specifier}"`)) continue;
    const rel = relative(dirname(file), destination);
    const path = rel.startsWith('.') ? rel : `./${rel}`;
    next = next.split(`"${specifier}"`).join(`"${path}"`);
  }
  if (next !== text) {
    await writeFile(file, next);
    rewritten += 1;
  }
}

console.log(`copy-cubing: public/cubing/ refreshed (${rewritten} file(s) had imports made browser-resolvable)`);
