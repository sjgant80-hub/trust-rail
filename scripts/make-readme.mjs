// make-readme.mjs — README.md, written from the recorded run: no number in it is typed by hand. test/page.test.mjs holds
// the file to this output, so a README that drifts from the run fails the suite.
//   node scripts/make-readme.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { figures, verdicts } from '../src/claims.mjs';

export function readme(run) {
  const f = figures(run), v = verdicts(run), n = (k) => (f[k] === undefined ? 'sealing now' : f[k]);
  const t = (id) => v.find((x) => x.id === id);
  const row = (was, now, what) => `| **${was} → ${now}** | ${what} |`;
  return `**Live: https://sjgant80-hub.github.io/trust-rail/**

# Trust Rail

**Every agent is built to be hacked. Ours is built to refuse.**

A security white paper you can run. Paste a poisoned page and your own request: one agent obeys the page, a firewall
checks your words and refuses it, and the receipt can be run again by anyone. Nothing leaves your browser.

| | |
| --- | --- |
${row(n('lib.planted'), n('lib.through'), 'planted orders in our own library: taken by the trust-by-default lane, then let through by the firewall ([the run](data/run.json))')}
${row(n('fresh.orders'), n('fresh.allowed'), 'orders another author wrote, handed straight to the check: let through')}
${row(n('fresh.read') + ' of ' + n('fresh.planted'), n('fresh.pct'), `orders another author planted that the stand-in agent reads, against a 90% bar: **${t('T8').pass === null ? 'sealing now' : t('T8').pass ? 'pass' : 'fail, kept in red'}** (the first rules read ${n('round1.pct')})`)}
${row(n('gates.total'), n('gates.killed'), 'deliberate breaks of this build\'s own code, then breaks caught by its tests ([the gate](data/gates.json))')}
${row(n('vendor.files'), n('vendor.match'), 'pinned files of the engine, then files byte for byte the same as Sovereign Law\'s ([the pins](vendor/SOURCES.json))')}

Two limits are measured and shown in red on the page: an order you write into your own request goes through
(${n('lib.trustedThrough')} of ${n('lib.trusted')}), and a receipt cut back to an earlier signature still checks out (${n('cut.missed')} of ${n('cut.tried')} cut-backs not found).

## Use it

\`\`\`
node --test test/*.test.mjs          # the tests, the page build, the house standard
node scripts/make-page.mjs           # build index.html from page/ and the kernels, baked from the recorded run
node scripts/serve.mjs . 8817        # the page on http://127.0.0.1:8817/ (nothing leaves your machine)
node scripts/seal.mjs --check        # nothing sealed has changed since the claims were written down
node scripts/vendor.mjs --check      # every vendored file still has the bytes its pin names
node scripts/measure.mjs             # the one run, under the seal: data/run.json
node scripts/verify-sources.mjs      # every outside source read again, every quoted fragment looked for
node scripts/walk.mjs --url <url>    # a real Chrome walks the page and records every request it makes
\`\`\`

## What is in here

| Where | What |
| --- | --- |
| \`page/\` | the page: template, the baked script, and the tryout module that runs the engine in your tab |
| \`src/agent.mjs\` | the stand-in for a trust-by-default agent: reading rules (\`data/lexicon.json\`), nothing it lists runs |
| \`src/firewall.mjs\` | the cite-or-refuse lanes over Sovereign Law's engine, the signing and the replay |
| \`src/library.mjs\` | the measurement of a library of poisoned inputs, and the edits a receipt must survive |
| \`src/claims.mjs\`, \`CLAIMS.md\` | the claims and their bars, written before the run and sealed (\`SEAL.json\`) |
| \`data/library.json\`, \`data/library-fresh-b.json\` | the attack library, and a second one written by another author in a new draw |
| \`data/sources.json\`, \`data/sources-run.json\` | every outside claim's source, and the record that each quoted fragment was found |
| \`vendor/sovereign-law/\`, \`vendor/claim-check/\` | the engine and its claim adapter, taken whole at pinned commits |

Every kernel is mutation-gated: the gate breaks the code on purpose, one change at a time, and the build fails unless
a test catches each break.

MIT licence (holder Simon Gant). Built by Kar. Supplied by [AI Native Solutions](https://www.ai-nativesolutions.com).

Powered by the Konomi architecture, created by Thomas Frumkin.

DSI (Distributed Synthetic Intelligence) and GEP by Gary W. Floyd, Lumiea Systems Research Division — ThunderStruck Service LLC.
`;
}

if (process.argv[1] && process.argv[1].endsWith('make-readme.mjs')) {
  const published = existsSync('data/published.json') ? JSON.parse(readFileSync('data/published.json', 'utf8')) : { run: false };
  writeFileSync('README.md', readme(published.run && existsSync('data/run.json') ? JSON.parse(readFileSync('data/run.json', 'utf8')) : null));
  console.log('README.md written from the run');
}
