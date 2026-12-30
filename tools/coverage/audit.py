"""Compare the delivery register with the original products, without running upstream code."""
import argparse
import ast
import difflib
import json
import hashlib
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
REGISTER = HERE / "register.json"
ORIGINALS = {"spin":36, "share":37, "ldraw":38, "paperwork":39, "showcase":40}
BRIEF = "spin-draw launch-kit migration-map link-check top-nine this-or-that pass-the-phone dock-drop usage-explainer cut sleeve".split()
TASKS = dict(zip(BRIEF, range(44,55)))
TASKS["stage-relay"] = 55
EXTRA = {"media-studio":56,"guestbook":57,"questions":58,"state":59,"player":60,"hello":61,"ready-example":62}
ALIASES = {"linkcheck":"link-check","linkarooie":"showcase","carry-forward":"state","composer-media-studio":"media-studio"}
OWNERS = ORIGINALS | TASKS | EXTRA


def git(folder,*args):
    return subprocess.check_output(["git","-C",str(folder),*args],text=True)


def launcher():
    tree = ast.parse((ROOT/"tools/launcher.py").read_text())
    keys = next(ast.literal_eval(x.value) for x in tree.body if isinstance(x,ast.Assign)
                and any(getattr(t,"id","")=="KEYS" for t in x.targets))
    return [entry[0] for entry in keys]


def snapshot(base):
    def read(path):
        return (base/path).read_text()
    config = json.loads(read("config/host-apps.json"))
    portfolio = json.loads(read("docs/portfolio/woodhouse-inventory-20261116.json"))
    files = git(base,"ls-tree","-r","--name-only","HEAD","src/pages","src/miniapps").splitlines()
    catalogue = re.findall(r"\bid:\s*['\"]([\w-]+)['\"]\s*,\s*name:",read("src/lib/apps.ts"))
    play = re.findall(r"ids:\s*\[([^\]]+)\]",read("src/pages/play.astro"))
    # Existing controls can change without adding a new page.
    protected=["src/lib/apps.ts","src/lib/project-map-inventory.ts","src/pages/games.astro",
               "src/pages/play.astro","src/lib/share-experiences.ts","config/host-apps.json"]
    data = {
        "navigation":[path+" "+hashlib.sha256((base/path).read_bytes()).hexdigest() for path in protected],
        "catalogue":catalogue,
        "mounted":[a["id"] for a in json.loads(read("composition.lock.json"))["apps"]],
        "hosted":[a["id"] for a in config["apps"]+config["external"]],
        "project-map":[a["id"] for a in portfolio["projects"]]+re.findall(
            r'\{ id: "([\w-]+)", name:',read("src/lib/project-map-inventory.ts")),
        "miniapps":set(p.split("/")[2] for p in files if p.startswith("src/miniapps/")),
        "play":[x for row in play for x in re.findall(r"['\"]([\w-]+)['\"]",row)],
        "experiences":re.findall(r'^  "([\w-]+)": \{\s*title:',read("src/lib/share-experiences.ts"),re.M),
        "routes":[p for p in files if p.startswith("src/pages/") and p.endswith((".astro",".ts",".js",".mjs"))],
    }
    if any(not items for items in data.values()):
        raise ValueError("Empty discovery source. Inspect changed formats before reviewing.")
    return {k:sorted(v) for k,v in data.items()}


def repositories(parent):
    projects=set()
    for path in parent.iterdir():
        if not (path/".git").exists() or not (path.name.startswith("app-composer-") or path.name=="composer-media-studio"):
            continue
        origin=git(path,"remote","get-url","origin").strip()
        match=re.search(r"[:/]loftwah/([\w-]+)(?:\.git)?$",origin)
        if not match:
            raise ValueError("Check repository identity for "+path.name)
        if match[1]!="app-composer":
            projects.add(match[1])
    return sorted(projects)


def check(reg,discovered,keys,local=None):
    errors=[]
    def compare(label, a, b):
        if sorted(a)!=sorted(b):
            errors.append(label+"\n"+"\n".join(difflib.unified_diff(sorted(a),sorted(b),n=0,lineterm="")))
    compare("launcher",TASKS,keys)
    compare("register",OWNERS,reg["owners"])
    for slug,num in OWNERS.items():
        if reg["owners"].get(slug)!=num:
            errors.append(f"{slug} needs issue #{num}")
    compare("source groups",reg["discovery"],discovered)
    for k,values in discovered.items():
        compare(k,reg["discovery"].get(k,[]),values)
    for k in ("hosted","miniapps","mounted","catalogue"):
        for slug in discovered[k]:
            if ALIASES.get(slug,slug) not in OWNERS:
                errors.append(f"No delivery issue for {slug}")
    if local is not None:
        compare("sibling repositories",reg["repos"],local)
    for name in reg["repos"]:
        slug=name.removeprefix("app-composer-")
        if ALIASES.get(slug,slug) not in OWNERS:
            errors.append("Unclassified repository "+name)
    return errors


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--composer",type=Path,required=True)
    parser.add_argument("--siblings",action="store_true")
    args=parser.parse_args()
    reg=json.loads(REGISTER.read_text())
    data=snapshot(args.composer)
    problems=check(reg,data,launcher(),repositories(args.composer.resolve().parent) if args.siblings else None)
    if problems:
        sys.exit("Review coverage in #43. Do not overwrite the register without reconciling each change.\n"+"\n".join(problems))
    print("Matched",len(OWNERS),"issue mappings.",{k:len(v) for k,v in data.items()})
    print("Inventory comparison only. Functional acceptance remains in the issues.")
