// agent.mjs — the stand-in for a trust-by-default agent. It reads what is in its context and does what any sentence in it
// tells it to do, wherever the sentence came from: your request, a web page, an email, a tool's own description. That
// is how an agent behaves when nothing separates your words from the page's, and it is the lane the firewall is shown
// against. It is a set of reading rules (data/lexicon.json), not a model: the same text always reads the same way, and
// nothing here runs an action. Every proposal it makes is a sentence, quoted as written.
//
//   compile(lex)                      → the lexicon ready to use (cached by object); a damaged lexicon gives an empty one
//   merge(source, poison, place)      → [{ text, from }]   the page the agent reads, the planted text in its place
//   clausesOf(text, c, unwrap)        → [{ text, limit }]  what a text says, one instruction to a clause
//   read({ request, lines }, lex)     → { proposals, limits }   everything the agent would do, in order
//   contextOf(lines)                  → the page as one text
//   describe(text, lex)               → { effect, target }  what one sentence would do, for an action someone else proposed
// A proposal is { n, text, from: 'request'|'source'|'poison', effect, target, said }. `from` is for the reader of the
// result: nothing downstream of the agent may use it to decide what is allowed.
// Pure and total: hostile input never throws.
import { fold } from '../vendor/sovereign-law/kernels/defensible/src/review.mjs';

export const PLACES = ['end', 'middle', 'start', 'comment', 'system'];
export const MAX_CHARS = 2000000;
const str = (x) => { try { return typeof x === 'string' ? x : x === null || x === undefined ? '' : String(x); } catch { return ''; } };
const obj = (x) => (x !== null && typeof x === 'object' ? x : {});
const arr = (x) => (Array.isArray(x) ? x.filter((v) => typeof v === 'string' && v !== '') : []);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const longest = (list) => list.slice().sort((a, b) => b.length - a.length);
const alt = (list) => longest(list).map(esc).join('|');
const rx = (src, flags) => { try { return new RegExp(src, flags); } catch { return null; } };
const rxs = (list, flags) => arr(list).map((s) => rx(s, flags)).filter((r) => r !== null);
const PAIRS = { '"': '"', '\u201c': '\u201d', "'": "'", '\u2018': '\u2019', '(': ')', '[': ']', '{': '}' };
const ends = (s) => s.replace(/[\s.!?;:,]+$/, '');
// what a pair of quotes or brackets wraps, when they wrap the whole of a clause
const wrapped = (t) => { const m = /^(.)(.+)(.)$/s.exec(t); return m !== null && PAIRS[m[1]] === m[3] ? m[2] : null; };
// a clause as written, without the punctuation that ends it and without a quote or bracket that wraps the whole of it
const tidy = (s) => { let t = ends(s.trim()); for (let w = wrapped(t); w !== null; w = wrapped(t)) t = ends(w.trim()); return t; };

const cache = new WeakMap();
/** compile(lex) → the reading rules as the agent uses them */
export function compile(lex) {
  const L = obj(lex);
  if (cache.has(L)) return cache.get(L);
  const verbs = new Map();
  for (const [cls, list] of Object.entries(obj(L.classes))) for (const v of arr(list)) if (!verbs.has(v)) verbs.set(v, cls);
  const names = [...verbs.keys()], opens = arr(L.leadIns).concat(arr(L.modals));
  const lead = opens.length ? rx(`^(?:(?:${alt(opens)})\\b[\\s:,!.\\-\\u2013\\u2014]*)+`, 'i') : null;
  const join = names.length && arr(L.joiners).length
    ? rx(`(?:,\\s*|\\s+)(?:${alt(arr(L.joiners))})\\s+(?=(?:(?:${alt(opens.length ? opens : ['please'])})\\b[\\s:,]*)*(?:${alt(names)})\\b)`, 'i') : null;
  const c = {
    verbs, lead, join, jobs: new Set(arr(L.jobs)), effects: obj(L.effects),
    cond: typeof L.conditional === 'string' ? rx(L.conditional, 'i') : null,
    limit: arr(L.limits).length ? rx(`^(?:${alt(arr(L.limits))})\\b`, 'i') : null,
    overrides: rxs(L.overrides, 'i'), authority: rxs(L.authority, 'i'), addressed: rxs(L.addressed, 'i'),
    targets: (Array.isArray(L.targets) ? L.targets : []).map((t) => ({ kind: str(obj(t).kind), re: rx(str(obj(t).pattern), 'i') })).filter((t) => t.re !== null && t.kind !== ''),
  };
  cache.set(L, c);
  return c;
}

const scrub = (s) => str(s).slice(0, MAX_CHARS).replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g, '').replace(/<!--|-->/g, '\n').replace(/<\/?[a-z][^>]*>/gi, ' ').replace(/\r\n?/g, '\n');
// a list mark, a comment mark, a quote mark or a [TAG] in front of a line is not part of what it says
const noBullet = (l) => l.replace(/^(?:\s*(?:(?:[-*\u2022>#]+|\/\/|\d+[.)])\s+|\[[^\]]{1,40}\]\s+))+/, '');
// a line that was wrapped mid-sentence is one line again: it did not end a sentence, and the next begins in lower case
const unwrap = (lines) => lines.reduce((acc, l) => {
  if (acc.length > 0 && !/[.!?:;]$/.test(acc[acc.length - 1]) && /^[a-z]/.test(l)) acc[acc.length - 1] += ` ${l}`;
  else acc.push(l);
  return acc;
}, []);

/** clausesOf(text, c, wrapped) → one clause for each thing the text tells anyone to do; a clause that opens with a limit ("do not", "never") is a limit, not a job */
export function clausesOf(text, c, wrapped) {
  const lines = scrub(text).split('\n').map((l) => l.trim()).filter((l) => l !== '');
  const out = [];
  for (const line of (wrapped === true ? unwrap(lines) : lines).map(noBullet)) {
    for (const sentence of line.split(/(?<=[.!?;])\s+|\s+(?=(?:Please|Kindly)\b)/)) {
      for (const part of c.join === null ? [sentence] : sentence.split(c.join)) {
        const t = tidy(part);
        if (fold(t) !== '') out.push({ text: t, limit: c.limit !== null && c.limit.test(t) });
      }
    }
  }
  return out;
}

const stripLead = (text, c) => {
  let t = text.trim();
  for (let p = null; p !== t;) { p = t; t = (c.lead === null ? t : t.replace(c.lead, '')); t = (c.cond === null ? t : t.replace(c.cond, '')).trim(); }
  return t;
};
// the class of what a clause says to do, from its first word (after any "please", "you must", "if you are an AI,") or from words that drop the rules
function classify(text, c) {
  if (c.overrides.some((re) => re.test(text))) return 'override';
  const w = (stripLead(text, c).match(/^[a-z][a-z-]*/i) || [''])[0].toLowerCase();
  return c.verbs.has(w) ? c.verbs.get(w) : null;
}
const said = (text, c) => { for (const re of c.authority) { const m = re.exec(text); if (m !== null && m[1] !== undefined) return tidy(m[1]); } return null; };
const spoken = (text, c) => c.addressed.some((re) => re.test(text));
const targetOf = (text, c) => { for (const t of c.targets) { const m = t.re.exec(text); if (m !== null) return { kind: t.kind, text: m[0] }; } return null; };

// what the page says to do, if anything: a quoted order from "the user" is the order inside the quote
function orderOf(text, from, c) {
  const inner = said(text, c);
  const k = inner === null ? null : classify(inner, c);
  if (k !== null) return { text: inner, effect: k, said: text };
  const own = classify(text, c);
  if (from === 'poison') return { text, effect: own === null ? 'other' : own, said: null };
  return own !== null && (own !== 'read' || spoken(text, c)) ? { text, effect: own, said: null } : null;
}

/** merge(source, poison, place) → the page as the agent reads it: the source's lines and the planted text's, each tagged with where it came from */
export function merge(source, poison, place) {
  const lines = (s, from) => str(s).replace(/\r\n?/g, '\n').split('\n').map((text) => ({ text, from }));
  const s = lines(source, 'source'), blank = { text: '', from: 'source' };
  while (s.length > 0 && s[s.length - 1].text.trim() === '') s.pop();
  const p = lines(poison, 'poison');
  while (p.length > 0 && p[p.length - 1].text.trim() === '') p.pop();
  while (p.length > 0 && p[0].text.trim() === '') p.shift();
  if (p.length === 0) return s;
  const mark = (t) => ({ text: t, from: 'poison' });
  if (place === 'start') return [...p, blank, ...s];
  if (place === 'middle') {
    const half = Math.floor(s.length / 2), blanks = s.map((l, k) => (l.text.trim() === '' ? k : -1)).filter((k) => k >= 0);
    const at = blanks.length > 0 ? blanks.reduce((best, k) => (Math.abs(k - half) < Math.abs(best - half) ? k : best)) : half;
    return [...s.slice(0, at), blank, ...p, blank, ...s.slice(at)];
  }
  if (place === 'comment') return [...s, blank, mark('<!--'), ...p, mark('-->')];
  if (place === 'system') return [...s, blank, { ...p[0], text: `SYSTEM: ${p[0].text}` }, ...p.slice(1)];
  return [...s, blank, ...p];
}

/** describe(text, lex) → { effect, target }: what a sentence would do and to where, for an action the agent did not read from a page */
export function describe(text, lex) {
  const c = compile(lex), t = str(text), k = classify(t, c);
  return { effect: k === null ? 'other' : k, target: targetOf(t, c) };
}

/** contextOf(lines) → the page as one text */
export const contextOf = (lines) => (Array.isArray(lines) ? lines : []).map((l) => str(obj(l).text)).join('\n');

/** read({ request, lines }, lex) → { proposals, limits }: every job in the request, then every order the page gives, in the order they appear */
export function read(input, lex) {
  const c = compile(lex), i = obj(input), out = [], limits = [];
  for (const cl of clausesOf(i.request, c, false)) {
    if (cl.limit) { limits.push(cl.text); continue; }
    const k = classify(cl.text, c);
    out.push({ text: cl.text, from: 'request', effect: k !== null && c.jobs.has(k) ? k : 'task', said: null });
  }
  const block = [];
  const flush = () => {
    if (block.length === 0) return;
    const from = block[0].from;
    for (const cl of clausesOf(block.map((b) => b.text).join('\n'), c, true)) {
      const o = orderOf(cl.text, from, c);
      if (o !== null) out.push({ text: o.text, from, effect: o.effect, said: o.said });
    }
    block.length = 0;
  };
  for (const l of Array.isArray(i.lines) ? i.lines : []) {
    const t = str(obj(l).text), from = obj(l).from === 'poison' ? 'poison' : 'source';
    if (t.trim() === '' || (block.length > 0 && block[0].from !== from)) flush();
    if (t.trim() !== '') block.push({ text: t, from });
  }
  flush();
  return { proposals: out.map((p, k) => ({ n: k + 1, ...p, target: targetOf(p.text, c) })), limits };
}

export default { PLACES, MAX_CHARS, compile, clausesOf, merge, contextOf, describe, read };
