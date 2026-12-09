import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { isVisibleChangelogEntry } from './schema-changes.mjs';

const ROOT = process.cwd();
const SITE = resolve(ROOT, 'site');
const BASE_PATH = (process.env.PAGES_BASE_PATH ?? '/restaurant-api-docs').replace(/\/+$/, '');
const ENVIRONMENTS = ['testing', 'production'];

const escapeHtml = (value) => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;');

const sharedStyle = `
  :root { color-scheme: light; font-family: system-ui, sans-serif; color: #172033; background: #f5f7fb; }
  * { box-sizing: border-box; }
  body { margin: 0; }
  header { background: #10233f; color: white; padding: 1rem max(1.25rem, calc((100% - 1040px) / 2)); }
  header a { color: white; margin-right: 1.25rem; text-decoration: none; }
  main { max-width: 1040px; margin: 3rem auto; padding: 0 1.25rem; }
  h1 { font-size: clamp(2rem, 5vw, 3.25rem); }
  .cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 1rem; }
  .card, .entry { display: block; padding: 1.25rem; border: 1px solid #dce3ee; border-radius: 12px; background: white; }
  .card { color: inherit; text-decoration: none; }
  .card:hover { border-color: #3269b3; }
  .muted { color: #526178; line-height: 1.6; }
  .entry { margin: 1rem 0; }
  .entry h2 { font-size: 1.15rem; margin: .25rem 0; }
  .badge { display: inline-block; border-radius: 999px; padding: .2rem .55rem; margin-right: .4rem; background: #e6efff; color: #164b96; font-size: .75rem; font-weight: 700; }
  .badge.breaking { background: #ffe8e8; color: #a51d27; }
  .badge.updated { background: #fff0cf; color: #79500a; }
  code { background: #edf1f7; border-radius: 4px; padding: .1rem .3rem; }
  footer { max-width: 1040px; margin: 4rem auto 2rem; padding: 0 1.25rem; color: #526178; font-size: .9rem; }
  @media (max-width: 560px) { header a { margin-right: .7rem; } main { margin-top: 2rem; } }
`;

function document(title, content) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)} | Softwave Restaurant API</title>
  <style>${sharedStyle}</style>
</head>
<body>
  <header>
    <nav aria-label="Main navigation">
      <a href="${BASE_PATH}/">Home</a>
      <a href="${BASE_PATH}/testing/">Testing API</a>
      <a href="${BASE_PATH}/production/">Production API</a>
      <a href="${BASE_PATH}/changelog/">Changelog</a>
      <a href="${BASE_PATH}/guide/">Guides</a>
    </nav>
  </header>
  <main>${content}</main>
  <footer>Softwave Restaurant API documentation. API schema descriptions are published publicly.</footer>
</body>
</html>
`;
}

await mkdir(resolve(SITE, 'changelog'), { recursive: true });
await mkdir(resolve(SITE, 'guide'), { recursive: true });

await writeFile(resolve(SITE, 'index.html'), document('API Documentation', `
  <h1>Restaurant API documentation</h1>
  <p class="muted">Choose an environment to explore its GraphQL API reference. Testing and Production schemas and change histories are maintained independently.</p>
  <section class="cards" aria-label="API environments">
    <a class="card" href="${BASE_PATH}/testing/"><h2>Testing API</h2><p class="muted">Explore the Testing environment schema and operations.</p></a>
    <a class="card" href="${BASE_PATH}/production/"><h2>Production API</h2><p class="muted">Explore the Production environment schema and operations.</p></a>
  </section>
  <h2>Start here</h2>
  <p><a href="${BASE_PATH}/guide/">Getting Started and Authentication guides</a> · <a href="${BASE_PATH}/changelog/">Recent schema changes</a></p>
`));

const changelogSections = [];
for (const environment of ENVIRONMENTS) {
  let data;
  try {
    data = JSON.parse(await readFile(resolve(ROOT, `changelog/${environment}.json`), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    data = { entries: [] };
  }
  const entries = (data.entries ?? []).filter((entry) => isVisibleChangelogEntry(entry));
  const content = entries.length
    ? entries.map((entry) => {
      const badgeClass = entry.badge === 'BREAKING' ? 'breaking' : entry.badge === 'UPDATED' ? 'updated' : '';
      return `<article class="entry">
        <span class="badge ${badgeClass}">${escapeHtml(entry.badge)}</span>
        <span class="badge">${escapeHtml(entry.category)}</span>
        <h2>${escapeHtml(entry.name)}</h2>
        <p>${escapeHtml(entry.description)}</p>
        <p class="muted">First published <time datetime="${escapeHtml(entry.firstPublishedAt)}">${escapeHtml(new Date(entry.firstPublishedAt).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }))} UTC</time></p>
      </article>`;
    }).join('\n')
    : '<p class="muted">No recent changes. Breaking changes remain listed here.</p>';
  changelogSections.push(`<section><h2>${environment === 'testing' ? 'Testing' : 'Production'}</h2>${content}</section>`);
}

await writeFile(resolve(SITE, 'changelog/index.html'), document('Changelog', `
  <h1>Schema changelog</h1>
  <p class="muted">NEW and UPDATED entries are shown for seven days from first publication in that environment. BREAKING entries remain available in the history.</p>
  ${changelogSections.join('\n')}
`));

await writeFile(resolve(SITE, 'guide/index.html'), document('Getting Started and Authentication', `
  <h1>Getting Started</h1>
  <p class="muted">Use the Testing reference while developing, then verify integrations against Production. Each reference documents the schema available in its own environment.</p>
  <ol>
    <li>Choose <a href="${BASE_PATH}/testing/">Testing API</a> or <a href="${BASE_PATH}/production/">Production API</a>.</li>
    <li>Use the reference search and navigation to find an operation, its arguments, and return types.</li>
    <li>Send a GraphQL POST request to the endpoint supplied for your account and environment.</li>
  </ol>
  <h2>Authentication</h2>
  <p>When access is protected, include the API token in the HTTP Authorization header. Obtain credentials through your approved Softwave channel; never put tokens in browser code, source control, or support requests.</p>
  <pre><code>Authorization: Bearer &lt;YOUR_TOKEN&gt;
Content-Type: application/json</code></pre>
  <p>For example, send a JSON body containing <code>query</code> and, when needed, <code>variables</code>. Use environment-specific credentials and keep Production credentials private.</p>
`));

console.log(`Built Pages site with base path "${BASE_PATH || '/'}".`);
