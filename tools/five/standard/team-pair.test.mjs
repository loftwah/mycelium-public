import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  writeFileSync,
  mkdirSync,
  rmSync,
  readFileSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { identities, linkPair } from "./team-pair.mjs";
const original = {
  Spin: "app_a54ee76129f9484abe238",
  Share: "app_0a20b0e02de92b5c7f78b",
};
const ids = {
  Spin: "app_786392bf7d74f1d4e0fa0",
  Share: "app_d6eb1c3690973c154b7bd",
};
test("both peer identities must be explicit, distinct and separate from the private pair", () => {
  assert.deepEqual(identities(ids), ids);
  for (const bad of [
    original,
    {},
    { ...ids, Spin: ids.Share },
    { ...ids, Spin: original.Share },
    { ...ids, Share: "bad" },
    { ...ids, Share: "app_a/b" },
    { ...ids, extra: "app_unrelated" },
  ])
    assert.throws(() => identities(bad));
});
test("rewrite only the intended read and navigation targets", (t) => {
  const root = mkdtempSync(join(tmpdir(), "team-ids-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "bundle"));
  const path = join(root, "bundle", "bridge.js");
  const source = Array(2).fill(JSON.stringify(original.Share)).join(",");
  const spin = () => ({
    fungi: {
      appId: original.Spin,
      app: { calls: [{ appId: original.Share, methods: ["boardPreview"] }] },
    },
  });
  writeFileSync(path, source);
  const broad = spin();
  broad.fungi.app.calls[0].methods.push("saveReaction");
  assert.throws(() => linkPair("Spin", broad, root, ids));
  assert.equal(readFileSync(path, "utf8"), source);
  const app = spin();
  linkPair("Spin", app, root, ids);
  assert.equal(app.fungi.appId, ids.Spin);
  assert.deepEqual(app.fungi.app.calls, [
    { appId: ids.Share, methods: ["boardPreview"] },
  ]);
  assert.equal(
    readFileSync(path, "utf8"),
    source.replaceAll(original.Share, ids.Share),
  );
  assert.throws(() => linkPair("Spin", spin(), root, ids));
  writeFileSync(path, JSON.stringify(original.Spin));
  const share = { fungi: { appId: original.Share, app: {} } };
  linkPair("Share", share, root, ids);
  assert.equal(readFileSync(path, "utf8"), JSON.stringify(ids.Spin));
  assert.equal(share.fungi.app.calls, undefined);
});
