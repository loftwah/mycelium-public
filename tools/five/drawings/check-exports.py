"""Check the bound example downloads for embedded assets and external references."""
from pathlib import Path
import base64
import re
import struct
import sys
import xml.etree.ElementTree as ET

for arg in sys.argv[1:]:
    svg = Path(arg)
    root = ET.parse(svg).getroot()
    png = svg.with_suffix('.png').read_bytes()
    assert png[:8] == b'\x89PNG\r\n\x1a\n'
    w, h = struct.unpack('>II', png[16:24])
    assert abs(w - 2 * float(root.attrib['width'])) <= 2
    assert abs(h - 2 * float(root.attrib['height'])) <= 2
    refs = [v for e in root.iter() for k, v in e.attrib.items() if k.split('}')[-1] in ('href','src')]
    refs += [s.strip().strip('''"' ''') for s in re.findall(r'url\(([^)]+)\)', svg.read_text())]
    assert all(s.startswith(('data:', '#')) for s in refs)
    for kind, signature in [('font/woff2', b'wOF2'), ('image/png', png[:8])]:
        assets = [s.split(',',1)[1] for s in refs if s.startswith('data:'+kind+';base64,')]
        assert assets and all(base64.b64decode(value).startswith(signature) for value in assets)
    print(svg.name, 'PASS', w, h, 'embedded font and image, local references')
if len(sys.argv) < 2:
    raise SystemExit('Pass the downloaded SVG paths with PNG siblings.')
