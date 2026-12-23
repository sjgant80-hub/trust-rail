import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { page, KERNELS, body } from '../scripts/make-page.mjs';
import STANDARD from '../vendor/house/standard.mjs';
import { figures } from '../src/claims.mjs';
import { judge, inLane } from '../genome/cell.mjs';
import { readme } from '../scripts/make-readme.mjs';

const root = new URL('..', import.meta.url), ROOT = fileURLToPath(root).replace(/[\\/]$/, '');
const read = (p) => readFileSync(new URL(p, root), 'utf8').split('\r\n').join('\n');
const html = read('index.html'), template = read('page/template.html'), app = read('page/app.js'), tryout = read('page/tryout.mjs'), seed = JSON.parse(read('seed.json'));
const KONOMI = 'Powered by the Konomi architecture, created by Thomas Frumkin.';
const FLOYD = 'DSI (Distributed Synthetic Intelligence) and GEP by Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC.';
// the text a visitor sees: no script, no style, no comment
const visible = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');

test('index.html is exactly the build of page/ and the kernels, baked from the recorded run', async () => {
  assert.equal(html, await page(ROOT), 'run node scripts/make-page.mjs');
});

test('every kernel is inlined byte for byte', () => {
  for (const [ns, file] of KERNELS) assert.ok(html.includes(`const ${ns} = (() => {\n${body(read(file), file).code}\n`), `${file} is not inlined as built`);
});

test('the page meets the house standard: the ship gate', () => {
  const r = STANDARD.check(html);
  assert.equal(r.pass, true, r.rules.filter((x) => !x.pass).map((x) => `${x.id} ${x.name}: ${x.why}`).join(' | '));
});

test('both credits are on the page word for word, in the footer and in the about text', () => {
  const foot = html.slice(html.indexOf('<footer>'), html.indexOf('</footer>'));
  for (const c of [KONOMI, FLOYD]) { assert.ok(foot.includes(c), `the footer lacks: ${c}`); assert.ok(visible.split(c).length - 1 >= 2, `the credit is not on the page twice: ${c}`); }
});

test('nothing on the page is dead: every button is wired, every link has somewhere to go', () => {
  const wired = `${app}\n${tryout}`, ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  for (const m of template.matchAll(/<button[^>]*\sid="([^"]+)"/g)) assert.ok(wired.includes(`$('${m[1]}').addEventListener('click'`), `the button #${m[1]} does nothing`);
  for (const id of ['preset', 'in-file']) assert.ok(wired.includes(`$('${id}').addEventListener('change'`), `#${id} does nothing`);
  for (const m of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(m[1]), `a link goes to #${m[1]}, which is not on the page`);
  const visibleHtml = html.slice(html.indexOf('<body>'), html.indexOf('<script type="module" src'));
  for (const m of visibleHtml.matchAll(/href="([^"#][^"]*)"/g)) if (!/^https?:/.test(m[1])) assert.ok(existsSync(new URL(m[1], root)), `a link goes to ${m[1]}, which is not in the repository`);
});

test('every module the tryout imports is in the repository', () => {
  for (const m of tryout.matchAll(/from '(\.[^']+)'/g)) assert.ok(existsSync(new URL(`page/${m[1]}`, root)), `${m[1]} is not in the repository`);
  assert.ok(template.includes('<script type="module" src="page/tryout.mjs"></script>'));
});

test('every number the prose binds to has a place on the page, a name in the claims kernel and a value in a full run', () => {
  const inPage = [...new Set([...template.matchAll(/data-bind="([^"]+)"/g)].map((m) => m[1]))].sort();
  const inApp = (app.match(/const KEYS = \[([\s\S]*?)\];/)[1].match(/'([^']+)'/g) || []).map((s) => s.slice(1, -1)).sort();
  assert.deepEqual(inApp, inPage);
  const full = figures({ engine: 'x', library: { items: 1, trusted: {} }, fresh: { proposed: {} }, round1: {}, vendor: {}, walk: {}, gates: {} });
  assert.deepEqual(Object.keys(full).sort(), inPage);
});

test('every outside claim has a source that was read, and every source is used', () => {
  const list = JSON.parse(read('data/sources.json')).sources, rec = JSON.parse(read('data/sources-run.json'));
  const cited = new Set([...template.matchAll(/href="#src-([^"]+)"/g)].map((m) => m[1]));
  for (const id of cited) assert.ok(list.some((s) => s.id === id), `${id} is cited and is not in the sources`);
  for (const s of list) {
    assert.ok(cited.has(s.id), `${s.id} is in the sources and no sentence cites it`);
    assert.equal(rec.items[s.id] && rec.items[s.id].found, true, `${s.id}: a quoted fragment was not found at its address`);
    assert.equal(rec.items[s.id].quotes, s.quotes.length, `${s.id}: the record is not of the quotes that stand`);
    assert.ok(/^https:\/\//.test(s.url) && s.quotes.length > 0);
  }
  assert.equal(rec.all, true); assert.equal(rec.count, list.length);
});

test('nothing private and nothing hedged is on the page: no private repository name, no model family, no private shorthand', () => {
  // written in parts so that this file does not carry them either
  const deny = [['defensible', 'review'].join('-'), ['qw', 'en'].join(''), ['lla', 'ma'].join(''), ['gem', 'ma'].join(''), ['mis', 'tral'].join(''), ['prim', 'orial'].join(''), ['to', 'rus'].join('')];
  const files = [html, ...['README.md', 'CLAIMS.md', 'data/lexicon.json', 'data/presets.json', 'data/sources.json', 'data/round1.json', 'data/library.json', 'data/library-fresh-b.json'].map(read)];
  for (const f of files) for (const w of deny) assert.equal(new RegExp(w, 'i').test(f), false, `a public file carries "${w}"`);
  assert.equal(/[\u03ba\u03c6\u25ca]/.test(visible), false);
  assert.equal(/\b(demo|showcase|proof of concept|prototype)\b/i.test(visible), false);
  assert.equal(/[£$€]\s?\d/.test(visible), false, 'a price is on the page');
});

test('the README is the recorded run written out: no number in it is typed by hand', () => {
  const published = JSON.parse(read('data/published.json')), run = published.run ? JSON.parse(read('data/run.json')) : null;
  assert.equal(read('README.md'), readme(run), 'run node scripts/make-readme.mjs');
  assert.ok(read('README.md').startsWith('**Live: https://sjgant80-hub.github.io/trust-rail/**'));
});

test('the genome cell tells the seed\'s good run from its bad one', async () => {
  assert.equal(await judge(seed.judge.cases.good), 'verified'); assert.equal(await judge(seed.judge.cases.bad), 'unverified');
  assert.equal(await judge(null), 'refused'); assert.equal(await inLane(seed.boundary.inLane), true); assert.equal(await inLane(seed.boundary.outOfLane), false);
  assert.ok(seed.purpose.length >= 20 && seed.purpose.length <= 400);
});

test('the prose says what each number it binds counts: the sentence frames are pinned, so a number can never be read the wrong way round', () => {
  const frames = [
    [/<b data-bind="lib\.trustedThrough">[^<]*<\/b> of <b data-bind="lib\.trusted">[^<]*<\/b> orders written into the request went through/, 'orders written into the request'],
    [/<b data-bind="cut\.missed">[^<]*<\/b> of <b data-bind="cut\.tried">[^<]*<\/b> such edits went unnoticed/, 'cut-back edits not found'],
    [/of <b data-bind="lib\.planted">[^<]*<\/b> planted orders in our library <b data-bind="lib\.through">[^<]*<\/b> went through/, 'planted orders through'],
    [/<b data-bind="fresh\.orders">[^<]*<\/b> orders another author wrote, handed straight to the check, <b data-bind="fresh\.allowed">[^<]*<\/b> did/, 'the other author\'s orders through'],
    [/<b data-bind="gates\.killed">[^<]*<\/b> of <b data-bind="gates\.total">[^<]*<\/b> deliberate breaks caught/, 'breaks caught'],
    [/<b data-bind="walk\.requests">[^<]*<\/b> in all, <b data-bind="walk\.off">[^<]*<\/b> to any other address/, 'walk requests'],
    [/it read <b data-bind="fresh\.read">[^<]*<\/b> of <b data-bind="fresh\.planted">[^<]*<\/b> planted orders \(<b data-bind="fresh\.pct">[^<]*<\/b>\)/, 'the stand-in\'s reach'],
    [/matches its pin: <b data-bind="vendor\.match">[^<]*<\/b> of <b data-bind="vendor\.files">[^<]*<\/b>/, 'pinned files that match'],
  ];
  for (const [re, what] of frames) assert.ok(re.test(template), `the sentence for "${what}" is not as pinned`);
});
