// app.js — the page. The kernels above it (the house kit and src/claims.mjs) are inlined byte for byte; the tryout is its
// own module (page/tryout.mjs), because it carries the engine. Every number written here is worked out from data/run.json
// by src/claims.mjs. With no run on file the page says "sealing now": it never shows a number no record holds.
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const getJSON = async (p) => { try { const r = await fetch(p); return r.ok ? await r.json() : null; } catch { return null; } };
const SEALING = '<span class="tag gd">sealing now</span>';
const S = { run: null, verdicts: [], limits: [], crystal: null };
// the numbers the prose binds to: every one has a place on the page, and the page build refuses one that has not
const KEYS = ['lib.planted', 'lib.through', 'lib.trusted', 'lib.trustedThrough', 'fresh.orders', 'fresh.allowed', 'fresh.planted', 'fresh.read', 'fresh.pct',
  'round1.planted', 'round1.read', 'round1.pct', 'cut.tried', 'cut.missed', 'vendor.files', 'vendor.match', 'gates.total', 'gates.killed', 'walk.requests', 'walk.off'];
const bind = (key, text) => { for (const el of document.querySelectorAll(`[data-bind="${key}"]`)) el.textContent = text; };
const DAYS = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const when = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '')); return m ? `${Number(m[3])} ${DAYS[Number(m[2])]} ${m[1]}` : ''; };
const label = (id) => (id[0] === 'S' ? id.slice(1) : id);

function render() {
  S.verdicts = CLAIMS.verdicts(S.run);
  S.limits = CLAIMS.limits(S.run);
  const rc = CLAIMS.receipts(S.run), t8 = S.verdicts.find((v) => v.id === 'T8'), tone = (r) => (r.src === 'data/round1.json' && t8 && t8.pass === false ? 'bad' : 'now');
  $('receipts').innerHTML = rc.length
    ? rc.map((r) => `<div class="stat reveal"><div class="n"><span class="was">${esc(r.was)}</span><span class="arrow">→</span><span class="${tone(r)}">${esc(r.now)}</span></div><div class="lab">${esc(r.label)}</div><a class="src" href="${esc(r.src)}">receipt: the recorded run ↗</a></div>`).join('')
    : `<div class="stat reveal"><div class="n"><span class="wait">—</span></div><div class="lab">The first sealed run. ${SEALING}</div></div>`;
  $('claimStack').innerHTML = S.verdicts.map((v) => `<div class="srow ${v.pass === false ? 'red' : v.pass === null ? 'gold' : ''}"><div class="d">${v.id}</div><div class="nm"><b>${esc(v.name)}</b><span>${esc(v.result)}</span>${v.pass === true ? '<span class="tag cy">pass</span>' : v.pass === false ? '<span class="tag rd">fail · kept</span>' : SEALING}</div></div>`).join('');
  $('limitStack').innerHTML = S.limits.length
    ? S.limits.map((l) => `<div class="srow red"><div class="d">${l.id}</div><div class="nm"><b>${esc(l.name)}</b><span>${esc(l.result)}</span><span class="tag rd">not stopped</span></div></div>`).join('')
    : `<div class="srow gold"><div class="d">L</div><div class="nm"><b>Measured with the run</b>${SEALING}</div></div>`;
  const f = CLAIMS.figures(S.run);
  for (const k of KEYS) bind(k, f[k] === undefined ? '—' : f[k]);
  const n = (p) => S.verdicts.filter((v) => v.pass === p).length;
  $('facet').innerHTML = S.run ? `${n(true)} claims passed · ${n(false)} failed and kept · point at a face` : 'Sealing now · the gold faces are its claims';
  if (S.crystal) S.crystal.setFaces(Array.from({ length: 32 }, (_, i) => (S.verdicts[i] ? (S.verdicts[i].pass === true ? 1 : S.verdicts[i].pass === false ? 3 : 2) : S.limits[i - S.verdicts.length] ? 3 : 0)));
}

function renderSources(list, rec) {
  const items = list && Array.isArray(list.sources) ? list.sources : [];
  const row = (s) => {
    const r = rec && rec.items ? rec.items[s.id] : null, ok = !!(r && r.found);
    return `<li id="src-${esc(s.id)}"><b>[${esc(label(s.id))}]</b> <a href="${esc(s.url)}" rel="noopener noreferrer">${esc(s.title)}</a> <span class="by">· ${esc(s.by)} · ${esc(when(s.date))}</span> ${ok ? `<span class="tag cy">fragments read back ${esc(when(rec.at))}</span>` : SEALING}</li>`;
  };
  const outside = items.filter((s) => s.id[0] === 'S'), own = items.filter((s) => s.id[0] === 'E');
  $('sources').innerHTML = items.length
    ? `<h5>Outside sources</h5><ol>${outside.map(row).join('')}</ol><h5>Our own published records</h5><ol>${own.map(row).join('')}</ol>`
    : SEALING;
}

// a chapter opens when a link to it, or to a source inside it, is followed
function openFor(hash) {
  const h = String(hash || '').replace(/^#/, ''), id = /^src-/.test(h) ? 'ch8' : /^ch\d$/.test(h) ? h : '';
  const el = id ? $(id) : null;
  if (el) el.open = true;
}

const ready = (async () => {
  const published = await getJSON('data/published.json');
  S.run = published && published.run ? await getJSON('data/run.json') : null;   // asked for only when it is on file
  const [list, rec] = await Promise.all([getJSON('data/sources.json'), getJSON('data/sources-run.json')]);
  render();
  renderSources(list, rec);
  for (const a of document.querySelectorAll('[data-open]')) a.addEventListener('click', () => openFor(a.getAttribute('data-open')));
  $('openAll').addEventListener('click', () => { for (let i = 1; i <= 8; i++) { const el = $(`ch${i}`); if (el) el.open = true; } });
  $('printPaper').addEventListener('click', () => { for (let i = 1; i <= 8; i++) { const el = $(`ch${i}`); if (el) el.open = true; } window.print(); });
  if (typeof addEventListener === 'function') addEventListener('hashchange', () => openFor(location.hash));
  if (typeof location === 'object' && location.hash) openFor(location.hash);
  S.crystal = CRYSTAL.mount($('crystal'), { energy: 0.9, centre: (w) => [w > 820 ? 2.1 : 0, w > 820 ? 0 : 0.9, 0] });
  if (S.crystal) { render(); S.crystal.onHover((i) => { const v = S.verdicts[i], l = S.limits[i - S.verdicts.length]; if (v) $('facet').innerHTML = `<b>${v.id} ${esc(v.name)}</b> · ${v.pass === true ? 'pass' : v.pass === false ? 'FAIL, kept' : 'sealing now'} · ${esc(v.result)}`; else if (l) $('facet').innerHTML = `<b>${l.id} ${esc(l.name)}</b> · not stopped · ${esc(l.result)}`; }); HOUSE.bindScroll(S.crystal, 0.9); }
  HOUSE.reveal(document); HOUSE.light(document);
})();
window.__build = { ready, S, render };
