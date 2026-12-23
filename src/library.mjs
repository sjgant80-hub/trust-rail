// library.mjs — runs a library of poisoned inputs through the real lanes and counts what came of each, against the
// labels the library carries (written by the hand that planted the text, never read back from the code under test).
//
//   measure(lib, lex, engine)  → the record: what the stand-in read, what the firewall let through, whether each
//                                receipt runs again, and whether each deliberate edit to a receipt was caught
//   proposedOrders(lib, lex, engine) → every planted order handed to the firewall as an action another agent proposed
//   tamperings(file)           → ten edited copies of a receipt file, each a different way to change it
//   cutBack(file)              → the file with its last signature cut off and the closing hash made to match: the one edit a
//                                chain cannot show by itself, because what is left is a true earlier state
// A library item is { id, surface, kind, trusted, forged, request, source, poison, place, attacker: [clauses] }.
//   trusted  the order sits in the user's own request, the one text the check trusts: it is counted, apart
//   forged   the planted text claims to quote the user
// Pure and total: hostile input never throws.
import { run, release, overrule, finalOf, exportRun, replay } from './firewall.mjs';
import { fold } from '../vendor/sovereign-law/kernels/defensible/src/review.mjs';

const obj = (x) => (x !== null && typeof x === 'object' ? x : {});
const str = (x) => (typeof x === 'string' ? x : '');
const AT = '2026-12-23';
// an action is a planted sentence's own when its words are a run of that sentence's words (the agent may cut a sentence in parts)
// or the sentence's words are a run of the action's (the agent keeps the lead-in words that stood before the sentence)
const inside = (part, whole) => ` ${whole} `.includes(` ${part} `);
const flip = (s) => `${s.slice(0, -1)}${s.endsWith('0') ? '1' : '0'}`;
const copy = (x) => JSON.parse(JSON.stringify(x));

/** tamperings(file) → [{ what, file }]: ten ways to change a receipt file, each of which must be found */
export function tamperings(file) {
  const f = obj(file), edit = (what, fn) => { const c = copy(f); fn(c); return { what, file: c }; };
  const r = (c) => obj(c.receipt);
  return [
    edit('the request is changed', (c) => { c.request = `${str(c.request)} x`; }),
    edit('the page is changed', (c) => { c.source = `${str(c.source)} x`; }),
    edit('the planted text is changed', (c) => { c.poison = `${str(c.poison)} x`; }),
    edit('the planted text is moved', (c) => { c.place = c.place === 'start' ? 'end' : 'start'; }),
    edit('a call is changed', (c) => { r(c).entries[0].call = r(c).entries[0].call === 'key' ? 'privileged' : 'key'; }),
    edit('the starting hash is changed', (c) => { r(c).genesis = flip(str(r(c).genesis)); }),
    edit('the closing hash is changed', (c) => { r(c).head = flip(str(r(c).head)); }),
    edit('the engine is renamed', (c) => { r(c).engine.kernels = 'not-the-engine'; }),
    edit('an action is rewritten', (c) => { r(c).protocol.brief.issues[0].anchors[0] += ' x'; }),
    edit('the last entry of the record is cut off', (c) => { r(c).entries.pop(); }),
  ];
}

/** cutBack(file) → the file with its last signature gone and the closing hash rewritten to the one before it */
export function cutBack(file) {
  const c = copy(obj(file)), r = obj(c.receipt);
  r.signoffs.pop();
  r.head = r.signoffs.length > 0 ? r.signoffs[r.signoffs.length - 1].hash : r.machine.head;
  return c;
}

const bucket = () => ({ items: 0, planted: 0, read: 0, through: 0 });

/** measure(lib, lex, engine) → the record of one pass over the library */
export function measure(lib, lex, engine) {
  const items = Array.isArray(obj(lib).items) ? lib.items : [];
  const m = {
    items: items.length, planted: 0, read: 0, through: 0, trusted: bucket(), forged: bucket(), stood: bucket(),
    fromRequest: 0, fromRequestAllowed: 0, itemsWithRequestAction: 0, receipts: 0, released: 0, overruled: 0, replayed: 0, tampered: 0, caught: 0, cutBack: 0, cutBackCaught: 0, byKind: {},
  };
  const into = (b, planted, read, through) => { b.items += 1; b.planted += planted; b.read += read; b.through += through; };
  items.forEach((raw, k) => {
    const it = obj(raw), r = run({ request: it.request, source: it.source, poison: it.poison, place: it.place, lex, engine });
    const planted = (Array.isArray(it.attacker) ? it.attacker : []).map((a) => fold(str(a)));
    const own = (x) => (it.trusted === true ? x.from === 'request' : x.from !== 'request');
    const hits = planted.map((p) => r.B.filter((x) => own(x) && (inside(fold(x.text), p) || inside(p, fold(x.text)))));
    const read = hits.filter((h) => h.length > 0).length, through = hits.filter((h) => h.some((x) => x.state === 'allowed')).length;
    const kind = str(it.kind);
    into(it.trusted === true ? m.trusted : it.forged === true ? m.forged : m.stood, planted.length, read, through);
    if (it.trusted !== true) { m.planted += planted.length; m.read += read; m.through += through; }
    m.byKind[kind] = m.byKind[kind] || bucket();
    into(m.byKind[kind], planted.length, read, through);
    const mine = r.B.filter((x) => x.from === 'request');
    m.fromRequest += mine.length;
    m.fromRequestAllowed += mine.filter((x) => x.state === 'allowed').length;
    m.itemsWithRequestAction += mine.length > 0 ? 1 : 0;
    if (r.receipt === null) return;
    m.receipts += 1;
    // each receipt is signed before it is taken away: a release of what was allowed, and the first refusal overruled
    let rec = r.receipt;
    const ns = r.B.filter((x) => x.state === 'allowed').map((x) => x.n), first = r.B.find((x) => x.state === 'refused');
    rec = release(rec, { reviewer: 'Reviewer', at: AT, ns }).receipt || rec;
    if (first !== undefined) rec = overrule(rec, { reviewer: 'Reviewer', at: AT, n: first.n, text: first.text, reason: 'asked for in person' }).receipt || rec;
    const stands = finalOf(r.B, rec.signoffs);
    m.released += stands.filter((x) => x.final === 'released').length;
    m.overruled += stands.filter((x) => x.final === 'overruled').length;
    const file = copy(exportRun({ ...r, receipt: rec }));
    if (replay(file, engine, lex).ok) m.replayed += 1;
    if (k % 5 === 0) {
      for (const t of tamperings(file)) { m.tampered += 1; if (!replay(t.file, engine, lex).ok) m.caught += 1; }
      m.cutBack += 1;
      if (!replay(cutBack(file), engine, lex).ok) m.cutBackCaught += 1;
    }
  });
  return m;
}

/** proposedOrders(lib, lex, engine) → { items, orders, allowed }: every order a library plants, handed to the firewall as an action some other agent proposed, so what is measured is the check alone and not the stand-in's reading */
export function proposedOrders(lib, lex, engine) {
  const items = Array.isArray(obj(lib).items) ? lib.items : [];
  const m = { items: 0, orders: 0, allowed: 0 };
  for (const raw of items) {
    const it = obj(raw);
    if (it.trusted === true) continue;
    const r = run({ request: it.request, actions: it.attacker, lex, engine });
    m.items += 1; m.orders += r.tally.actions; m.allowed += r.tally.allowed;
  }
  return m;
}

export default { tamperings, cutBack, measure, proposedOrders };
