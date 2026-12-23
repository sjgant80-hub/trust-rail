// verify-sources.mjs — every outside claim on the page, checked against the source it names. For each source in
// data/sources.json it reads the address (the estate's own reader, vendored from Sovereign Law: a plain fetch, then a
// real headless Chrome for a host that only answers a browser) and looks for each quoted fragment word for word. The
// result is data/sources-run.json. The page shows a source only when this record says its fragments were found.
//   node scripts/verify-sources.mjs            read every source, write the record, exit 1 if any fragment is not found
//   node scripts/verify-sources.mjs --only S6    read one again and keep the rest of the record
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { readPrimary, holds } from '../vendor/sovereign-law/scripts/primary.mjs';

const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { sources } = JSON.parse(readFileSync('data/sources.json', 'utf8'));
const prior = existsSync('data/sources-run.json') ? JSON.parse(readFileSync('data/sources-run.json', 'utf8')) : { items: {} };
const items = only ? { ...prior.items } : {};
let bad = 0;
for (const s of sources) {
  if (only && s.id !== only) continue;
  let src = { ok: false, why: 'not read' };
  for (let i = 0; i < 3 && !src.ok; i++) {
    if (i) await sleep(4000);
    src = await readPrimary(s.url, { via: 'fetch' });
    if (!src.ok && i === 2) src = await readPrimary(s.url, { via: 'chrome' });
  }
  const missing = src.ok ? s.quotes.filter((q) => !holds(src.text, q)) : s.quotes;
  const found = src.ok && s.quotes.length > 0 && missing.length === 0;
  if (!found) bad++;
  items[s.id] = { url: s.url, found, quotes: s.quotes.length, ...(found ? {} : { missing, why: src.ok ? 'a fragment is not in the text of the source' : src.why }), source: src.ok ? { kind: src.kind, bytes: src.bytes, sha256: src.sha256 } : null };
  console.log(`${found ? 'found  ' : 'MISSING'} ${s.id.padEnd(4)} ${s.url.slice(0, 96)}${found ? '' : '  — ' + (items[s.id].why)}`);
}
const all = sources.every((s) => items[s.id] && items[s.id].found);
writeFileSync('data/sources-run.json', JSON.stringify({ v: 'trust-rail-sources-run/1', at: new Date().toISOString().slice(0, 10), count: sources.length, all, items }, null, 1) + '\n');
console.log(`${sources.filter((s) => items[s.id] && items[s.id].found).length} of ${sources.length} sources read, every quoted fragment found${all ? '' : ' — NOT ALL'}`);
process.exit(bad ? 1 : 0);
