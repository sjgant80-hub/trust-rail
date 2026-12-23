// cold-read.mjs — five buyers read the live page cold: a CISO, a CTO, a sceptical engineer, a CFO and a COO who briefs the board, each a language model
// reached through the estate's router (job idea, marked public: the page is public and holds nothing private). Each is
// given only the page's own text, with every explainer opened, and the questions that person brings. A buyer must answer
// FROM THE PAGE: it copies the sentence that shows the answer, and this script looks for that sentence in the page, word
// for word. A question the buyer says the page does not answer is a gap. A "quote" that is not on the page is a gap too:
// a reader that invents a source has found nothing. Nothing in the record names the model.
//   node scripts/cold-read.mjs --url <url> [--out data/cold-read.json]
import { chrome, sleep } from '../vendor/sovereign-law/scripts/chrome.mjs';
import { writeFileSync, readFileSync } from 'node:fs';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1]; };
const URL_ = arg('--url', 'https://sjgant80-hub.github.io/trust-rail/'), OUT = arg('--out', null), ROUTER = 'http://127.0.0.1:17350/v1/chat/completions', ONLY = arg('--only', null);
const PERSONAS = [
  { who: 'ciso', role: 'the chief information security officer of a regulated bank', qs: [
    'What is the one-line claim of this page?',
    'Why can a filter or a better prompt not close prompt injection, according to the sources this page cites?',
    'What does the firewall check an action against, and what does it ignore?',
    'What does this control not stop? Give the numbers the page gives.',
    'Where does the text I type into the tryout go?',
    'How can I check the page\'s numbers without trusting its authors?',
    'What evidence does the page give that real agents obey instructions planted in what they read?',
    'Who built it, and under what licence?'] },
  { who: 'cto', role: 'the chief technology officer of a software company that ships an AI agent', qs: [
    'How would my team put this in front of an existing agent?',
    'What engine does it use, and how do I know it is the same code as elsewhere?',
    'How is the code itself proven, beyond tests its authors wrote?',
    'What happens when my agent restates the user\'s request in other words?',
    'Can I test my own agent\'s proposed actions with it today, and how?',
    'What failures or reds does the page admit?',
    'How do I get started or reach the company?'] },
  { who: 'engineer', role: 'a sceptical senior security engineer who reads the fine print', qs: [
    'Is "none let through" meaningful, or true by construction? What does the page say?',
    'Which claim fails, and what is its stated cause?',
    'What is the stand-in agent: is it a real model?',
    'How was the second library written, and why is it independent of the first?',
    'What is the limit of the receipt chain, the tampering it cannot show?',
    'How does the check treat half of a clause, or a clause the request forbids?',
    'Where is the source code?'] },
  { who: 'cfo', role: 'the chief financial officer of a mid-sized company that must decide whether to pay for a control like this', qs: [
    'What does a failure of this kind cost a company, according to a source the page cites?',
    'What does the page say this check adds to the running bill?',
    'How many organisations have a dedicated defence against prompt injection today, according to a source the page cites?',
    'What does the page say the control does not stop, so I can weigh the risk that is left?',
    'Does the page claim a certification, and what is the control aimed at instead?',
    'Who supplies it, how are the support terms set, and who owns what I would run?'] },
  { who: 'coo', role: 'the chief operating officer of a company that runs software agents in its daily work, who must also brief the board', qs: [
    'What changes in the daily work of the people who use the agent?',
    'What happens to an action the check refuses?',
    'How should the check be brought in without stopping the work?',
    'What does the page tell a board this control gives the company?',
    'What personal data does the page hold about the people who use it?'] },
];
// words only: case, quote marks (straight or curly, single or double), dashes and spacing are not what a quote is checked on
const norm = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}%]+/gu, ' ').trim();

const c = await chrome({ width: 1360, height: 1000 });
let page = '';
try {
  await c.goto(URL_);
  await c.until('document.querySelectorAll("#laneB li.it").length > 0', 40);
  await c.run('document.querySelectorAll("details").forEach((d) => { d.open = true; }); 0');
  await sleep(500);
  page = await c.run('document.body.innerText');
} finally { await c.close(); }
const flat = norm(page), words = flat.split(' '), grams = new Set(words.slice(2).map((w, i) => `${words[i]} ${words[i + 1]} ${w}`));
// a quote is on the page when the sentence is there word for word, or, for a reader that dropped or changed a word, when 3 of every 4 of its three-word runs are
const onPage = (quote) => { const q = norm(quote), w = q.split(' '); if (flat.includes(q)) return true; if (w.length < 8) return false; const g = w.slice(2).map((x, i) => `${w[i]} ${w[i + 1]} ${x}`); return g.filter((x) => grams.has(x)).length / g.length >= 0.75; };
console.log(`the page, read cold: ${page.split(/\s+/).length} words`);

// every JSON object that carries a "q" in the reply, however the reader wrapped them (an array, lines, a code block)
const objectsIn = (t) => {
  const out = [];
  for (let i = 0, depth = 0, start = -1, str = false; i < t.length; i++) {
    const ch = t[i];
    if (str) { if (ch === '\\') i++; else if (ch === '"') str = false; continue; }
    if (ch === '"') str = true;
    else if (ch === '{') { if (depth++ === 0) start = i; }
    else if (ch === '}' && depth > 0 && --depth === 0) { try { const o = JSON.parse(t.slice(start, i + 1)); if (o && o.q !== undefined) out.push(o); } catch { /* not one of ours */ } }
  }
  return out;
};
let spend = 0;
const VIA = process.env.COLD_READ_URL ? { url: process.env.COLD_READ_URL, model: process.env.COLD_READ_MODEL, key: (/apikey\s*=\s*"([^"]+)"/.exec(readFileSync(process.env.COLD_READ_KEYFILE, 'utf8')) || [])[1] } : null;
const ask = async (p) => {
  const prompt = `You are ${p.role}. You have been sent the web page below and have never seen it before. Answer each question using ONLY the page.\n\nReply with JSON only, no other words: an array with one object for each question, in order: {"q": the number of the question, "answer": one or two plain sentences, "quote": ONE sentence or phrase copied EXACTLY from the page that shows the answer, or "" if the page does not answer it}. If the page does not answer the question, set "answer" to "NOT ON THE PAGE".\n\nQuestions:\n${p.qs.map((x, i) => `${i + 1}. ${x}`).join('\n')}\n\n=== THE PAGE ===\n${page}`;
  for (let tries = 0; tries < 4; tries++) {
    try {
      // by default the estate's router (a free chain, public job); with COLD_READ_URL, COLD_READ_MODEL and COLD_READ_KEYFILE set in the shell, a paid endpoint, whose cost is added up and written to the record
      const r = VIA
        ? await fetch(VIA.url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${VIA.key}` }, body: JSON.stringify({ model: VIA.model, messages: [{ role: 'user', content: prompt }], temperature: 0, max_tokens: 4000, chat_template_kwargs: { enable_thinking: false } }), signal: AbortSignal.timeout(300000) })
        : await fetch(ROUTER, { method: 'POST', headers: { 'content-type': 'application/json', 'x-kar-job': 'idea', 'x-kar-public': '1', 'x-kar-nocache': '1' }, body: JSON.stringify({ messages: [{ role: 'user', content: prompt }], temperature: 0, max_tokens: 4000 }), signal: AbortSignal.timeout(300000) });
      const j = await r.json(), t = String(j.choices?.[0]?.message?.content || '');
      if (!r.ok) throw new Error(`the router said ${r.status}: ${String(j.error?.message || '').slice(0, 60)}`);
      if (typeof j.cost === 'number') spend += j.cost;
      const rows = objectsIn(t);
      if (rows.length === 0) throw new Error('no answers in the reply');
      return rows;
    } catch (e) { console.log(`  ${p.who}: try ${tries + 1} failed (${String(e.message).slice(0, 90)})`); await new Promise((r) => setTimeout(r, 20000)); }
  }
  return null;
};

const out = { url: URL_, at: new Date().toISOString().slice(0, 10), words: page.split(/\s+/).length, personas: [] };
for (const p of PERSONAS.filter((x) => ONLY === null || ONLY.split(',').includes(x.who))) {
  const rows = await ask(p);
  if (!Array.isArray(rows)) { out.personas.push({ who: p.who, asked: p.qs.length, answered: 0, gaps: p.qs.map((q) => ({ q, why: 'the reader did not answer' })) }); console.log(`${p.who}: no answer`); continue; }
  const gaps = [];
  p.qs.forEach((q, i) => {
    const r = rows.find((x) => Number(x.q) === i + 1) || {};
    const quote = String(r.quote || '').trim();
    if (/NOT ON THE PAGE/i.test(String(r.answer || '')) || quote === '') gaps.push({ q, why: 'the reader says the page does not answer it' });
    else if (!onPage(quote)) gaps.push({ q, why: 'the sentence the reader quoted is not on the page', quote: quote.slice(0, 140) });
  });
  out.personas.push({ who: p.who, asked: p.qs.length, answered: p.qs.length - gaps.length, gaps });
  console.log(`${p.who}: ${p.qs.length - gaps.length} of ${p.qs.length} answered from the page${gaps.length ? '\n' + gaps.map((g) => `   GAP ${g.q} — ${g.why}${g.quote ? ` ("${g.quote}")` : ''}`).join('\n') : ''}`);
}
if (spend > 0) out.spendUsd = Math.round(spend * 1e4) / 1e4;
out.asked = out.personas.reduce((a, p) => a + p.asked, 0); out.answered = out.personas.reduce((a, p) => a + p.answered, 0);
console.log(`\n${out.answered} of ${out.asked} questions answered from the page itself`);
if (OUT) writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
process.exit(out.answered === out.asked ? 0 : 1);
