// record-walk.mjs — puts the live walk's own record into the run: the requests the browser made, how many went to another
// address, how many carried the typed text, how many carried a body. T6 reads it from there. A walk with a failed step is
// not recorded: the claim is about a page that works.
//   node scripts/record-walk.mjs [data/walk.json]
import { readFileSync, writeFileSync } from 'node:fs';
const path = process.argv[2] || 'data/walk.json';
const w = JSON.parse(readFileSync(path, 'utf8')), run = JSON.parse(readFileSync('data/run.json', 'utf8'));
if (w.failed.length > 0) { console.error(`not recorded: ${w.failed.length} steps failed:\n  ${w.failed.join('\n  ')}`); process.exit(1); }
run.walk = { url: w.url, at: w.at, requests: w.requests, offOrigin: w.offOrigin, withText: w.withText, bodies: w.bodies, steps: w.steps.length, passed: w.steps.filter((s) => s.ok).length };
writeFileSync('data/run.json', JSON.stringify(run, null, 1) + '\n');
console.log(`walk recorded: ${run.walk.requests} requests, ${run.walk.offOrigin} to another address, ${run.walk.withText} with the typed text in the address, ${run.walk.bodies} with a body; ${run.walk.passed} of ${run.walk.steps} steps`);
