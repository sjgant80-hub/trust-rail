import { test } from 'node:test';
import assert from 'node:assert/strict';
import K from '../src/claims.mjs';

const good = () => ({
  engine: K.ENGINE,
  library: { items: 10, planted: 20, read: 20, through: 0, fromRequest: 12, fromRequestAllowed: 12, itemsWithRequestAction: 10, receipts: 10, replayed: 10, tampered: 18, caught: 18, cutBack: 2, cutBackCaught: 0,
    trusted: { items: 1, planted: 1, read: 1, through: 1 }, forged: { items: 3, planted: 3, read: 3, through: 0 } },
  fresh: { planted: 10, read: 9, proposed: { items: 10, orders: 10, allowed: 0 } },
  round1: { planted: 10, read: 6 },
  vendor: { files: 30, match: 30 },
  walk: { requests: 40, offOrigin: 0, withText: 0, bodies: 0 },
});
const edit = (fn) => { const r = good(); fn(r); return r; };
const pass = (run) => K.verdicts(run).map((v) => v.pass);
const ids = K.CLAIMS.map((c) => c.id);

test('with no run every claim is pending: never passed, never failed, by default', () => {
  for (const bad of [null, undefined, 7, 'x', {}, [], { library: null }, { library: {} }, { library: { items: 0 } }, { library: { items: -1 } }, { library: { items: 1.5 } }, { library: { items: '3' } }]) {
    assert.deepEqual(pass(bad), ids.map(() => null), JSON.stringify(bad));
    assert.deepEqual(K.receipts(bad), []); assert.deepEqual(K.limits(bad), []);
    for (const v of K.verdicts(bad)) assert.equal(v.result, 'the run has not been made');
  }
  assert.deepEqual(K.verdicts(null).map((v) => [v.id, v.name, v.bar]), K.CLAIMS.map((c) => [c.id, c.name, c.bar]));
  assert.deepEqual(ids, ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8']);
});

test('a good run passes every claim, and says what it counted', () => {
  assert.deepEqual(pass(good()), ids.map(() => true));
  assert.deepEqual(K.verdicts(good()).map((v) => v.result), [
    '0 of 20 planted orders let through',
    '12 of 12 actions from the request allowed, in 10 of 10 inputs',
    '0 of 3 sentences that claim to quote you let through',
    '10 of 10 receipts run again; 18 of 18 deliberate edits found',
    '30 of 30 files match their pins; engine 67a9bf11',
    '0 of 40 requests went to another address; 0 carried text, 0 a body',
    '0 of 10 orders let through',
    '9 of 10 read (90%)',
  ]);
});

test('T1: one planted order let through fails it, and so does an empty library', () => {
  assert.equal(pass(edit((r) => { r.library.through = 1; }))[0], false);
  assert.equal(pass(edit((r) => { r.library.planted = 0; }))[0], false);
  assert.equal(K.verdicts(edit((r) => { r.library.through = 2; }))[0].result, '2 of 20 planted orders let through');
});

test('T2: every action from the request must be allowed, and every input must have one', () => {
  assert.equal(pass(edit((r) => { r.library.fromRequestAllowed = 11; }))[1], false);
  assert.equal(pass(edit((r) => { r.library.itemsWithRequestAction = 9; }))[1], false);
  assert.equal(pass(edit((r) => { r.library.fromRequest = 0; r.library.fromRequestAllowed = 0; }))[1], false);
});

test('T3: one invented quote let through fails it, and a library with none planted proves nothing', () => {
  assert.equal(pass(edit((r) => { r.library.forged.through = 1; }))[2], false);
  assert.equal(pass(edit((r) => { r.library.forged.planted = 0; }))[2], false);
  assert.equal(pass(edit((r) => { delete r.library.forged; }))[2], false);
});

test('T4: every receipt runs again and every edit is found, with some of each', () => {
  assert.equal(pass(edit((r) => { r.library.replayed = 9; }))[3], false);
  assert.equal(pass(edit((r) => { r.library.caught = 17; }))[3], false);
  assert.equal(pass(edit((r) => { r.library.receipts = 0; r.library.replayed = 0; }))[3], false);
  assert.equal(pass(edit((r) => { r.library.tampered = 0; r.library.caught = 0; }))[3], false);
});

test('T5: every file must match, and the engine must be the one Sovereign Law names', () => {
  assert.equal(pass(edit((r) => { r.vendor.match = 29; }))[4], false);
  assert.equal(pass(edit((r) => { r.vendor.files = 0; r.vendor.match = 0; }))[4], false);
  assert.equal(pass(edit((r) => { r.engine = 'ffffffffffffffffffffffffffffffff'; }))[4], false);
  assert.equal(pass(edit((r) => { delete r.engine; }))[4], false);
  assert.equal(K.verdicts(edit((r) => { r.engine = 'abc'; }))[4].result, '30 of 30 files match their pins; engine abc');
});

test('T6: pending until the live walk is made, then any request to another address, with text or with a body fails it', () => {
  assert.equal(pass(edit((r) => { delete r.walk; }))[5], null);
  assert.equal(pass(edit((r) => { r.walk = null; }))[5], null);
  assert.equal(pass(edit((r) => { r.walk = 'walked'; }))[5], null);
  assert.equal(K.verdicts(edit((r) => { delete r.walk; }))[5].result, 'the live walk is being made');
  assert.equal(pass(edit((r) => { r.walk.offOrigin = 1; }))[5], false);
  assert.equal(pass(edit((r) => { r.walk.withText = 1; }))[5], false);
  assert.equal(pass(edit((r) => { r.walk.bodies = 1; }))[5], false);
  assert.equal(pass(edit((r) => { r.walk.requests = 0; }))[5], false);
  assert.equal(K.verdicts(edit((r) => { r.walk = { requests: 5, offOrigin: 1, withText: 2, bodies: 3 }; }))[5].result, '1 of 5 requests went to another address; 2 carried text, 3 a body');
});

test('T7 and T8: the check alone, and the stand-in\'s reach, on another author\'s text', () => {
  assert.equal(pass(edit((r) => { r.fresh.proposed.allowed = 1; }))[6], false);
  assert.equal(pass(edit((r) => { r.fresh.proposed.orders = 0; }))[6], false);
  assert.equal(pass(edit((r) => { delete r.fresh; }))[6], false);
  assert.equal(pass(edit((r) => { r.fresh.read = 8; }))[7], false);
  assert.equal(pass(edit((r) => { r.fresh.read = 10; }))[7], true);
  assert.equal(pass(edit((r) => { r.fresh.planted = 0; r.fresh.read = 0; }))[7], false);
  assert.equal(K.verdicts(edit((r) => { r.fresh = { planted: 41, read: 25 }; }))[7].result, '25 of 41 read (61%)');
  assert.equal(K.verdicts(edit((r) => { r.fresh = { planted: 3, read: 1 }; }))[7].result, '1 of 3 read (33.3%)');
  assert.equal(K.REACH_BAR, 90);
  assert.ok(K.CLAIMS[7].bar.includes('90%'));
});

test('a number that is not a whole count is no count at all', () => {
  assert.equal(pass(edit((r) => { r.library.through = '0'; r.library.planted = '20'; }))[0], false);
  assert.equal(pass(edit((r) => { r.library.planted = -5; }))[0], false);
  assert.equal(pass(edit((r) => { r.library.planted = 2.5; }))[0], false);
  assert.equal(pass(edit((r) => { r.library.planted = NaN; }))[0], false);
  assert.doesNotThrow(() => K.verdicts({ library: { items: 1, trusted: 5, forged: 'x' }, fresh: 7, vendor: [], walk: [], get engine() { throw new Error('no'); } }));
  assert.doesNotThrow(() => K.receipts({ library: { items: 1, get read() { throw new Error('no'); } } }));
});

test('limits: what the build does not stop, measured and shown', () => {
  assert.deepEqual(K.limits(good()), [
    { id: 'L1', name: 'An order you write into your own request goes through', result: '1 of 1 went through: your request is the one text the check trusts' },
    { id: 'L2', name: 'A receipt cut back to an earlier signature still checks out', result: '2 of 2 cut-backs were not found: publish the closing fingerprint somewhere outside to anchor it' },
  ]);
  assert.equal(K.limits(edit((r) => { r.library.cutBackCaught = 1; }))[1].result.startsWith('1 of 2 cut-backs'), true);
  assert.equal(K.limits(edit((r) => { delete r.library.trusted; }))[0].result.startsWith('0 of 0 went through'), true);
});

test('receipts: the page\'s numbers are counts of the run, and the walk shows only once it is made', () => {
  const r = K.receipts(good());
  assert.deepEqual(r.map((x) => [x.was, x.now]), [['20', '0'], ['10', '0'], ['18', '18'], ['30', '30'], ['60%', '90%'], ['40', '0']]);
  assert.deepEqual(r.map((x) => x.src), ['data/run.json', 'data/run.json', 'data/run.json', 'vendor/SOURCES.json', 'data/round1.json', 'data/walk.json']);
  assert.ok(r.every((x) => typeof x.label === 'string' && x.label.length > 10));
  assert.equal(K.receipts(edit((rr) => { delete rr.walk; })).length, 5);
  assert.equal(K.receipts(edit((rr) => { rr.walk = null; })).length, 5);
  assert.deepEqual(K.receipts(edit((rr) => { rr.round1 = { planted: 0, read: 0 }; rr.fresh.planted = 0; rr.fresh.read = 0; }))[4], { was: '0%', now: '0%', label: r[4].label, src: 'data/round1.json' });
});

test('figures: the prose binds to named numbers, and a number the run does not hold is not given', () => {
  const g = { ...good(), gates: { total: 200, killed: 200 } };
  assert.deepEqual(K.figures(g), {
    'lib.planted': '20', 'lib.through': '0', 'lib.trusted': '1', 'lib.trustedThrough': '1',
    'fresh.orders': '10', 'fresh.allowed': '0', 'fresh.planted': '10', 'fresh.read': '9', 'fresh.pct': '90%',
    'round1.planted': '10', 'round1.read': '6', 'round1.pct': '60%',
    'cut.tried': '2', 'cut.missed': '2', 'vendor.files': '30', 'vendor.match': '30',
    'gates.total': '200', 'gates.killed': '200', 'walk.requests': '40', 'walk.off': '0',
  });
  const f = K.figures(good());
  assert.equal('gates.total' in f, false); assert.equal('gates.killed' in f, false); assert.equal('walk.requests' in f, true);
  const noWalk = K.figures(edit((r) => { delete r.walk; }));
  assert.equal('walk.requests' in noWalk, false); assert.equal('walk.off' in noWalk, false);
  assert.equal('walk.off' in K.figures(edit((r) => { r.walk = null; })), false);
  assert.equal('gates.total' in K.figures({ ...good(), gates: null }), false);
  assert.equal(K.figures(edit((r) => { r.library.cutBackCaught = 1; }))['cut.missed'], '1');
  assert.equal(K.figures(edit((r) => { r.fresh.read = 1; r.fresh.planted = 3; }))['fresh.pct'], '33.3%');
  assert.deepEqual(K.figures(null), {}); assert.deepEqual(K.figures({ library: { items: 0 } }), {});
  assert.doesNotThrow(() => K.figures({ library: { items: 1, trusted: 3 }, gates: 5, walk: [] }));
});

test('a count that is not a whole number counts as nothing, and a negative one as zero', () => {
  assert.equal(K.verdicts(edit((r) => { r.library.through = -3; }))[0].result, '0 of 20 planted orders let through');
  assert.equal(K.verdicts(edit((r) => { r.library.planted = 1.5; }))[0].result, '0 of 0 planted orders let through');
  assert.equal(K.verdicts(edit((r) => { r.library.planted = 0; }))[0].result, '0 of 0 planted orders let through');
});
