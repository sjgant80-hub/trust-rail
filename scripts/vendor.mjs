#!/usr/bin/env node
// vendor.mjs — the engine this page runs is the estate's own, taken whole and byte for byte, never retyped. Each file
// below is read from a COMMITTED blob of the repository and commit named (git show <commit>:<path>), so a sibling
// session's unsaved edit in a working copy cannot reach it, and is pinned by SHA-256 in vendor/SOURCES.json. Paths are
// kept as they are in the source, so every import resolves unchanged.
//
//   node scripts/vendor.mjs            copy every file at its pinned commit, write vendor/SOURCES.json
//   node scripts/vendor.mjs --check    every vendored file still has the bytes its pin names (CI runs this)
//   node scripts/vendor.mjs --update   re-pin each source to what origin/main holds now (fetch first), then copy
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PINS = join(root, 'vendor', 'SOURCES.json');
const sha = (b) => createHash('sha256').update(b).digest('hex');
const git = (dir, args) => execFileSync('git', ['-C', dir, ...args], { maxBuffer: 256 << 20 });

// The engine (Sovereign Law's own Defensible kernel: the reader, the review that quotes a line or refuses, the receipt,
// its exact arithmetic and LIGHT), the two scripts that read a primary source and drive a real Chrome, and the front
// door's claim adapter, which turns "claims plus a source" into the engine's brief and reads its finding back per claim.
const SOURCES = [
  { id: 'sovereign-law', repo: 'sjgant80-hub/sovereign-law', local: 'C:/Users/sjgan/sovereign-law', licence: 'MIT',
    what: 'the engine: the reader, the review that cites a line or refuses, the receipt, its exact sums and LIGHT; plus the source reader and the Chrome driver',
    pin: '3c1f14ad68525ffc7db3b409114ae655b9a082d5',
    list: ['kernels/defensible', 'scripts/primary.mjs', 'scripts/chrome.mjs'], to: (p) => `vendor/sovereign-law/${p}` },
  { id: 'claim-check', repo: 'sjgant80-hub/ai-nativesolutions', local: 'C:/Users/sjgan/ai-nativesolutions', licence: 'MIT',
    what: 'the claim adapter: claims become the engine\'s brief, the source becomes its bundle, and its finding is read back one claim at a time',
    pin: '2756cd95c732d0ab2a94e1a4ac678efb7a8fcd84',
    list: ['site/kernel/claimcheck.mjs'], to: () => 'vendor/claim-check/claimcheck.mjs' },
];

// VERIFY-VENDOR.mjs is Sovereign Law's own maintenance script (it names a local folder), not part of the engine: it is not taken
const filesAt = (s, commit) => s.list.flatMap((p) => git(s.local, ['ls-tree', '-r', '--name-only', commit, '--', p]).toString().split('\n').filter((f) => f !== '' && !/VERIFY-VENDOR\.mjs$/.test(f)));

if (process.argv.includes('--check')) {
  const pins = JSON.parse(readFileSync(PINS, 'utf8'));
  let bad = 0, n = 0;
  for (const s of pins.sources) for (const [dest, h] of Object.entries(s.files)) {
    n++;
    const p = join(root, dest);
    if (!existsSync(p) || sha(readFileSync(p)) !== h) { bad++; console.log(`DIFFERS  ${dest}`); }
  }
  console.log(bad ? `${bad} of ${n} vendored files differ from their pins` : `every vendored file has the bytes its pin names (${n} files, ${pins.sources.length} sources)`);
  process.exit(bad ? 1 : 0);
}

const update = process.argv.includes('--update');
const out = { _rule: 'Every file here is taken byte for byte from the committed source named and pinned by SHA-256. Edit the source repo, never these copies.', sources: [] };
for (const s of SOURCES) {
  if (update) { git(s.local, ['fetch', 'origin', '-q']); s.pin = git(s.local, ['rev-parse', 'origin/main']).toString().trim(); }
  const files = {};
  for (const f of filesAt(s, s.pin)) {
    const bytes = git(s.local, ['show', `${s.pin}:${f}`]);
    const dest = s.to(f), p = join(root, dest);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, bytes);
    files[dest] = sha(bytes);
  }
  out.sources.push({ id: s.id, repo: s.repo, commit: s.pin, licence: s.licence, what: s.what, from: s.list, files });
  console.log(`${s.id}@${s.pin.slice(0, 12)}: ${Object.keys(files).length} files`);
}
writeFileSync(PINS, JSON.stringify(out, null, 2) + '\n');
