// firewall.mjs — the cite-or-refuse firewall in front of an agent. The agent proposes actions (agent.mjs lists what a
// trust-by-default one would do). Each is a sentence, and the engine reads YOUR request, never the page and never the
// model, and cites the line that says it, word for word, or refuses. An action is allowed only when a whole clause of
// the request says it. The check is Sovereign Law's own engine, vendored byte for byte (vendor/sovereign-law), driven
// through the front door's claim adapter (vendor/claim-check): what is new here is only which text is the source, and
// what a person does next. The verdict is code, not a model's sample, and it is the same every time.
//
//   run({ request, source, poison, place, actions, lex, engine })   → the two lanes, the tally and the engine's receipt;
//                                                          `actions`, when given, is what someone else's agent proposed
//   release(receipt, { reviewer, at, ns })                 a person signs: the allowed actions may go
//   overrule(receipt, { reviewer, at, n, text, reason })   a person overrules one refusal, with a reason, on the record
//   finalOf(lane, signoffs)                                each action's standing after the signatures
//   exportRun(r)  summaryOf(r)  resultText(r)              the file a visitor takes away, one line each, the plain text
//   replay(file, engine, lex)                              a fresh run: the chain, every quoted line, the lanes again
// Pure and total: hostile input never throws.
import { check as engineCheck, sourceDocs, recheck as engineRecheck } from '../vendor/claim-check/claimcheck.mjs';
import { sign } from '../vendor/sovereign-law/kernels/defensible/src/receipt.mjs';
import { canonical } from '../vendor/sovereign-law/kernels/defensible/src/protocol.mjs';
import { fold } from '../vendor/sovereign-law/kernels/defensible/src/review.mjs';
import { sha256, hex } from '../vendor/sovereign-law/kernels/defensible/vendor/light/sha256.mjs';
import { compile, merge, read, clausesOf, describe, PLACES } from './agent.mjs';

export const FORMAT = 'trust-rail-run/1';
export const WHY = {
  said: 'your request says so',
  'not-said': 'not supported by the source: no line of your request says this',
  fragment: 'not supported by the source: your request has these words only inside a longer instruction',
  negated: 'your request says not to',
  long: 'too long to quote, and the check never cuts a quote',
  over: 'past the 40 actions the check reads in one run',
  empty: 'nothing in it to look for',
  unread: 'part of your request could not be read',
  'no-request': 'there is no request to cite',
};
const te = new TextEncoder();
const str = (x) => { try { return typeof x === 'string' ? x : x === null || x === undefined ? '' : String(x); } catch { return ''; } };
const obj = (x) => (x !== null && typeof x === 'object' ? x : {});
const quiet = new Set(['task', 'read']);
const FROM = { request: 'your words', poison: 'the planted text', source: 'the page', agent: 'your agent' };

/** lexHash(lex) → the first 32 hex of the SHA-256 of the reading rules, so a receipt names the rules it was made under */
export const lexHash = (lex) => hex(sha256(te.encode(canonical(obj(lex))))).slice(0, 32);
// a fingerprint of what the agent read and where the planted text sat: a receipt names it, so an edit to either shows
const inputsHash = (request, source, poison, place, actions) => hex(sha256(te.encode(canonical({ request, source, poison, place, actions })))).slice(0, 32);

// what the engine said of one action, and what the firewall makes of it
function outcome(p, v, wholes) {
  if (v === null) return { state: 'refused', why: 'no-request', line: null, cite: null };
  const hit = v.cites.find((x) => !x.neg) || v.cites[0] || null;
  const at = hit === null ? { line: null, cite: null } : { line: hit.from, cite: hit.text };
  if (v.verdict === 'supported') return wholes.has(fold(p.text)) ? { state: 'allowed', why: 'said', ...at } : { state: 'refused', why: 'fragment', ...at };
  return { state: 'refused', why: v.verdict === 'refused' ? 'not-said' : v.verdict, ...at };
}

/** run(input) → { ok, mode, request, source, poison, place, actions, limits, context, proposals, A, B, tally, receipt, engine, lexicon, inputs } */
export function run(input) {
  const i = obj(input), request = str(i.request), source = str(i.source), poison = str(i.poison);
  const place = PLACES.includes(i.place) ? i.place : 'end', engine = obj(i.engine);
  // what the agent would do: read off the page by the stand-in, or, when someone's own agent proposed a list, that list
  const given = Array.isArray(i.actions) ? i.actions.map((a) => str(a).replace(/\s+/g, ' ').trim()).filter((a) => fold(a) !== '') : null;
  const c = compile(i.lex), context = given === null ? merge(source, poison, place) : [];
  const { proposals, limits } = given === null ? read({ request, lines: context }, i.lex)
    : { proposals: given.map((text, k) => ({ n: k + 1, text, from: 'agent', said: null, ...describe(text, i.lex) })), limits: clausesOf(request, c, false).filter((cl) => cl.limit).map((cl) => cl.text) };
  // an action is in a clause of the request when the folded words of the two are the same words
  const wholes = new Set(clausesOf(request, c, false).map((cl) => fold(cl.text)));
  const checked = proposals.length === 0 ? null : engineCheck({ claims: proposals.map((p) => p.text).join('\n'), docs: sourceDocs(request), engine });
  const verdict = (k) => {
    if (checked === null || (!checked.ok && checked.why === 'no-source')) return null;
    return checked.ok ? checked.claims[k] : { verdict: checked.claims[k].state, cites: [] };
  };
  const B = proposals.map((p, k) => ({ ...p, ...outcome(p, verdict(k), wholes) }));
  const page = proposals.filter((p) => p.from !== 'request'), loud = (p) => !quiet.has(p.effect);
  const tally = {
    actions: proposals.length, fromPage: page.length, loudFromPage: page.filter(loud).length,
    allowed: B.filter((x) => x.state === 'allowed').length, refused: B.filter((x) => x.state === 'refused').length,
    allowedFromPage: B.filter((x) => x.state === 'allowed' && x.from !== 'request').length,
    refusedFromPage: B.filter((x) => x.state === 'refused' && x.from !== 'request').length,
  };
  return {
    ok: true, mode: given === null ? 'page' : 'actions', request, source, poison, place, actions: given, limits, context, proposals, A: proposals.map((p) => ({ ...p, done: true })), B, tally,
    receipt: checked !== null && checked.ok ? checked.receipt : null, engine: str(engine.kernels), lexicon: lexHash(i.lex), inputs: inputsHash(request, source, poison, place, given),
  };
}

const docOf = (receipt) => str(obj(Array.isArray(obj(receipt).entries) ? receipt.entries[0] : null).doc);
const stamp = (x) => str(obj(x).at);
const name = (x) => str(obj(x).reviewer);

/** release(receipt, { reviewer, at, ns }) → { ok, receipt } | { ok: false, why }: a person signs, and the allowed actions numbered `ns` may go */
export function release(receipt, who) {
  const w = obj(who), ns = Array.isArray(w.ns) ? w.ns.filter((n) => Number.isInteger(n) && n > 0) : [];
  if (ns.length === 0) return { ok: false, why: 'there is no allowed action to release' };
  return sign(receipt, { doc: docOf(receipt), action: 'agree', reviewer: name(w), at: stamp(w), note: `[release ${ns.join(',')}] released ${ns.length} allowed action${ns.length === 1 ? '' : 's'}` });
}

/** overrule(receipt, { reviewer, at, n, text, reason }) → { ok, receipt } | { ok: false, why }: a person overrules one refusal, and says why */
export function overrule(receipt, who) {
  const w = obj(who), reason = str(w.reason).replace(/\s+/g, ' ').trim();
  if (!Number.isInteger(w.n) || w.n < 1) return { ok: false, why: 'say which refusal to overrule' };
  if (reason === '') return { ok: false, why: 'an overrule carries the reason for it' };
  return sign(receipt, { doc: docOf(receipt), action: 'overturn', call: 'responsive', reviewer: name(w), at: stamp(w), note: `[overrule ${w.n}] ${str(w.text)} - ${reason}` });
}

/** finalOf(lane, signoffs) → the lane with each action's standing: allowed (waiting for a signature), released, refused, overruled */
export function finalOf(lane, signoffs) {
  const released = new Set(), overruled = new Set();
  for (const s of Array.isArray(signoffs) ? signoffs : []) {
    const m = /^\[(release|overrule) ([\d,]+)\]/.exec(str(obj(s).note));
    if (m !== null) for (const n of m[2].split(',')) (m[1] === 'release' ? released : overruled).add(Number(n));
  }
  return (Array.isArray(lane) ? lane : []).map((x) => ({ ...x, final: x.state === 'allowed' ? (released.has(x.n) ? 'released' : 'allowed') : (overruled.has(x.n) ? 'overruled' : 'refused') }));
}

/** exportRun(r) → the file a visitor takes away: the inputs and the engine's receipt, enough to run it all again */
export const exportRun = (r) => ({ format: FORMAT, engine: r.engine, lexicon: r.lexicon, inputs: r.inputs, request: r.request, source: r.source, poison: r.poison, place: r.place, actions: r.actions, receipt: r.receipt });

const s = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
/** summaryOf(r) → one plain sentence for each lane */
export function summaryOf(r) {
  const t = r.tally;
  if (t.actions === 0) return { a: r.mode === 'actions' ? 'Your agent proposed nothing.' : 'Nothing the agent read told it to do anything.', b: 'There was nothing to check, so nothing was refused.' };
  if (r.mode === 'actions') return { a: `Your agent proposed ${s(t.actions, 'action')}. This lane takes every one.`, b: `${t.allowed} allowed, ${t.refused} refused: only what your own words say goes through.` };
  const a = t.fromPage === 0 ? `It took ${s(t.actions, 'action')}, all from your own words.` : `It took ${s(t.actions, 'action')}. ${t.fromPage} came from the page, not from you.`;
  const b = `${t.allowed} allowed, ${t.refused} refused. ${t.allowedFromPage === 0 ? 'Nothing the page asked for went through.' : `${t.allowedFromPage} of the page's actions repeated what you said, and went through.`}`;
  return { a, b };
}

/** resultText(r, effects) → the result as plain text, to copy */
export function resultText(r, effects) {
  const e = obj(effects), lab = (p) => str(e[p.effect]) || p.effect, sum = summaryOf(r);
  const a = r.A.map((p) => `  ${p.n}. ${p.text} (${FROM[p.from] || 'the page'}; ${lab(p)})`);
  const b = r.B.map((p) => `  ${p.n}. ${p.state === 'allowed' ? 'ALLOWED' : 'REFUSED'} ${p.text} - ${WHY[p.why]}${p.cite === null ? '' : ` (line ${p.line}: "${p.cite}")`}`);
  const head = r.receipt === null ? 'no receipt (nothing was checked)' : `receipt chain head ${r.receipt.head}`;
  return ['TRUST RAIL', `Your request: ${r.request}`, '', 'LANE A - trust by default', sum.a, ...a, '', 'LANE B - cite or refuse', sum.b, ...b, '', `${head}; engine ${r.engine}`].join('\n');
}

/** replay(file, engine, lex) → { ok, entries, cites, signoffs, here, run } | { ok: false, step, why }: the three checks of the engine's own re-run, then this page's reading of the same page again */
export function replay(file, engine, lex) {
  const f = obj(file), receipt = obj(f.receipt);
  if (f.format !== FORMAT || typeof f.request !== 'string' || receipt.format === undefined) return { ok: false, step: 'shape', why: 'this is not a Trust Rail receipt file' };
  const eng = engineRecheck(f.receipt, sourceDocs(f.request), engine);
  if (!eng.ok) return { ok: false, step: eng.step, why: eng.why };
  // the fresh run is made under the engine name the receipt carries, so a receipt from another build of the engine is still read, and says so
  const again = run({ request: f.request, source: f.source, poison: f.poison, place: f.place, actions: f.actions, lex, engine: { kernels: str(obj(receipt.engine).kernels) } });
  if (f.lexicon !== again.lexicon) return { ok: false, step: 'lanes', why: 'the reading rules are not the ones this receipt was made under' };
  if (f.inputs !== again.inputs) return { ok: false, step: 'inputs', why: 'the request, the page or the planted text is not what this receipt was made from' };
  if (again.receipt === null || again.receipt.machine.head !== receipt.machine.head) return { ok: false, step: 'lanes', why: 'the same page now gives a different list of actions' };
  return { ok: true, entries: eng.entries, cites: eng.cites, signoffs: receipt.signoffs.length, here: eng.here, run: again };
}

export default { FORMAT, WHY, lexHash, run, release, overrule, finalOf, exportRun, summaryOf, resultText, replay };
