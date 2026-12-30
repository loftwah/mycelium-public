"""Compare LDraw Save editable downloads with the bound architecture fixture."""
import json
from pathlib import Path
import sys

def scene(path):
    source = json.loads(Path(path).read_bytes())
    if source['type'] != 'excalidraw' or source['version'] != 2:
        raise ValueError('Unexpected scene format')
    for item in source['elements']:
        if item.get('boundElements') is None:
            item['boundElements'] = []
    return source['elements'], source['files']

expected, assets = scene(Path(__file__).parent / 'examples/architecture-bound.excalidraw')
if len(expected) != 45 or len(assets) != 1:
    sys.exit('Fixture changed')
if len(sys.argv) < 2:
    sys.exit('Pass one or more editable downloads to compare.')
for name in sys.argv[1:]:
    actual, files = scene(name)
    if len(actual) != len(expected):
        sys.exit(f'{name} has {len(actual)} elements. Expected 45.')
    for position, (a, b) in enumerate(zip(expected, actual)):
        if a != b:
            keys = sorted(k for k in set(a) | set(b) if k not in a or k not in b or a[k] != b[k])
            sys.exit(f'{name} element {position} differs in {keys}')
    if files != assets:
        sys.exit(f'{name} has different embedded files')
    print(f'{Path(name).name} matched all 45 elements and the embedded PNG.')
