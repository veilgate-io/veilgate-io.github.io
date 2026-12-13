"""Set strings in src/i18n/<locale>.mjs:  python tools/set-strings.py updates.json
updates.json = { "<locale>": { "<key>": "<text>", ... }, ... }. A new key is added after the key
named in "@after:<key>" (or appended)."""
import json, os, re, sys
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'i18n')
updates = json.load(open(sys.argv[1], encoding='utf-8'))
for locale, pairs in updates.items():
    path = os.path.join(root, locale + '.mjs')
    lines = open(path, encoding='utf-8').read().split('\n')
    def find(key):
        pat = re.compile(r"""^\s*['"]%s['"]\s*:""" % re.escape(key))
        return next((i for i, l in enumerate(lines) if pat.match(l)), None)
    for key, text in pairs.items():
        if key.startswith('@after:'):
            continue
        line = '  %s: %s,' % (json.dumps(key), json.dumps(text, ensure_ascii=False))
        i = find(key)
        if i is not None:
            lines[i] = line
        else:
            anchor = find(pairs.get('@after:' + key, ''))
            lines.insert(anchor + 1 if anchor is not None else len(lines) - 2, line)
    open(path, 'w', encoding='utf-8', newline='\n').write('\n'.join(lines))
    print(locale, len([k for k in pairs if not k.startswith('@')]), 'strings set')
