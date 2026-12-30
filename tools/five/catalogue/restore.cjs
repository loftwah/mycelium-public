const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const files = [...require("./manifest.json"), ...require("./formats.json")];
const [target, rid, action] = process.argv.slice(2);
const origin = {
  trial: "http://127.0.0.1:19633",
  local: "http://127.0.0.1:19625",
  remote: "https://oyster.example.invalid",
}[target];
assert(origin && ["probe", "restore", "verify", "repair"].includes(action));
if (target === "trial") {
  assert.match(rid, /^rel_[a-z0-9]{21}$/);
} else assert.match(rid, /^rel_[a-f0-9]{12}$/);
const root = fs.realpathSync(
  path.join(process.env.APP_COMPOSER, "public", "campaign"),
);
const catalogue = fs.readFileSync(process.env.CATALOGUE);
if (target === "trial")
  assert.equal(
    sha(catalogue),
    "df1c8fc1835694d418cbf75ea0480842f0bd2ab6bb9040a6f476ed9d1d00a151",
    "Review catalogue changes before restoring files",
  );
const rows = new Map(JSON.parse(catalogue).map((x) => [x.assetId, x]));
function load(file) {
  const row = rows.get(file.id);
  const url = file.slot ? row.formats[file.slot - 1].url : row.original.url;
  assert(url.startsWith("https://composer.loftwah.com/campaign/"));
  const p = fs.realpathSync(path.join(root, new URL(url).pathname.slice(10)));
  assert(p.startsWith(root + path.sep));
  const data = fs.readFileSync(p);
  assert.equal(data.length, file.size);
  assert.equal(sha(data), file.sha);
  return file.hashes.map((hash, i) => {
    const part = data.subarray(i * 45000, (i + 1) * 45000);
    assert.equal(sha(part), hash);
    return part;
  });
}
async function main() {
  for (const file of files) load(file);
  const b = await require("playwright").chromium.launch();
  try {
    const { page, call } = await (
      target === "trial"
        ? require("../standard/preview-host.cjs")
        : require(process.env.SHARE_HOST)
    ).open(b, rid);
    assert.equal(page.url(), origin + "/apps/maestro-share/");
    assert.equal((await call("library", {})).owner, true);
    async function list() {
      const r = await call("archiveImages", {});
      assert.equal(r.status, 200);
      return new Set(r.ready);
    }
    const ready = await list();
    console.log("Installed files", ready.size);
    const queue = files.filter(
      (x) => action === "repair" || action === "verify" || !ready.has(x.sha),
    );
    if (action === "probe") queue.splice(1);
    let n = 0,
      total = 0;
    async function worker() {
      while (queue.length) {
        const file = queue.shift();
        for (const [index, part] of load(file).entries()) {
          const input = { digest: file.sha, index };
          const read = action === "verify";
          if (!read) input.bytes = part.toString("base64");
          const r = await call(
            read ? "archivePart" : "installArchivePart",
            input,
          );
          assert.equal(
            r.status,
            200,
            file.id + " part " + index + " status " + r.status,
          );
          if (read)
            assert.equal(
              sha(Buffer.from(r.bytes, "base64")),
              file.hashes[index],
            );
          total += part.length;
        }
        console.log(action, ++n, file.id, file.slot || 0, total);
      }
    }
    await Promise.all(Array.from({ length: 4 }, worker));
    const complete = await list();
    if (action !== "probe") assert(files.every((f) => complete.has(f.sha)));
    console.log("PASS", action, complete.size, total);
  } finally {
    await b.close();
  }
}
main().catch((e) => {
  console.error(e.message.slice(0, 180));
  process.exitCode = 1;
});
