// Checks the translations against English:  node tools/check-i18n.mjs
//
//   - every locale file has exactly the keys of en.mjs, and no empty text
//   - code (<code>…</code>), link targets and %LINK% names are the same as in English, so nothing
//     that must stay untranslated was translated or dropped
//   - every {{key}} used by a page or by build.mjs exists, and every key is used somewhere
//
// Exits with status 1 when something is wrong.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'src', 'i18n');
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });

const locales = {};
for (const file of readdirSync(dir).filter((f) => f.endsWith('.mjs')).sort()) {
  locales[basename(file, '.mjs')] = (await import(pathToFileURL(join(dir, file)).href)).default;
}
const en = locales.en;
if (!en) { console.error('src/i18n/en.mjs is missing'); process.exit(1); }

const problems = [];
const fixed = (text) => [
  ...[...text.matchAll(/<code>(.*?)<\/code>/g)].map((m) => `code ${m[1]}`),
  ...[...text.matchAll(/href="([^"]*)"/g)].map((m) => `link ${m[1]}`),
  ...[...text.matchAll(/%[A-Z]+%/g)].map((m) => `link ${m[0]}`),
].sort();

for (const [id, strings] of Object.entries(locales)) {
  const lacking = Object.keys(en).filter((k) => !(k in strings));
  const extra = Object.keys(strings).filter((k) => !(k in en));
  if (lacking.length) problems.push(`${id}: missing ${lacking.join(', ')}`);
  if (extra.length) problems.push(`${id}: not in en.mjs: ${extra.join(', ')}`);
  for (const [key, text] of Object.entries(strings)) {
    if (typeof text !== 'string' || !text.trim()) { problems.push(`${id}: ${key} is empty`); continue; }
    if (id === 'en' || !(key in en)) continue;
    const want = fixed(en[key]);
    const have = fixed(text);
    if (want.join('\n') !== have.join('\n')) {
      const gone = want.filter((x) => !have.includes(x));
      const added = have.filter((x) => !want.includes(x));
      problems.push(`${id}: ${key} differs from English in code or links${gone.length ? `; lacks ${gone.join(' | ')}` : ''}${added.length ? `; adds ${added.join(' | ')}` : ''}${!gone.length && !added.length ? ' (count)' : ''}`);
    }
  }
}

const used = new Set();
for (const file of [...walk(join(root, 'src', 'pages')), join(root, 'build.mjs')]) {
  for (const m of readFileSync(file, 'utf8').matchAll(/\{\{([\w.-]+)\}\}/g)) used.add(m[1]);
}
// build.mjs asks for the description of each page by its id
for (const file of walk(join(root, 'src', 'pages'))) {
  const id = readFileSync(file, 'utf8').match(/^<!--\s*id:\s*([\w-]+)/)?.[1];
  if (id) used.add(`meta.${id}.desc`);
}
used.delete('key');   // the word in the comment at the top of build.mjs
for (const key of used) if (!(key in en)) problems.push(`en: ${key} is used by a page but not defined`);
for (const key of Object.keys(en)) if (!used.has(key)) problems.push(`en: ${key} is not used by any page`);

const counts = Object.entries(locales).map(([id, s]) => `${id} ${Object.keys(s).length}`).join(', ');
if (problems.length) {
  console.error(problems.join('\n'));
  console.error(`\n${problems.length} problem(s). Keys per locale: ${counts}`);
  process.exit(1);
}
console.log(`i18n ok: ${Object.keys(locales).length} locales, ${Object.keys(en).length} keys each (${counts})`);
