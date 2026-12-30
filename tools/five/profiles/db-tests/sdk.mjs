import { postcards } from "./postcards.mjs";
import { testSDK } from "./large.mjs";
import { createRequire } from "node:module";
import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import path from "node:path";
import { blank } from "../backend/validate.mjs";
const require = createRequire(import.meta.url);
for (const dir of process.argv.slice(2)) {
  const n = path.resolve(dir, "node_modules");
  const es = require(path.join(n, "esbuild"));
  const out = es.buildSync({
    entryPoints: [path.join(import.meta.dirname, "../backend/methods.ts")],
    write: false,
    bundle: true,
    platform: "node",
    format: "cjs",
    nodePaths: [n],
  }).outputFiles[0].text;
  const target = {};
  Function("module", "exports", "require", out)(target, {}, require);
  const m = target.exports.appBackend.methods;
  assert.deepEqual(
    Object.keys(m).filter((key) => !m[key].policy.hidden),
    ["readProfile"],
  );
  assert.equal(m.readProfile.policy.effect, "read");
  const db = new DatabaseSync(":memory:");
  try {
    const sql = {
      exec(query, ...args) {
        const rows = db.prepare(query).all(...args);
        return { toArray: () => rows };
      },
    };
    const member = {
      computerId: "local",
      scope: { kind: "team", teamId: "local-team" },
      role: "member",
      actor: { kind: "member", memberId: "local-member" },
    };
    const agent = {
      computerId: "local",
      scope: { kind: "team", teamId: "local-team" },
      actor: { kind: "agent", agentId: "local-reader" },
    };
    const armed = {
      ...member,
      workflow: {
        workflowId: "flow",
        nodeId: "node",
        runId: "run",
        armedBy: member.actor,
      },
    };
    const call = (name, data, caller = member) =>
      m[name].call(data, { ctx: { storage: { sql } } }, caller);
    const profile = blank();
    profile.config.handle = "Fixture";
    const data = { version: 0, document: JSON.stringify(profile) };
    assert.equal((await call("loadProfile", {})).document, null);
    assert.equal((await call("saveProfile", data, armed)).status, 403);
    assert.equal((await call("saveProfile", data, agent)).status, 403);
    await assert.rejects(call("saveProfile", { ...data, memberId: "other" }));
    assert.equal((await call("saveProfile", data)).version, 1);
    assert.equal((await call("showProfile", { version: 1 })).shownVersion, 2);
    assert.equal(
      (await call("readProfile", { handle: "fixture" }, agent)).version,
      2,
    );
    const recycled = await postcards(call, member, agent, armed, data, db);
    assert.equal((await call("clearProfile", { version: 2 })).status, 409);
    assert.equal((await call("hideProfile", { version: 2 })).version, 3);
    assert.equal(
      (await call("readProfile", { handle: "fixture" }, agent)).status,
      404,
    );
    assert.equal((await call("clearProfile", { version: 3 })).document, null);
    assert.equal((await call("loadProfile", {})).version, 4);
    await recycled();
    await testSDK(call);
    console.log(
      "PASS Agar",
      require(path.join(n, "@fungi.computer/agar/package.json")).version,
      "method metadata, strict schemas, workflow denial, member lifecycle and agent read/withdrawal, large transfer",
    );
  } finally {
    db.close();
  }
}
