"""Replay the pinned Migration Map browser test between two local servers."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile

from ports import PINS, ROOT


def instrument(source):
    def replace(old, new):
        nonlocal source
        if source.count(old) != 1:
            raise ValueError(f'Review the upstream test before replacing {old}')
        source = source.replace(old, new)

    replace('import { loadPlaywright } from "../scripts/lib/playwright.mjs";',
            '''import { createRequire } from 'node:module';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
const loadPlaywright = () => createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE);
const folder = process.env.OUTPUT;
const run = process.env.PASS;
const previous = run === 'reverse' ? 'port' : 'original';
const artifact = (pass, width, name) => join(folder, pass + '-' + width + '-' + name);
const cross = (width, name, input) => run === 'original' ? input :
  readFileSync(artifact(previous, width, name));''')
    # Two fixed viewport/engine pairs keep the filenames unique.
    first = source.index('  [chromium, 320, "dark", 2],')
    end = source.index(']) {', first)
    source = source[:first] + source[end:]
    replace('return readFileSync(await file.path(), "utf8");',
            '''const nameKey = saves + '-' + name;
      const bytes = readFileSync(await file.path());
      if (run !== 'original')
        assert.deepEqual(bytes, readFileSync(artifact(previous, width, nameKey)), nameKey);
      writeFileSync(artifact(run, width, nameKey), bytes);
      return bytes.toString('utf8');''')
    replace('await upload("plan.json", saved);',
            'await upload("plan.json", cross(width, "2-plan", saved));')
    replace('await upload("static.json", staticText);',
            'await upload("static.json", cross(width, "19-plan", staticText));')
    replace('assert.equal(requests.length, baseline);',
            'assert.equal(requests.length, baseline); assert.equal(saves, 21);')
    return source


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--original', type=Path, default=ROOT.parent / 'app-composer-migration-map')
    parser.add_argument('--playwright', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    pin = PINS['migration-map']
    dist = args.original / 'dist'
    build = json.loads((dist / 'build.json').read_text())
    if build['source'] != pin:
        raise ValueError('Rebuild the original from ' + pin)
    origin = 'http://127.0.0.1:19635'
    preview = 'http://127.0.0.1:19636'
    from urllib.request import urlopen
    for name, digest in build['sha256'].items():
        if name.startswith('migration-map/'):
            with urlopen(origin + '/' + name, timeout=5) as response:
                if hashlib.sha256(response.read()).hexdigest() != digest:
                    raise ValueError('Original asset does not match build ' + name)
    source = subprocess.check_output(['git', '-C', args.original, 'show',
                                      pin + ':tests/migration-map.browser.mjs'], text=True)
    args.output.mkdir(mode=0o700)
    with tempfile.TemporaryDirectory() as tmp:
        test = Path(tmp) / 'compare.mjs'
        test.write_text(instrument(source))
        import os
        for label, base in [('original', origin), ('port', preview), ('reverse', origin)]:
            print(label, base, flush=True)
            env = dict(os.environ, OUTPUT=str(args.output.resolve()), PASS=label,
                       PLAYWRIGHT_MODULE=str(args.playwright.resolve(strict=True)))
            env.pop('REVIEW', None)
            subprocess.run(['node', test, base], env=env, check=True)


if __name__ == '__main__':
    main()
