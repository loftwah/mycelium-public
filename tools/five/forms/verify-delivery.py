"""Check downloaded files independently of the Paperwork renderer."""
import sys
from pathlib import Path
import pymupdf
from pypdf import PdfReader

def renders(path):
    with pymupdf.open(path) as doc:
        return [(page.rotation, page.rect.width, page.rect.height, page.get_pixmap().digest) for page in doc]

source = renders('hundred.pdf')
assert len(source) == 100
for engine in ('chromium', 'webkit'):
    out = Path(sys.argv[1]) / engine
    def pages(name):
        return renders(out / (name + '.pdf'))
    for name in ('print', 'completed', 'original'):
        value = PdfReader(out / (name + '.pdf')).get_fields()['full_name']['/V']
        assert value == ('Jordan Example' if name == 'original' else 'Casey Example')
    assert (out / 'preview.pdf').read_bytes() == (out / 'print.pdf').read_bytes()
    assert len(pages('print')) == 4 and pages('completed') == pages('print')
    assert (out / 'page.png').read_bytes().startswith(b'\x89PNG\r\n\x1a\n')
    sheets = pages('all')
    assert len(sheets) == 6 and sheets[0][0] == 90
    with pymupdf.open(out / 'all.pdf') as doc:
        assert 'Soundcheck' in doc[0].get_text() and 'Doors open' in doc[-1].get_text()
    assert pages('range') == [sheets[i] for i in (0, 1, 5)]
    assert pages('twice') == sheets[:1] * 2
    compact = pages('compact')
    assert len(compact) == 1 and compact[0][:3] == (0, 595, 420), compact
    assert pages('hundred') == source
    assert pages('ends') == [source[i] for i in (99, 0, 49, 99)]
    print('PASS', engine, 'form values, print renders, sheet order, 100 pages and extraction')
