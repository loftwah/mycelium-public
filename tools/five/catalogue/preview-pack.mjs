// Build an owner import from the refreshed catalogue. Never send a file to a host.
import { createHash } from "node:crypto";
import {
  readFile,
  open,
  stat,
  mkdir,
  writeFile,
  realpath,
  unlink,
} from "node:fs/promises";
import { resolve, join } from "node:path";
import assert from "node:assert/strict";
import { previews } from "./preview-stage.mjs";
const [source, cache, destination, ...ids] = process.argv.slice(2);
assert(
  source && cache && destination,
  "Pass the rebuilt list.json, image cache directory and output .share-previews path",
);
const hash = (b) => createHash("sha256").update(b).digest("hex");
const raw = await readFile(source);
assert.equal(
  hash(raw),
  "df1c8fc1835694d418cbf75ea0480842f0bd2ab6bb9040a6f476ed9d1d00a151",
  "Review the changed catalogue first",
);
const data = new Map(JSON.parse(raw).map((x) => [x.assetId, x]));
await mkdir(cache, { recursive: true, mode: 0o700 });
const base = await realpath(cache);
async function image(row) {
  const item = data.get(row.id);
  assert(
    item &&
      !item.hiddenFromGallery &&
      !item.thumb &&
      /^[a-z0-9-]+$/.test(row.id),
  );
  const u = new URL(item.thumbnailUrl);
  assert.equal(u.origin, "https://woodhouse.loftwah.com");
  assert.equal(u.href, u.origin + u.pathname);
  assert(
    u.pathname.startsWith("/campaign/") && u.pathname.endsWith("." + row.ext),
  );
  const path = join(base, row.id);
  let dataBytes;
  if (
    await stat(path).catch((e) => {
      if (e.code !== "ENOENT") throw e;
    })
  ) {
    assert.equal(await realpath(path), path);
    dataBytes = await readFile(path);
  } else {
    const response = await fetch(u, {
      signal: AbortSignal.timeout(20000),
      redirect: "error",
    });
    assert.equal(response.status, 200, row.id + " unavailable");
    assert.equal(
      response.headers.get("content-type")?.split(";")[0],
      row.ext === "jpg" ? "image/jpeg" : "image/" + row.ext,
    );
    const chunks = [];
    let count = 0;
    for await (const bytes of response.body) {
      count += bytes.length;
      assert(count <= row.size);
      chunks.push(bytes);
    }
    dataBytes = Buffer.concat(chunks);
    assert.equal(hash(dataBytes), row.sha);
    await writeFile(path, dataBytes, { mode: 0o600, flag: "wx" });
  }
  assert.equal(dataBytes.length, row.size);
  assert.equal(hash(dataBytes), row.sha, row.id + " changed");
  for (let i = 0; i < row.hashes.length; i++)
    assert.equal(
      hash(dataBytes.subarray(i * 45000, i * 45000 + 45000)),
      row.hashes[i],
    );
  return dataBytes;
}
const wanted = new Set(ids);
assert.equal(wanted.size, ids.length, "Duplicate artwork ID");
const selected = [...previews.entries()].filter(
  ([, row]) => !wanted.size || wanted.has(row.id),
);
assert.equal(
  selected.length,
  wanted.size || previews.length,
  "Unknown artwork ID",
);
const output = resolve(destination);
assert(output.endsWith(".share-previews"));
const file = await open(output, "wx", 0o600);
try {
  await file.writeFile("SHAREPV1");
  for (const [index, row] of selected) {
    const bytes = await image(row);
    const header = Buffer.alloc(4);
    header.writeUInt32BE(index);
    await file.writeFile(Buffer.concat([header, bytes]));
  }
  await file.sync();
  console.log(
    "Verified",
    selected.length,
    "gallery previews",
    (await file.stat()).size,
    "bytes",
  );
} catch (e) {
  await unlink(output);
  throw e;
} finally {
  await file.close();
}
