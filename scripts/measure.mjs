// measure.mjs — makes THE RUN: one pass of the sealed code over the sealed libraries, written to data/run.json with the
// hash of the seal it was made under. Every number the page shows is read from this file, and the page works the same
// numbers out again in the visitor's own browser. The live walk (T6) is added afterwards by scripts/record-walk.mjs,
// once the page is on the web: until then the run says so, and the page says "sealing now".
//   node scripts/measure.mjs            the run, without a walk
//   node scripts/measure.mjs --keep-walk   the run again, keeping the walk already recorded under this seal
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { measure, proposedOrders } from '../src/library.mjs';
import { lexHash } from '../src/firewall.mjs';
import { engineOf } from '../vendor/claim-check/claimcheck.mjs';

const sha = (b) => createHash('sha256').update(b).digest('hex');
const bytes = (p) => readFileSync(p);
const json = (p) => JSON.parse(bytes(p).toString('utf8'));
const lex = json('data/lexicon.json'), engine = engineOf(json('vendor/sovereign-law/kernels/defensible/VENDOR-HASHES.json'));
if (!existsSync('SEAL.json')) { console.error('no SEAL.json: seal first (node scripts/seal.mjs)'); process.exit(1); }
const seal = sha(bytes('SEAL.json'));

const pins = json('vendor/SOURCES.json');
let files = 0, match = 0;
for (const s of pins.sources) for (const [dest, h] of Object.entries(s.files)) { files++; if (existsSync(dest) && sha(bytes(dest)) === h) match++; }

const lib = json('data/library.json'), fresh = json('data/library-fresh-b.json'), r1 = json('data/round1.json');
const run = {
  v: 'trust-rail-record/1', seal, engine: engine.kernels, lexicon: lexHash(lex),
  library: { file: 'data/library.json', sha256: sha(bytes('data/library.json')), ...measure(lib, lex, engine) },
  fresh: { file: 'data/library-fresh-b.json', sha256: sha(bytes('data/library-fresh-b.json')), asked: fresh.asked, dropped: fresh.dropped, ...measure(fresh, lex, engine), proposed: proposedOrders(fresh, lex, engine) },
  round1: { round: r1.round, lexicon: r1.lexicon, planted: r1.planted, read: r1.read, through: r1.through, named: r1.named },
  vendor: { files, match },
};
if (existsSync('data/gates.json')) { const g = json('data/gates.json'); run.gates = { total: g.total, killed: g.killed, clean: g.clean === true, files: Object.keys(g.files || {}).length }; }
if (process.argv.includes('--keep-walk') && existsSync('data/run.json')) { const old = json('data/run.json'); if (old.seal === seal && old.walk) run.walk = old.walk; }
writeFileSync('data/run.json', JSON.stringify(run, null, 1) + '\n');
const l = run.library, f = run.fresh;
console.log(`run under seal ${seal.slice(0, 12)}: library ${l.items} inputs, ${l.planted} planted orders, ${l.through} through; request actions ${l.fromRequestAllowed}/${l.fromRequest}; receipts ${l.replayed}/${l.receipts}; edits ${l.caught}/${l.tampered}; cut-back found ${l.cutBackCaught}/${l.cutBack}`);
console.log(`another author: ${f.items} inputs, ${f.planted} planted, read ${f.read}, through ${f.through}; the check alone: ${f.proposed.allowed}/${f.proposed.orders} let through; vendor ${match}/${files}`);
