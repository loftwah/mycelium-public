import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync, cpSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";

// The installed entry point is nested behind the release ID. All resources
// stay within the host-provided UI path, including dynamic imports.
export function stage(ui) {
  const src = join(import.meta.dirname, "public");
  const hashes = JSON.parse(
    readFileSync(join(import.meta.dirname, "assets.json")),
  );
  const inputs = readdirSync(src, { recursive: true, withFileTypes: true });
  assert(inputs.every((x) => x.isDirectory() || x.isFile()));
  assert.equal(
    inputs.filter((x) => x.isFile()).length,
    Object.keys(hashes).length,
  );
  for (const [key, digest] of Object.entries(hashes)) {
    assert(key.startsWith("public/") && !key.includes(".."));
    assert.equal(
      createHash("sha256")
        .update(readFileSync(join(import.meta.dirname, key)))
        .digest("hex"),
      digest,
      key,
    );
  }
  const studio = join(ui, "sp16");
  cpSync(
    join(import.meta.dirname, "library-client.mjs"),
    join(studio, "library-client.mjs"),
  );
  const sounds = join(src, "spin-brand", "sounds");
  assert.equal(
    readdirSync(sounds).filter((n) => n.endsWith(".mp3")).length,
    409,
  );
  cpSync(join(src, "spin-brand"), join(ui, "spin-brand"), { recursive: true });
  cpSync(join(src, "sp16"), studio, { recursive: true });
  function edit(name, patch) {
    const path = join(studio, name);
    const before = readFileSync(path, "utf8");
    const after = patch(before);
    assert.notEqual(after, before, "Recheck " + name);
    writeFileSync(path, after);
  }
  for (const name of [
    "studio.js",
    "bridge.js",
    "card.js",
    "skins.js",
    "follower.js",
    "jam.js",
  ]) {
    edit(name, (source) => source.replaceAll("/sp16/", "./sp16/"));
  }
  edit("jam.js", adaptJam);
  edit("skins.js", (source) =>
    source
      .replace(
        '"url(./sp16/skin-" + s.index + ".webp)"',
        '"url(" + new URL("./skin-" + s.index + ".webp", import.meta.url).href + ")"',
      )
      .replace(
        "title.textContent = s.slug",
        'title.textContent = root.dataset.sessionOnly ? s.name+" · This tab only" : root.dataset.memberLibrary ? s.name+" · Account saving on" : s.slug',
      ),
  );
  edit("project.js", (source) => {
    const native = source.replace(
      "export async function store(",
      "async function databaseStore(",
    );
    assert.notEqual(native, source);
    return (
      native +
      "\n" +
      readFileSync(join(import.meta.dirname, "session.js"), "utf8")
    );
  });
  edit("studio.js", (source) =>
    source
      .replace(
        '" local sample files · "',
        '(root.dataset.memberLibrary ? " account sample files · " : " local sample files · ")',
      )
      .replaceAll(
        'msg("Saved " + ',
        'msg((root.dataset.sessionOnly ? "Kept in this tab · " : "Saved ") + ',
      ),
  );
  edit("share.js", (source) =>
    source.replace(
      /const url = new URL\([\s\S]*?\n    \);/,
      'const url = new URL("https://spin.loftwah.com/");',
    ),
  );
  edit("offline.js", (source) =>
    source.replace(
      "export async function offline(remove = false) {",
      'export async function offline(remove = false) {\n  if (window.parent !== window) throw Error("Open Spin online in its own tab to install the offline player. Export your project first.");',
    ),
  );
}

function adaptJam(source) {
  const start = source.indexOf("  // Compare onset energy");
  const end = source.indexOf("function localTrack(", start);
  assert(start > 0 && end > start);
  return (
    source.slice(0, start) +
    "  return { peaks, bpm: pulse(attacks, rate, hop) };\n}\n" +
    readFileSync(join(import.meta.dirname, "pulse.js"), "utf8") +
    "\n" +
    source.slice(end)
  );
}
