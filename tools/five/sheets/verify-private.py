"""Check the private Share ZIPs against the approved sample and archive."""
import hashlib
import json
import sys
import zipfile
from pathlib import Path

root, catalogue = map(Path, sys.argv[1:])
sample = json.loads((root / "sample.json").read_bytes())
archive = {x["assetId"]: x for x in json.loads(catalogue.read_bytes())}
extra = ["composer-spin-arcade-" + k for k in ("fast-food", "sunbury", "torquay")]
for name, ids in (("one", []), ("mixed", extra)):
    with zipfile.ZipFile(root / (name + ".zip")) as z:
        assert sorted(z.namelist()) == ["contact-sheet.jpg", "credits.txt", "provenance.json"]
        jpeg = z.read("contact-sheet.jpg")
        assert jpeg.startswith(b"\xff\xd8") and jpeg.endswith(b"\xff\xd9")
        m = json.loads(z.read("provenance.json"))
        assert m["schema"] == "oyster.private-contact-sheet/v1" and m["link"] is None
        assert m["sheetSha256"] == hashlib.sha256(jpeg).hexdigest()
        live, *others = m["artwork"]
        assert live["origin"] == "oyster" and live["previewSha256"] == sample["sha256"]
        assert live["sourceUrl"] is None and live["canonical"] is None
        assert all(live[k] == v for k, v in sample.items() if k != "sha256")
        assert [x["id"] for x in others] == ids
        for row in others:
            expected = archive[row["id"]]
            assert row["origin"] == "archive" and row["previewSha256"] == expected["original"]["sha256"]
            assert all(row[k] == expected[k] for k in ("title", "alt", "credit", "sourceUrl"))
            assert row["canonical"] == "https://composer.loftwah.com/share/artwork/" + row["id"]
        credits = z.read("credits.txt").decode()
        assert live["id"] not in credits and "?board=" not in credits
        assert all(x[k] in credits for x in m["artwork"] for k in ("title", "credit", "alt"))
        assert sample["rights"] in credits
        print("PASS", name, "order, rights, credits, hashes, no board link")
