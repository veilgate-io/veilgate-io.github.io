// Static site build. No dependencies:  node build.mjs  →  dist/
//
//   src/pages/**.html   page bodies; {{key}} is a string from src/i18n/<locale>.mjs, href="@/x" is a
//                       link inside the current locale
//   src/i18n/*.mjs      one flat { key: 'text or inline html' } object per language; a key missing
//                       from a translation falls back to English (and is reported)
//   src/assets, public  copied as they are (public/404.html gets its language links filled in)
//
// English is served at /, every other language under /<id>/. The output is plain files with
// root-absolute links, so it runs on any static host that serves the site at the root of its origin.
// SITE_URL sets the origin used in canonical links, hreflang, og:image and sitemap.xml.
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const src = join(root, 'src');
const out = join(root, 'dist');
const SITE_URL = (process.env.SITE_URL || 'https://veilgate-io.github.io').replace(/\/+$/, '');

// id = file name and URL segment, lang = BCP 47 tag. A language is built once its file exists.
const LOCALES = [
  ['en', 'en', 'English'], ['zh-CN', 'zh-Hans', '简体中文'], ['zh-TW', 'zh-Hant', '繁體中文'], ['ja', 'ja', '日本語'],
  ['ko', 'ko', '한국어'], ['tr', 'tr', 'Türkçe'], ['ru', 'ru', 'Русский'], ['vi', 'vi', 'Tiếng Việt'], ['th', 'th', 'ไทย'],
  ['de', 'de', 'Deutsch'], ['es', 'es', 'Español'], ['fr', 'fr', 'Français'], ['uk', 'uk', 'Українська'], ['pl', 'pl', 'Polski'],
  ['pt-BR', 'pt-BR', 'Português (Brasil)'], ['ar', 'ar', 'العربية', 'rtl'], ['fa', 'fa', 'فارسی', 'rtl'],
  ['id', 'id', 'Bahasa Indonesia'], ['it', 'it', 'Italiano'], ['el', 'el', 'Ελληνικά'], ['ml', 'ml', 'മലയാളം'],
  ['ur', 'ur-Latn', 'Roman Urdu'], ['ro', 'ro', 'Română'], ['bg', 'bg', 'Български'], ['hi', 'hi', 'हिन्दी'],
  ['nl', 'nl', 'Nederlands'], ['bn', 'bn', 'বাংলা'],
].map(([id, lang, name, dir = 'ltr']) => ({ id, lang, name, dir, base: id === 'en' ? '' : `/${id}` }));

// %NAME% in pages and strings
const LINKS = {
  ORG: 'https://github.com/veilgate-io',
  JS: 'https://github.com/veilgate-io/veilgate-js',
  JAVA: 'https://github.com/veilgate-io/veilgate-java',
  GO: 'https://github.com/veilgate-io/veilgate-go',
  SPEC: 'https://github.com/veilgate-io/spec',
  EXAMPLES: 'https://github.com/veilgate-io/examples',
};

// Docs pages in reading order: [page id, path, label, nested]. The sidebar and the previous/next
// links at the foot of each page come from this list.
const DOCS = [
  ['docs-start', '/docs/', '{{nav.start}}'],
  ['docs-client', '/docs/client/', '{{nav.client}}'],
  ['docs-servers', '/docs/servers/', '{{nav.servers}}'],
  ['docs-server-node', '/docs/servers/node/', 'Node.js', true],
  ['docs-server-nestjs', '/docs/servers/nestjs/', 'NestJS', true],
  ['docs-server-webflux', '/docs/servers/webflux/', 'Spring WebFlux', true],
  ['docs-server-servlet', '/docs/servers/servlet/', 'Spring MVC / Servlet', true],
  ['docs-server-proxy', '/docs/servers/proxy/', '{{nav.proxy}}', true],
  ['docs-env', '/docs/environments/', '{{nav.env}}'],
  ['docs-protocol', '/docs/protocol/', '{{nav.protocol}}'],
];

// Old URLs that still get visitors: [from, to]. Each becomes a small page that sends the browser on.
const REDIRECTS = [
  ['/docs/gateway/', '/docs/servers/webflux/'],
];

const CSP = "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; base-uri 'self'; form-action 'self'";

const walk = (dir) => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : [p]; });

const strings = {};
const locales = [];
for (const l of LOCALES) {
  const file = join(src, 'i18n', `${l.id}.mjs`);
  if (!existsSync(file)) continue;
  strings[l.id] = (await import(pathToFileURL(file).href)).default;
  locales.push(l);
}

const used = new Set();
const missing = [];
const fallbacks = {};
function fill(html, locale) {
  return html
    .replace(/\{\{([\w.-]+)\}\}/g, (_, key) => {
      used.add(key);
      let v = strings[locale.id][key];
      if (v === undefined) {
        v = strings.en[key];
        if (v === undefined) { missing.push(key); return `⟦${key}⟧`; }
        (fallbacks[locale.id] ||= new Set()).add(key);
      }
      return v;
    })
    .replace(/(href|action)="@\//g, `$1="${locale.base}/`)
    .replace(/%([A-Z]+)%/g, (all, name) => LINKS[name] ?? all);
}

// The mark: an arched gate with a solid leaf and a veiled leaf. Same geometry as public/favicon.svg.
let marks = 0;
const mark = () => {
  const id = `m${++marks}`;
  return `<svg class="mark" viewBox="12 8 40 48" aria-hidden="true"><clipPath id="${id}"><path d="M14 54V28a18 18 0 0 1 36 0v26z"/></clipPath><g clip-path="url(#${id})" fill="currentColor"><rect x="14" y="8" width="16.5" height="46"/><rect x="33.5" y="15" width="17" height="5"/><rect x="33.5" y="23.5" width="17" height="5"/><rect x="33.5" y="32" width="17" height="5"/><rect x="33.5" y="40.5" width="17" height="5"/><rect x="33.5" y="49" width="17" height="5"/></g></svg>`;
};

function layout(page, locale, body) {
  marks = 0;
  const url = (l) => `${l.base}${page.path}`;
  const alternates = locales.map((l) => `<link rel="alternate" hreflang="${l.lang}" href="${SITE_URL}${url(l)}">`).join('\n  ');
  const langs = locales.map((l) => `<a href="${url(l)}" lang="${l.lang}" dir="${l.dir}"${l === locale ? ' aria-current="true"' : ''}>${l.name}</a>`).join('');
  let main;
  let title = '{{meta.home.title}}';
  if (page.layout === 'docs') {
    // the browser title is the page heading
    const h1 = body.match(/<h1>([\s\S]*?)<\/h1>/);
    if (!h1) throw new Error(`${page.id}: a docs page needs an <h1>`);
    title = `${h1[1].replace(/<[^>]+>/g, '')} — Veilgate`;
    // number the h2 headings and build the "on this page" list from them
    const toc = [];
    body = body.replace(/<h2>([\s\S]*?)<\/h2>/g, (_, inner) => { toc.push(inner.replace(/<[^>]+>/g, '')); return `<h2 id="s${toc.length}">${inner}</h2>`; });
    const at = DOCS.findIndex(([id]) => id === page.id);
    if (at < 0) throw new Error(`${page.id}: add the page to DOCS in build.mjs`);
    const step = (entry, text) => (entry ? `<a href="@${entry[1]}">${text(entry[2])}</a>` : '<span></span>');
    body += `\n<div class="next">${step(DOCS[at - 1], (t) => `← ${t}`)}${step(DOCS[at + 1], (t) => `${t} →`)}</div>`;
    const sidebar = `<aside class="sidebar"><nav aria-label="{{nav.docs}}">${DOCS.map(([id, path, label, nested]) => `<a href="@${path}"${nested ? ' class="sub"' : ''}${id === page.id ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav></aside>`;
    const aside = `<aside class="toc"><nav aria-label="{{toc.title}}"><div class="toctitle">{{toc.title}}</div>${toc.map((t, i) => `<a href="#s${i + 1}">${t}</a>`).join('')}</nav></aside>`;
    main = `<div class="docs wrap">${sidebar}<main class="prose">${body}</main>${aside}</div>`;
  } else {
    main = `<main>${body}</main>`;
  }
  return fill(`<!doctype html>
<html lang="${locale.lang}" dir="${locale.dir}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="${CSP}">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <title>${title}</title>
  <meta name="description" content="{{meta.${page.id}.desc}}">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="{{meta.${page.id}.desc}}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${SITE_URL}${url(locale)}">
  <meta property="og:image" content="${SITE_URL}/og.png">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="theme-color" content="#0b0b0c">
  <link rel="canonical" href="${SITE_URL}${url(locale)}">
  ${alternates}
  <link rel="alternate" hreflang="x-default" href="${SITE_URL}${page.path}">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="manifest" href="/site.webmanifest">
  <link rel="stylesheet" href="/assets/styles.css">
  <script src="/assets/main.js" defer></script>
</head>
<body class="${page.layout}-page">
<a class="skip" href="#content">{{nav.skip}}</a>
<header class="top">
  <div class="wrap bar">
    <a class="brand" href="@/">${mark()}<span>Veilgate</span></a>
    <nav class="links" aria-label="{{nav.main}}">
      <a href="@/docs/">{{nav.docs}}</a>
      <a href="@/docs/client/">{{nav.client}}</a>
      <a href="@/docs/servers/">{{nav.servers}}</a>
      <a href="@/docs/protocol/">{{nav.protocol}}</a>
    </nav>
    <div class="right">
      <details class="langmenu">
        <summary aria-label="{{nav.language}}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18"/></svg><span>${locale.name}</span></summary>
        <div class="langlist">${langs}</div>
      </details>
      <a class="gh" href="%ORG%">GitHub</a>
    </div>
  </div>
</header>
<div id="content">${main}</div>
<footer class="foot">
  <div class="wrap footgrid">
    <div><a class="brand" href="@/">${mark()}<span>Veilgate</span></a><p>{{foot.tagline}}</p></div>
    <div><h2>{{foot.docs}}</h2><a href="@/docs/">{{nav.start}}</a><a href="@/docs/client/">{{nav.client}}</a><a href="@/docs/servers/">{{nav.servers}}</a><a href="@/docs/environments/">{{nav.env}}</a><a href="@/docs/protocol/">{{nav.protocol}}</a></div>
    <div><h2>{{foot.source}}</h2><a href="%JS%">veilgate-js</a><a href="%JAVA%">veilgate-java</a><a href="%GO%">veilgate-go</a><a href="%SPEC%">spec</a><a href="https://www.npmjs.com/org/veilgate-io">npm</a></div>
  </div>
  <div class="wrap legal">{{foot.license}}</div>
</footer>
</body>
</html>
`, locale);
}

// A page at an old address: sends the browser to the new one and tells crawlers where it went.
const redirectPage = (locale, to) => `<!doctype html>
<html lang="${locale.lang}">
<head>
<meta charset="utf-8">
<title>Veilgate</title>
<meta name="robots" content="noindex">
<link rel="canonical" href="${SITE_URL}${locale.base}${to}">
<meta http-equiv="refresh" content="0; url=${locale.base}${to}">
</head>
<body><a href="${locale.base}${to}">${SITE_URL}${locale.base}${to}</a></body>
</html>
`;

// Empty dist/ rather than removing it, so a preview server running inside it keeps working.
mkdirSync(out, { recursive: true });
for (const entry of readdirSync(out)) rmSync(join(out, entry), { recursive: true, force: true });
cpSync(join(root, 'public'), out, { recursive: true });
cpSync(join(src, 'assets'), join(out, 'assets'), { recursive: true });

let count = 0;
const paths = [];
for (const file of walk(join(src, 'pages'))) {
  const raw = readFileSync(file, 'utf8');
  const head = raw.match(/^<!--\s*id:\s*([\w-]+)\s*;\s*layout:\s*(\w+)\s*-->/);
  if (!head) throw new Error(`${file}: first line must be <!-- id: …; layout: … -->`);
  const rel = relative(join(src, 'pages'), file).split(sep).join('/');          // docs/client.html
  const path = '/' + rel.replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '/'); // /docs/client/
  const page = { id: head[1], layout: head[2], path };
  paths.push(path);
  for (const locale of locales) {
    const target = join(out, locale.base, path, 'index.html');
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, layout(page, locale, fill(raw.slice(head[0].length).trim(), locale)));
    count++;
  }
}

for (const [from, to] of REDIRECTS) {
  if (!paths.includes(to)) throw new Error(`redirect ${from} points to ${to}, which is not a page`);
  for (const locale of locales) {
    const target = join(out, locale.base, from, 'index.html');
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, redirectPage(locale, to));
  }
}

// 404.html lists the languages that exist. It is one file for the whole site, so it stays in English.
const notFound = join(out, '404.html');
writeFileSync(notFound, readFileSync(notFound, 'utf8')
  .replace('%CSP%', CSP)
  .replace('%LANGS%', locales.map((l) => `<a href="${l.base}/" lang="${l.lang}" dir="${l.dir}">${l.name}</a>`).join('')));

writeFileSync(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.sort().flatMap((p) => locales.map((l) => `  <url><loc>${SITE_URL}${l.base}${p}</loc></url>`)).join('\n')}
</urlset>
`);
writeFileSync(join(out, 'robots.txt'), `${readFileSync(join(out, 'robots.txt'), 'utf8').trimEnd()}\nSitemap: ${SITE_URL}/sitemap.xml\n`);
// GitHub Pages: publish the files as they are, without running Jekyll over them.
writeFileSync(join(out, '.nojekyll'), '');

if (missing.length) { console.error(`strings missing from en.mjs:\n  ${[...new Set(missing)].join('\n  ')}`); process.exit(1); }
for (const [id, keys] of Object.entries(fallbacks)) console.warn(`${id}: ${keys.size} strings fall back to English: ${[...keys].slice(0, 8).join(', ')}${keys.size > 8 ? ', …' : ''}`);
for (const l of locales) {
  const unused = Object.keys(strings[l.id]).filter((k) => !used.has(k));
  if (unused.length) console.warn(`${l.id}: unused strings: ${unused.join(', ')}`);
}
console.log(`built ${count} pages in ${locales.length} languages (${locales.map((l) => l.id).join(', ')}) for ${SITE_URL} → ${relative(process.cwd(), out) || 'dist'}`);
