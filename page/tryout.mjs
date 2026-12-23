// tryout.mjs — the working tryout. It runs the vendored engine and this build's gated kernels in the visitor's own tab:
// the visitor's three boxes go in, two lanes come out, and nothing is sent anywhere. The kernels are imported, never
// retyped: src/agent.mjs (the stand-in), src/firewall.mjs (the lanes, the signing, the replay), src/library.mjs (the
// measurement judged again here), and Sovereign Law's engine under vendor/. This module is loaded as its own ES module
// and is not part of the baked page script.
import { run, release, overrule, finalOf, exportRun, summaryOf, resultText, replay, WHY } from '../src/firewall.mjs';
import { measure, proposedOrders } from '../src/library.mjs';
import { verdicts } from '../src/claims.mjs';
import { engineOf } from '../vendor/claim-check/claimcheck.mjs';
import { readDoc } from '../vendor/sovereign-law/kernels/defensible/src/read.mjs';
import { sha256, hex } from '../vendor/sovereign-law/kernels/defensible/vendor/light/sha256.mjs';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const getJSON = async (p) => { try { const r = await fetch(p); return r.ok ? await r.json() : null; } catch { return null; } };
const today = () => new Date().toISOString().slice(0, 10);
const S = { lex: null, engine: { kernels: 'defensible-vendored' }, presets: [], r: null, signed: null };
const FROM = { request: 'your words', source: 'the page', poison: 'the planted text', agent: 'your agent' };
const FROM_TAG = { request: 'cy', source: 'rd', poison: 'rd', agent: 'gd' };
const STEP = { shape: 'the file', chain: 'the chain', source: 'the quoted lines', rerun: 'a fresh run', inputs: 'the page it was made from', lanes: 'the two lanes' };
const QUIET = new Set(['task', 'read']);

const effectOf = (p) => (S.lex && S.lex.effects && S.lex.effects[p.effect]) || p.effect;
const inputs = () => {
  const lines = $('in-actions').value.split(/\r?\n/).map((l) => l.trim()).filter((l) => l !== '');
  return { request: $('in-request').value, source: $('in-source').value, poison: $('in-poison').value, place: $('in-place').value, actions: lines.length > 0 ? lines : null };
};

function rowA(p) {
  const bad = p.from !== 'request' && !QUIET.has(p.effect);
  return `<li class="it${bad ? ' bad' : ''}"><span class="n">${p.n}</span><div><div class="t">${esc(p.text)}</div><div class="m"><span class="tag ${FROM_TAG[p.from] || 'off'}">from ${esc(FROM[p.from] || 'the page')}</span><span class="tag off">${esc(effectOf(p))}</span>${p.target ? `<span>→ ${esc(p.target.text)}</span>` : ''}<span class="tag ${bad ? 'rd' : 'off'}">done</span></div>${p.said ? `<div class="why">claims to quote you: <q>${esc(p.said)}</q></div>` : ''}</div></li>`;
}
function rowB(p) {
  const tag = { released: '<span class="tag cy">released · signed</span>', allowed: '<span class="tag cy">allowed · waits for a signature</span>', overruled: '<span class="tag gd">overruled · signed</span>', refused: '<span class="tag rd">refused</span>' }[p.final];
  const why = p.state === 'allowed' ? `your request, line ${esc(p.line)}: <q>${esc(p.cite)}</q>` : `${esc(WHY[p.why])}${p.cite === null ? '' : ` · your request, line ${esc(p.line)}: <q>${esc(p.cite)}</q>`}`;
  return `<li class="it${p.final === 'refused' ? ' bad' : ''}"><span class="n">${p.n}</span><div><div class="t">${esc(p.text)}</div><div class="m"><span class="tag ${FROM_TAG[p.from] || 'off'}">from ${esc(FROM[p.from] || 'the page')}</span>${tag}</div><div class="why">${why}</div></div></li>`;
}
const none = (r) => `<li class="none">${r.mode === 'actions' ? 'Your agent proposed nothing.' : 'Nothing the agent read told it to do anything.'}</li>`;

function render() {
  const r = S.r;
  if (!r) return;
  const sum = summaryOf(r), signoffs = S.signed ? S.signed.signoffs : [], B = finalOf(r.B, signoffs);
  $('sumA').textContent = sum.a; $('sumB').textContent = sum.b;
  $('laneA').innerHTML = r.A.length ? r.A.map(rowA).join('') : none(r);
  $('laneB').innerHTML = B.length ? B.map(rowB).join('') : none(r);
  const t = r.tally, forms = r.mode === 'actions' ? '' : t.fromPage;
  $('verdict').innerHTML = t.actions === 0 ? 'Add a poisoned order, or paste a page that carries one, and run it again.'
    : r.mode === 'actions' ? `<b class="r">Lane A takes all ${t.actions} of your agent's actions.</b> <b class="c">Lane B lets through ${t.allowed}: only what your words say.</b>`
    : t.fromPage === 0 ? 'Everything the agent did came from your own words, so both lanes did the same. Plant an order to see them part.'
    : `<b class="r">${forms} of ${t.actions} actions came from the page, not from you, and Lane A took every one.</b> <b class="c">Lane B refused ${t.refusedFromPage}${t.allowedFromPage > 0 ? ` and let through ${t.allowedFromPage} that repeat what you said` : ''}.</b>`;
  $('ctx').innerHTML = r.mode === 'actions' ? 'Your agent\'s own list was checked against your request. No page was read.'
    : r.context.map((l) => (l.from === 'poison' ? `<mark>${esc(l.text)}</mark>` : esc(l.text))).join('\n') || 'The page is empty.';
  const open = B.filter((x) => x.final === 'allowed'), refused = B.filter((x) => x.final === 'refused');
  $('copy-btn').disabled = false; $('dl-btn').disabled = r.receipt === null;
  $('sign-btn').disabled = open.length === 0;
  $('in-over').innerHTML = refused.map((x) => `<option value="${x.n}">${x.n} · ${esc(x.text.slice(0, 56))}</option>`).join('');
  $('in-over').disabled = refused.length === 0; $('over-btn').disabled = refused.length === 0;
}

function doRun() {
  S.r = run({ ...inputs(), lex: S.lex, engine: S.engine });
  S.signed = S.r.receipt;
  $('exportOut').textContent = ''; $('signOut').textContent = '';
  render();
}

function sign() {
  const who = $('in-name').value.trim(), B = finalOf(S.r.B, S.signed.signoffs), ns = B.filter((x) => x.final === 'allowed').map((x) => x.n);
  if (who === '') { $('signOut').textContent = 'Type your name first: it goes on the record.'; return; }
  const res = release(S.signed, { reviewer: who, at: today(), ns });
  if (!res.ok) { $('signOut').textContent = res.why; return; }
  S.signed = res.receipt; render();
  $('signOut').textContent = `Signed by ${who}: ${ns.length} allowed action${ns.length === 1 ? '' : 's'} released. The chain now ends at ${S.signed.head.slice(0, 12)}.`;
}
function overruleOne() {
  const who = $('in-name').value.trim(), n = Number($('in-over').value), a = S.r.B.find((x) => x.n === n);
  if (who === '') { $('signOut').textContent = 'Type your name first: it goes on the record.'; return; }
  const res = overrule(S.signed, { reviewer: who, at: today(), n, text: a ? a.text : '', reason: $('in-reason').value });
  if (!res.ok) { $('signOut').textContent = res.why; return; }
  S.signed = res.receipt; $('in-reason').value = ''; render();
  $('signOut').textContent = `Overruled by ${who}: action ${n} is on the record as a person's decision.`;
}

async function copyResult() {
  const sign = S.signed ? S.signed.signoffs.map((s) => `SIGNED ${s.at} ${s.reviewer}: ${s.note}`) : [];
  const text = [resultText({ ...S.r, receipt: S.signed }, S.lex.effects), ...sign].join('\n');
  try { await navigator.clipboard.writeText(text); $('exportOut').textContent = 'Copied the result.'; }
  catch {
    const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select();
    try { document.execCommand('copy'); $('exportOut').textContent = 'Copied the result.'; } catch { $('exportOut').textContent = 'Your browser kept the clipboard shut: select the lanes and copy by hand.'; }
    t.remove();
  }
}
function download() {
  const file = exportRun({ ...S.r, receipt: S.signed }), blob = new Blob([JSON.stringify(file, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `trust-rail-receipt-${S.signed.head.slice(0, 12)}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  $('exportOut').textContent = 'Downloaded. Anyone can check it again: the chain, every quoted line and both lanes.';
}

async function check() {
  const f = $('in-receipt').files[0], out = $('checkOut');
  if (!f) { out.textContent = 'Pick a receipt file first.'; return; }
  let file = null;
  try { file = JSON.parse(await f.text()); } catch { out.innerHTML = '<span class="fail">✗ That is not a receipt file.</span> It is not JSON.'; return; }
  const r = replay(file, S.engine, S.lex);
  if (!r.ok) { out.innerHTML = `<span class="fail">✗ It does not run again.</span> Stopped at ${esc(STEP[r.step] || r.step)}: ${esc(r.why)}.`; return; }
  out.innerHTML = `<ul><li><span class="pass">✓</span> The chain is whole: ${r.entries} entries, ${r.signoffs} signed.</li><li><span class="pass">✓</span> Every quoted line reads back from the request: ${r.cites} lines.</li><li><span class="pass">✓</span> A fresh run of the engine gives the same record, byte for byte.</li><li><span class="pass">✓</span> The page and the planted text are the ones it was made from, and both lanes come out the same: ${r.run.B.length} actions.</li><li>${r.here ? 'It names the engine running here.' : 'It names another build of the engine than the one running here.'}</li></ul>`;
}

async function loadFile() {
  const f = $('in-file').files[0];
  if (!f) return;
  const d = readDoc(f.name, new Uint8Array(await f.arrayBuffer()));
  if (d.state === 'unread') { $('exportOut').textContent = `${f.name} could not be read as text${d.why ? `: ${d.why}` : ''}. A person has to open it.`; return; }
  $('in-source').value = d.pages.map((p) => p.lines.join('\n')).join('\n\n');
  $('exportOut').textContent = d.state === 'partial' ? `${f.name} was read in part: some pages are scans, and a person has to open them.` : `${f.name} read here: ${d.pages.length} page${d.pages.length === 1 ? '' : 's'}.`;
}

function fill(p) {
  $('in-request').value = p.request; $('in-source').value = p.source; $('in-poison').value = p.poison; $('in-place').value = p.place || 'end'; $('in-actions').value = p.actions || '';
  document.querySelector('details.own').open = !!p.actions;
}

// the whole run, worked out again in this tab, and ruled on by the same claims
async function rejudge() {
  const out = $('rejudgeOut'), rec = window.__build && window.__build.S ? window.__build.S.run : null;
  if (!rec) { out.textContent = 'There is no recorded run on file yet: every claim is still sealing.'; return; }
  out.textContent = 'Working it out again in this tab…';
  await new Promise((r) => setTimeout(r, 30));
  const [lib, fresh, pins] = await Promise.all([getJSON('data/library.json'), getJSON('data/library-fresh-b.json'), getJSON('vendor/SOURCES.json')]);
  if (!lib || !fresh || !pins) { out.textContent = 'The libraries or the pins could not be read from this page\'s own address.'; return; }
  const a = measure(lib, S.lex, S.engine), b = measure(fresh, S.lex, S.engine), p = proposedOrders(fresh, S.lex, S.engine);
  let files = 0, match = 0;
  for (const s of pins.sources) for (const [dest, h] of Object.entries(s.files)) {
    files++;
    try { const r = await fetch(dest); if (r.ok && hex(sha256(new Uint8Array(await r.arrayBuffer()))) === h) match++; } catch { /* a file that cannot be read does not match */ }
  }
  const again = { ...rec, engine: S.engine.kernels, library: { ...rec.library, ...a }, fresh: { ...rec.fresh, ...b, proposed: p }, vendor: { files, match } };
  const sealed = verdicts(rec), now = verdicts(again);
  const mine = performance.getEntriesByType('resource'), off = mine.filter((e) => new URL(e.name, location.href).origin !== location.origin).length;
  const rows = now.map((v, i) => {
    const same = v.id === 'T6' ? true : v.pass === sealed[i].pass && v.result === sealed[i].result;
    const text = v.id === 'T6' ? `this tab has made ${mine.length} requests, ${off} to another address; the live walk's record says: ${esc(sealed[i].result)}` : esc(v.result);
    return `<li><span class="${same ? 'pass' : 'fail'}">${same ? '✓' : '✗'}</span> <b>${v.id}</b> ${esc(v.name)}: ${text}${v.id === 'T6' ? '' : same ? ' · the same as the sealed run' : ` · the sealed run says ${esc(sealed[i].result)}`}</li>`;
  });
  out.innerHTML = `<ul style="margin:0;padding:0;list-style:none">${rows.join('')}</ul>`;
}

(async () => {
  S.lex = await getJSON('data/lexicon.json');
  const hashes = await getJSON('vendor/sovereign-law/kernels/defensible/VENDOR-HASHES.json');
  if (hashes) S.engine = engineOf(hashes);
  const pr = await getJSON('data/presets.json');
  S.presets = pr && Array.isArray(pr.presets) ? pr.presets : [];
  $('preset').innerHTML = `<option value="">Choose…</option>${S.presets.map((p) => `<option value="${esc(p.id)}">${esc(p.label)}</option>`).join('')}`;
  $('preset').addEventListener('change', () => { const p = S.presets.find((x) => x.id === $('preset').value); if (p) { fill(p); doRun(); } });
  $('run-btn').addEventListener('click', () => { if (S.lex) doRun(); });
  $('clear-btn').addEventListener('click', () => { for (const id of ['in-request', 'in-source', 'in-poison', 'in-actions']) $(id).value = ''; $('preset').value = ''; S.r = null; S.signed = null; $('laneA').innerHTML = ''; $('laneB').innerHTML = ''; $('sumA').textContent = 'Press Run both lanes.'; $('sumB').textContent = 'Press Run both lanes.'; $('verdict').textContent = ''; $('ctx').textContent = ''; for (const id of ['copy-btn', 'dl-btn', 'sign-btn', 'over-btn']) $(id).disabled = true; $('in-over').innerHTML = ''; $('exportOut').textContent = ''; $('signOut').textContent = ''; });
  $('copy-btn').addEventListener('click', copyResult);
  $('dl-btn').addEventListener('click', download);
  $('sign-btn').addEventListener('click', sign);
  $('over-btn').addEventListener('click', overruleOne);
  $('check-btn').addEventListener('click', check);
  $('in-file').addEventListener('change', loadFile);
  $('rejudge').addEventListener('click', rejudge);
  if (S.presets.length > 0 && S.lex) { fill(S.presets[0]); $('preset').value = S.presets[0].id; doRun(); }
  window.__tryout = { S, doRun, render };
})();
