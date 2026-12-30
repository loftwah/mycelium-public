"""Exercise an isolated loopback Oyster with synthetic inputs only."""
import argparse
import hashlib
import json
import os
import re
import subprocess
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ORIGIN = "http://127.0.0.1:19876"
APPS = ("spin-draw launch-kit migration-map link-check top-nine this-or-that "
        "pass-the-phone dock-drop usage-explainer cut sleeve").split()


def require(ok, label):
    if not ok:
        raise RuntimeError(label)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


class Trial:
    def __init__(self, folder):
        require((folder / ".oyster/origin").read_text().strip() == ORIGIN,
                "Use a separate Oyster created on port 19876")
        self._owner = (folder / ".oyster-owner").read_text().strip()
        self.local = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
        apps = self.snapshot()
        require("hello" in apps and "tourtois" in apps, "Expected a local Oyster trial")

    def request(self, path, token, body=None, session=None):
        headers = {"Authorization": "Bearer " + token,
                   "Accept": "application/json, text/event-stream"}
        if session:
            headers["Mcp-Session-Id"] = session
        data = None
        if body is not None:
            headers["Content-Type"] = "application/json"
            data = json.dumps(body).encode()
        try:
            with self.local.open(urllib.request.Request(ORIGIN + path, data, headers), timeout=30) as res:
                text = res.read().decode()
                data = next((s[5:].strip() for s in text.splitlines() if s.startswith("data:")), text)
                return res.status, res.headers.get("Mcp-Session-Id"), json.loads(data or "null")
        except urllib.error.HTTPError as err:
            return err.code, None, None

    def api(self, path, body=None):
        code, _, result = self.request("/api/" + path, self._owner, body)
        require(200 <= code < 300, f"{path} failed with HTTP {code}")
        return result

    def snapshot(self):
        return {i["installationId"]: i for i in self.api("installations")}

    def install(self, cli, name, dist, expected_id):
        release = json.loads((dist / "release.json").read_text())
        require(release["appId"] == expected_id, "App identity changed")
        old = self.snapshot().get(name)
        if old:
            require(old["appId"] == expected_id, "This name belongs to another App")
        artifact = release["artifact"]
        ref = artifact["artifactRef"].split(":")[-1]
        require(re.fullmatch("[a-zA-Z0-9_-]+", ref), "Invalid artifact")
        raw = (dist / "artifacts" / ref).read_bytes()
        require("sha256:" + hashlib.sha256(raw).hexdigest() == artifact["artifactDigest"], "Digest mismatch")
        manifest = json.loads(raw)["declaration"]
        require(all(manifest[x] == [] for x in ["roles", "capabilities", "handlers"])
                and not any(manifest.get(field) for field in (
                    "calls", "storage", "receives", "runsBeside", "repositoryScopedKeys",
                    "commands", "gills", "backend"))
                and all(m["requires"] == [] and m["effect"] == "read"
                        for m in manifest["api"]["methods"].values()), "Review new permissions manually")
        proc = subprocess.run([cli, "install", dist, "--installation-id", name, "--yes", "--json"],
                              env={"PATH": os.environ["PATH"], "HOME": os.environ["HOME"],
                                   "OYSTER_URL": ORIGIN, "OYSTER_OWNER_KEY": self._owner},
                              capture_output=True, timeout=120)
        require(proc.returncode == 0, f"Install failed for {name} with status {proc.returncode}")
        active = self.snapshot()[name]
        require(active["status"] == "enabled" and active["release"] == release
                and active["authority"]["approvedGrants"] == [], "Check active release and grants")
        return dict(previous=old["release"]["releaseId"] if old else None,
                    active=active["release"], title=manifest["displayName"],
                    icon=manifest.get("icon"), grants=[])

    def revoke_trial(self, key_id):
        # A failed response can arrive after the server applied the request.
        # Retry only the key this exercise just created. Never enumerate targets
        # for a bulk revoke or include the plaintext token in diagnostics.
        for delay in (0, 1, 3):
            if delay:
                time.sleep(delay)
            try:
                self.api("keys/revoke", {"keyId": key_id, "requestId": str(uuid.uuid4())})
            except (RuntimeError, OSError, ValueError):
                pass
            try:
                rows = self.api("keys")["keys"]
                if any(row["keyId"] == key_id and row.get("revokedAt") for row in rows):
                    return
            except (RuntimeError, OSError, ValueError, KeyError, TypeError):
                pass
        raise RuntimeError("Could not verify trial key revocation. Check Oyster keys before continuing.")

    def exercise(self, name, operation, good, bad, check):
        key = self.api("keys", {"name": "trial-" + uuid.uuid4().hex[:10],
                                "grants": [{"capability": "apps.read",
                                            "targets": {"kind": "selected", "ids": [name]}}]})
        sid = None

        def rpc(method, params):
            body = dict(jsonrpc="2.0", method=method, params=params)
            if method != "notifications/initialized":
                body["id"] = str(uuid.uuid4())
            return self.request("/mcp", key["plaintext"], body, sid)

        def execute(code):
            status, _, response = rpc("tools/call", {"name": "execute", "arguments": {"code": code}})
            require(status == 200 and "result" in response, "MCP execute failed")
            return json.loads(response["result"]["content"][0]["text"])

        prefix = name.upper().replace("-", "_") + "."
        path = prefix + operation

        def invoke(arg):
            return execute("return await env." + path + "(" + json.dumps(arg) + ")")

        try:
            status, sid, _ = rpc("initialize", {"protocolVersion": "2025-03-26", "capabilities": {},
                                                "clientInfo": {"name": "mycelium-trial", "version": "1"}})
            require(status == 200 and sid, "No MCP session")
            rpc("notifications/initialized", {})
            methods = sorted(m["path"] for m in execute("return await forage.list({})")["results"])
            require(path in methods and all(p.startswith((prefix, "forage.")) for p in methods),
                    "Discovery does not match the selected App")
            result = invoke(good)
            require(check(result), name + " returned unexpected data")
            invalid = invoke(bad)
            require(invalid.get("error") or (name == "link-check" and any(
                "title" in warning.lower() and warning not in result["problems"]
                for warning in invalid["problems"])),
                    name + " did not flag bad input")
            again = invoke(good)
            require(check(again), name + " did not recover")
            if name in ("spin-draw", "stage-relay"):
                resume = {"ticket": result["ticket"], "action": "next"}
                again = invoke(resume)
                require(again == invoke(resume) and again["speaker"] != result["speaker"],
                        "Retry changed the resumed speaking order")
            else:
                require(result == again, name + " changed on repeat")
        finally:
            self.revoke_trial(key["key"]["keyId"])
        status, _, _ = rpc("tools/call", {"name": "execute", "arguments": {"code": "return 1"}})
        require(status == 401, "Revoked grant was accepted")
        return dict(discovery=methods, path=path, input=good, output=result,
                    invalid=invalid, retry=again, revoked=status)


def examples():
    art = (ROOT / "launch-kit/examples/night-signal-art.png").read_bytes()
    digest = hashlib.sha256(art).hexdigest()
    kit = dict(title="Field radio", alt="An analogue radio beside a moth", subtitle="Listen after dark",
               sha256=digest)
    names = "River\nJo\nSam\nMoss\nPippa"
    spin = ("draw", dict(names=names), dict(names="Jo\njo"),
            lambda r: sorted(json.loads(r["ticket"])["entries"]) == sorted(names.splitlines()))
    return {
        "spin-draw": spin, "stage-relay": spin,
        "dock-drop": ("replay", dict(seconds=[.35, .65, .65, .01]), dict(seconds=[-1]),
                      lambda r: [s["points"] for s in r["scores"]] == [45, 30]),
        "launch-kit": ("prepareKit", kit, dict(kit, background="#ffffff", ink="#ffffff"),
                       lambda r: json.loads(r["settings"])["source"]["sha256"] == digest),
        "migration-map": ("reviewPlan", dict(plan=(ROOT / "example-plan.json").read_text()), dict(plan="{}"),
                          lambda r: r["rules"] == (ROOT / "example-redirects.txt").read_text()),
        "sleeve": ("review", dict(list="After | Pippa | v2 | https://example.org/after | 123 | 456\nBefore | Moss | v1 | - | | 123"),
                   dict(list="After | Pippa | v2 | - | 123 | 456"),
                   lambda r: r["remixes"] == r["withdrawn"] == r["links"] == 1),
        "cut": ("timeCuts", dict(bpm=120, seconds=[1, 2, 3]), dict(bpm=120, seconds=[0]),
                lambda r: r["cuts"][-1] == dict(time=6, beat=12)),
        "top-nine": ("rank", dict(title="Sky", items=list("ABCDEFGHI")), dict(title="Sky", items=[]),
                     lambda r: "#9 I" in r["alt"]),
        "link-check": ("inspect", dict(html="<title>Field radio</title>"),
                       dict(html="<title>Radio</title><title>Signal</title>"),
                       lambda r: r["page"] == "Field radio"),
        "usage-explainer": ("compare", dict(before="2026-11-01\nradio 0\nshop ?", after="2026-11-02\nradio 3\nshop 4"),
                            dict(before="?", after="?"), lambda r: r["delta"] == 3 and len(r["unknown"]) == 1),
        "this-or-that": ("validate", dict(pack="Red | Blue\nA | B\nMe | You\nOne | Two\nDay | Night"),
                         dict(pack="Day"), lambda r: r["valid"] and r["count"] == 5),
        "pass-the-phone": ("review", dict(mode="Cards", text=names), dict(mode="Cards", text="A\nA"),
                           lambda r: r["count"] == 5),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("--install", type=Path, help="Oyster CLI. Omit for MCP checks alone.")
    parser.add_argument("--source", type=Path, default=ROOT)
    parser.add_argument("--apps", nargs="+", choices=APPS + ["stage-relay"], default=APPS)
    args = parser.parse_args()
    trial = Trial(args.folder)
    cases = examples()
    for app in args.apps:
        receipt = {"installation": app, "origin": ORIGIN}
        if args.install:
            package = json.loads(((ROOT if app in APPS else args.source) / app / "package.json").read_text())
            receipt.update(trial.install(args.install, app, args.source / app / "dist", package["fungi"]["appId"]))
        else:
            receipt["active"] = trial.snapshot()[app]["release"]
        print(json.dumps(dict(receipt, mcp=trial.exercise(app, *cases[app]))), flush=True)
