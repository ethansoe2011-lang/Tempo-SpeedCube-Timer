/**
 * Copies just the part of cubing.js that Tempo's scramble generator needs into `public/cubing/`.
 *
 * The package ships its whole toolkit (3D viewer, Bluetooth, every puzzle's UI), but
 * `cubing/scramble` only reaches a share of it, so the reachable files are walked from its entry
 * point instead of copying ~2.3 MiB of unrelated code — the service worker precaches this folder,
 * so every file left out is cached space and download saved on a phone.
 *
 * The walk follows every relative path quoted in the copied sources, which covers static imports,
 * `import(...)` calls for the per-puzzle solvers, and the worker script cubing.js spawns through
 * `new URL('./chunks/inside-*.js', import.meta.url)`. Two self-references (`cubing/alg`,
 * `cubing/puzzles`) and one real dependency (`random-uint-below`) are resolved and rewritten to
 * relative paths, because plain browser module loading cannot resolve bare specifiers.
 *
 * `public/cubing/` is generated output and is gitignored.
 */
import { copyFile, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, normalize, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'node_modules', 'cubing', 'dist', 'lib', 'cubing');
const target = join(root, 'public', 'cubing');
const vendorSource = join(root, 'node_modules', 'random-uint-below', 'dist', 'esm', 'index.js');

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

/** cubing.js imports its own subpaths; those files have to be walked too. */
const SELF_IMPORTS = { 'cubing/alg': 'alg/index.js', 'cubing/puzzles': 'puzzles/index.js' };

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

await rm(target, { recursive: true, force: true });
await mkdir(join(target, 'vendor'), { recursive: true });

let bytes = 0;
for (const file of needed) {
  const to = join(target, file);
  await mkdir(dirname(to), { recursive: true });
  await copyFile(join(source, file), to);
  bytes += (await stat(to)).size;
}
await copyFile(vendorSource, join(target, 'vendor', 'random-uint-below.js'));
bytes += (await stat(join(target, 'vendor', 'random-uint-below.js'))).size;

/** The bare specifiers left in the package, pointed at files sitting next to its own code. */
const specifierTargets = {
  'random-uint-below': join(target, 'vendor', 'random-uint-below.js'),
  'cubing/alg': join(target, 'alg', 'index.js'),
  'cubing/puzzles': join(target, 'puzzles', 'index.js'),
};

let rewritten = 0;
for (const file of needed) {
  const path = join(target, file);
  const text = await readFile(path, 'utf8');
  let next = text;

  for (const [specifier, destination] of Object.entries(specifierTargets)) {
    if (!next.includes(`"${specifier}"`)) continue;
    const relativePath = relative(dirname(path), destination);
    const browserPath = relativePath.startsWith('.') ? relativePath : `./${relativePath}`;
    next = next.split(`"${specifier}"`).join(`"${browserPath}"`);
  }

  if (next !== text) {
    await writeFile(path, next);
    rewritten += 1;
  }
}

console.log(
  `copy-cubing: ${needed.size} file(s), ${(bytes / 1024 / 1024).toFixed(2)} MiB (${rewritten} with imports made browser-resolvable)`,
);
