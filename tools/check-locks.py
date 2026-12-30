"""Check the dependencies used by the tests and both Oyster build lines."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def read(path):
    return json.loads((ROOT / path).read_text())


def check(path, legacy=False):
    packages = read(path)['packages']
    expected = {
        'zod': '4.6.7',
        'postcss-selector-parser': '6.1.6',
        'vite': '8.2.6',
        'semver': '7.8.6',
        'smol-toml': '1.9.1',
        '@fungi.computer/agar': '0.12.0' if legacy else '0.57.2',
        '@fungi.computer/puffball': '0.6.0' if legacy else '0.30.2',
    }
    for name, version in expected.items():
        versions = {data['version'] for key, data in packages.items()
                    if key.split('node_modules/')[-1] == name}
        if versions != {version}:
            raise ValueError(f'{path} needs review for {name}: {versions}')
    if 'htmlparser2' in packages['']['dependencies']:
        for name, data in read('package-lock.json')['packages'].items():
            if name and packages[name]['integrity'] != data['integrity']:
                raise ValueError(f'{path} does not match the source checks for {name}')


if __name__ == '__main__':
    root = read('package.json')
    if root.get('dependencies') or list(root['devDependencies']) != ['htmlparser2']:
        raise ValueError('Review new source test dependencies')
    for path in sorted(ROOT.glob('*/package-lock.json')):
        check(path)
    for name in ('apps', 'link-check'):
        check(f'tools/legacy025/{name}.lock.json', legacy=True)
