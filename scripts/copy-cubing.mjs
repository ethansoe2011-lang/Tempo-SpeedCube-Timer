/**
 * Copies just the part of cubing.js that Tempo's scramble generator needs into `public/cubing/`.
 *
 * The package ships its whole toolkit (3D viewer, Bluetooth, every puzzle's UI), but
 * `cubing/scramble` only reaches a share of it, so the reachable files are walked instead of copying
 * ~2.3 MiB of unrelated code — the service worker precaches this folder, so every file left out is
 * cached space and download saved on a phone.
 *
 * Which files count as reachable is defined once in `scripts/cubing-closure.mjs`, which
 * `scripts/check-cubing.mjs` uses too, so the copy and the check cannot disagree.
 *
 * `public/cubing/` is generated output and is gitignored.
 */
import { copyFile, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cubingClosure, cubingDist, fileExists, SPECIFIER_TARGETS, VENDORED } from './cubing-closure.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = cubingDist(root);
const target = join(root, 'public', 'cubing');

if (!(await fileExists(join(source, 'scramble/index.js')))) {
  console.error(`copy-cubing: ${source} is missing. Run \`npm install\` first.`);
  process.exit(1);
}

const needed = await cubingClosure(source);

await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });

let bytes = 0;
for (const file of needed) {
  const to = join(target, file);
  await mkdir(dirname(to), { recursive: true });
  await copyFile(join(source, file), to);
  bytes += (await stat(to)).size;
}

for (const { source: parts, target: destination } of Object.values(VENDORED)) {
  const to = join(target, destination);
  await mkdir(dirname(to), { recursive: true });
  await copyFile(join(root, ...parts), to);
  bytes += (await stat(to)).size;
}

/** Bare specifiers are rewritten to relative paths: plain browser module loading has no resolver. */
const targets = Object.fromEntries(
  Object.entries(SPECIFIER_TARGETS).map(([specifier, file]) => [specifier, join(target, file)]),
);

let rewritten = 0;
for (const file of needed) {
  const path = join(target, file);
  const text = await readFile(path, 'utf8');
  let next = text;

  for (const [specifier, destination] of Object.entries(targets)) {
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
