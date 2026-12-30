"""Create a separate, editable Stage Relay from Spin Draw 0.3.1."""
import argparse
import json
import subprocess
import tempfile
from pathlib import Path

SOURCE = "57906f00483b178c77a23d98a93b38ecee2199a1"
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]


def create(folder, scaffold):
    target = folder.resolve() / "stage-relay"
    target.mkdir(parents=True, exist_ok=False)
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run([scaffold.resolve(), "stage-relay", "--no-install"], cwd=tmp, check=True)
        package = json.loads((Path(tmp) / "stage-relay/package.json").read_text())
        identity = package["fungi"]["appId"]
    revision = SOURCE + ":spin-draw"
    archive = subprocess.check_output(["git", "archive", revision], cwd=ROOT)
    subprocess.run(["tar", "-xf", "-"], cwd=target, check=True, input=archive)

    def git(*args):
        subprocess.run(["git", *args], cwd=target, check=True)

    git("init", "-b", "main")
    git("add", ".")
    git("commit", "-qm", f"Import Spin Draw from loftwah/mycelium {SOURCE}")
    git("apply", str(HERE / "relay.patch"))
    package = json.loads((target / "package.json").read_text())
    if package["fungi"]["appId"] == identity:
        raise ValueError("Use a new App identity")
    # Keep the original remix source and identity separate from its build inputs.
    current = json.loads((ROOT / "spin-draw/package.json").read_text())
    for field in ("dependencies", "devDependencies", "overrides"):
        package[field] = current[field]
    lock = json.loads((ROOT / "spin-draw/package-lock.json").read_text())
    for obj in (package, lock, lock["packages"][""]):
        obj.update(name="stage-relay", version="0.1.3")
    package["fungi"]["appId"] = identity
    package["fungi"]["app"].update(displayName="Stage Relay", icon="run")
    for name, obj in (("package.json", package), ("package-lock.json", lock)):
        (target / name).write_text(json.dumps(obj, indent=2, ensure_ascii=False) + "\n")
    (target / "README.md").rename(target / "SPIN-DRAW.md")
    (target / "README.md").write_text(f"""# Stage Relay

Draw the lineup. The next act goes to side stage and the following act stands by.
Start the 90-second clock for a changeover. Pause it for a delay or reset it for another run.
Time’s up leaves the current act in place until you choose Next. Changing acts resets the clock.
Save draw keeps the order and current act. The clock is local and resets on reload.

To change the time allowance, edit the seconds constant in src/Changeover.tsx.
Use Node 24.21, run npm ci, node check.mjs and npm run build.
Install dist on your private Oyster with oyster install ./dist --installation-id stage-relay.
Expect no extra permissions. Use STAGE_RELAY.draw to exchange Spin Draw tickets.

Based on Dean Lofts’ Spin Draw 0.3.1 at loftwah/mycelium {SOURCE}.
See LICENSE and SPIN-DRAW.md for original credits and terms.
""")
    git("add", ".")
    git("commit", "-qm", "Cue the next two acts and time each changeover")
    print(target, identity)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("folder", type=Path)
    parser.add_argument("scaffold", type=Path, help="Path to create-fungi-app 0.0.437")
    args = parser.parse_args()
    create(args.folder, args.scaffold)
