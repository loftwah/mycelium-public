"""Run the original projects' contract tests against the Mycelium modules."""
from pathlib import Path
from tempfile import TemporaryDirectory
import argparse
import json
import subprocess

ROOT = Path(__file__).resolve().parents[2]
PINS = {
    'migration-map': 'fac6ffe3e9bb37da58ea2d5118a278706c3e42b9',
    'launch-kit': '7a7b619303602b13ef2058cb54ba8918551b2869',
    'dock-drop': '5ec6fd4ade38bedb0ea70be9aacd06e8b16b060a',
}


def run(slug, repos, png):
    original = repos / ('app-composer-' + slug)
    pin = PINS[slug]
    git = ['git', '-C', original]
    head = subprocess.check_output([*git, 'rev-parse', 'HEAD'], text=True).strip()
    if head != pin:
        raise ValueError(f'{slug} moved to {head}. Compare against {pin} before refreshing.')
    print(slug, pin, flush=True)
    with TemporaryDirectory() as scratch:
        work = Path(scratch)
        (work / 'package.json').write_text('{"type":"module"}')

        def fixture(name):
            target = work / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(subprocess.check_output([*git, 'show', pin + ':' + name]))

        def mount(name, source):
            target = work / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.symlink_to(source.resolve(strict=True))

        # Keep test imports intact. Mount only the local modules under test.
        # Upstream TypeScript builds and Worker deployment checks run upstream.
        if slug == 'migration-map':
            fixture('tests/migration-map.test.mjs')
            fixture('scripts/check-migration-export.mjs')
            mount('public/migration-map', ROOT / slug / 'migration-map')
        elif slug == 'dock-drop':
            fixture('test/engine.test.mjs')
            mount('public/engine.js', ROOT / slug / 'engine.js')
        else:
            if json.loads((png / 'package.json').read_text())['version'] != '7.0.0':
                raise ValueError('Use pngjs 7.0.0 from the Launch Kit dev dependencies.')
            mount('node_modules/pngjs', png)
            mount('dist/modules', ROOT / slug / 'modules')
            mount('public', ROOT / slug)
            for name in ('alt', 'palette', 'favicon', 'contract'):
                fixture('tests/' + name + '.test.mjs')
            fixture('tests/fixtures/night-signal-v1.zip')
        tests = sorted(work.glob('test*/*.test.mjs'))
        subprocess.run(['node', '--test', '--test-reporter=spec',
                        '--test-skip-pattern=^(strict TypeScript output|independent public contract)',
                        *tests], cwd=work, check=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repos', type=Path, default=ROOT.parent)
    parser.add_argument('--pngjs', type=Path)
    opts = parser.parse_args()
    for app in PINS:
        run(app, opts.repos, opts.pngjs or opts.repos / 'app-composer-launch-kit/node_modules/pngjs')
