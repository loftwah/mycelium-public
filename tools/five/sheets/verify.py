"""Compare browser downloads with the original catalogue, Maestro and board."""
import hashlib
import json
import sys
import zipfile
from pathlib import Path
from urllib.parse import parse_qs, urlparse

root, catalogue, maestro = map(Path, sys.argv[1:])
items = {x["assetId"]: x for x in json.loads(catalogue.read_bytes()) if x.get("full")}
assert len(items) == 21
wheel = json.loads((maestro / "wheel.json").read_bytes())
sample = [x["id"] for x in wheel["records"]]


def inspect(path, ids):
    with zipfile.ZipFile(path) as z:
        assert sorted(z.namelist()) == ["contact-sheet.jpg", "credits.txt", "provenance.json"]
        jpeg = z.read("contact-sheet.jpg")
        credits = z.read("credits.txt").decode()
        manifest = json.loads(z.read("provenance.json"))
        assert manifest["schema"] == "maestro.contact-sheet/v1"
        assert manifest["sheetSha256"] == hashlib.sha256(jpeg).hexdigest()
        assert jpeg.startswith(b"\xff\xd8") and jpeg.endswith(b"\xff\xd9")
        assert [row["id"] for row in manifest["artwork"]] == ids
        link = urlparse(manifest["link"])
        assert (link.scheme, link.netloc, link.path) == ("https", "composer.loftwah.com", "/share")
        assert parse_qs(link.query) == {"board": [",".join(ids)]}
        expected = []
        for row in manifest["artwork"]:
            x = items[row["id"]]
            assert row["previewSha256"] == x["original"]["sha256"]
            assert all(row[k] == x[k] for k in ("title", "credit", "alt", "sourceUrl"))
            assert row["canonical"] == "https://composer.loftwah.com/share/artwork/" + row["id"]
            expected.append("\n".join([str(len(expected)+1)+". "+x["title"], x["credit"],
                                        x["alt"], row["canonical"], x["sourceUrl"]]))
        assert credits == "\n\n".join(expected + [manifest["link"]]) + "\n"
        return manifest


for engine in ["chromium", "webkit"]:
    original = inspect(maestro / (engine+"-contact.zip"), sample)
    for n in range(1, 5):
        sheet = inspect(root / (engine+str(n)+".zip"), sample[:n])
        assert sheet["archive"] == wheel["catalogue"]
        assert sheet["artwork"] == original["artwork"][:n]
    for i in range(0, len(items), 4):
        sheet = inspect(root / (engine+"-all-"+str(i)+".zip"), list(items)[i:i+4])
        assert sheet["archive"] == wheel["catalogue"]
    print("PASS", engine, "10 ZIPs, 21 originals, exact credits, JPEG hashes and Maestro sample provenance")
