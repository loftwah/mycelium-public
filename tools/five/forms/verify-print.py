"""Compare both saved print files with the preview and the fictional original."""
import os
import sys
from pathlib import Path

import pymupdf
from pypdf import PdfReader

if not __debug__:
    raise RuntimeError("Run with assertions enabled")


def sheets(path):
    with pymupdf.open(path) as pdf:
        return [
            (page.rotation, tuple(page.rect), page.get_pixmap().digest)
            for page in pdf
        ]


fixture = Path(os.environ["PAPERWORK_FIXTURES"]) / "paperwork-lab-interactive-mixed.pdf"
source = sheets(fixture)
assert len(source) == 4 and source[2][0] == 90
assert PdfReader(fixture).get_fields()["full_name"]["/V"] == "Jordan Example"
out = Path(sys.argv[1])
results = {}
for browser in ("chromium", "webkit"):
    copies = []
    for version, name in enumerate(("Casey Example", "Riley Example")):
        path = out / f"{browser}-print{version}.pdf"
        preview = out / f"{browser}-preview{version}.pdf"
        assert path.read_bytes() == preview.read_bytes()
        assert PdfReader(path).get_fields()["full_name"]["/V"] == name
        pages = sheets(path)
        assert [p[:2] for p in pages] == [p[:2] for p in source]
        with pymupdf.open(path) as pdf:
            assert name in pdf[0].get_text()
        copies.append(pages)
    assert copies[0][0] != copies[1][0]
    assert copies[0][1:] == copies[1][1:]
    results[browser] = copies

assert results["chromium"] == results["webkit"]
print("Both versions match across browsers. Only the edited page changed.")
