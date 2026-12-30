"""Regenerate Share catalogue and static files from App Composer and Woodhouse.

Run python3 recover-assets.py /path/to/app-composer /new/output after installing
the legacy builder dependencies. The output excludes the generated Astro shell.
"""
import base64
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from urllib.parse import urlsplit

HERE = Path(__file__).resolve().parent
PIN = '63098aa11c44a7efcf827f570114a760396b003e'
LIST = 'df1c8fc1835694d418cbf75ea0480842f0bd2ab6bb9040a6f476ed9d1d00a151'
STATIC = '37dfa103a62ec9e2fc93c97c12f079abc948681022053b70eeb851234b8f0b81'


def recover(root, output):
    if output.exists():
        raise FileExistsError(output)
    if subprocess.check_output(['git', '-C', root, 'rev-parse', 'HEAD']).decode().strip() != PIN:
        raise ValueError('Use an App Composer checkout at ' + PIN)
    records = json.loads(subprocess.check_output(['node', HERE / 'catalogue-source.cjs', root]))
    reviewed = json.loads((root / 'src/data/share-lettering.json').read_bytes())
    files = set(json.loads((HERE / 'shell-files.json').read_bytes()))
    for item in records:
        original = item['original']
        digest = bytes.fromhex(original.get('sha256', ''))
        review = reviewed.get(base64.b64encode(digest).decode())
        item['lettering'] = ''
        if review:
            if (review['path'] != urlsplit(original['url']).path or
                    review['href'] != '/share/artwork/' + item['assetId']):
                raise ValueError('Review lettering for ' + item['assetId'])
            item['lettering'] = review['text']
        if item['thumbnailUrl'].startswith('https://composer.loftwah.com/'):
            item['thumb'] = '.' + urlsplit(item['thumbnailUrl']).path
            files.add(item['thumb'][2:])
        if item['assetId'].startswith('composer-spin-arcade-'):
            item['full'] = '.' + urlsplit(original['url']).path
            files.add(item['full'][2:])
    data = json.dumps(records, ensure_ascii=False).encode()
    if hashlib.sha256(data).hexdigest() != LIST:
        raise ValueError('Gallery changed. Review changes and withdrawals before rebuilding.')
    public = (root / 'public').resolve()
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        staged = Path(tmp) / 'input'
        hashes = {}
        for name in sorted(files):
            path = Path(name)
            src = (public / path).resolve()
            if path.is_absolute() or '..' in path.parts or not src.is_relative_to(public):
                raise ValueError('Unexpected asset path')
            content = src.read_bytes()
            hashes[name] = hashlib.sha256(content).hexdigest()
            dest = staged / 'projects/share/bundle' / path
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(content)
        if hashlib.sha256(json.dumps(hashes, sort_keys=True).encode()).hexdigest() != STATIC:
            raise ValueError('Static files changed. Check images, lettering and source versions.')
        (staged / 'list.json').write_bytes(data)
        staged.rename(output)
    print(f'Rebuilt {len(records)} records and {len(files)} static files.')


if __name__ == '__main__':
    os.umask(0o077)
    recover(*[Path(arg).resolve() for arg in sys.argv[1:]])
