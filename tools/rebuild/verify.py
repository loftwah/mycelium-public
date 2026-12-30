"""Verify private ZIPs and compare executable payloads across clean builds."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
APPS = "spin-draw launch-kit migration-map link-check top-nine this-or-that pass-the-phone dock-drop usage-explainer cut sleeve".split()
RELAY = "stage-relay"


def require(ok, message):
    if not ok:
        raise ValueError(message)


def read(path):
    return json.loads(path.read_bytes())


def payload(dist):
    release = read(dist / "release.json")
    used = set()

    def checked(ref):
        key = ref["artifactRef"].removeprefix("artifact:")
        require(re.fullmatch(r"[a-zA-Z0-9_-][a-zA-Z0-9_.-]*", key), key)
        path = dist / "artifacts" / key
        require(not path.is_symlink(), path)
        used.add(path)
        raw = path.read_bytes()
        digest = ref.get("artifactDigest", ref.get("digest"))
        require("sha256:" + sha256(raw).hexdigest() == digest, path)
        require(ref.get("byteLength", len(raw)) == len(raw), path)
        return raw

    app = json.loads(checked(release["artifact"]))
    checked(app["backend"])
    manifest = json.loads(checked(app["ui"]))
    paths = set()
    for item in manifest["assets"]:
        checked(item)
        require(item["path"] not in paths, item["path"])
        paths.add(item["path"])
    require("/index.html" in paths, dist)
    require(used == set((dist / "artifacts").iterdir()), dist)
    for ref in [app["backend"], *manifest["assets"]]:
        del ref["artifactRef"]
    # Storage handles and the enclosing manifest digest can change on repack.
    app["ui"] = {"manifest": manifest, "mediaType": app["ui"]["mediaType"]}
    app["appId"] = release["appId"]
    return app


def extract(downloads, temp):
    expected = {}
    for line in (HERE / "SHA256SUMS").read_text().splitlines():
        digest, name = line.split()
        archive = downloads / name
        require(sha256(archive.read_bytes()).hexdigest() == digest, name)
        host = "legacy" if "025" in name else "modern"
        root = temp / name.removesuffix(".zip")
        with ZipFile(archive) as z:
            z.extractall(root)
        relay = "Relay" in name
        rows = (root / RELAY if relay else root) / "RELEASES.tsv"
        entries = [row.split("\t") for row in rows.read_text().splitlines()]
        require(sorted(r[0] for r in entries) == sorted([RELAY] if relay else APPS), rows)
        for slug, rid, digest in entries:
            dist = root / slug / "dist"
            meta = read(dist / "release.json")
            require((rid, digest) == (meta["releaseId"], meta["artifact"]["artifactDigest"]), dist)
            expected[host, slug] = payload(dist)
            print("Verified", host, slug, rid, flush=True)
    require(len(expected) == 24, "Incomplete archive set")
    return expected


def run(root, *command):
    subprocess.run(command, cwd=root, check=True)


def rebuild(temp, expected, apps):
    source = temp / "Mycelium-3.6"
    # Exercise both archive layouts. The remix is a separate download.
    for name in ("launcher.py", "preview.py"):
        require((source / "tools" / name).read_bytes() ==
                (HERE.parent / name).read_bytes(), name)
    sys.path.insert(0, str(HERE.parent))
    from launcher import launcher
    from preview import index
    _, titles = index(source)
    require(set(titles) == set(APPS), "Collection preview")
    require(launcher(titles).count('aria-keyshortcuts="') == 11, "Collection keys")
    _, extra = index(temp / "Stage-Relay")
    require(set(extra) == {RELAY}, "Remix preview")
    page = launcher({**titles, **extra})
    require(page.count('aria-keyshortcuts="') == 12 and
            'href="/stage-relay/" aria-keyshortcuts="="' in page, "Combined preview")
    print("Verified both launcher layouts", flush=True)
    run(source, "git", "init", "-q", "-b", "main")
    run(source, "git", "add", "--", *APPS)
    run(source, "git", "-c", "user.email=test@example.invalid", "-c",
        "user.name=Release check", "commit", "-qm", "Private source archive")
    cli = temp / "builder"
    cli.mkdir()
    for name in ("package.json", "package-lock.json"):
        shutil.copyfile(source / "spin-draw" / name, cli / name)
    run(cli, "npm", "ci", "--ignore-scripts", "--include=dev", "--no-fund")
    binary = cli / "node_modules/.bin/fungi-app"
    legacy = temp / "compat"
    legacy.mkdir()
    audited = set()
    errors = []

    def build(pair):
        slug, host = pair
        print("Building", host, slug, flush=True)
        if slug != RELAY and host == "legacy":
            run(source, "node", "tools/legacy025/build.mjs", cli, legacy, "HEAD", slug)
            target, = legacy.glob("*/" + slug)
            root, dist = target / "src", target / "dist"
        else:
            origin = source if slug != RELAY else temp / (
                "Stage-Relay" if host == "modern" else "Relay-Oyster-025")
            root = temp / host / slug
            shutil.copytree(origin / slug, root, ignore=shutil.ignore_patterns("dist", "RELEASES.tsv"))
            run(root, binary, "build")
            dist = root / "dist"
        return slug, host, root, dist

    jobs = [(slug, host) for slug in apps for host in ("modern", "legacy")]
    with ThreadPoolExecutor(max_workers=2) as workers:
        for slug, host, root, dist in workers.map(build, jobs):
            lock = read(root / "package-lock.json")["packages"]
            del lock[""]
            digest = sha256(json.dumps(lock, sort_keys=True).encode()).hexdigest()
            if digest not in audited:
                audited.add(digest)
                print("Auditing", digest, flush=True)
                result = subprocess.run(["npm", "audit", "--include=dev"], cwd=root)
                if result.returncode:
                    errors.append((host, slug, "npm audit"))
            actual = payload(dist)
            wanted = expected[host, slug]
            diff = [k for k in actual.keys() | wanted.keys() if actual.get(k) != wanted.get(k)]
            if diff:
                print("Difference", host, slug, sorted(diff), flush=True)
                if "ui" in diff:
                    paths = lambda app: {item["path"]: item["digest"] for item in app["ui"]["manifest"]["assets"]}
                    left, right = paths(wanted), paths(actual)
                    print("Changed assets", sorted(path for path in left.keys() | right.keys()
                                                   if left.get(path) != right.get(path)), flush=True)
                errors.append((host, slug, diff))
            else:
                print("Matched", host, slug, len(actual["ui"]["manifest"]["assets"]), flush=True)
    require(not errors, errors)
    print("Matched builds", len(apps) * 2, "audited graphs", len(audited))


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as folder:
        temp = Path(folder)
        expected = extract(Path(sys.argv[1]), temp)
        apps = sys.argv[2:] or [*APPS, RELAY]
        require(set(apps) <= set(APPS + [RELAY]), apps)
        rebuild(temp, expected, apps)
