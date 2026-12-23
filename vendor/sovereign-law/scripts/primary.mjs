// primary.mjs — read a PRIMARY legal source (an official page or PDF) into plain text, in memory, so a quoted obligation can
// be checked against the words of the source itself. PDFs are read with the estate's own reader (the vendored docdec kernel,
// kernels/defensible/src/pdftext.mjs); HTML is stripped to its visible text. A host that only answers a real browser
// (EUR-Lex sits behind a browser check) is read through headless Chrome (scripts/chrome.mjs). Nothing is saved to disk.
//   readPrimary(url, { via })  → { ok, kind: 'pdf'|'html', text, sha256, bytes, pages?, why? }
//   norm(s)                    → the text folded for matching: quotes and dashes unified, whitespace collapsed, lower case
//   holds(text, quote)         → true when the folded quote appears in the folded text
import { createHash } from 'node:crypto';
import { extract } from '../kernels/defensible/src/pdftext.mjs';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const sha = (b) => createHash('sha256').update(b).digest('hex');
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '\u2013', mdash: '\u2014', lsquo: '\u2018', rsquo: '\u2019', ldquo: '\u201c', rdquo: '\u201d', hellip: '\u2026', pound: '\u00a3', sect: '\u00a7' };

export const htmlText = (html) => String(html)
  .replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|head|noscript)\b[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => { if (e[0] === '#') { const c = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(c) && c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ' '; } return ENT[e.toLowerCase()] ?? m; });

/** norm(s) → folded for matching: curly quotes straight, every dash a hyphen, soft hyphens and zero-widths gone, whitespace one space, lower case */
export const norm = (s) => String(s ?? '')
  .replace(/[\u2018\u2019\u201a\u201b\u2032`\u00b4]/g, "'").replace(/[\u201c\u201d\u201e\u201f\u2033]/g, '"')
  .replace(/[\u2010-\u2015\u2212]/g, '-').replace(/[\u00ad\u200b-\u200d\ufeff]/g, '')
  .replace(/\ufb01/g, 'fi').replace(/\ufb02/g, 'fl').replace(/\ufb00/g, 'ff').replace(/\ufb03/g, 'ffi').replace(/\ufb04/g, 'ffl')
  .replace(/-\s*\n\s*/g, '-').replace(/\s+/g, ' ').trim().toLowerCase();

/** holds(text, quote) → the folded quote is in the folded text. A PDF breaks words at line ends ("archi-" / "tectures"), so the
 *  text is also tried with a hyphen at a line end dropped; a true compound ("data-" / "protection") is covered by the first form. */
export function holds(text, quote) {
  const q = norm(quote); if (!q) return false;
  const raw = String(text ?? ''), t = norm(raw), joined = norm(raw.replace(/(\w)-[ \t]*\r?\n\s*(\w)/g, '$1$2'));
  return t.includes(q) || joined.includes(q) || t.replace(/- /g, '').includes(q.replace(/- /g, '')) || t.replace(/(\w)- (\w)/g, '$1$2').includes(q);
}

// bytes → text: a PDF through the estate's reader, anything else as HTML
function fromBytes(bytes) {
  if (!bytes || bytes.length === 0) return { ok: false, why: 'empty body' };
  const isPdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
  if (isPdf) {
    const x = extract(bytes);
    if (!x.ok) return { ok: false, why: `the PDF could not be read: ${x.why || 'unknown'}` };
    const text = x.pages.map((p) => (p.lines || []).join('\n')).join('\n');
    return { ok: text.length > 200, kind: 'pdf', text, sha256: sha(bytes), bytes: bytes.length, pages: x.pages.length, unread: x.pages.filter((p) => p.state !== 'text' && p.state !== 'empty').length };
  }
  const text = htmlText(new TextDecoder('utf-8').decode(bytes));
  return { ok: text.length > 200, kind: 'html', text, sha256: sha(bytes), bytes: bytes.length };
}

// a host that refuses anything but a browser: a real headless Chrome opens the site, then fetches the document from inside the page
async function viaChrome(url) {
  const { chrome, sleep } = await import('./chrome.mjs');
  const c = await chrome({ width: 1200, height: 900 });
  try {
    await c.send('Network.setUserAgentOverride', { userAgent: UA });
    const u = new URL(url);
    if (/\.pdf($|[?#])/i.test(u.pathname)) {
      await c.goto(`${u.origin}/`); await sleep(1500);
      const b64 = await c.run(`fetch(${JSON.stringify(url)}, { credentials: 'include' }).then((r) => r.ok ? r.arrayBuffer() : Promise.reject(new Error('HTTP ' + r.status))).then((b) => { let s = ''; const v = new Uint8Array(b); for (let i = 0; i < v.length; i += 0x8000) s += String.fromCharCode.apply(null, v.subarray(i, i + 0x8000)); return btoa(s); })`);
      return fromBytes(new Uint8Array(Buffer.from(b64, 'base64')));
    }
    await c.goto(url);
    await c.until('document.body && document.body.innerText.length > 2000', 45);
    // a long act streams in: wait until the text has stopped growing for three seconds (at most ninety)
    for (let last = -1, same = 0, i = 0; i < 90 && same < 3; i++) { const n = await c.run('document.body.innerText.length'); same = n === last ? same + 1 : 0; last = n; await sleep(1000); }
    const text = await c.run('document.body.innerText');
    return { ok: text.length > 2000, kind: 'html', text, sha256: sha(Buffer.from(text, 'utf8')), bytes: text.length };
  } finally { await c.close(); }
}

// some hosts serve curl where they refuse node's own fetch: the bytes come back on stdout, straight into memory
async function viaCurl(url) {
  const { execFileSync } = await import('node:child_process');
  try {
    const out = execFileSync('curl', ['-sL', '-A', UA, '-H', 'Accept: text/html,application/pdf,*/*', '--max-time', '90', '-w', '\n%{http_code}', url], { maxBuffer: 256 << 20 });
    const cut = out.lastIndexOf(0x0a), code = out.subarray(cut + 1).toString('latin1').trim();
    if (code !== '200') return { ok: false, why: `HTTP ${code}` };
    return fromBytes(new Uint8Array(out.subarray(0, cut)));
  } catch (e) { return { ok: false, why: `curl: ${e.message.slice(0, 120)}` }; }
}

export async function readPrimary(url, { via = 'fetch' } = {}) {
  try {
    if (via === 'chrome') return await viaChrome(url);
    if (via === 'curl') return await viaCurl(url);
    let status = 0;
    try {
      const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html,application/pdf,*/*' }, redirect: 'follow', signal: AbortSignal.timeout(60000) });
      status = r.status;
      if (r.status === 200) return fromBytes(new Uint8Array(await r.arrayBuffer()));
    } catch { /* fall through to curl */ }
    const c = await viaCurl(url);
    return c.ok ? c : { ok: false, why: `fetch HTTP ${status || 'error'}; ${c.why}` };
  } catch (e) { return { ok: false, why: e.message }; }
}

// CLI: node scripts/primary.mjs <url> [--chrome] [--grep "<regex>"] [--ctx N]
if (process.argv[1] && process.argv[1].endsWith('primary.mjs')) {
  const url = process.argv[2], via = process.argv.includes('--chrome') ? 'chrome' : 'fetch';
  const gi = process.argv.indexOf('--grep'), ci = process.argv.indexOf('--ctx');
  const r = await readPrimary(url, { via });
  if (!r.ok) { console.log('NOT READ:', r.why); process.exit(1); }
  console.log(`read ${r.kind} · ${r.bytes} bytes${r.pages ? ` · ${r.pages} pages (${r.unread} unread)` : ''} · sha256 ${r.sha256.slice(0, 16)} · ${r.text.length} chars`);
  if (gi > 0) {
    const re = new RegExp(process.argv[gi + 1], 'gi'), ctx = ci > 0 ? Number(process.argv[ci + 1]) : 300, flat = r.text.replace(/\s+/g, ' ');
    let n = 0; for (const m of flat.matchAll(re)) { if (n++ >= 8) break; console.log(`\n… ${flat.slice(Math.max(0, m.index - ctx), m.index + m[0].length + ctx)} …`); }
    if (n === 0) console.log('(no match)');
  }
}
