"""Validate actual Top Nine downloads independently of the editor."""
import hashlib
import json
import struct
import sys
from pathlib import Path
from zipfile import ZipFile

if not __debug__:
    raise RuntimeError("Run without Python optimisation")

root = Path(sys.argv[1])
labels = [f"Picture {i}" for i in (9, *range(2, 9), 1)]
caption = ("Nine pictures\nIn order\nBy Studio test\nMake your own Top Nine at "
           "https://composer.loftwah.com/share/experiences/top-nine")
sizes = {"square": 1080, "portrait": 1350, "story": 1920}


def dimensions(data):
    assert data.startswith(b"\x89PNG\r\n\x1a\n")
    return struct.unpack(">II", data[16:24])


def check(prefix):
    def file(suffix):
        return root / (prefix + suffix)

    portrait = file(".png").read_bytes()
    assert dimensions(portrait) == (1080, 1350)
    with ZipFile(file(".zip")) as z:
        assert z.testzip() is None
        assert json.loads(z.read("composer-top-nine-draft.json")) == dict(
            schema="composer.top-nine-draft/1", title="Nine pictures",
            subtitle="In order", byline="Studio test", ranked=True, skin=0, items=labels)
        crops = ["cover-1"] + ["cover"] * 7 + ["contain"]
        photos = [z.read(f"photo-{i}-{crop}.png") for i, crop in enumerate(crops, 1)]
        assert len(z.infolist()) == 10 and len(set(photos)) == 9
        assert all(min(dimensions(p)) > 0 for p in photos)
    if prefix.endswith("-reopened"):
        return
    assert dimensions(file("-wide.png").read_bytes()) == (1200, 630)
    for kind in ("set", "sharing"):
        with ZipFile(file(f"-{kind}.zip")) as z:
            assert z.testzip() is None
            assert z.read("caption.txt").decode() == caption
            description = z.read("image-description.txt").decode()
            for i, label in enumerate(labels, 1):
                _, match, description = description.partition(f"#{i} {label}")
                assert match
            manifest = json.loads(z.read("manifest.json"))
            assert manifest["schema"] == f"composer.top-nine-{kind}/v1"
            assert manifest["visibility"] == "local"
            images = manifest.get("images") if kind == "set" else [manifest["png"]]
            assert [m["format"] for m in images] == (list(sizes) if kind == "set" else ["portrait"])
            for image in images:
                fmt = image["format"]
                data = z.read(f"top-nine-{fmt}.png")
                assert image["name"] == f"top-nine-{fmt}.png"
                assert dimensions(data) == (image["width"], image["height"]) == (1080, sizes[fmt])
                assert image["bytes"] == len(data)
                assert image["sha256"] == hashlib.sha256(data).hexdigest()
                if fmt == "portrait":
                    assert data == portrait


for engine in ("chromium", "webkit"):
    for mode in ("installed", "original"):
        check(f"{engine}-{mode}")
        check(f"{engine}-{mode}-reopened")
        print("PASS", engine, mode)
