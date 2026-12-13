# Veilgate site

Source of <https://veilgate-io.github.io/>: the landing page and the documentation of
[Veilgate](https://github.com/veilgate-io), post-quantum encryption between the browser and your
server.

The site is static and the build has no dependencies. It needs Node.js 20 or later.

## Build

```sh
node build.mjs            # writes dist/
node tools/check-i18n.mjs # checks the translations against English
```

`SITE_URL` sets the origin used in canonical links, `hreflang`, `og:image`, `robots.txt` and
`sitemap.xml`. The default is `https://veilgate-io.github.io`.

```sh
SITE_URL=https://example.org node build.mjs
```

## Preview

```sh
npm run preview           # builds, then serves dist/ at http://localhost:4173
PORT=8080 node tools/preview.mjs
```

All links are root-absolute (`/docs/`, `/assets/styles.css`), so the site has to be served from the
root of its origin. Opening the files from disk does not work.

## Layout

```
build.mjs            the build: pages x languages -> dist/
src/pages/**.html    page bodies. {{key}} is a string, href="@/docs/" is a link inside the current language
src/i18n/<id>.mjs    one flat { key: 'text' } object per language
src/assets/          styles.css and main.js, copied as they are
public/              copied to the root of dist/ (icons, robots.txt, 404.html)
tools/               check-i18n.mjs, set-strings.py, preview.mjs, make-icons.py
```

English is served at `/`, every other language under `/<id>/`, for example `/ko/docs/`.

A page starts with `<!-- id: docs-client; layout: docs -->`. Its description comes from the string
`meta.<id>.desc`, and a docs page takes its browser title from its `<h1>`. Docs pages are listed in
`DOCS` in `build.mjs`; the sidebar and the previous/next links come from that list. `REDIRECTS` in
the same file keeps old addresses working: each entry becomes a small page that sends the browser
to the new address.

Strings may contain inline HTML. Text inside `<code>`, link targets and the `%JS%`, `%JAVA%`, `%GO%`,
`%SPEC%` placeholders (repository addresses, defined in `build.mjs`) must be the same in every
language; `tools/check-i18n.mjs` checks this.

## Change or add strings

Edit `src/i18n/en.mjs` and the other languages by hand, or set several strings at once:

```sh
python -I -X utf8 tools/set-strings.py updates.json
```

```json
{
  "en": { "home.cta.start": "Get started" },
  "ko": { "home.cta.start": "시작하기", "new.key": "…", "@after:new.key": "home.cta.start" }
}
```

`"@after:<key>"` names the existing key that a new key is inserted after. Run
`node tools/check-i18n.mjs` afterwards: every language must have exactly the keys of English, and
every key must be used by a page.

## Add a language

`build.mjs` already lists the languages the site is planned for (`LOCALES`: file name, BCP 47 tag,
name, direction). A language is built as soon as its file exists.

1. Copy `src/i18n/en.mjs` to `src/i18n/<id>.mjs`, using an id from `LOCALES` (add a row there for a
   language that is not listed yet; `'rtl'` as the fourth value for right-to-left scripts).
2. Translate the texts. Leave code, package names, configuration keys and link targets as they are.
3. Run `node tools/check-i18n.mjs` and `node build.mjs`.

The language menu, the `hreflang` links, the sitemap and the language list on the 404 page are
generated from the files that exist, so nothing else needs editing.

## Deploy

The site is published with GitHub Pages from the repository
[`veilgate-io/veilgate-io.github.io`](https://github.com/veilgate-io/veilgate-io.github.io).

`.github/workflows/deploy.yml` runs the translation check and the build on every pull request. On a
push to `main`, or when started by hand, it also publishes `dist/`. It needs no secrets. In the
repository settings, **Pages > Build and deployment > Source** must be set to **GitHub Actions**.

### Custom domain

1. Add `public/CNAME` containing the domain, one line, for example `veilgate.example`.
2. Set the repository variable `SITE_URL` (Settings > Secrets and variables > Actions > Variables)
   to the new origin, for example `https://veilgate.example`.
3. Enter the domain under Settings > Pages and configure DNS as GitHub describes there.

### Other static hosts

`dist/` is plain files, so any static host works as long as it serves the site at the root of its
origin and answers unknown paths with `404.html`. GitHub Pages cannot set response headers; the
Content-Security-Policy is therefore a `<meta>` tag in every page. A host that can set headers
should also send `X-Content-Type-Options: nosniff` and `X-Frame-Options: DENY`.

## License

[Apache License 2.0](./LICENSE)
